import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { gsap } from 'gsap';
import { Area, PointIcon } from '../curriculum-vitae/areas';
import { FlightComponent } from '../flight/flight.component';
import { PatchComponent } from '../patch/patch.component';
import { PlanetComponent } from '../planet/planet.component';
import { DISTANCE } from '../planet/planet-frame';
import { Frame } from '../planet/planet-look';
import { RocketComponent } from '../rocket/rocket.component';
import { SmokeComponent } from '../smoke/smoke.component';
import { TOOL_ICONS } from './tool-icons';
import { isSmallScreen } from '../../small-screen';

// Degrees between one face and the next. A wide neighbour still shows round the
// edge, which is the hint to slide, without crowding the one being read.
const SPACING = 84;

// Wheel events closer together than this belong to one gesture, which turns the
// planet once however hard the flick. Someone still turning the wheel this long
// after it has come to rest wants the next side.
const GESTURE_GAP_MS = 180;
const REST_MS = 700;

const POINT_ICONS: Record<PointIcon, string> = {
    certificate: 'M12 2.500 A 6 6 0 1 1 12 14.500 A 6 6 0 1 1 12 2.500 M8.200 13.200 L 7 21.500 L 12 18.700 L 17 21.500 L 15.800 13.200 M9.600 8.600 L 11.400 10.400 L 14.600 6.900',
    search: 'M10.500 3.500 A 7 7 0 1 1 10.500 17.500 A 7 7 0 1 1 10.500 3.500 M15.700 15.700 L 21 21 M8 10.500 H 13 M10.500 8 V 13',
    shield: 'M12 2.500 L 20 5.500 V 11.500 C 20 16.500 16.700 20 12 21.500 C 7.300 20 4 16.500 4 11.500 V 5.500 Z M8.500 11.800 L 11 14.300 L 15.700 9.300'
};

interface Spot {
    el: HTMLElement;
    x: number;
    y: number;
}

// One planet on the page, and its surface. Landing zooms in on it where it is,
// so a planet on the left stays on the left, and sets the rocket down on its
// horizon. What the area holds is written on the ground; sliding the planet
// brings the next side round, and so does scrolling. Scrolling on past the last
// side, or back past the first, launches the rocket and returns to the page.
@Component({
    selector: 'app-area',
    templateUrl: './area.component.html',
    styleUrl: './area.component.scss',
    imports: [NgTemplateOutlet, PatchComponent, PlanetComponent, RocketComponent, SmokeComponent],
    host: { '[class.right]': "side() === 'right'" }
})
export class AreaComponent {
    readonly area = input.required<Area>();
    readonly side = input<'left' | 'right'>('left');

    // Whether to point out that the planet can be landed on.
    readonly hint = input(false);
    readonly visited = output<void>();

    // The page has come halfway past the planet.
    protected readonly passing = signal(false);

    protected readonly current = signal(0);
    private slid = false;
    protected readonly toolIcons = TOOL_ICONS;
    protected readonly pointIcons = POINT_ICONS;

    private readonly flight = inject(FlightComponent, { optional: true });
    private readonly planet = viewChild.required(PlanetComponent);
    private readonly smoke = viewChild.required(SmokeComponent);
    private readonly ground = viewChild.required<ElementRef<HTMLDialogElement>>('ground');
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly quit = new AbortController();
    private landedIn = '';
    private readonly world = { angle: 0 };
    private journey?: gsap.core.Timeline;
    private slide?: gsap.core.Tween;
    private hover?: gsap.core.Timeline;
    private flat?: { spots: Spot[] }[];
    private visiting = false;
    private leaving = false;
    private arrived = false;
    private restedAt = 0;

    constructor() {
        const zone = inject(NgZone);
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => zone.runOutsideAngular(() => {
            const resize = new ResizeObserver(() => {
                if (!this.ground().nativeElement.open || this.journey?.isActive()) return;
                this.planet().refit();
                this.stand();
            });
            resize.observe(this.ground().nativeElement);
            // The name sits in the middle of the planet.
            const halfway = new IntersectionObserver(entries => {
                const { isIntersecting, boundingClientRect } = entries.at(-1)!;
                if (!isIntersecting && boundingClientRect.top > 0) return;
                this.passing.set(true);
                halfway.disconnect();
            }, { rootMargin: '0px 0px -50%' });
            if (this.hint()) halfway.observe(this.host.querySelector('.globe h2')!);
            this.listen();
            destroyRef.onDestroy(() => {
                resize.disconnect();
                halfway.disconnect();
                this.quit.abort();
                this.journey?.kill();
                this.slide?.kill();
                this.hover?.kill();
            });
        }));
    }

    protected async land(): Promise<void> {
        const dialog = this.ground().nativeElement;
        if (dialog.open) return;

        const planet = this.planet();
        const from = planet.frame();
        const start = this.flight?.lend();
        this.visiting = true;
        this.visited.emit();
        this.leaving = false;
        this.arrived = false;
        this.current.set(0);
        this.world.angle = 0;

        document.documentElement.style.overflow = 'hidden';
        dialog.showModal();
        this.landedIn = this.size();
        void this.smoke().warm();
        await planet.visit(dialog.querySelector<HTMLElement>('.space')!);
        // A visit given up on may finish loading after the next one has.
        if (this.arrived) return;
        // Left again while the planet was still loading.
        if (this.leaving || !dialog.open) return planet.leave();
        this.arrived = true;

        const to = this.surface();
        const { pad, above, lean } = this.berth(to);
        const parts = this.parts();
        const small = start ? start.height / parts.lander.offsetHeight : 0.5;
        const zoom = { t: 0 };
        dialog.classList.toggle('flat', !planet.live);
        this.stand();
        planet.show(from, 0);

        this.journey = gsap.timeline({ defaults: { ease: 'power3.inOut', duration: 1.6 } })
            .fromTo(parts.space, { '--night': 0 }, { '--night': 1, duration: 0.8, ease: 'power1.out' }, 0)
            .to(zoom, { t: 1, onUpdate: () => planet.show(between(from, to, zoom.t), zoom.t, this.sunward()) }, 0)
            .set(parts.lander, { autoAlpha: 1 }, 0)
            // Round to the horizon, then down on the engine.
            .fromTo(parts.lander,
                { x: start?.x ?? above.x, y: start?.y ?? -200, scale: small, rotation: start?.angle ?? lean },
                { x: above.x, y: above.y, scale: 1, rotation: lean, duration: 1.2, ease: 'power2.inOut' }, 0)
            .to(parts.lander, { x: pad.x, y: pad.y, duration: 0.75, ease: 'power2.out' }, 1.2)
            .fromTo(parts.flame, { scaleY: 0.7, transformOrigin: '50% 0%' }, { scaleY: 1.15, duration: 1.1 }, 0)
            .to(parts.flame, { scaleY: 0, duration: 0.3, ease: 'power2.in' }, 1.7)
            .call(() => this.kick(), undefined, 1.55)
            // The writing comes on like town lights.
            .fromTo(parts.lights, { '--lit': 0 }, { '--lit': 1, duration: 0.5, ease: 'power2.out', stagger: 0.06 }, 1.15)
            .call(() => dialog.querySelector<HTMLElement>('[aria-selected=true]')?.focus({ preventScroll: true }), undefined, 1.5)
            // The window may have changed size on the way down.
            .call(() => {
                if (this.size() === this.landedIn) return;
                planet.refit();
                this.stand();
            });
        if (reduced()) this.journey.progress(1);
    }

    protected launch(): void {
        const dialog = this.ground().nativeElement;
        if (!dialog.open || this.leaving) return;
        this.leaving = true;
        if (!this.arrived) return this.away();
        this.journey?.progress(1);
        this.slide?.kill();
        this.hover?.progress(1);
        this.hover = undefined;
        // A window that changed size has moved the page along behind.
        if (this.size() !== this.landedIn) this.host.querySelector('.globe')!.scrollIntoView({ block: 'center', behavior: 'instant' });

        const planet = this.planet();
        const from = this.surface();
        const { above } = this.berth(from);
        const home = () => this.flight?.whereabouts();
        const parts = this.parts();
        const small = () => (home()?.height ?? parts.lander.offsetHeight / 2) / parts.lander.offsetHeight;
        const zoom = { t: 1 };

        this.journey = gsap.timeline({ defaults: { ease: 'power3.inOut', duration: 1.5 }, onComplete: () => this.away() })
            .to(parts.lights, { '--lit': 0, duration: 0.3, ease: 'power1.out' }, 0)
            .fromTo(parts.flame, { scaleY: 0 }, { scaleY: 1.3, duration: 0.35, ease: 'power2.out' }, 0)
            .to(parts.lander, { x: '+=2.5', duration: 0.045, repeat: 9, yoyo: true, ease: 'none' }, 0)
            .call(() => this.kick(), undefined, 0.15)
            .to(parts.lander, { x: above.x, y: above.y, duration: 0.75, ease: 'power2.in' }, 0.45)
            .to(zoom, { t: 0, onUpdate: () => planet.show(between(planet.frame(), from, zoom.t), zoom.t, this.sunward()) }, 0.75)
            .to(parts.lander,
                { x: () => home()?.x ?? above.x, y: () => home()?.y ?? -300, scale: small, rotation: () => home()?.angle ?? 0, duration: 1.05, ease: 'power2.inOut' }, 1.2)
            .to(parts.space, { '--night': 0, duration: 0.7, ease: 'power1.in' }, 1.5);
        if (reduced()) this.journey.progress(1);
    }

    protected turnTo(side: number): void {
        const { step, span } = this.lap();
        // The nearest place on the planet where that side is written.
        const target = -side * step + Math.round((this.world.angle + side * step) / span) * span;
        this.glide(target, 0.95);
    }

    protected onKey(event: KeyboardEvent): void {
        const sides = this.area().faces.length;
        const moves: Record<string, number> = {
            ArrowRight: this.current() + 1, ArrowLeft: this.current() - 1, Home: 0, End: sides - 1
        };
        const next = moves[event.key];
        if (next === undefined) return;
        event.preventDefault();
        const side = (next + sides) % sides;
        const tabs = this.ground().nativeElement.querySelectorAll<HTMLElement>('[role=tab]');
        // The side being left goes inert, so it cannot keep the focus.
        const follow = document.activeElement?.closest('[role=tab], .face');
        this.turnTo(side);
        this.current.set(side);
        if (follow) tabs[side].focus({ preventScroll: true });
    }

    // The browser can close a dialog without asking, on a second Escape.
    protected closed(): void {
        if (!this.visiting) return;
        this.journey?.kill();
        this.away();
    }

    private away(): void {
        this.visiting = false;
        this.planet().leave();
        this.ground().nativeElement.close();
        document.documentElement.style.overflow = '';
        this.flight?.reclaim();
    }

    // Turning the planet by a certificate is not a click on it.
    protected follow(event: MouseEvent): void {
        // One made with the keyboard always is; it has no `detail`.
        if (this.slid && event.detail) event.preventDefault();
    }

    // Sliding with a finger, a mouse or a trackpad.
    private listen(): void {
        const dialog = this.ground().nativeElement;
        const options = { passive: true, signal: this.quit.signal };
        let held: { id: number; x: number; y: number; from: number; moved: number; way?: 'across' | 'along' } | null = null;
        let speed = 0;
        let last = 0;

        dialog.addEventListener('pointerdown', e => {
            if (e.button || e.ctrlKey || this.leaving) return;
            if ((e.target as Element).closest('button, video')) return;
            this.slid = false;
            // Once down, a slide need not wait for the dust to settle.
            if (this.journey?.isActive()) {
                if (this.journey.time() < 2) return;
                this.journey.progress(1);
            }
            this.slide?.kill();
            held = { id: e.pointerId, x: e.clientX, y: e.clientY, from: this.world.angle, moved: 0 };
            speed = 0;
            last = e.timeStamp;
        }, options);
        window.addEventListener('pointermove', e => {
            if (!held || this.leaving || e.pointerId !== held.id) return;
            const across = Math.abs(e.clientX - held.x);
            const along = Math.abs(e.clientY - held.y);
            held.moved = Math.max(held.moved, across, along);
            this.slid ||= held.moved > 6;
            // A finger going up or down is scrolling, not sliding.
            if (!held.way && held.moved > 6) held.way = e.pointerType === 'touch' && along > across ? 'along' : 'across';
            if (held.way !== 'across') return;
            const before = this.world.angle;
            // The ground stays under the finger.
            const angle = held.from + (e.clientX - held.x) / this.surface().r * 180 / Math.PI;
            this.lift();
            this.turnBy(angle - before);
            speed = 0.6 * speed + 0.4 * (angle - before) / Math.max(1, e.timeStamp - last);
            last = e.timeStamp;
        }, options);
        const release = (e: PointerEvent) => {
            if (!held || e.pointerId !== held.id) return;
            const { moved, from, way, y } = held;
            held = null;
            if (way === 'along') {
                if (Math.abs(e.clientY - y) > 40) this.step(e.clientY < y ? 1 : -1);
                return;
            }
            // A tap out in space is a way home.
            if (moved <= 4 && e.type === 'pointerup' && this.isSpace(e.clientX, e.clientY)) this.launch();
            else this.throw(from, this.world.angle + (moved > 4 ? speed * 190 : 0));
        };
        window.addEventListener('pointerup', release, options);
        window.addEventListener('pointercancel', release, options);

        const rest = gsap.delayedCall(0.14, () => this.coast(this.world.angle)).pause();
        let turned = 0;
        dialog.addEventListener('wheel', e => {
            const now = performance.now();
            const fresh = now - turned > GESTURE_GAP_MS || now - this.restedAt > REST_MS;
            turned = now;
            if (this.leaving) return;
            if (this.journey?.isActive()) {
                if (this.journey.time() < 2) return;
                this.journey.progress(1);
            }
            // Sideways on a trackpad slides it; up and down goes side by side.
            if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                this.slide?.kill();
                this.lift();
                this.turnBy(-gsap.utils.clamp(-14, 14, e.deltaX * 0.11));
                rest.restart(true);
            } else if (e.deltaY && fresh && !this.slide?.isActive()) {
                this.step(e.deltaY > 0 ? 1 : -1);
            }
        }, options);
        this.quit.signal.addEventListener('abort', () => rest.kill());
    }

    // On to the next side, or off the planet at either end.
    private step(way: 1 | -1): void {
        const next = this.current() + way;
        if (next < 0 || next >= this.area().faces.length) return this.launch();
        const { step } = this.lap();
        this.glide((Math.round(this.world.angle / step) - way) * step, 0.95);
    }

    private isSpace(x: number, y: number): boolean {
        const { x: cx, y: cy, r } = this.surface();
        return this.ground().nativeElement.open && Math.hypot(x - cx, y - cy) > r * 1.03;
    }

    // Comes to rest on whichever side is nearest.
    private coast(angle: number): void {
        const { step } = this.lap();
        this.glide(Math.round(angle / step) * step, 0.85);
    }

    // A clear push is enough to reach the next side, without dragging it all the way.
    private throw(from: number, to: number): void {
        const { step } = this.lap();
        const far = (to - from) / step;
        const sides = Math.abs(far) < 0.22 ? 0 : Math.sign(far) * Math.max(1, Math.round(Math.abs(far)));
        this.glide((Math.round(from / step) + sides) * step, 0.85);
    }

    private glide(target: number, duration: number): void {
        if (this.leaving) return;
        this.journey?.progress(1);
        this.slide?.kill();
        this.restedAt = Infinity;
        this.lift();
        this.slide = gsap.to(this.world, {
            angle: target,
            duration: reduced() ? 0 : duration,
            ease: 'power3.out',
            onUpdate: () => this.turnBy(0),
            onComplete: () => {
                this.turnBy(0);
                this.restedAt = performance.now();
                this.settle();
            }
        });
    }

    private turnBy(degrees: number): void {
        this.world.angle += degrees;
        this.planet().turn(this.world.angle);
        this.wrap();
        const { step } = this.lap();
        const sides = this.area().faces.length;
        this.current.set(((Math.round(-this.world.angle / step) % sides) + sides) % sides);
    }

    // How far apart the sides are, and how far round before they repeat. They
    // must be out of sight, round the back, by the time they do.
    private lap(): { step: number; span: number } {
        const sides = this.area().faces.length;
        const step = Math.max(SPACING, 200 / sides);
        return { step, span: step * sides };
    }

    // Lays each spot on the surface. Its place in the flat layout becomes a
    // longitude and latitude, and it is drawn on the plane touching there.
    private wrap(): void {
        const { r } = this.surface();
        const { step, span } = this.lap();
        const turn = gsap.utils.wrap(-span / 2, span / 2);
        const degrees = 180 / Math.PI / r;

        this.faces().forEach((face, i) => {
            const round = turn(i * step + this.world.angle);
            for (const spot of face.spots) {
                const across = round + spot.x * degrees;
                const down = spot.y * degrees;
                const facing = Math.cos(across * Math.PI / 180) * Math.cos(down * Math.PI / 180);
                spot.el.style.transform = `translate(${-spot.x}px, ${-spot.y}px) perspective(${DISTANCE * r}px) rotateY(${across}deg) rotateX(${-down}deg) translateZ(${r}px)`;
                spot.el.style.setProperty('--seen', `${gsap.utils.clamp(0, 1, (facing - 0.3) / 0.4)}`);
                spot.el.style.visibility = facing > 0.16 ? 'visible' : 'hidden';
            }
        });
    }

    // Every spot with its distance from the middle of its face, measured once
    // for each layout.
    private faces(): { spots: Spot[] }[] {
        return this.flat ??= Array.from(this.ground().nativeElement.querySelectorAll<HTMLElement>('.face'), face => {
            const middle = { x: face.offsetWidth / 2, y: face.offsetHeight / 2 };
            const box = face.getBoundingClientRect();
            const all = Array.from(face.querySelectorAll<HTMLElement>('.spot'));
            // Measured without the wrapping, which would skew the boxes.
            all.forEach(el => { el.style.transform = 'none'; });
            return {
                spots: all.map(el => {
                    const at = el.getBoundingClientRect();
                    return { el, x: at.left - box.left + at.width / 2 - middle.x, y: at.top - box.top + at.height / 2 - middle.y };
                })
            };
        });
    }

    // Puts everything in its place, on landing and when the window changes size.
    private stand(): void {
        const frame = this.surface();
        const { pad, lean } = this.berth(frame);
        const dialog = this.ground().nativeElement;
        dialog.style.setProperty('--x', `${frame.x}px`);
        dialog.style.setProperty('--y', `${frame.y}px`);
        dialog.style.setProperty('--r', `${frame.r}px`);
        this.flat = undefined;
        this.planet().show(frame, 1, this.sunward());
        this.wrap();
        // The way back stands beside the rocket, on the side with room for it.
        const upright = this.upright();
        const angle = (lean + (upright ? -13 : 13) * this.sunward()) * Math.PI / 180;
        const far = frame.r + (upright ? 30 : 54);
        dialog.style.setProperty('--back-x', `${frame.x + Math.sin(angle) * far}px`);
        dialog.style.setProperty('--back-y', `${frame.y - Math.cos(angle) * far}px`);
        gsap.set(this.parts().lander, { x: pad.x, y: pad.y, rotation: lean, scale: 1 });
    }

    // The planet as ground: too big for the screen, about three quarters of it
    // showing, on the side it was on.
    private surface(): Frame {
        const { clientWidth: width, clientHeight: height } = this.ground().nativeElement;
        // On a phone the rocket stands on top, and needs room there.
        if (this.upright()) return { x: width / 2, y: height * 0.55, r: Math.min(height * 0.7, width * 0.98, (height * 0.55 - 95) / 0.93) };
        const r = Math.min(height * 0.75, width * 0.5);
        const x = Math.max(width * 0.37, r * 0.72);
        return { x: this.side() === 'left' ? x : width - x, y: height / 2, r };
    }

    // A phone held upright. Sideways it is framed like a wide screen.
    private upright(): boolean {
        const { clientWidth, clientHeight } = this.ground().nativeElement;
        return isSmallScreen() && clientHeight > clientWidth;
    }

    private size(): string {
        const { clientWidth, clientHeight } = this.ground().nativeElement;
        return `${clientWidth},${clientHeight}`;
    }

    // Daylight falls on the open side of the planet, where the rocket is.
    private sunward(): 1 | -1 {
        return this.side() === 'left' ? 1 : -1;
    }

    // Where the rocket stands, the point it comes down from, and its tilt.
    private berth({ x, y, r }: Frame): { pad: { x: number; y: number }; above: { x: number; y: number }; lean: number } {
        const lean = (this.upright() ? 21 : 63) * this.sunward();
        const out = { x: Math.sin(lean * Math.PI / 180), y: -Math.cos(lean * Math.PI / 180) };
        const at = (far: number) => ({ x: x + out.x * far, y: y + out.y * far });
        return { pad: at(r), above: at(r + 170), lean };
    }

    // The rocket keeps clear of the ground while it moves.
    private lift(): void {
        if (this.hover || this.leaving || reduced()) return;
        const { lander, flame } = this.parts();
        const { pad, above } = this.berth(this.surface());
        this.hover = gsap.timeline({ defaults: { duration: 0.35, ease: 'power2.out' } })
            .to(flame, { scaleY: 0.8 }, 0)
            .to(lander, { x: pad.x + (above.x - pad.x) * 0.2, y: pad.y + (above.y - pad.y) * 0.2 }, 0);
    }

    private settle(): void {
        if (!this.hover || this.leaving) return;
        const { lander, flame } = this.parts();
        const { pad } = this.berth(this.surface());
        this.hover.kill();
        this.hover = gsap.timeline({ onComplete: () => { this.hover = undefined; } })
            .to(lander, { x: pad.x, y: pad.y, duration: 0.4, ease: 'power2.in' }, 0)
            .to(flame, { scaleY: 0, duration: 0.2, ease: 'none' }, 0.3)
            .call(() => this.kick(0.5), undefined, 0.36);
    }

    // Smoke thrown out along the ground on both sides of the rocket.
    private kick(strength = 1): void {
        const { pad, lean } = this.berth(this.surface());
        const along = lean * Math.PI / 180;
        const tall = this.parts().lander.offsetHeight;
        this.smoke().blow(...Array.from({ length: Math.round(22 * strength) }, (_, i) => {
            const side = (i % 2 ? 1 : -1) * (0.25 + Math.random()) * tall * 1.5 * strength;
            const up = Math.random() * tall * 0.5;
            return {
                x: pad.x, y: pad.y,
                vx: Math.cos(along) * side + Math.sin(along) * up,
                vy: Math.sin(along) * side - Math.cos(along) * up,
                size: tall * (0.1 + Math.random() * 0.1),
                life: 0.8 + Math.random() * 0.8,
                heat: 0.4
            };
        }));
    }

    private parts() {
        const dialog = this.ground().nativeElement;
        const all = (query: string) => Array.from(dialog.querySelectorAll<HTMLElement>(query));
        return {
            space: all('.space')[0],
            lander: all('.lander')[0],
            flame: all('.lander .flame')[0],
            lights: [...all('.name'), ...all('.spot'), ...all('.tabs'), ...all('.back'), ...all('.onward')]
        };
    }
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Steady zoom between two framings, holding the point they share.
function between(small: Frame, large: Frame, t: number): Frame {
    const r = small.r * Math.pow(large.r / small.r, t);
    const part = (r - small.r) / (large.r - small.r);
    return {
        x: small.x + (large.x - small.x) * part,
        y: small.y + (large.y - small.y) * part,
        r
    };
}
