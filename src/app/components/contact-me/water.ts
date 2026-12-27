// The surface of the pool, seen from a little above: solid colour, the net of
// light that swimming pools have, and rings that spread from whatever touches it.

const RINGS = 18;

const VERTEX = `#version 300 es
    in vec2 corner;
    void main(){ gl_Position = vec4(corner, 0.0, 1.0); }
`;

const FRAGMENT = `#version 300 es
    precision highp float;
    uniform vec2 uSize;
    uniform float uSharp, uTime;
    uniform vec4 uRings[${RINGS}]; // x, y, age, force
    out vec4 color;

    vec2 hash(vec2 p){
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
    }

    // Distance to the nearest border between drifting cells: a net of lines.
    float net(vec2 p){
        vec2 cell = floor(p), spot = fract(p);
        float first = 8.0, second = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 near = vec2(x, y);
            vec2 at = near + 0.5 + 0.36 * sin(uTime * 0.55 + 6.2831 * hash(cell + near)) - spot;
            float far = length(at);
            if (far < first) { second = first; first = far; } else if (far < second) second = far;
        }
        return second - first;
    }

    void main(){
        vec2 at = vec2(gl_FragCoord.x, uSize.y * uSharp - gl_FragCoord.y) / uSharp;
        float down = at.y / uSize.y;

        float lift = 0.0;
        for (int i = 0; i < ${RINGS}; i++) {
            vec4 ring = uRings[i];
            if (ring.w <= 0.0) continue;
            // Circles lie flat on the water, so they look squashed from here.
            float away = length((at - ring.xy) * vec2(1.0, 2.5)) - 26.0 - ring.z * 105.0;
            lift += ring.w * exp(-ring.z * 1.7) * cos(away * 0.21) * exp(-away * away / 620.0);
        }
        vec2 slope = vec2(dFdx(lift), dFdy(lift)) * uSharp;

        // Cells shrink towards the far edge.
        float scale = 0.62 + 0.75 * down;
        float unit = 118.0;
        vec2 plane = vec2((at.x - uSize.x * 0.5) / (scale * unit), log(scale) * uSize.y / (0.44 * unit * 0.75));
        plane += slope * 1.6 + vec2(uTime * 0.03, uTime * 0.02);
        // Water bends the net; nothing in it runs straight.
        plane += 0.17 * sin(plane.yx * 2.4 + vec2(uTime * 0.5, -uTime * 0.42)) + 0.07 * sin(plane.yx * 5.3 - uTime * 0.6);
        float line = net(plane);

        vec3 water = mix(vec3(0.224, 0.604, 0.675), vec3(0.180, 0.549, 0.620), down);
        water = mix(water, vec3(0.451, 0.800, 0.839), (1.0 - smoothstep(0.0, 0.13, line)) * (0.24 + 0.22 * down));
        // Shade under the coping, light on each crest.
        water *= 1.0 - 0.3 * exp(-at.y / 13.0);
        water += vec3(0.42, 0.40, 0.38) * smoothstep(0.12, 0.85, lift);
        water -= vec3(0.07) * smoothstep(0.1, 0.8, -lift);
        color = vec4(water, 1.0);
    }
`;

export class Water {
    private readonly gl: WebGL2RenderingContext;
    private readonly rings = new Float32Array(RINGS * 4);
    private readonly places: Record<string, WebGLUniformLocation | null> = {};
    private next = 0;
    private size = { width: 1, height: 1, sharp: 1 };

    // Throws where WebGL 2 is missing; the plain colour behind stays then.
    constructor(private readonly canvas: HTMLCanvasElement) {
        const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
        if (!gl) throw new Error('No WebGL 2');
        this.gl = gl;

        const program = gl.createProgram()!;
        for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
            const shader = gl.createShader(kind)!;
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Water');
        gl.useProgram(program);
        for (const name of ['uSize', 'uSharp', 'uTime', 'uRings']) this.places[name] = gl.getUniformLocation(program, name);

        // Lost water does not come back; the plain colour behind takes over.
        canvas.addEventListener('webglcontextlost', () => { canvas.style.visibility = 'hidden'; });

        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const corner = gl.getAttribLocation(program, 'corner');
        gl.enableVertexAttribArray(corner);
        gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    }

    fit(): void {
        const { clientWidth: width, clientHeight: height } = this.canvas;
        const sharp = Math.min(window.devicePixelRatio || 1, 1.5);
        this.size = { width, height, sharp };
        this.canvas.width = Math.round(width * sharp);
        this.canvas.height = Math.round(height * sharp);
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        this.rings.fill(0);
    }

    // Starts a ring; places are measured from the top left of the pool section.
    ring(x: number, y: number, force: number): void {
        this.rings.set([x, y - this.canvas.offsetTop, 0, force], this.next * 4);
        this.next = (this.next + 1) % RINGS;
    }

    step(seconds: number): void {
        for (let i = 2; i < this.rings.length; i += 4) {
            this.rings[i] += seconds;
            if (this.rings[i] > 3) this.rings[i + 1] = 0;
        }
    }

    draw(time: number): void {
        const { gl, places } = this;
        gl.uniform2f(places['uSize'], this.size.width, this.size.height);
        gl.uniform1f(places['uSharp'], this.size.sharp);
        gl.uniform1f(places['uTime'], time);
        gl.uniform4fv(places['uRings'], this.rings);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
}
