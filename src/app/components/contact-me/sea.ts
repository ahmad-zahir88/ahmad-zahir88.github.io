// The water at the end of the page, and what floats in it.
//
// Each lane is a stretch of surface made of springs side by side, so a push
// anywhere travels outwards as a wave. Bodies rest partly under it, held up by
// how much of them is wet, and the wet part is drawn bent, as water does.

export interface Floater {
    sprite: HTMLCanvasElement;
    width: number;
    height: number;
    lane: 0 | 1;
    x: number;       // where it starts, from the left
    dip: number;     // share of its height under water at rest
    mass: number;
    tether?: number; // pull back towards where it started; without one it drifts off
    lean?: number;   // its tilt at rest, in radians
    link?: HTMLElement; // real element to keep on top of it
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
    private readonly far: CanvasRenderingContext2D;
    private readonly layer = document.createElement('canvas').getContext('2d')!;
    private readonly lanes = [new Surface(4.6, 0), new Surface(7, 2.4)];
    private bodies: Body[] = [];
    private drops: Drop[] = [];
    private width = 0;
    private height = 0;
    private sharp = 1;
    private time = 0;
    private owed = 0;
    private last = 0;
    private frame = 0;
    private held: { body: Body; dx: number; dy: number; moved: number } | null = null;
    private pointer = { x: -1e3, y: -1e3, vx: 0, vy: 0, at: 0 };

    // `onRide` hears how the water moves at `mooring`, for whatever is moored there.
    constructor(
        near: HTMLCanvasElement,
        far: HTMLCanvasElement,
        private readonly shape: () => { mooring: number; sun: number },
        private readonly onRide: (rise: number, tilt: number) => void
    ) {
        this.near = near.getContext('2d')!;
        this.far = far.getContext('2d')!;
    }

    fill(width: number, height: number, levels: [number, number], floaters: Floater[]): void {
        this.width = width;
        this.height = height;
        this.sharp = Math.min(window.devicePixelRatio || 1, 1.75);
        for (const { canvas } of [this.near, this.far, this.layer]) {
            canvas.width = Math.round(width * this.sharp);
            canvas.height = Math.round(height * this.sharp);
        }
        this.lanes.forEach((lane, i) => lane.fit(width, levels[i]));
        this.held = null;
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

    find(x: number, y: number): boolean {
        return !!this.under(x, y);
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

        const sunk = wet / body.dip; // 1 at rest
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
        body.y = Math.min(body.y, this.height - body.height * 0.4);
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
        const { near, far, sharp, width, height, time } = this;
        const { mooring, sun } = this.shape();
        for (const context of [near, far]) {
            context.setTransform(sharp, 0, 0, sharp, 0, 0);
            context.clearRect(0, 0, width, height);
        }
        this.shimmer(far, sun);
        this.lanes.forEach((_, i) => this.drawLane(i));

        const [back] = this.lanes;
        this.onRide(back.at(mooring, time) - back.level, Math.atan(back.slope(mooring, time)) * 0.9);
        for (const { link, x, y, angle } of this.bodies) {
            if (link) link.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${angle}rad)`;
        }
    }

    // Sun and city lights broken up on the far water.
    private shimmer(context: CanvasRenderingContext2D, sun: number): void {
        const top = this.height * 0.5;
        const deep = this.lanes[0].level + 20 - top;
        for (let i = 0; i < 74; i++) {
            const down = (i * 0.618034) % 1;
            const onSun = i % 3 !== 0;
            const spread = onSun ? 30 + down * 120 : this.width * 0.5;
            const x = (onSun ? sun : this.width / 2) + spread * Math.sin(i * 12.9898) + Math.sin(this.time * 0.9 + i) * 5;
            const long = (onSun ? 16 + down * 46 : 8 + down * 20) * (0.55 + 0.45 * Math.sin(this.time * 1.7 + i * 2.3));
            context.globalAlpha = onSun ? 0.62 : 0.4;
            context.fillStyle = onSun ? '#ffe2b0' : ['#ff7fb2', '#7ff0e6', '#ffc58f'][Math.floor(i / 3) % 3];
            context.beginPath();
            context.roundRect(x - long / 2, top + 5 + down * down * deep, long, 1.6 + down * 2.4, 2);
            context.fill();
        }
        context.globalAlpha = 1;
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
            layer.drawImage(body.sprite, -body.width / 2, -body.height / 2, body.width, body.height);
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
        // little further by the water the deeper it lies.
        near.save();
        near.clip(water);
        if (index === 1) {
            const bed = near.createLinearGradient(0, lane.level - 30, 0, height);
            bed.addColorStop(0, '#2f7fb0');
            bed.addColorStop(1, '#1b1d50');
            near.fillStyle = bed;
            near.fillRect(0, lane.level - 60, width, height);
        }
        for (const body of afloat) {
            const shade = near.createRadialGradient(0, 0, 0, 0, 0, 1);
            shade.addColorStop(0, 'rgb(10 14 60 / 0.42)');
            shade.addColorStop(1, 'rgb(10 14 60 / 0)');
            near.save();
            near.translate(body.x + Math.sin(time * 1.6 + body.home) * 3, body.y + body.height * 0.66);
            near.scale(body.width * 0.66, body.height * 0.34);
            near.fillStyle = shade;
            near.fillRect(-1, -1, 2, 2);
            near.restore();
        }
        const slice = 3;
        const lowest = Math.min(height, lane.level + 190);
        for (let y = lane.level - 60; y < lowest; y += slice) {
            const depth = Math.max(0, Math.min(1, (y - lane.level + 8) / 26));
            const bend = depth * (3.2 * Math.sin(y * 0.13 + time * 3.3) + 2.2 * Math.sin(y * 0.052 - time * 2.1));
            // Things look shallower than they are.
            const source = lane.level + (y - lane.level) * (y > lane.level ? 1.1 : 1);
            if (source * sharp + slice > layer.canvas.height) break;
            near.drawImage(layer.canvas, 0, source * sharp, layer.canvas.width, slice * sharp, bend, y, width, slice + 0.4);
        }
        const tint = near.createLinearGradient(0, lane.level - 10, 0, index ? lane.level + 150 : this.lanes[1].level + 20);
        const [clear, deep] = index
            ? ['rgb(44 170 190 / 0.42)', 'rgb(32 44 120 / 0.9)']
            : ['rgb(88 186 200 / 0.5)', 'rgb(47 118 170 / 0.98)'];
        tint.addColorStop(0, clear);
        tint.addColorStop(1, deep);
        near.fillStyle = tint;
        near.fillRect(0, lane.level - 80, width, height);
        this.drawDrops(near, index, true);
        near.restore();

        // Light along the crest, warm from the sky.
        near.lineJoin = 'round';
        near.strokeStyle = 'rgb(255 236 226 / 0.85)';
        near.lineWidth = 2.4;
        near.stroke(crest);
        near.save();
        near.translate(0, 6);
        near.strokeStyle = 'rgb(255 150 180 / 0.35)';
        near.lineWidth = 5;
        near.stroke(crest);
        near.restore();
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
