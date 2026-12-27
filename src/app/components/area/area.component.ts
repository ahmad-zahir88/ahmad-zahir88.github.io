import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, input, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { Area } from '../curriculum-vitae/areas';
import { FlightComponent } from '../flight/flight.component';
import { PatchComponent } from '../patch/patch.component';
import { PlanetComponent } from '../planet/planet.component';
import { DISTANCE } from '../planet/planet-frame';
import { Frame } from '../planet/planet-look';
import { RocketComponent } from '../rocket/rocket.component';
import { isSmallScreen } from '../../small-screen';

// Degrees between one face and the next. A wide neighbour still shows round the
// edge, which is the hint to slide, without crowding the one being read.
const SPACING = 84;

interface Spot {
    el: HTMLElement;
    x: number;
    y: number;
}

// One planet on the page, and its surface. Landing zooms in on it where it is,
// so a planet on the left stays on the left, and sets the rocket down on its
// horizon. What the area holds is written on the ground; sliding the planet
// brings the next side round. Launching the rocket is the way back out.
@Component({
    selector: 'app-area',
    templateUrl: './area.component.html',
    styleUrl: './area.component.scss',
    imports: [PatchComponent, PlanetComponent, RocketComponent],
    host: { '[class.right]': "side() === 'right'" }
})
export class AreaComponent {
    readonly area = input.required<Area>();
    readonly side = input<'left' | 'right'>('left');

    protected readonly current = signal(0);
    protected readonly dust = Array.from({ length: 8 });

    private readonly flight = inject(FlightComponent, { optional: true });
    private readonly planet = viewChild.required(PlanetComponent);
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
            this.listen();
            destroyRef.onDestroy(() => {
                resize.disconnect();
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
        this.leaving = false;
        this.arrived = false;
        this.current.set(0);
        this.world.angle = 0;

        document.documentElement.style.overflow = 'hidden';
        dialog.showModal();
        this.landedIn = this.size();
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
            .add(this.kick(parts.dust), 1.5)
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
            .add(this.kick(parts.dust), 0.1)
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

    // Sliding with a finger, a mouse or a trackpad.
    private listen(): void {
        const dialog = this.ground().nativeElement;
        const options = { passive: true, signal: this.quit.signal };
        let held: { id: number; x: number; from: number; moved: number } | null = null;
        let speed = 0;
        let last = 0;

        dialog.addEventListener('pointerdown', e => {
            if (e.button || e.ctrlKey || this.leaving) return;
            if ((e.target as Element).closest('button, video, a')) return;
            // Once down, a slide need not wait for the dust to settle.
            if (this.journey?.isActive()) {
                if (this.journey.time() < 2) return;
                this.journey.progress(1);
            }
            this.slide?.kill();
            held = { id: e.pointerId, x: e.clientX, from: this.world.angle, moved: 0 };
            speed = 0;
            last = e.timeStamp;
        }, options);
        window.addEventListener('pointermove', e => {
            if (!held || this.leaving || e.pointerId !== held.id) return;
            const before = this.world.angle;
            // The ground stays under the finger.
            const angle = held.from + (e.clientX - held.x) / this.surface().r * 180 / Math.PI;
            held.moved = Math.max(held.moved, Math.abs(e.clientX - held.x));
            if (held.moved > 4) this.lift();
            this.turnBy(angle - before);
            speed = 0.6 * speed + 0.4 * (angle - before) / Math.max(1, e.timeStamp - last);
            last = e.timeStamp;
        }, options);
        const release = (e: PointerEvent) => {
            if (!held || e.pointerId !== held.id) return;
            const { moved, from } = held;
            held = null;
            // A tap out in space is a way home.
            if (moved <= 4 && e.type === 'pointerup' && this.isSpace(e.clientX, e.clientY)) this.launch();
            else this.throw(from, this.world.angle + (moved > 4 ? speed * 190 : 0));
        };
        window.addEventListener('pointerup', release, options);
        window.addEventListener('pointercancel', release, options);

        const rest = gsap.delayedCall(0.14, () => this.coast(this.world.angle)).pause();
        dialog.addEventListener('wheel', e => {
            if (this.leaving) return;
            if (this.journey?.isActive()) {
                if (this.journey.time() < 2) return;
                this.journey.progress(1);
            }
            this.slide?.kill();
            this.lift();
            this.turnBy(-gsap.utils.clamp(-14, 14, (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 0.11));
            rest.restart(true);
        }, options);
        this.quit.signal.addEventListener('abort', () => rest.kill());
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
        this.lift();
        this.slide = gsap.to(this.world, {
            angle: target,
            duration: reduced() ? 0 : duration,
            ease: 'power3.out',
            onUpdate: () => this.turnBy(0),
            onComplete: () => {
                this.turnBy(0);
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
        const { lander, flame, dust } = this.parts();
        const { pad } = this.berth(this.surface());
        this.hover.kill();
        this.hover = gsap.timeline({ onComplete: () => { this.hover = undefined; } })
            .to(lander, { x: pad.x, y: pad.y, duration: 0.4, ease: 'power2.in' }, 0)
            .to(flame, { scaleY: 0, duration: 0.2, ease: 'none' }, 0.3)
            .add(this.kick(dust), 0.36);
    }

    private kick(dust: HTMLElement[]): gsap.core.Timeline {
        return gsap.timeline()
            .fromTo(dust,
                { x: 0, y: 0, scale: 0.3, autoAlpha: 0.85 },
                { x: i => (i - 3.5) * 26, y: i => -Math.abs(i % 3) * 7, scale: 1.5, autoAlpha: 0, duration: 0.9, ease: 'power2.out' }, 0);
    }

    private parts() {
        const dialog = this.ground().nativeElement;
        const all = (query: string) => Array.from(dialog.querySelectorAll<HTMLElement>(query));
        return {
            space: all('.space')[0],
            lander: all('.lander')[0],
            flame: all('.lander .flame')[0],
            dust: all('.dust span'),
            lights: [...all('.name'), ...all('.spot'), ...all('.tabs'), ...all('.launch')]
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
