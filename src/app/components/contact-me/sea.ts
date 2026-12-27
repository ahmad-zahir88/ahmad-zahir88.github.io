// The pool at the end of the page, and what floats in it.
//
// Each lane is a stretch of surface made of springs side by side, so a push
// anywhere travels outwards as a wave. Bodies rest partly under it, held up by
// how much of them is wet, and the wet part is drawn bent, as water does.

export interface Floater {
    sprite: HTMLCanvasElement;
    width: number;
    height: number;
    bleed: number;   // how far the picture runs past the body on every side
    lane: 0 | 1;
    x: number;       // where it starts, from the left
    dip: number;     // share of its height under water at rest
    mass: number;
    tether?: number; // pull back towards where it started; without one it drifts off
    lean?: number;   // its tilt at rest, in radians
    link?: HTMLElement; // real element to keep level on top of it
}

interface Body extends Floater {
    home: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    spin: number;
    squash: number;
    give: number;
    wet: boolean;
}

interface Drop {
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    life: number;
    bubble: boolean;
    lane: number;
}

const GRAVITY = 1500;
const STEP = 1 / 120;
const GAP = 8; // between springs

// Each lane at its surface, clear enough to see into, and below it.
const WATER = [
    ['rgb(67 174 189 / 0.62)', '#3fa8b8'],
    ['rgb(26 114 131 / 0.6)', '#186c7d']
];

class Surface {
    private lift = new Float32Array(0);
    private speed = new Float32Array(0);

    constructor(readonly swell: number, private readonly phase: number) {}

    level = 0;

    fit(width: number, level: number): void {
        const count = Math.ceil(width / GAP) + 2;
        this.level = level;
        if (count === this.lift.length) return;
        this.lift = new Float32Array(count);
        this.speed = new Float32Array(count);
    }

    at(x: number, time: number): number {
        const place = Math.max(0, Math.min(this.lift.length - 1.001, x / GAP));
        const i = Math.floor(place);
        const own = this.lift[i] + (this.lift[i + 1] - this.lift[i]) * (place - i);
        return this.level + own
            + this.swell * Math.sin(x * 0.0082 + time * 1.05 + this.phase)
            + this.swell * 0.55 * Math.sin(x * 0.0171 - time * 1.42 + this.phase * 2.1);
    }

    slope(x: number, time: number): number {
        return (this.at(x + 14, time) - this.at(x - 14, time)) / 28;
    }

    // Pushes the surface down (or up) around x.
    press(x: number, speed: number, reach: number): void {
        const from = Math.max(1, Math.floor((x - reach) / GAP));
        const to = Math.min(this.speed.length - 2, Math.ceil((x + reach) / GAP));
        for (let i = from; i <= to; i++) {
            const away = (i * GAP - x) / reach;
            this.speed[i] += speed * Math.max(0, 1 - away * away);
        }
    }

    step(): void {
        const { lift, speed } = this;
        for (let i = 1; i < lift.length - 1; i++) {
            const pull = (lift[i - 1] + lift[i + 1] - 2 * lift[i]) * 1500;
            speed[i] += (pull - lift[i] * 26 - speed[i] * 1.5) * STEP;
        }
        for (let i = 1; i < lift.length - 1; i++) {
            lift[i] = Math.max(-70, Math.min(70, lift[i] + speed[i] * STEP));
        }
        // Waves run off the sides instead of bouncing back.
        const last = lift.length - 1;
        lift[0] += (lift[1] - lift[0]) * 0.4;
        lift[last] += (lift[last - 1] - lift[last]) * 0.4;
    }
}

export class Sea {
    private readonly near: CanvasRenderingContext2D;
    private readonly layer = document.createElement('canvas').getContext('2d')!;
    private readonly lanes = [new Surface(3, 0), new Surface(4.4, 2.4)];
    private bodies: Body[] = [];
    private drops: Drop[] = [];
    private width = 0;
    private height = 0;
    private floor = 0;
    private sharp = 1;
    private time = 0;
    private owed = 0;
    private last = 0;
    private frame = 0;
    private hovered: Body | undefined;
    private held: { body: Body; dx: number; dy: number; moved: number } | null = null;
    private pointer = { x: -1e3, y: -1e3, vx: 0, vy: 0, at: 0 };

    // `onRide` hears how the water moves at `mooring`, for whatever lies there.
    constructor(
        near: HTMLCanvasElement,
        private readonly mooring: () => number,
        private readonly onRide: (rise: number, tilt: number) => void
    ) {
        this.near = near.getContext('2d')!;
    }

    // `floor` is where the deck begins.
    fill(width: number, height: number, levels: [number, number], floor: number, floaters: Floater[]): void {
        this.width = width;
        this.height = height;
        this.floor = floor;
        this.sharp = Math.min(window.devicePixelRatio || 1, 1.75);
        for (const { canvas } of [this.near, this.layer]) {
            canvas.width = Math.round(width * this.sharp);
            canvas.height = Math.round(height * this.sharp);
        }
        this.lanes.forEach((lane, i) => lane.fit(width, levels[i]));
        this.held = null;
        this.hovered = undefined;
        this.drops = [];
        this.bodies = floaters.map(floater => ({
            ...floater,
            home: floater.x,
            y: levels[floater.lane] + floater.height * (floater.dip - 0.5),
            vx: 0, vy: 0, angle: floater.lean ?? 0, spin: 0, squash: 0, give: 0, wet: true
        }));
        this.draw();
    }

    start(): void {
        cancelAnimationFrame(this.frame);
        this.last = performance.now();
        const tick = (now: number) => {
            this.owed += Math.min(0.05, Math.max(0, now - this.last) / 1000);
            this.last = now;
            for (; this.owed >= STEP; this.owed -= STEP) this.step();
            this.draw();
            this.frame = requestAnimationFrame(tick);
        };
        this.frame = requestAnimationFrame(tick);
    }

    stop(): void {
        cancelAnimationFrame(this.frame);
    }

    // Something heavy arrives in the back lane.
    splash(x: number): void {
        const heft = Math.min(1, this.width / 1100);
        this.lanes[0].press(x, 760 * heft, 60 * heft);
        this.spray(x, 0, 520, 26);
    }

    // ---- Hands ----

    // What is under the pointer, if anything; it rides a little higher for it.
    hover(x: number, y: number): 'link' | 'toy' | null {
        this.hovered = this.under(x, y);
        return !this.hovered ? null : this.hovered.link ? 'link' : 'toy';
    }

    grab(x: number, y: number): boolean {
        const body = this.under(x, y);
        if (!body) return false;
        this.held = { body, dx: body.x - x, dy: body.y - y, moved: 0 };
        return true;
    }

    // True when what was let go had been moved, rather than only tapped.
    release(): boolean {
        const held = this.held;
        this.held = null;
        if (!held) return false;
        if (held.moved > 6) return true;
        // A tap: it squeaks down and bobs back.
        held.body.vy += 260 / held.body.mass;
        held.body.give = 9;
        return false;
    }

    move(x: number, y: number, stamp: number): void {
        const { pointer } = this;
        const gap = Math.max(4, stamp - pointer.at) / 1000;
        const fresh = gap < 0.12;
        const limit = (value: number) => Math.max(-2200, Math.min(2200, value));
        pointer.vx = fresh ? limit((x - pointer.x) / gap) : 0;
        pointer.vy = fresh ? limit((y - pointer.y) / gap) : 0;
        if (this.held) this.held.moved += Math.hypot(x - pointer.x, y - pointer.y);
        pointer.x = x;
        pointer.y = y;
        pointer.at = stamp;
        if (!fresh) return;

        // Trailing through the water leaves a wake.
        this.lanes.forEach((lane, i) => {
            const depth = y - lane.at(x, this.time);
            if (depth < -16 || depth > 70) return;
            lane.press(x, pointer.vy * 0.16 + Math.abs(pointer.vx) * 0.05, 26);
            if (Math.abs(depth) < 16 && Math.hypot(pointer.vx, pointer.vy) > 900) this.spray(x, i, 220, 2);
        });

        const body = this.held ? null : this.under(x, y);
        if (!body) return;
        body.vx += pointer.vx * 0.2 / body.mass;
        body.vy += pointer.vy * 0.12 / body.mass;
        body.spin += (pointer.vx * (body.y - y) + pointer.vy * (x - body.x)) * 0.00009 / body.mass;
    }

    private under(x: number, y: number): Body | undefined {
        return [...this.bodies].reverse()
            .sort((a, b) => b.lane - a.lane)
            .find(body => Math.abs(x - body.x) < body.width * 0.5 && Math.abs(y - body.y) < body.height * 0.52);
    }

    // ---- Motion ----

    private step(): void {
        this.time += STEP;
        this.lanes.forEach(lane => lane.step());
        for (const body of this.bodies) this.float(body);
        this.bump();

        for (const drop of this.drops) {
            drop.life -= STEP;
            drop.vy += (drop.bubble ? -420 : GRAVITY * 0.8) * STEP;
            if (drop.bubble) drop.vx *= 0.985;
            drop.x += drop.vx * STEP;
            drop.y += drop.vy * STEP;
            const surface = this.lanes[drop.lane].at(drop.x, this.time);
            if (drop.bubble ? drop.y < surface : drop.vy > 0 && drop.y > surface) {
                if (!drop.bubble) this.lanes[drop.lane].press(drop.x, drop.vy * 0.05, 12);
                drop.life = 0;
            }
        }
        this.drops = this.drops.filter(drop => drop.life > 0);
    }

    private float(body: Body): void {
        const lane = this.lanes[body.lane];
        const surface = lane.at(body.x, this.time);
        const wet = Math.max(0, Math.min(1, (body.y + body.height / 2 - surface) / body.height));
        const slope = lane.slope(body.x, this.time);

        // 1 at rest.
        const sunk = wet / (body === this.hovered && body.link ? body.dip * 0.4 : body.dip);
        body.vy += (GRAVITY - GRAVITY * Math.min(2.4, sunk)) * STEP;
        body.vy *= Math.exp(-(body.tether ? 9 : 4.4) * Math.min(1.8, sunk) * STEP);
        body.vx -= GRAVITY * slope * 0.16 * wet * STEP;
        body.vx *= Math.exp(-(wet > 0 ? 0.75 : 0.08) * STEP);
        if (body.tether) {
            body.vx += ((body.home - body.x) * body.tether - body.vx * 5) * STEP;
        }
        if (this.held?.body === body) {
            // What is tied down can be leaned on, but not carried off.
            const grip = body.tether ? 26 : 260;
            const carry = body.tether ? 0 : GRAVITY * (1 - wet);
            body.vx += ((this.pointer.x + this.held.dx - body.x) * grip - body.vx * 20) * STEP;
            body.vy += ((this.pointer.y + this.held.dy - body.y) * grip - body.vy * 20 - carry) * STEP;
        }

        const rest = Math.atan(slope) * 0.85 + (body.lean ?? 0) + body.vx * 0.0004;
        body.spin += ((rest - body.angle) * (body.tether ? 90 : 34) * Math.max(0.25, wet) - body.spin * (body.tether ? 9 : 3.4)) * STEP;
        body.angle += body.spin * STEP;
        body.give += (-body.squash * 420 - body.give * 11) * STEP;
        body.squash += body.give * STEP;

        // Going in or coming out makes a splash as hard as it hits.
        const touching = wet > 0.02;
        const hit = Math.abs(body.vy);
        if (touching !== body.wet && hit > 130) {
            lane.press(body.x, Math.sign(body.vy) * Math.min(620, hit * 0.62), body.width * 0.5);
            if (hit > 260) this.spray(body.x, body.lane, hit * 0.42, Math.min(18, hit / 45));
            if (body.vy > 0) body.give += Math.min(7, hit / 90);
        }
        body.wet = touching;
        // Ploughing along throws up a bow wave and leaves bubbles.
        if (touching && Math.abs(body.vx) > 60) {
            lane.press(body.x + Math.sign(body.vx) * body.width * 0.45, -Math.abs(body.vx) * 0.035, 22);
            if (Math.random() < Math.abs(body.vx) * STEP * 0.03) this.bubble(body);
        }

        body.x += body.vx * STEP;
        body.y += body.vy * STEP;
        const edge = body.width * 0.55;
        if (body.x < edge || body.x > this.width - edge) {
            body.x = Math.max(edge, Math.min(this.width - edge, body.x));
            body.vx *= -0.55;
        }
        body.y = Math.min(body.y, this.floor - body.height * 0.5);
    }

    private bump(): void {
        for (let i = 0; i < this.bodies.length; i++) {
            for (let j = i + 1; j < this.bodies.length; j++) {
                const a = this.bodies[i];
                const b = this.bodies[j];
                if (a.lane !== b.lane || (a.tether && b.tether)) continue;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const apart = Math.hypot(dx, dy) || 1;
                const overlap = (a.width + b.width) * 0.49 - apart;
                if (overlap <= 0) continue;
                const nx = dx / apart;
                const ny = dy / apart;
                const share = b.mass / (a.mass + b.mass);
                a.x -= nx * overlap * share * 0.6;
                b.x += nx * overlap * (1 - share) * 0.6;
                const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                if (closing > 0) continue;
                const push = -1.5 * closing;
                a.vx -= nx * push * share;
                a.vy -= ny * push * share * 0.5;
                b.vx += nx * push * (1 - share);
                b.vy += ny * push * (1 - share) * 0.5;
                a.spin -= push * 0.0011;
                b.spin += push * 0.0011;
            }
        }
    }

    private spray(x: number, lane: number, speed: number, count: number): void {
        for (let i = 0; i < count; i++) {
            const fan = (Math.random() - 0.5) * 2;
            this.drops.push({
                x: x + fan * 16, y: this.lanes[lane].at(x, this.time) - 2,
                vx: fan * speed * 0.55, vy: -speed * (0.45 + Math.random() * 0.65) * (1 - Math.abs(fan) * 0.35),
                r: 1.5 + Math.random() * 3.4, life: 2, bubble: false, lane
            });
        }
    }

    private bubble(body: Body): void {
        this.drops.push({
            x: body.x + (Math.random() - 0.5) * body.width * 0.8, y: body.y + body.height * (0.35 + Math.random() * 0.3),
            vx: -body.vx * 0.12, vy: 20, r: 1.5 + Math.random() * 3, life: 1.6, bubble: true, lane: body.lane
        });
    }

    // ---- Drawing ----

    private draw(): void {
        const { near, sharp, width, height, time } = this;
        near.setTransform(sharp, 0, 0, sharp, 0, 0);
        near.clearRect(0, 0, width, height);
        this.lanes.forEach((_, i) => this.drawLane(i));

        const [back] = this.lanes;
        const mooring = this.mooring();
        this.onRide(back.at(mooring, time) - back.level, Math.atan(back.slope(mooring, time)) * 0.9);
        for (const { link, x, y } of this.bodies) {
            if (link) link.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        }
    }

    private drawLane(index: number): void {
        const { near, layer, sharp, width, height, time } = this;
        const lane = this.lanes[index];
        const afloat = this.bodies.filter(body => body.lane === index);

        layer.setTransform(sharp, 0, 0, sharp, 0, 0);
        layer.clearRect(0, 0, width, height);
        for (const body of afloat) {
            layer.save();
            layer.translate(body.x, body.y);
            layer.rotate(body.angle);
            const give = Math.max(-0.22, Math.min(0.22, body.squash));
            layer.scale(1 + give, 1 - give);
            layer.drawImage(body.sprite, -body.width / 2 - body.bleed, -body.height / 2 - body.bleed,
                body.width + body.bleed * 2, body.height + body.bleed * 2);
            layer.restore();
        }

        const crest = new Path2D();
        for (let x = 0; x <= width + GAP; x += GAP) crest[x ? 'lineTo' : 'moveTo'](x, lane.at(x, time));
        const water = new Path2D(crest);
        water.lineTo(width + GAP, height + 4);
        water.lineTo(0, height + 4);
        water.closePath();
        const air = new Path2D(crest);
        air.lineTo(width + GAP, -4);
        air.lineTo(0, -4);
        air.closePath();

        // Dry: as it is.
        near.save();
        near.clip(air);
        near.drawImage(layer.canvas, 0, 0, width, height);
        near.restore();

        // Wet: first the shade it casts, then itself in slices, each shifted a
        // little by the water over it.
        near.save();
        near.clip(water);
        for (const body of afloat) {
            const shade = near.createRadialGradient(0, 0, 0, 0, 0, 1);
            shade.addColorStop(0, 'rgb(4 36 46 / 0.3)');
            shade.addColorStop(1, 'rgb(4 36 46 / 0)');
            near.save();
            near.translate(body.x - 5 + Math.sin(time * 1.6 + body.home) * 2, body.y + body.height * 0.62);
            near.scale(body.width * 0.6, body.height * 0.2);
            near.fillStyle = shade;
            near.fillRect(-1, -1, 2, 2);
            near.restore();
        }
        const slice = 1.5;
        const lowest = Math.min(this.floor, lane.level + 130);
        for (let y = lane.level - 60; y < lowest; y += slice) {
            const depth = Math.max(0, Math.min(1, (y - lane.level + 6) / 22));
            const bend = depth * (1.7 * Math.sin(y * 0.16 + time * 3.1) + 0.9 * Math.sin(y * 0.06 - time * 2));
            near.drawImage(layer.canvas, 0, y * sharp, layer.canvas.width, slice * sharp, bend, y, width, slice + 0.3);
        }
        const [clear, deep] = WATER[index];
        const tint = near.createLinearGradient(0, lane.level - 6, 0, lane.level + 74);
        tint.addColorStop(0, clear);
        tint.addColorStop(1, deep);
        near.fillStyle = tint;
        near.fillRect(0, lane.level - 80, width, height);
        this.drawDrops(near, index, true);
        near.restore();

        // One soft light along the crest, as on the hills.
        near.lineJoin = 'round';
        near.save();
        near.translate(0, 3);
        near.strokeStyle = 'rgb(255 255 255 / 0.14)';
        near.lineWidth = 7;
        near.stroke(crest);
        near.restore();
        near.strokeStyle = 'rgb(255 255 255 / 0.55)';
        near.lineWidth = 2;
        near.stroke(crest);
        this.drawDrops(near, index, false);
    }

    private drawDrops(context: CanvasRenderingContext2D, lane: number, bubbles: boolean): void {
        for (const { x, y, r, bubble, lane: own } of this.drops) {
            if (own !== lane || bubble !== bubbles) continue;
            context.beginPath();
            context.arc(x, y, r, 0, 7);
            if (bubble) {
                context.strokeStyle = 'rgb(230 252 255 / 0.7)';
                context.lineWidth = 1.2;
                context.stroke();
            } else {
                context.fillStyle = 'rgb(236 252 255 / 0.9)';
                context.fill();
            }
        }
    }
}
