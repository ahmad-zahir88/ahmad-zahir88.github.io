import {
    AdditiveBlending, BackSide, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Group, InstancedMesh,
    MathUtils, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, RingGeometry, Scene, ShaderMaterial,
    SphereGeometry, TubeGeometry, Vector3, WebGLRenderer
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DISTANCE, LENS, TILT, VIEW } from './planet-frame';
import { Frame, PlanetLook } from './planet-look';

// From space the sun is up and to the right, as it is over the hills. Landing
// is at dusk, with day only along the horizon the rocket stands on, so that
// what is written on the ground glows.
const DAY = new Vector3(0.62, 0.55, 0.56);
const DUSK = new Vector3(0.9, 0.3, -0.22);

const RING = { inner: 1.3, outer: 1.54 };

const NOISE = /* glsl */`
    vec3 hash(vec3 p){
        p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
        return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
    }

    float noise(vec3 p){
        vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
        return mix(
            mix(mix(dot(hash(i), f), dot(hash(i + vec3(1, 0, 0)), f - vec3(1, 0, 0)), u.x),
                mix(dot(hash(i + vec3(0, 1, 0)), f - vec3(0, 1, 0)), dot(hash(i + vec3(1, 1, 0)), f - vec3(1, 1, 0)), u.x), u.y),
            mix(mix(dot(hash(i + vec3(0, 0, 1)), f - vec3(0, 0, 1)), dot(hash(i + vec3(1, 0, 1)), f - vec3(1, 0, 1)), u.x),
                mix(dot(hash(i + vec3(0, 1, 1)), f - vec3(0, 1, 1)), dot(hash(i + vec3(1, 1, 1)), f - vec3(1, 1, 1)), u.x), u.y), u.z);
    }

    float fbm(vec3 p){
        float sum = 0.0, reach = 0.5;
        for (int i = 0; i < 5; i++) { sum += reach * noise(p); p = p * 2.03 + 11.7; reach *= 0.5; }
        return sum;
    }

    // A crisp step at any zoom.
    float over(float edge, float value){
        float soft = fwidth(value) * 0.8 + 1e-5;
        return smoothstep(edge - soft, edge + soft, value);
    }
`;

// Flat steps of colour with crisp edges, so the planets belong with the
// drawn hills and rocket rather than with photographs of Earth.
const SURFACE = {
    networked: /* glsl */`
        vec3 surface(vec3 p){
            float height = fbm(p * 1.55 + 4.2) + 0.35 * fbm(p * 5.0) + uZoom * 0.09 * fbm(p * 15.0);
            vec3 color = mix(uColors[0], uColors[1], over(-0.145, height));
            color = mix(color, uColors[2], over(0.038, height));
            return mix(color, uColors[3], over(0.178, height));
        }
    `,
    // Contour upon contour, like a stack.
    terraced: /* glsl */`
        vec3 surface(vec3 p){
            float height = fbm(p * 1.3 + 2.7) + 0.2 * fbm(p * 4.2) + uZoom * 0.045 * fbm(p * 16.0);
            vec3 color = uColors[0];
            for (int i = 1; i < BANDS; i++) {
                float edge = -0.2 + 0.095 * float(i);
                float above = over(edge, height);
                // The step casts a little shade on the layer below it.
                color *= 1.0 - 0.38 * (1.0 - above) * smoothstep(edge - 0.034, edge, height);
                color = mix(color, uColors[i], above);
            }
            return color;
        }
    `,
    banded: /* glsl */`
        vec3 surface(vec3 p){
            float drift = uZoom * 0.012 * fbm(p * 14.0) + 0.055 * fbm(vec3(p.x, p.y * 3.0, p.z) * 1.7) + 0.02 * fbm(p * 7.0);
            float lat = p.y + drift;
            vec3 color = uColors[0];
            for (int i = 1; i < BANDS; i++) {
                float edge = 0.86 - 1.72 * (float(i) - 0.35 + 0.22 * sin(float(i) * 2.4)) / float(BANDS - 1);
                color = mix(color, uColors[i], over(0.0, edge - lat));
            }
            // Thin streaks within each stratum.
            color *= 1.0 + 0.09 * smoothstep(0.0, 0.25, fbm(vec3(p.x * 1.2, p.y * 16.0, p.z * 1.2)));
            // One great storm, wider than it is tall, with rings like a lens.
            vec3 eye = normalize(vec3(0.35, -0.34, 0.87));
            vec3 east = normalize(cross(vec3(0, 1, 0), eye));
            float storm = length(vec2(dot(p - eye, east) / 1.9, (p.y - eye.y) * 1.1)) + 0.02 * noise(p * 9.0);
            storm += 4.0 * max(0.0, 0.6 - dot(p, eye)); // only on this side
            color = mix(color, uColors[1], 1.0 - over(0.174, storm));
            color = mix(color, uColors[3], 1.0 - over(0.129, storm));
            return mix(color, uColors[4], 1.0 - over(0.069, storm));
        }
    `
};

const RING_STYLE = {
    // A solid inner line, then armour plates with gaps between them.
    plates: /* glsl */`
        vec4 ring(float across, float around){
            float inner = step(across, 0.18);
            float plates = step(0.3, across) * step(0.07, fract(around * 18.0));
            return vec4(uColor * mix(1.0, 0.72, inner), max(inner * 0.75, plates * 0.86));
        }
    `,
    // A strip of film: frames down the middle, sprocket holes at both edges.
    film: /* glsl */`
        vec4 ring(float across, float around){
            float edge = abs(across - 0.5) * 2.0;
            float hole = step(0.7, edge) * step(edge, 0.9) * step(0.32, fract(around * 132.0)) * step(fract(around * 132.0), 0.78);
            float frame = step(edge, 0.52) * step(0.05, fract(around * 33.0)) * step(fract(around * 33.0), 0.95);
            vec3 color = mix(uColor * 0.09, uColor * mix(0.62, 1.0, fract(floor(around * 33.0) * 0.618)), frame);
            return vec4(color, 0.96 * (1.0 - hole));
        }
    `
};

export class PlanetScene {
    private readonly renderer: WebGLRenderer;
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(LENS, 1, 1, 30);
    private readonly axis = new Group();
    private readonly globe = new Group();
    private readonly zoom = { value: 0 };
    private readonly sun = DAY.clone().normalize();
    private readonly wires: MeshBasicMaterial[] = [];
    private readonly ring?: Mesh;
    private readonly moons: Mesh[] = [];
    private readonly roll: number;
    private size = { width: 1, height: 1 };
    private readonly packets: { mesh: InstancedMesh; paths: CatmullRomCurve3[] } | null = null;
    private readonly turnRate: number;
    private time = 0;
    private push = 0;
    private calm = 1;
    private anchor: number | null = null;

    constructor(canvas: HTMLCanvasElement, look: PlanetLook) {
        this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
        this.camera.position.z = DISTANCE;
        this.turnRate = 2 * Math.PI / look.seconds;

        this.roll = -MathUtils.degToRad(look.roll);
        // Roll in the plane of the screen, then tip the pole forward; the globe spins inside that.
        this.axis.rotation.set(MathUtils.degToRad(TILT), 0, this.roll, 'ZXY');
        this.axis.add(this.globe);
        this.scene.add(this.axis);

        const north = new Vector3(0, 1, 0).applyEuler(this.axis.rotation);
        const colors = look.colors.map(color => new Color(color));

        this.globe.add(new Mesh(new SphereGeometry(1, 96, 64), new ShaderMaterial({
            defines: { BANDS: colors.length },
            uniforms: {
                uColors: { value: colors },
                uAir: { value: new Color(look.air) },
                uSun: { value: this.sun },
                uNorth: { value: north },
                uZoom: this.zoom
            },
            vertexShader: /* glsl */`
                varying vec3 vSpot, vWorld;
                void main(){
                    vSpot = position;
                    vWorld = normalize(mat3(modelMatrix) * position);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: /* glsl */`
                uniform vec3 uColors[BANDS], uAir, uSun, uNorth;
                uniform float uZoom;
                varying vec3 vSpot, vWorld;
                ${NOISE}
                ${SURFACE[look.surface]}
                void main(){
                    vec3 normal = normalize(vWorld);
                    float facing = dot(normal, uSun);
                    vec3 color = surface(normalize(vSpot));

                    // Shadow the ring throws across the globe.
                    float reach = -dot(normal, uNorth) / dot(uSun, uNorth);
                    float cross = length(normal + uSun * reach);
                    float shaded = (1.0 - uZoom) * step(0.0, reach) * step(${RING.inner.toFixed(2)}, cross) * step(cross, ${RING.outer.toFixed(2)});

                    float day = smoothstep(-0.28, 0.75, facing) * (1.0 - 0.55 * shaded);
                    vec3 night = color * mix(vec3(0.05, 0.05, 0.13), vec3(0.23, 0.23, 0.33), uZoom);
                    color = mix(night, color * 1.12, day);

                    float rim = pow(1.0 - max(normal.z, 0.0), 2.6);
                    color += uAir * rim * smoothstep(-0.25, 0.6, facing) * 0.9;
                    color += 0.012 * noise(vSpot * 90.0);
                    // Landed, pale ground under the writing is held back to what it can be read on.
                    float written = uZoom * (1.0 - smoothstep(0.5, 0.88, length(normal.xy)));
                    color *= mix(1.0, min(1.0, 0.15 / max(dot(color, vec3(0.2126, 0.7152, 0.0722)), 0.001)), written);
                    gl_FragColor = vec4(color, 1.0);
                    #include <colorspace_fragment>
                }
            `
        })));

        this.scene.add(new Mesh(new SphereGeometry(1.13, 64, 48), new ShaderMaterial({
            side: BackSide,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            uniforms: { uAir: { value: new Color(look.air) }, uSun: { value: this.sun } },
            vertexShader: /* glsl */`
                varying vec3 vWorld;
                void main(){
                    vWorld = normalize(position);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: /* glsl */`
                uniform vec3 uAir, uSun;
                varying vec3 vWorld;
                void main(){
                    float depth = pow(clamp(-vWorld.z / 0.47, 0.0, 1.0), 2.4);
                    float lit = smoothstep(-0.5, 0.8, dot(vWorld, uSun) + 0.2);
                    gl_FragColor = vec4(uAir, depth * lit * 0.75);
                    #include <colorspace_fragment>
                }
            `
        })));

        if (look.ring) this.axis.add(this.ring = this.buildRing(look.ring));
        for (const color of look.moons ?? []) this.moons.push(this.buildMoon(color));
        this.moons.forEach(moon => this.axis.add(moon));
        if (look.surface === 'networked') this.packets = this.wire();
    }

    // Fits the drawing buffer to the canvas. `sharp` caps the pixel ratio.
    fit(width: number, height: number, sharp = 2): void {
        this.size = { width, height };
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, sharp));
        this.renderer.setSize(width, height, false);
    }

    // Puts the planet anywhere on the canvas at any size, by cutting the canvas
    // out of the larger picture the planet would fill. `zoom` runs 0 to 1, from
    // turning in space to upright ground, with the daylight kept on `side`.
    show({ x, y, r }: Frame, zoom: number, side: 1 | -1 = 1): void {
        const whole = 2 * VIEW * r;
        this.camera.setViewOffset(whole, whole, whole / 2 - x, whole / 2 - y, this.size.width, this.size.height);
        this.zoom.value = zoom;
        if (this.ring) this.ring.visible = zoom < 1;
        this.sun.copy(DUSK).setX(DUSK.x * side).lerp(DAY, 1 - zoom).normalize();
        this.axis.rotation.x = MathUtils.degToRad(TILT) * (1 - zoom);
        this.axis.rotation.z = this.roll * (1 - zoom);
        this.wires.forEach(wire => { wire.opacity = wire.userData['opacity'] * (1 - 0.6 * zoom); });
        // Nobody can stand on a planet that is still spinning.
        this.calm = 1 - zoom;
        if (zoom === 0) this.anchor = null;
    }

    // Turns the ground by hand, in degrees from where it came to rest.
    turn(angle: number): void {
        this.anchor ??= this.globe.rotation.y;
        this.globe.rotation.y = this.anchor + MathUtils.degToRad(angle);
    }

    // A shove from the pointer or the scroll, in radians per second; it dies away.
    nudge(speed: number): void {
        this.push = MathUtils.clamp(this.push + speed, -9, 9);
    }

    render(seconds: number): void {
        this.time += seconds;
        this.globe.rotation.y += (this.turnRate + this.push) * this.calm * seconds;
        this.push *= Math.exp(-2.6 * seconds);
        this.moons.forEach((moon, i) => {
            const at = this.time * (0.42 - i * 0.045) + i * 2.4;
            const far = 1.24 + i * 0.085;
            moon.position.set(Math.cos(at) * far, 0, Math.sin(at) * far);
            moon.scale.setScalar((0.045 + 0.014 * ((i * 2) % 3)) * this.calm || 1e-4);
        });
        this.sendPackets();
        this.renderer.render(this.scene, this.camera);
    }

    dispose(): void {
        this.scene.traverse(thing => {
            if (!(thing instanceof Mesh)) return;
            thing.geometry.dispose();
            thing.material.dispose();
        });
        this.renderer.dispose();
    }

    private buildMoon(color: string): Mesh {
        return new Mesh(new SphereGeometry(1, 24, 16), new ShaderMaterial({
            uniforms: { uColor: { value: new Color(color) }, uSun: { value: this.sun } },
            vertexShader: /* glsl */`
                varying vec3 vWorld;
                void main(){
                    vWorld = normalize(mat3(modelMatrix) * position);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: /* glsl */`
                uniform vec3 uColor, uSun;
                varying vec3 vWorld;
                void main(){
                    gl_FragColor = vec4(uColor * mix(0.12, 1.0, smoothstep(-0.2, 0.6, dot(normalize(vWorld), uSun))), 1.0);
                    #include <colorspace_fragment>
                }
            `
        }));
    }

    private buildRing({ style, color }: NonNullable<PlanetLook['ring']>): Mesh {
        const ring = new Mesh(new RingGeometry(RING.inner, RING.outer, 160, 1), new ShaderMaterial({
            side: DoubleSide,
            transparent: true,
            uniforms: { uColor: { value: new Color(color) }, uSun: { value: this.sun }, uZoom: this.zoom },
            vertexShader: /* glsl */`
                varying vec2 vFlat;
                varying vec3 vWorld;
                void main(){
                    vFlat = position.xy;
                    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: /* glsl */`
                uniform vec3 uColor, uSun;
                uniform float uZoom;
                varying vec2 vFlat;
                varying vec3 vWorld;
                ${RING_STYLE[style]}
                void main(){
                    float across = (length(vFlat) - ${RING.inner.toFixed(2)}) / ${(RING.outer - RING.inner).toFixed(2)};
                    vec4 face = ring(across, atan(vFlat.y, vFlat.x) / 6.28318 + 0.5);
                    // Passing through the planet's own shadow.
                    float along = dot(vWorld, uSun);
                    float eclipsed = step(along, 0.0) * step(length(vWorld - uSun * along), 1.0);
                    gl_FragColor = vec4(face.rgb * mix(1.0, 0.16, eclipsed), face.a * (1.0 - uZoom));
                    #include <colorspace_fragment>
                }
            `
        }));
        ring.rotation.x = Math.PI / 2;
        return ring;
    }

    // A mesh of nodes over the surface, with packets running along the links.
    private wire(): { mesh: InstancedMesh; paths: CatmullRomCurve3[] } {
        const nodes = Array.from({ length: 34 }, (_, i) =>
            new Vector3().setFromSphericalCoords(1.012, Math.acos(1 - 2 * (i + 0.5) / 34), i * 2.39996));
        const paths = nodes.flatMap((a, i) => nodes.slice(i + 1).filter(b => a.angleTo(b) < 0.72).map(b =>
            new CatmullRomCurve3(Array.from({ length: 6 }, (_, step) =>
                a.clone().lerp(b, step / 5).setLength(1.012 + 0.035 * Math.sin(Math.PI * step / 5))))));

        const wire = (color: string, opacity: number) => {
            const material = new MeshBasicMaterial({ color, transparent: true, opacity });
            material.userData['opacity'] = opacity;
            this.wires.push(material);
            return material;
        };
        const tubes: BufferGeometry[] = paths.map(path => new TubeGeometry(path, 12, 0.0045, 5));
        this.globe.add(new Mesh(mergeGeometries(tubes), wire('#9ff3e4', 0.55)));
        tubes.forEach(tube => tube.dispose());

        const lamps = new InstancedMesh(new SphereGeometry(0.019, 10, 8), wire('#d9fff6', 1), nodes.length);
        nodes.forEach((node, i) => lamps.setMatrixAt(i, new Matrix4().setPosition(node)));

        const mesh = new InstancedMesh(new SphereGeometry(0.014, 8, 6), wire('#ffe066', 1), 14);
        mesh.frustumCulled = false;
        this.globe.add(lamps, mesh);
        return { mesh, paths };
    }

    private sendPackets(): void {
        if (!this.packets) return;
        const { mesh, paths } = this.packets;
        const at = new Matrix4();
        for (let i = 0; i < mesh.count; i++) {
            const trip = this.time * 0.45 + i * 0.37;
            const path = paths[(Math.floor(trip) * 7 + i * 11) % paths.length];
            mesh.setMatrixAt(i, at.setPosition(path.getPoint(trip % 1)));
        }
        mesh.instanceMatrix.needsUpdate = true;
    }
}
