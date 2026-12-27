import {
    DoubleSide, DynamicDrawUsage, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, NoBlending,
    PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer
} from 'three';

export interface Puff {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;   // radius when fully grown, in pixels
    life: number;   // seconds
    heat?: number;  // 1 straight out of the engine
    behind?: boolean; // round the back of the planet
}

interface Live extends Puff {
    age: number;
    seed: number;
}

const MOST = 220;

// Billowing smoke. Every puff is a lumpy ball with real depth, so neighbours
// sink into one another and read as one cloud instead of a stack of discs.
export class SmokeScene {
    private readonly renderer: WebGLRenderer;
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera();
    private readonly place = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
    private readonly kind = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage);
    private readonly shape = new InstancedBufferGeometry();
    private readonly material: ShaderMaterial;
    private live: Live[] = [];

    constructor(canvas: HTMLCanvasElement) {
        this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
        this.renderer.setClearColor(0, 0);
        this.shape.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
        this.shape.setIndex([0, 1, 2, 0, 2, 3]);
        this.shape.setAttribute('place', this.place);
        this.shape.setAttribute('kind', this.kind);
        this.material = new ShaderMaterial({
            glslVersion: GLSL3,
            // Counting down the screen turns the squares over.
            side: DoubleSide,
            blending: NoBlending,
            alphaToCoverage: true,
            uniforms: { size: { value: new Vector2(1, 1) }, planet: { value: new Vector3() } },
            vertexShader: /* glsl */`
                in vec4 place; // x, y, radius, age from 0 to 1
                in vec3 kind;  // seed, heat, behind
                uniform vec2 size;
                out vec2 at;
                out vec2 spot;
                flat out vec4 puff;
                flat out vec3 about;
                void main(){
                    at = position.xy * 1.35;
                    spot = place.xy + at * place.z;
                    puff = place;
                    about = kind;
                    gl_Position = vec4(spot.x / size.x * 2.0 - 1.0, 1.0 - spot.y / size.y * 2.0, 0.0, 1.0);
                }`,
            fragmentShader: /* glsl */`
                in vec2 at;
                in vec2 spot;
                flat in vec4 puff;
                flat in vec3 about;
                uniform vec3 planet;
                out vec4 color;

                float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
                float noise(vec2 p){
                    vec2 i = floor(p), f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
                }
                // How far the surface stands out towards the viewer.
                float swell(vec2 p){
                    vec2 q = p * 1.15 + about.x * 40.0;
                    float lumps = noise(q) * 0.75 + noise(q * 2.1 + 7.0) * 0.25;
                    // Thins out from the edge as it ages.
                    float worn = smoothstep(0.45, 1.0, puff.w) * (0.45 + 0.75 * noise(q * 1.9 + 21.0));
                    return 1.0 - length(p) - (0.5 - lumps) * 0.42 - worn;
                }

                void main(){
                    if (about.z > 0.5 && distance(spot, planet.xy) < planet.z) discard;
                    float rise = swell(at);
                    float edge = clamp(rise / max(fwidth(rise), 1e-4) + 0.5, 0.0, 1.0);
                    if (edge <= 0.0) discard;
                    float e = 0.12;
                    vec2 slope = vec2(swell(at + vec2(e, 0)) - swell(at - vec2(e, 0)), swell(at + vec2(0, e)) - swell(at - vec2(0, e))) / (2.0 * e);
                    float high = sqrt(clamp(rise, 0.0, 1.0));
                    // Mostly a ball, with the lumps only just showing.
                    vec3 facing = normalize(vec3(mix(at * 1.1, -slope, 0.45), 0.3 + high * 1.3));
                    // Down the screen is positive, and the light is up to the right.
                    float lit = dot(facing, normalize(vec3(0.62, -0.68, 0.4)));
                    vec3 tone = mix(vec3(0.72, 0.68, 0.74), vec3(0.905, 0.875, 0.84), smoothstep(-0.45, -0.1, lit));
                    tone = mix(tone, vec3(1.0, 0.98, 0.94), smoothstep(0.2, 0.55, lit));
                    float hot = about.y * (1.0 - smoothstep(0.0, 0.3, puff.w));
                    tone = mix(tone, mix(vec3(1.0, 0.48, 0.18), vec3(1.0, 0.88, 0.4), smoothstep(-0.1, 0.5, lit)), hot);
                    color = vec4(tone, edge);
                    gl_FragDepth = clamp(0.5 - high * puff.z / 1200.0 - about.x * 0.004, 0.0, 1.0);
                }`
        });
        const mesh = new Mesh(this.shape, this.material);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
    }

    get busy(): boolean {
        return this.live.length > 0;
    }

    fit(width: number, height: number): void {
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        this.renderer.setSize(width, height, false);
        this.material.uniforms['size'].value.set(width, height);
    }

    add(puff: Puff): void {
        if (this.live.length < MOST) this.live.push({ ...puff, age: 0, seed: Math.random() });
    }

    // The view has moved, and the smoke stays where it was.
    shift(x: number, y: number): void {
        for (const puff of this.live) {
            puff.x += x;
            puff.y += y;
        }
    }

    hideBehind(x: number, y: number, r: number): void {
        this.material.uniforms['planet'].value.set(x, y, r);
    }

    render(seconds: number): void {
        const slow = Math.exp(-1.9 * seconds);
        this.live = this.live.filter(puff => (puff.age += seconds) < puff.life);
        this.live.forEach((puff, i) => {
            puff.x += puff.vx * seconds;
            puff.y += puff.vy * seconds;
            puff.vx *= slow;
            puff.vy *= slow;
            const age = puff.age / puff.life;
            this.place.setXYZW(i, puff.x, puff.y, puff.size * (0.28 + 0.72 * (1 - Math.pow(1 - age, 3))), age);
            this.kind.setXYZ(i, puff.seed, puff.heat ?? 0, puff.behind ? 1 : 0);
        });
        this.place.needsUpdate = true;
        this.kind.needsUpdate = true;
        this.shape.instanceCount = this.live.length;
        this.renderer.render(this.scene, this.camera);
    }

    dispose(): void {
        this.shape.dispose();
        this.material.dispose();
        this.renderer.dispose();
    }
}
