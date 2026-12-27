import { Toy } from './inflatables';
import { Water } from './water';

// What floats in the pool, and how it answers to being touched.
//
//   letter  tied down: leans a little when pulled, and goes straight back
//   link    holds still under the pointer so it can be clicked; goes where it
//           is dragged, then drifts home
//   toy     goes wherever it is pushed
//   rocket  heavy, and drawn by whoever flies it; the only one that can be
//           lifted out of the water

export interface Floater extends Toy {
    kind: 'letter' | 'link' | 'toy' | 'rocket';
    x: number;    // where it belongs
    y: number;
    dip: number;  // share of its height under water
    lean: number; // its tilt at rest, in radians
    link?: HTMLElement;
}

interface Body extends Floater {
    bench: CanvasRenderingContext2D; // where it is put together, once a frame
    home: { x: number; y: number };
    vx: number;
    vy: number;
    phase: number;
    stir: number;  // 1 rocking with the water, 0 held still under the pointer
    adrift: number; // seconds since it was let go
    trail: number;
    squash: number;
    falling?: number; // the height it comes down at, once let go in the air
}

interface Drop {
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    land: number;
}

interface Area {
    top: number;
    bottom: number;
    width: number;
}

// Looks after the rocket.
export interface Crew {
    aboard(): boolean; // whether it has come down in the pool yet
    // Where it is now: its middle, how far that is from where it came down.
    ride(at: { x: number; y: number }, from: { x: number; y: number }, tilt: number, out: boolean): void;
    // Offered the rocket where it was let go; true to keep it.
    catch(x: number, y: number): boolean;
}

export class Pool {
    private readonly context: CanvasRenderingContext2D;
    private bodies: Body[] = [];
    private drops: Drop[] = [];
    private area: Area = { top: 0, bottom: 0, width: 0 };
    private sharp = 1;
    private time = 0;
    private last = 0;
    private frame = 0;
    private kept = false; // the rocket is on the board, out of our hands
    private hovered?: Body;
    private held?: { body: Body; dx: number; dy: number; fromX: number; fromY: number; moved: number };
    private pointer = { x: 0, y: 0, vx: 0, vy: 0, at: 0, run: 0 };

    constructor(
        private readonly canvas: HTMLCanvasElement,
        private readonly water: Water | null,
        private readonly crew: Crew
    ) {
        this.context = canvas.getContext('2d')!;
    }

    fill(area: Area, floaters: Floater[]): void {
        this.area = area;
        this.sharp = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = Math.round(this.canvas.clientWidth * this.sharp);
        this.canvas.height = Math.round(this.canvas.clientHeight * this.sharp);
        this.water?.fit();
        this.held = this.hovered = undefined;
        this.drops = [];
        this.kept = false;
        this.bodies = floaters.map((floater, i) => ({
            ...floater, bench: this.workbench(floater), home: { x: floater.x, y: floater.y },
            vx: 0, vy: 0, phase: i * 1.9, stir: 1, adrift: 9, trail: i * 0.7, squash: 0
        }));
        this.draw();
    }

    // Room for it at any tilt. Each has its own, as a canvas that is drawn on
    // again after it was read in the same frame can lose what was read.
    private workbench(floater: Floater): CanvasRenderingContext2D {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = Math.ceil((Math.hypot(floater.width, floater.height) + floater.bleed * 2) * this.sharp) + 4;
        return canvas.getContext('2d')!;
    }

    start(): void {
        cancelAnimationFrame(this.frame);
        this.last = performance.now();
        const tick = (now: number) => {
            const seconds = Math.min(0.04, Math.max(0, now - this.last) / 1000);
            this.last = now;
            this.step(seconds);
            this.draw();
            this.frame = requestAnimationFrame(tick);
        };
        this.frame = requestAnimationFrame(tick);
    }

    stop(): void {
        cancelAnimationFrame(this.frame);
    }

    // Something heavy comes down.
    splash(x: number, y: number): void {
        this.water?.ring(x, y, 1.5);
        this.water?.ring(x, y + 1, 0.9);
        for (let i = 0; i < 22; i++) {
            const fan = (i / 21 - 0.5) * 2;
            this.drops.push({
                x: x + fan * 22, y, vx: fan * 210, vy: -(330 - Math.abs(fan) * 150) * (0.7 + (i % 4) * 0.13),
                r: 2 + (i % 3) * 1.4, land: y + 6 + (i % 5) * 4
            });
        }
    }

    // Hands the rocket over to the crew, from where it is.
    keep(): { x: number; y: number } | null {
        const rocket = this.rocket();
        if (!rocket || this.kept || this.held) return null;
        this.kept = true;
        rocket.falling = undefined;
        return { x: rocket.x, y: rocket.y };
    }

    // Puts the rocket's middle somewhere, while the crew has it.
    carry(x: number, y: number): void {
        const rocket = this.rocket();
        if (rocket) Object.assign(rocket, { x, y, vx: 0, vy: 0 });
    }

    // Back where it first came down.
    reset(): void {
        this.kept = false;
        const rocket = this.rocket();
        if (rocket) Object.assign(rocket, { ...rocket.home, vx: 0, vy: 0, falling: undefined });
    }

    private rocket(): Body | undefined {
        return this.bodies.find(body => body.kind === 'rocket');
    }

    // Held in the air, on its way down, or standing on the board.
    private aloft(body: Body): boolean {
        return body.kind === 'rocket' && (this.kept || body.falling !== undefined
            || (this.held?.body === body && this.held.moved > DRAG));
    }

    // ---- Hands ----

    // What is under the pointer. A link steadies itself to be clicked.
    hover(x: number, y: number): Floater['kind'] | null {
        this.hovered = this.under(x, y);
        return this.hovered?.kind ?? null;
    }

    leave(): void {
        this.hovered = undefined;
    }

    grab(x: number, y: number): boolean {
        const body = this.under(x, y);
        if (body) this.held = { body, dx: body.x - x, dy: body.y - y, fromX: x, fromY: y, moved: 0 };
        else if (y > this.area.top && y < this.area.bottom) this.water?.ring(x, y, 0.8);
        return !!body;
    }

    // True when what was let go had been dragged, rather than only tapped.
    release(): boolean {
        const held = this.held;
        this.held = undefined;
        if (!held) return false;
        const { body, moved } = held;
        const dragged = moved > DRAG;
        body.adrift = 0;
        if (dragged && body.kind === 'rocket') {
            this.kept = this.crew.catch(body.x, body.y);
            if (!this.kept) {
                const [low, high] = this.depths(body);
                body.falling = Math.max(low, Math.min(high, body.y));
                body.vy = 0;
            }
            return true;
        }
        if (!dragged) {
            body.vx = body.vy = 0;
            if (body.kind === 'toy') body.squash = 1;
            if (body.kind === 'rocket') body.squash = 0.6;
            this.water?.ring(body.x, this.line(body), 0.7);
        }
        return dragged;
    }

    move(x: number, y: number, stamp: number): void {
        const { pointer, area } = this;
        const gap = Math.max(4, stamp - pointer.at) / 1000;
        const run = Math.hypot(x - pointer.x, y - pointer.y);
        const fresh = gap < 0.12;
        pointer.vx = fresh ? cap((x - pointer.x) / gap, 900) : 0;
        pointer.vy = fresh ? cap((y - pointer.y) / gap, 900) : 0;
        // Distance, not path: a hand that shakes on a click has not dragged.
        if (this.held) this.held.moved = Math.max(this.held.moved, Math.hypot(x - this.held.fromX, y - this.held.fromY));
        pointer.x = x;
        pointer.y = y;
        pointer.at = stamp;
        if (!fresh || this.held) return;

        // A fingertip trailed over the water.
        pointer.run += run;
        if (pointer.run > 54 && y > area.top && y < area.bottom) {
            pointer.run = 0;
            this.water?.ring(x, y, 0.3);
        }
        const body = this.under(x, y);
        if (body?.kind === 'toy') {
            body.vx = cap(body.vx + pointer.vx * 0.12, 420);
            body.vy = cap(body.vy + pointer.vy * 0.12, 260);
        } else if (body?.kind === 'rocket' && !this.aloft(body)) {
            body.vx = cap(body.vx + pointer.vx * 0.015, 60);
        }
    }

    private under(x: number, y: number): Body | undefined {
        return [...this.bodies].sort((a, b) => b.y - a.y)
            .find(body => (body.kind !== 'rocket' || (this.crew.aboard() && !this.aloft(body))) && Math.abs(x - body.x) < body.width / 2 + 5 && Math.abs(y - body.y) < body.height / 2 + 5);
    }

    // ---- Motion ----

    private step(seconds: number): void {
        this.time += seconds;
        this.water?.step(seconds);
        for (const body of this.bodies) this.float(body, seconds);

        for (const drop of this.drops) {
            drop.vy += 1100 * seconds;
            drop.x += drop.vx * seconds;
            drop.y += drop.vy * seconds;
        }
        this.drops = this.drops.filter(drop => {
            const falling = drop.vy < 0 || drop.y < drop.land;
            if (!falling && drop.r > 4) this.water?.ring(drop.x, drop.y, 0.3);
            return falling;
        });
    }

    private float(body: Body, seconds: number): void {
        if (body.kind === 'rocket') {
            // It is put back in its place while it is away.
            if (!this.crew.aboard() && !this.kept && !this.held) this.reset();
            if (this.kept) return;
            if (body.falling !== undefined) return this.fall(body, seconds);
        }
        const held = this.held?.body === body && this.held.moved > DRAG ? this.held : null;
        const steady = body.kind === 'link' && (this.hovered === body || this.held?.body === body);
        body.stir += ((steady ? 0 : 1) - body.stir) * (1 - Math.exp(-9 * seconds));
        body.squash *= Math.exp(-5 * seconds);
        body.adrift += seconds;

        if (held) {
            let toX = this.pointer.x + held.dx;
            let toY = this.pointer.y + held.dy;
            if (body.kind === 'letter') {
                toX = body.home.x + cap((toX - body.home.x) * 0.14, 13);
                toY = body.home.y + cap((toY - body.home.y) * 0.14, 8);
            }
            const follow = 1 - Math.exp(-(body.kind === 'letter' ? 8 : body.kind === 'rocket' ? 5 : 15) * seconds);
            const x = body.x + (toX - body.x) * follow;
            const y = body.y + (toY - body.y) * follow;
            body.vx = cap((x - body.x) / Math.max(seconds, 0.004), body.kind === 'rocket' ? 900 : 460);
            body.vy = cap((y - body.y) / Math.max(seconds, 0.004), 260);
            body.x = x;
            body.y = y;
        } else {
            const [pull, drag] = body.kind === 'letter' ? [46, 9]
                : steady ? [0, 14]
                : body.kind === 'link' && body.adrift > 0.9 ? [4.5, 4]
                : body.kind === 'rocket' ? [0, 2.6]
                : [0, 1.7];
            body.vx += ((body.home.x - body.x) * pull - body.vx * drag) * seconds;
            body.vy += ((body.home.y - body.y) * pull - body.vy * drag) * seconds;
            if (body.kind === 'toy') this.wander(body, seconds, 1);
            if (body.kind === 'rocket') this.wander(body, seconds, 0.3);
            body.x += body.vx * seconds;
            body.y += body.vy * seconds;
        }
        // Lifted out: over the water, the city and the deck alike.
        if (this.aloft(body)) return;
        this.keepIn(body);

        // Rings: now and then at rest, and a string of them when it moves.
        const speed = Math.hypot(body.vx, body.vy);
        body.trail += seconds * (0.16 + speed / 60);
        if (body.trail > 1 && body.kind !== 'letter') {
            body.trail = 0;
            this.water?.ring(body.x, this.line(body), Math.min(0.75, 0.22 + speed / 700));
        }
    }

    // Down into the water, or off the deck and back in.
    private fall(body: Body, seconds: number): void {
        const to = body.falling!;
        const side = body.width / 2 + 8;
        const x = Math.max(side, Math.min(this.area.width - side, body.x));
        body.x += (x - body.x) * (1 - Math.exp(-6 * seconds));
        body.vx *= Math.exp(-2 * seconds);
        if (body.y < to) {
            body.vy += 2300 * seconds;
            body.y = Math.min(to, body.y + body.vy * seconds);
        } else {
            body.y += (to - 5 - body.y) * (1 - Math.exp(-7 * seconds));
            if (body.y < to) body.y = to;
        }
        if (body.y !== to) return;
        body.falling = undefined;
        body.vy = 0;
        body.squash = 0.8;
        this.splash(body.x, this.line(body));
    }

    // A slow current, and a polite way round everything that is not a toy.
    private wander(body: Body, seconds: number, light: number): void {
        body.vx += Math.sin(this.time * 0.23 + body.phase) * 7 * light * seconds;
        body.vy += Math.cos(this.time * 0.17 + body.phase) * 4 * light * seconds;
        for (const other of this.bodies) {
            if (other === body || this.aloft(other) || (other.kind === 'rocket' && !this.crew.aboard())) continue;
            const dx = body.x - other.x;
            const dy = body.y - other.y;
            const near = Math.hypot(dx / (body.width + other.width), dy / (body.height + other.height)) * 2;
            if (near >= 1.06 || near === 0) continue;
            const far = Math.hypot(dx, dy) || 1;
            body.vx += dx / far * (1.06 - near) * 2600 * light * seconds;
            body.vy += dy / far * (1.06 - near) * 2600 * light * seconds;
        }
    }

    private keepIn(body: Body): void {
        const { width } = this.area;
        const [low, high] = this.depths(body);
        const side = body.width / 2 + 8;
        const x = Math.max(side, Math.min(width - side, body.x));
        const y = Math.max(low, Math.min(high, body.y));
        if (x !== body.x) body.vx *= -0.4;
        if (y !== body.y) body.vy *= -0.4;
        body.x = x;
        body.y = y;
    }

    // How far up and down the pool its middle may go.
    private depths(body: Body): [number, number] {
        const { top, bottom } = this.area;
        // The rocket stands up out of the water, so its middle is well above it.
        return body.kind === 'rocket' ? [top + 26 - body.height * 0.21, bottom - 14 - body.height * 0.32]
            : [top + body.height * 0.3, bottom - body.height * 0.6];
    }

    // Where the water crosses it.
    private line(body: Body): number {
        return body.y + body.height * (0.5 - body.dip);
    }

    // ---- Drawing ----

    draw(): void {
        const { context, sharp, time } = this;
        this.water?.draw(time);
        context.setTransform(sharp, 0, 0, sharp, 0, 0);
        context.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);

        const rocket = this.rocket();
        if (rocket && this.crew.aboard()) this.man(rocket);

        const held = this.held?.body;
        const order = this.bodies.filter(body => body !== rocket).sort((a, b) => (a === held ? 1 : b === held ? -1 : a.y - b.y));
        for (const body of order) this.shade(body);
        for (const body of order) this.paint(body);

        context.fillStyle = 'rgb(236 251 253 / 0.95)';
        for (const { x, y, r } of this.drops) {
            context.beginPath();
            context.arc(x, y, r, 0, 7);
            context.fill();
        }
    }

    // Whoever draws the rocket is told where; the water round it is ours.
    private man(rocket: Body): void {
        const { context, time } = this;
        const out = this.aloft(rocket);
        const bob = out ? 0 : Math.sin(time * 1.1) * 2.5 + rocket.squash * 9 * Math.sin(time * 14);
        const tilt = this.kept ? 0 : (out ? 0 : Math.sin(time * 0.8 + 1) * 0.03) + cap(rocket.vx * 0.0007, 0.38);
        const y = rocket.y + bob;
        this.crew.ride({ x: rocket.x, y }, { x: rocket.x - rocket.home.x, y: y - rocket.home.y }, tilt, out);

        const line = this.line(rocket);
        if (!out) return this.lap(rocket.x, line, rocket.width * 0.5);
        // Dripping, with its shadow on the water below.
        const under = Math.max(this.area.top + 12, line + 26);
        if (this.kept || under > this.area.bottom) return;
        context.fillStyle = 'rgb(6 48 60 / 0.28)';
        context.beginPath();
        context.ellipse(rocket.x - 8, under, rocket.width * 0.45, rocket.width * 0.13, 0, 0, 7);
        context.fill();
        if (Math.random() < 0.12) this.drops.push({ x: rocket.x + (Math.random() - 0.5) * rocket.width * 0.6, y: rocket.y + rocket.height * 0.32, vx: 0, vy: 1, r: 2.2, land: under });
    }

    // Its shadow, lying on the bottom of the pool.
    private shade(body: Body): void {
        const { context, time } = this;
        const x = body.x - 12 + Math.sin(time * 0.9 + body.phase) * 2;
        const y = this.line(body) + 17;
        const wide = body.width * (body.kind === 'letter' ? 0.5 : 0.58);
        context.save();
        context.translate(x, y);
        context.scale(wide, body.kind === 'letter' ? 9 : 13);
        const soft = context.createRadialGradient(0, 0, 0.35, 0, 0, 1);
        soft.addColorStop(0, 'rgb(8 58 72 / 0.42)');
        soft.addColorStop(1, 'rgb(8 58 72 / 0)');
        context.fillStyle = soft;
        context.fillRect(-1, -1, 2, 2);
        context.restore();
    }

    private paint(body: Body): void {
        const { context, sharp, time } = this;
        const { bench } = body;
        const size = bench.canvas.width;
        const reach = size / 2 / sharp;

        const bob = Math.sin(time * 1.25 + body.phase) * 2.2 * body.stir;
        const lifted = body.kind === 'link' ? (1 - body.stir) * 5 : 0;
        const tilt = body.lean * body.stir + Math.sin(time * 0.85 + body.phase) * 0.022 * body.stir + body.vx * 0.00022;
        const line = body.height * (0.5 - body.dip);
        const ripple = (x: number) => line + Math.sin(x * 0.09 + time * 2.2 + body.phase) * 1.3;

        // Whole screen pixels keep the slices below free of seams; the bench
        // takes up the fraction that is left over, so slow drifting stays smooth.
        const left = Math.floor((body.x - reach) * sharp);
        const top = Math.floor((body.y - reach) * sharp);

        // On the bench: the whole thing, with the water's edge drawn across it.
        bench.setTransform(1, 0, 0, 1, 0, 0);
        bench.clearRect(0, 0, size, size);
        bench.setTransform(sharp, 0, 0, sharp, body.x * sharp - left, body.y * sharp - top);
        bench.save();
        bench.translate(0, bob - lifted);
        bench.rotate(tilt);
        bench.scale(1 + body.squash * 0.14, 1 - body.squash * 0.16);
        bench.drawImage(body.sprite, -body.width / 2 - body.bleed, -body.height / 2 - body.bleed,
            body.width + body.bleed * 2, body.height + body.bleed * 2);
        bench.restore();
        bench.save();
        bench.globalCompositeOperation = 'source-atop';
        bench.strokeStyle = 'rgb(214 243 247 / 0.95)';
        bench.lineWidth = 3;
        trace(bench, ripple, reach);
        bench.stroke();
        bench.restore();

        // Under water it is a dim, bent shape.
        const half = (edge: number) => {
            context.setTransform(sharp, 0, 0, sharp, body.x * sharp, body.y * sharp);
            trace(context, ripple, reach);
            context.lineTo(reach, edge);
            context.lineTo(-reach, edge);
            context.clip();
            context.setTransform(1, 0, 0, 1, 0, 0);
        };
        context.save();
        half(reach);
        context.globalAlpha = 0.3;
        for (let row = Math.floor((reach + line - 2) * sharp); row < size; row += 3) {
            const deep = Math.min(3, size - row);
            const bend = Math.sin(row * 0.11 + time * 2.6 + body.phase) * 1.8 * sharp;
            context.drawImage(bench.canvas, 0, row, size, deep, left + bend, top + row, size, deep);
        }
        context.restore();

        // Above, itself.
        context.save();
        half(-reach);
        context.drawImage(bench.canvas, left, top);
        context.restore();

        if (body.link) body.link.style.transform = `translate(${body.x}px, ${body.y + bob - lifted}px) translate(-50%, -50%)`;
    }

    // Water closing round the front of the rocket.
    private lap(x: number, y: number, wide: number): void {
        const { context } = this;
        context.strokeStyle = 'rgb(214 243 247 / 0.85)';
        context.lineWidth = 2.5;
        context.lineCap = 'round';
        context.beginPath();
        context.ellipse(x, y - 1, wide, wide * 0.17, 0, 0.12, Math.PI - 0.12);
        context.stroke();
    }
}

// Further than this and it was a drag, not a click.
const DRAG = 9;

const cap = (value: number, most: number) => Math.max(-most, Math.min(most, value));

function trace(context: CanvasRenderingContext2D, height: (x: number) => number, reach: number): void {
    context.beginPath();
    for (let x = -reach; x <= reach + 5; x += 5) context.lineTo(x, height(x));
}
