import {
    BoxGeometry, BufferGeometry, CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, DataTexture, DirectionalLight, DoubleSide,
    Group, HemisphereLight, IcosahedronGeometry, LatheGeometry, MathUtils, Material, Mesh, MeshBasicMaterial, MeshToonMaterial,
    NearestFilter, Object3D, PerspectiveCamera, RedFormat, Scene, SphereGeometry, TorusGeometry, Vector2, WebGLRenderer
} from 'three';

const SKIN = '#d79c74';
const HAIR = '#221d24';
const SUIT = '#f7f1e4';
const PEACH = '#f2b07c';
const RED = '#e2483d';

// Where each lock of hair sits round the face, and how big it is: a mop that
// goes its own way, more so on one side.
const LOCKS = [
    [-0.98, -0.05, 0.05, 0.26], [-1.02, 0.25, 0.08, 0.3], [-0.95, 0.56, 0.12, 0.33], [-0.72, 0.84, 0.2, 0.36], [-0.4, 1.02, 0.24, 0.37],
    [-0.04, 1.12, 0.22, 0.38], [0.34, 1.12, 0.26, 0.4], [0.7, 0.98, 0.24, 0.42], [0.98, 0.7, 0.16, 0.38], [1.08, 0.38, 0.1, 0.34],
    [1.06, 0.06, 0.06, 0.3], [0.98, -0.2, 0.02, 0.24], [0.62, 0.8, 0.46, 0.27], [0.3, 0.9, 0.52, 0.24], [-0.56, 0.78, 0.44, 0.24],
    [0, 0.8, -0.35, 0.72], [-0.5, 0.45, -0.45, 0.62], [0.5, 0.45, -0.45, 0.62], [0.52, 1.36, 0.12, 0.2], [-0.22, 1.36, 0.1, 0.17]
];

// A cartoon of the owner of the page, out for a walk beside a satellite dish.
export class AstronautScene {
    private readonly renderer: WebGLRenderer;
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(26, 1, 1, 40);
    private readonly shades: DataTexture;

    private readonly man = new Group();
    private readonly head = new Group();
    private readonly eyes: Group[] = [];
    private readonly balls: Group[] = [];
    private readonly brows: Mesh[] = [];
    private readonly mouth = new Group();
    private readonly beard = new Group();
    private readonly waver = new Group();
    private readonly fore = new Group();
    private readonly other = new Group();
    private readonly legs: Group[] = [];
    private readonly dish = new Group();
    private readonly signals: Mesh<TorusGeometry, MeshBasicMaterial>[] = [];

    private time = 0;
    private talk = 0;      // seconds left to speak
    private pop = 0;       // how far the eyes are out of his head, 0 to 1
    private gaze = new Vector2();
    private target = new Vector2();

    // Throws where WebGL is missing; the still picture stays then.
    constructor(canvas: HTMLCanvasElement) {
        this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
        // Three flat steps of light, as everywhere else on the page.
        this.shades = new DataTexture(new Uint8Array([150, 205, 255]), 3, 1, RedFormat);
        this.shades.minFilter = this.shades.magFilter = NearestFilter;
        this.shades.needsUpdate = true;

        const sun = new DirectionalLight('#fff4dd', 2.5);
        sun.position.set(4, 5, 6);
        this.scene.add(sun, new HemisphereLight('#cfe0ff', '#6b5a86', 1.15));
        this.camera.position.set(0, 0, 15.4);

        this.face();
        this.suit();
        this.station();
        this.scene.add(this.man, this.dish);
    }

    fit(width: number, height: number): void {
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
    }

    // Looks this way: -1 to 1 across and up.
    look(x: number, y: number): void {
        this.target.set(MathUtils.clamp(x, -1, 1), MathUtils.clamp(y, -1, 1));
    }

    say(loud = false): void {
        this.talk = 0.95;
        if (loud) this.pop = 1;
    }

    render(seconds: number): void {
        const time = this.time += seconds;
        const ease = 1 - Math.exp(-7 * seconds);
        this.gaze.lerp(this.target, ease);
        this.talk = Math.max(0, this.talk - seconds);
        this.pop = Math.max(0, this.pop - seconds * 0.8);

        this.man.position.set(0.3 + Math.sin(time * 0.5) * 0.06, Math.sin(time * 0.9) * 0.12 - 0.05, 0);
        this.man.rotation.z = -0.07 + Math.sin(time * 0.6) * 0.045;
        this.head.rotation.set(-this.gaze.y * 0.2, this.gaze.x * 0.38, Math.sin(time * 0.7) * 0.04 + (this.talk > 0 ? Math.sin(time * 13) * 0.05 : 0));

        // Springs out, wobbling, and goes back in.
        const out = this.pop > 0 ? Math.sin(Math.min(1, (1 - this.pop) * 7) * Math.PI / 2) * Math.min(1, this.pop * 3) : 0;
        const wobble = out * Math.sin(time * 30) * 0.07;
        // Two blinks now and then, a little out of step.
        const beat = time % 4.3;
        this.eyes.forEach((eye, i) => {
            const shut = out > 0.05 ? 0 : Math.max(bump(beat, 3.5 + i * 0.04, 0.09), bump(beat, 3.82 + i * 0.06, 0.09));
            const wide = 1 + out * 0.62 + (this.talk > 0 ? 0.1 : 0);
            eye.scale.set(wide - wobble, (wide + wobble) * (1 - shut * 0.94), wide);
            eye.position.z = 0.7 + out * 0.5;
            // Not quite in agreement about where to look.
            const cross = out * (i ? -0.5 : 0.5);
            this.balls[i].rotation.set(-this.gaze.y * 0.5, this.gaze.x * 0.55 + cross, 0);
            this.brows[i].position.y = 0.6 + out * 0.42 + (this.talk > 0 ? Math.abs(Math.sin(time * 9 + i * 1.4)) * 0.12 : 0);
        });

        const open = this.talk > 0 ? 0.25 + Math.abs(Math.sin(time * 14) * 0.65 + Math.sin(time * 23) * 0.35) : out ? 1.15 : 0.36;
        this.mouth.scale.y += (open - this.mouth.scale.y) * Math.min(1, seconds * 26 || 1);
        this.mouth.scale.x = 1.12 - this.mouth.scale.y * 0.24;
        this.beard.position.y = -this.mouth.scale.y * 0.17;

        const busy = this.talk > 0 || out > 0;
        this.waver.rotation.z = 0.22 + Math.sin(time * 1.3) * 0.05;
        this.fore.rotation.z = 0.02 + Math.sin(time * (busy ? 11 : 2.2)) * (busy ? 0.42 : 0.18);
        this.other.rotation.z = -0.32 + Math.sin(time * 0.8) * 0.12;
        this.legs.forEach((leg, i) => { leg.rotation.set(Math.sin(time * 0.8 + i * 2.2) * 0.22, 0, (i ? 1 : -1) * 0.14 + Math.sin(time * 0.7 + i) * 0.05); });

        this.dish.rotation.z = 0.08 + Math.sin(time * 0.4) * 0.03;
        this.signals.forEach((ring, i) => {
            const age = (time * 0.7 + i / 3) % 1;
            ring.scale.setScalar(0.35 + age * 0.95);
            ring.material.opacity = (busy ? 1 : 0.4) * Math.sin(age * Math.PI);
        });
        this.renderer.render(this.scene, this.camera);
    }

    dispose(): void {
        this.scene.traverse(thing => {
            if (!(thing instanceof Mesh)) return;
            (thing.geometry as BufferGeometry).dispose();
            (thing.material as Material).dispose();
        });
        this.shades.dispose();
        this.renderer.dispose();
    }

    // ---- What he is made of ----

    private toon(color: string): MeshToonMaterial {
        return new MeshToonMaterial({ color: new Color(color), gradientMap: this.shades });
    }

    private add(to: Object3D, shape: BufferGeometry, material: Material | string, x = 0, y = 0, z = 0): Mesh {
        const mesh = new Mesh(shape, typeof material === 'string' ? this.toon(material) : material);
        mesh.position.set(x, y, z);
        to.add(mesh);
        return mesh;
    }

    private face(): void {
        const { head } = this;
        head.position.set(0, 1.08, 0.1);
        this.man.add(head);

        this.add(head, new SphereGeometry(1, 48, 36), SKIN).scale.set(0.93, 1.08, 0.82);
        for (const side of [-1, 1]) this.add(head, new SphereGeometry(0.2, 20, 16), SKIN, side * 0.93, -0.06, 0.02).scale.set(0.6, 1, 0.7);
        for (const [x, y, z, r] of LOCKS) this.add(head, new IcosahedronGeometry(r, 3), HAIR, x, y, z);

        for (const side of [-1, 1]) {
            const eye = new Group();
            eye.position.set(side * 0.35, 0.17, 0.7);
            this.add(eye, new SphereGeometry(0.28, 32, 24), '#fffdf6');
            // The whole ball turns, and takes these along on its surface.
            const ball = new Group();
            this.add(ball, new SphereGeometry(0.15, 24, 18), '#3a2219', 0, 0, 0.17).scale.z = 0.86;
            this.add(ball, new SphereGeometry(0.085, 20, 14), new MeshBasicMaterial({ color: '#0d0808' }), 0, 0, 0.235);
            this.add(ball, new SphereGeometry(0.04, 12, 10), new MeshBasicMaterial({ color: '#ffffff' }), 0.06, 0.07, 0.29);
            eye.add(ball);
            head.add(eye);
            this.eyes.push(eye);
            this.balls.push(ball);

            const brow = this.add(head, new CapsuleGeometry(0.065, 0.34, 6, 14), HAIR, side * 0.37, 0.6, 0.72);
            brow.rotation.z = Math.PI / 2 + side * 0.1;
            this.brows.push(brow);

            // Half a moustache, thin and turned down at the end.
            const hair = this.add(head, new CapsuleGeometry(0.05, 0.24, 6, 12), HAIR, side * 0.17, -0.4, 0.8);
            hair.rotation.z = Math.PI / 2 - side * 0.28;
            hair.scale.z = 0.6;
        }
        this.add(head, new SphereGeometry(0.17, 24, 18), '#c98a63', 0, -0.13, 0.87).scale.set(1.15, 0.85, 0.9);

        this.mouth.position.set(0, -0.62, 0.72);
        this.add(this.mouth, new SphereGeometry(0.28, 32, 20), new MeshBasicMaterial({ color: '#4b1220' })).scale.set(1, 0.9, 0.4);
        this.add(this.mouth, new SphereGeometry(0.16, 20, 14), new MeshBasicMaterial({ color: '#e8707a' }), 0, -0.13, 0.05).scale.set(1.05, 0.62, 0.5);
        this.add(this.mouth, new BoxGeometry(0.3, 0.075, 0.05), new MeshBasicMaterial({ color: '#fffdf6' }), 0, 0.15, 0.09);
        head.add(this.mouth);

        this.add(this.beard, new SphereGeometry(0.16, 20, 14), HAIR, 0, -0.86, 0.6).scale.set(1.05, 0.7, 0.7);
        this.add(this.beard, new SphereGeometry(0.045, 10, 8), HAIR, 0, -0.7, 0.72);
        head.add(this.beard);
    }

    private suit(): void {
        const { man } = this;
        // The helmet: a white shell behind, its rim, and hardly any glass.
        const helmet = new Group();
        helmet.position.set(0, 1.18, 0);
        this.add(helmet, new SphereGeometry(1.62, 48, 32, 0, Math.PI), new MeshToonMaterial({ color: '#4a5684', gradientMap: this.shades, side: DoubleSide }), 0, 0, -0.1).rotation.y = Math.PI;
        this.add(helmet, new TorusGeometry(1.6, 0.13, 18, 72), SUIT, 0, 0, -0.08);
        const glass = new MeshBasicMaterial({ color: '#dff1ff', transparent: true, opacity: 0.1, depthWrite: false });
        this.add(helmet, new CircleGeometry(1.36, 64), glass, 0, 0, 1.45);
        const glint = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false });
        this.add(helmet, new TorusGeometry(1.14, 0.045, 10, 40, 0.62), glint, 0, 0, 1.5).rotation.z = 0.42;
        this.add(helmet, new TorusGeometry(1.14, 0.045, 10, 12, 0.1), glint.clone(), 0, 0, 1.5).rotation.z = 0.22;
        man.add(helmet);

        this.add(man, new BoxGeometry(1.75, 1.6, 0.6), '#8f9bb8', 0, -1.05, -0.62);
        this.add(man, new CylinderGeometry(0.72, 0.82, 0.24, 36), PEACH, 0, -0.42, 0);
        this.add(man, new CapsuleGeometry(0.78, 0.62, 12, 32), SUIT, 0, -1.2, 0).scale.z = 0.86;
        this.add(man, new BoxGeometry(0.78, 0.5, 0.16), '#c8d2e4', 0, -1.12, 0.68);
        [RED, '#ffd24a', '#3a81e8'].forEach((color, i) => this.add(man, new SphereGeometry(0.075, 16, 12), color, -0.22 + i * 0.22, -1.04, 0.77));
        this.add(man, new BoxGeometry(0.5, 0.07, 0.04), '#4a5684', 0, -1.24, 0.77);
        this.add(man, new TorusGeometry(0.77, 0.07, 12, 40), PEACH, 0, -1.72, 0).rotation.x = Math.PI / 2;

        const limb = (to: Object3D, long: number, thick: number) => this.add(to, new CapsuleGeometry(thick, long, 8, 20), SUIT, 0, long / 2, 0);
        // The arm that waves points up, and bends at the elbow.
        this.waver.position.set(0.72, -0.78, 0.1);
        const upper = new Group();
        upper.rotation.z = -1.55;
        limb(upper, 0.62, 0.25);
        this.fore.position.y = 0.72;
        const bent = new Group();
        bent.rotation.z = 1.05;
        limb(bent, 0.6, 0.23);
        this.hand(bent, 0.92);
        this.fore.add(bent);
        upper.add(this.fore);
        this.waver.add(upper);

        this.other.position.set(-0.7, -0.8, 0.1);
        const low = new Group();
        low.rotation.z = 2.75;
        limb(low, 1.05, 0.25);
        this.hand(low, 1.38);
        this.other.add(low);
        man.add(this.waver, this.other);

        for (const side of [-1, 1]) {
            const leg = new Group();
            leg.position.set(side * 0.38, -1.85, 0);
            this.add(leg, new CapsuleGeometry(0.31, 0.62, 8, 20), SUIT, 0, -0.4, 0);
            this.add(leg, new SphereGeometry(0.36, 24, 18), RED, 0, -0.98, 0.1).scale.set(0.95, 0.7, 1.25);
            man.add(leg);
            this.legs.push(leg);
        }
    }

    private hand(to: Object3D, y: number): void {
        this.add(to, new TorusGeometry(0.21, 0.07, 10, 24), PEACH, 0, y - 0.16, 0).rotation.x = Math.PI / 2;
        this.add(to, new SphereGeometry(0.27, 24, 18), RED, 0, y + 0.08, 0).scale.z = 0.7;
        this.add(to, new CapsuleGeometry(0.085, 0.14, 6, 12), RED, 0.24, y + 0.06, 0.03).rotation.z = -0.9;
    }

    // A dish on a rock of its own, passing the greetings on.
    private station(): void {
        const { dish } = this;
        dish.position.set(-2.1, -2.25, -0.2);
        const rock = this.add(dish, new IcosahedronGeometry(0.85, 1), new MeshToonMaterial({ color: '#7d6a94', gradientMap: this.shades }), 0, -0.3, 0);
        rock.scale.set(1.15, 0.6, 0.9);
        this.add(dish, new SphereGeometry(0.16, 16, 12), '#5e4e75', 0.36, 0.02, 0.5).scale.z = 0.4;
        this.add(dish, new CylinderGeometry(0.07, 0.13, 0.75, 14), '#c8d2e4', 0, 0.42, 0);

        const bowl = new Group();
        bowl.position.set(0, 0.85, 0.05);
        // Turned up and out to the left, away from him.
        bowl.rotation.set(0.5, -0.25, 0.62);
        const curve = Array.from({ length: 14 }, (_, i) => new Vector2(i / 13 * 0.82, (i / 13) ** 2 * 0.34));
        this.add(bowl, new LatheGeometry(curve, 44), new MeshToonMaterial({ color: SUIT, gradientMap: this.shades, side: DoubleSide }));
        this.add(bowl, new TorusGeometry(0.82, 0.045, 10, 48), PEACH, 0, 0.34, 0).rotation.x = Math.PI / 2;
        this.add(bowl, new CylinderGeometry(0.03, 0.03, 0.7, 10), '#8f9bb8', 0, 0.35, 0);
        this.add(bowl, new SphereGeometry(0.1, 16, 12), RED, 0, 0.74, 0);
        for (let i = 0; i < 3; i++) {
            const wave = new Mesh(new TorusGeometry(0.8, 0.035, 8, 36, 1.3), new MeshBasicMaterial({ color: '#ffe066', transparent: true, depthWrite: false }));
            wave.position.y = 0.78;
            wave.rotation.z = Math.PI / 2 - 0.65;
            bowl.add(wave);
            this.signals.push(wave);
        }
        dish.add(bowl);
    }
}

// Up and down again round a moment.
const bump = (now: number, at: number, wide: number) => Math.max(0, 1 - Math.abs(now - at) / wide);
