import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { TILT, VIEW } from '../planet/planet-frame';
import { RocketComponent } from '../rocket/rocket.component';
import { SmokeComponent } from '../smoke/smoke.component';

gsap.registerPlugin(ScrollTrigger);

// Where the rocket is once the page has scrolled to `s`. Positions are in the
// page itself, so the rocket and the planets it rounds scroll as one.
interface Knot {
    s: number;
    x: number;
    y: number;
    depth: number; // 1 nearest the viewer, -1 round the back of a planet
}

// Where the rocket is in the pool, measured from where it came down.
export interface Sway {
    x: number;
    y: number;
    tilt: number;
    out: boolean; // lifted out of the water
}

interface Route {
    knots: Knot[];
    start: number;
    end: number;
    entry: number; // scroll positions where re-entry begins and the chute opens
    chute: number;
    screen: number;
    planets: { x: number; y: number; r: number }[];
}

// The rocket on the screen: where its feet are, its tilt and its height.
export interface Whereabouts {
    x: number;
    y: number;
    angle: number;
    height: number;
}

// Share of the screen a planet travels while the rocket rounds it.
const ORBIT_SPAN = 0.36;
const ORBIT_REACH = 1.72;

// From the middle of the rocket drawing down to its fins, as a share of its height.
const FEET = 0.32;

// The scale it is drawn at when nearest the viewer, as it is at the end.
const LANDED_SCALE = 1.16;

const place = ({ x, y, tilt }: Sway) => `translate(${x / LANDED_SCALE}px, ${y / LANDED_SCALE}px) rotate(${tilt}rad)`;

const smooth = (from: number, to: number, value: number) => {
    const t = gsap.utils.clamp(0, 1, (value - from) / (to - from));
    return t * t * (3 - 2 * t);
};

// Flies the rocket down the page as it scrolls. The route is read from the
// scenery: elements marked `data-flight` say what to do at that point.
//   orbit   round this planet; `data-orbit` is "from,to,roll" in degrees, then
//           a pace: above 1 it lingers at the start and slings out at the end
//   via     pass through here; `data-shift` arrives early or late, in screens
//   entry   start burning back into the atmosphere
//   chute   open the parachute
//   land    touch down at the end of the page
@Component({
    selector: 'app-flight',
    templateUrl: './flight.component.html',
    styleUrl: './flight.component.scss',
    imports: [RocketComponent, SmokeComponent]
})
export class FlightComponent {
    // True once the rocket is in the water at the end of the page.
    readonly landed = signal(false);

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly craftRef = viewChild.required<ElementRef<HTMLElement>>('craft');
    private readonly smoke = viewChild.required(SmokeComponent);
    private trail?: { x: number; y: number }; // where it last left smoke
    private sheet = 0; // how far down the page the sheet of smoke is
    private rocket?: HTMLElement;
    private behind = false;
    private sway?: Sway & { leaving?: boolean };
    private last = { x: 0, y: 0, angle: 0, scale: 1 };

    constructor() {
        const zone = inject(NgZone);
        const destroyRef = inject(DestroyRef);

        afterNextRender(() => zone.runOutsideAngular(() => {
            const mm = gsap.matchMedia();
            mm.add('(prefers-reduced-motion: no-preference)', () => this.fly());
            mm.add('(prefers-reduced-motion: reduce)', () => this.moor());
            destroyRef.onDestroy(() => mm.revert());
        }));
    }

    whereabouts(): Whereabouts {
        const box = this.host.getBoundingClientRect();
        const lean = this.last.angle * Math.PI / 180;
        const height = this.craftRef().nativeElement.offsetHeight * this.last.scale;
        return {
            x: box.left + this.last.x - Math.sin(lean) * height * FEET,
            y: box.top + this.last.y + Math.cos(lean) * height * FEET,
            angle: gsap.utils.wrap(-180, 180, this.last.angle),
            height
        };
    }

    // Hands the rocket over to a planet for a landing, and takes it back.
    lend(): Whereabouts {
        this.host.classList.add('lent');
        return this.whereabouts();
    }

    reclaim(): void {
        this.host.classList.remove('lent');
    }

    // How tall the rocket stands once it has landed, in pixels.
    stature(): number {
        return this.craftRef().nativeElement.offsetHeight * LANDED_SCALE;
    }

    // Moves the rocket about in the pool it has come down in, with its feet
    // under water until it is taken out.
    ride(sway: Sway | null): void {
        const float = this.craftRef().nativeElement.querySelector<HTMLElement>('.float')!;
        if (!sway) {
            // Flying off again, from wherever it was left.
            if (!this.sway || this.sway.leaving) return;
            const from = this.sway = { ...this.sway, leaving: true };
            float.style.clipPath = '';
            gsap.to(from, { x: 0, y: 0, tilt: 0, duration: 0.5, ease: 'power2.out', onUpdate: () => {
                if (this.sway === from) float.style.transform = place(from);
            }, onComplete: () => {
                if (this.sway === from) this.sway = undefined;
            } });
            return;
        }
        this.sway = sway;
        float.style.transform = place(sway);
        float.style.clipPath = sway.out ? '' : 'inset(-200% -200% 29% -200%)';
        // Out of the water it passes over the deck too.
        this.craftRef().nativeElement.style.zIndex = sway.out ? '7' : '3';
    }

    private fly(): () => void {
        let route = this.plot();
        const place = { t: 0 };
        const attitude = { turn: 0 }; // 180 when flying back up the page
        const flame = this.craftRef().nativeElement.querySelector('.flame');
        const burn = gsap.quickTo(flame, 'scaleY', { duration: 0.35, ease: 'power2.out' });
        const idle = gsap.delayedCall(0.2, () => burn(0.45)).pause();
        let last = 0;
        let onward = true;

        gsap.set(flame, { scaleY: 0.45, transformOrigin: '50% 0%' });

        const draw = () => this.draw(route, gsap.utils.interpolate(route.start, route.end, place.t), attitude);

        const steer = () => {
            const moved = place.t - last;
            last = place.t;
            if (Math.abs(moved) > 1e-5) {
                burn(1.1);
                idle.restart(true);
                if (onward !== moved > 0) {
                    onward = moved > 0;
                    gsap.to(attitude, { turn: onward ? 0 : 180, duration: 0.55, ease: 'power2.out', overwrite: true, onUpdate: draw });
                }
            }
            this.landed.set(place.t > 0.992);
            if (!this.landed()) this.ride(null);
            draw();
            this.puff(route);
        };

        // Smoke hangs where it was left while the page moves under the screen.
        const follow = () => {
            const down = this.smoke().sheetTop() - this.host.getBoundingClientRect().top;
            this.smoke().shift(0, this.sheet - down);
            this.sheet = down;
        };
        window.addEventListener('scroll', follow, { passive: true });

        gsap.to(place, {
            t: 1,
            ease: 'none',
            onUpdate: steer,
            scrollTrigger: { trigger: this.host, start: 'top 85%', end: 'bottom bottom', scrub: 0.7 }
        });

        // Layout decides the route, so plot it again whenever that changes.
        const replot = () => {
            route = this.plot();
            draw();
        };
        ScrollTrigger.addEventListener('refresh', replot);
        return () => {
            window.removeEventListener('scroll', follow);
            ScrollTrigger.removeEventListener('refresh', replot);
            this.landed.set(false);
        };
    }

    // Without motion the rocket has already landed.
    private moor(): () => void {
        const settle = () => {
            const route = this.plot();
            this.draw(route, route.end, { turn: 0 });
            this.landed.set(true);
        };
        const resize = new ResizeObserver(settle);
        resize.observe(this.host);
        return () => resize.disconnect();
    }

    private plot(): Route {
        const box = this.host.getBoundingClientRect();
        const top = box.top + window.scrollY;
        const screen = window.innerHeight;
        const start = top - 0.85 * screen;
        const end = top + box.height - screen;
        const route: Route = { knots: [], start, end, entry: end, chute: end, screen, planets: [] };

        // Swings in from the left, having gone round the moon.
        route.knots.push({ s: start, x: -0.14 * box.width, y: -0.42 * screen, depth: 1 });

        for (const mark of this.host.querySelectorAll<HTMLElement>('[data-flight]')) {
            const at = mark.getBoundingClientRect();
            const x = at.left - box.left + at.width / 2;
            const y = at.top - box.top + at.height / 2;
            // The scroll position that brings this mark to the middle of the screen.
            const s = top + y - screen / 2 + Number(mark.dataset['shift'] ?? 0) * screen;
            const kind = mark.dataset['flight'];

            if (kind === 'orbit') {
                route.planets.push({ x, y, r: at.width / 2 / VIEW });
                route.knots.push(...this.round(mark, x, y, s, at.width / 2 / VIEW, screen, Math.min(x, box.width - x) - 26));
            } else {
                route.knots.push({ s: kind === 'land' ? end : s, x, y, depth: 1 });
            }
            if (kind === 'entry') route.entry = s;
            if (kind === 'chute') route.chute = s;
        }

        // Knots must move down the page; drop any the layout has squeezed together.
        route.knots = route.knots.filter((knot, i, all) => i === 0 || knot.s > all[i - 1].s + 1);

        return route;
    }

    // `room` is how far to the side it may go and still be seen.
    private round(planet: HTMLElement, x: number, y: number, s: number, radius: number, screen: number, room: number): Knot[] {
        const [from, to, roll, pace] = planet.dataset['orbit']!.split(',').map(Number);
        const wide = Math.min(radius * ORBIT_REACH, room);
        const tall = radius * ORBIT_REACH * Math.sin(TILT * Math.PI / 180);
        const lean = roll * Math.PI / 180;
        const steps = Math.ceil(Math.abs(to - from) / 12);

        return Array.from({ length: steps + 1 }, (_, i) => {
            const angle = (from + (to - from) * Math.pow(i / steps, pace)) * Math.PI / 180;
            const along = wide * Math.cos(angle);
            const across = tall * Math.sin(angle);
            return {
                s: s + (2 * i / steps - 1) * ORBIT_SPAN * screen,
                x: x + along * Math.cos(lean) - across * Math.sin(lean),
                y: y + along * Math.sin(lean) + across * Math.cos(lean),
                depth: Math.sin(angle)
            };
        });
    }

    private draw(route: Route, s: number, attitude: { turn: number }): void {
        const { screen, entry, chute, end } = route;
        const spot = this.locate(route.knots, s);
        // 0 flying nose first, 1 hanging upright under the parachute.
        const hang = smooth(chute - 0.2 * screen, chute + 0.02 * screen, s);
        const settle = smooth(end - 0.12 * screen, end, s);
        const swing = hang * (1 - settle) * Math.sin((s - chute) / screen * 7.5);

        const heading = Math.atan2(spot.dy, spot.dx) * 180 / Math.PI + 90 + attitude.turn;
        const upright = gsap.utils.wrap(-180, 180, -heading);
        const angle = heading + upright * hang + swing * 9;
        const scale = 1 + (LANDED_SCALE - 1) * spot.depth;

        this.last = { x: spot.x + swing * 16, y: spot.y, angle, scale };

        const craft = this.craftRef().nativeElement;
        const width = craft.offsetWidth;
        const height = craft.offsetHeight;
        craft.style.visibility = 'visible';
        this.behind = spot.depth < -0.04;
        craft.style.zIndex = this.behind ? '1' : this.sway?.out ? '7' : '3';
        craft.style.transform = `translate(${spot.x - width / 2 + swing * 16}px, ${spot.y - height / 2}px) rotate(${angle}deg) scale(${scale})`;
        // The shade stays on the side away from the light, up to the right.
        const lean = angle * Math.PI / 180;
        this.rocket ??= craft.querySelector<HTMLElement>('app-rocket')!;
        this.rocket.style.transform = Math.cos(lean) < Math.sin(lean) ? 'scaleX(-1)' : '';

        const glow = s < entry || hang === 1 ? 0 : Math.sin(Math.PI * gsap.utils.clamp(0, 1, (s - entry) / (chute - 0.12 * screen - entry)));
        craft.querySelector<HTMLElement>('.heat')!.style.opacity = `${Math.max(0, glow)}`;
        craft.querySelector<HTMLElement>('.flame')!.style.opacity = `${1 - smooth(chute - 0.34 * screen, chute - 0.2 * screen, s)}`;

        const canopy = craft.querySelector<HTMLElement>('.chute')!;
        const open = smooth(chute - 0.04 * screen, chute + 0.16 * screen, s) * (1 - settle);
        canopy.style.opacity = `${Math.min(1, open * 3)}`;
        canopy.style.transform = `rotate(${settle * 50}deg) scale(${0.15 + 0.85 * open}, ${0.35 + 0.65 * open})`;
    }

    // Leaves smoke behind for as far as the rocket has come since last time.
    private puff(route: Route): void {
        const { x, y, angle, scale } = this.last;
        const lean = angle * Math.PI / 180;
        const tall = this.craftRef().nativeElement.offsetHeight * scale;
        const tail = { x: x - Math.sin(lean) * tall * 0.46, y: y + Math.cos(lean) * tall * 0.46 };
        const from = this.trail ?? tail;
        const far = Math.hypot(tail.x - from.x, tail.y - from.y);
        const gap = tall * 0.075;
        if (this.trail && far < gap) return;
        this.trail = tail;

        const s = window.scrollY;
        // Engine off for the parachute, and no streak after a jump down the page.
        if (s > route.chute - 0.3 * route.screen || far > route.screen * 0.6 || this.host.classList.contains('lent')) return;
        const smoke = this.smoke();
        const planet = route.planets.reduce<Route['planets'][number] | undefined>((near, one) =>
            !near || Math.abs(one.y - y) < Math.abs(near.y - y) ? one : near, undefined);
        if (planet) smoke.hideBehind(planet.x, planet.y - this.sheet, planet.r);
        const count = Math.min(20, Math.floor(far / gap));
        for (let i = 1; i <= count; i++) {
            const t = i / count;
            smoke.blow({
                x: from.x + (tail.x - from.x) * t,
                y: from.y + (tail.y - from.y) * t - this.sheet,
                vx: -Math.sin(lean) * tall * 0.5 + (Math.random() - 0.5) * tall * 0.25,
                vy: Math.cos(lean) * tall * 0.5 + (Math.random() - 0.5) * tall * 0.25,
                size: tall * (0.11 + Math.random() * 0.08),
                life: 0.8 + Math.random() * 0.7,
                heat: 0.8,
                behind: this.behind
            });
        }
    }

    // Cubic through the knots. Each knot leans towards its nearer neighbour and
    // is kept in proportion to the gap, so close-set orbit points and long
    // crossings join without kinks or overshoot.
    private locate(knots: Knot[], s: number): { x: number; y: number; dx: number; dy: number; depth: number } {
        const held = gsap.utils.clamp(knots[0].s, knots[knots.length - 1].s, s);
        const i = Math.max(1, knots.findIndex(knot => knot.s >= held));
        const a = knots[i - 1];
        const b = knots[i];
        const gap = b.s - a.s;
        const u = (held - a.s) / gap;
        const reach = 1.35 * Math.hypot(b.x - a.x, b.y - a.y);
        const p = this.lean(knots, i - 1, gap, reach);
        const q = this.lean(knots, i, gap, reach);

        const u2 = u * u;
        const u3 = u2 * u;
        const along = (from: number, to: number, out: number, into: number) =>
            (2 * u3 - 3 * u2 + 1) * from + (u3 - 2 * u2 + u) * out + (3 * u2 - 2 * u3) * to + (u3 - u2) * into;
        const slope = (from: number, to: number, out: number, into: number) =>
            (6 * u2 - 6 * u) * (from - to) + (3 * u2 - 4 * u + 1) * out + (3 * u2 - 2 * u) * into;

        return {
            x: along(a.x, b.x, p.x, q.x),
            y: along(a.y, b.y, p.y, q.y),
            dx: slope(a.x, b.x, p.x, q.x),
            dy: slope(a.y, b.y, p.y, q.y),
            depth: a.depth + (b.depth - a.depth) * u
        };
    }

    private lean(knots: Knot[], i: number, gap: number, reach: number): { x: number; y: number } {
        const here = knots[i];
        const before = knots[i - 1] ?? here;
        const after = knots[i + 1] ?? here;
        const h1 = here.s - before.s;
        const h2 = after.s - here.s;
        const rate = (axis: 'x' | 'y') => {
            const into = h1 && (here[axis] - before[axis]) / h1;
            const out = h2 && (after[axis] - here[axis]) / h2;
            return !h1 ? out : !h2 ? into : (h2 * into + h1 * out) / (h1 + h2);
        };
        const x = rate('x') * gap;
        const y = rate('y') * gap;
        const trim = Math.min(1, reach / (Math.hypot(x, y) || 1));
        return { x: x * trim, y: y * trim };
    }
}
