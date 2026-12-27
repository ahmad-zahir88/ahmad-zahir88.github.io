import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { Area } from '../curriculum-vitae/areas';
import { FlightComponent } from '../flight/flight.component';
import { PatchComponent } from '../patch/patch.component';
import { PlanetComponent } from '../planet/planet.component';
import { Frame } from '../planet/planet-look';
import { RocketComponent } from '../rocket/rocket.component';

// Where the rocket stands, in degrees round from the top of the planet.
const PITCH = 27;

// One planet on the page, and its surface. Landing zooms the planet up until it
// is ground to stand on and sets the rocket down; each side of it holds one
// face of the area, and turning between them turns the world. Launching the
// rocket is the way back out.
@Component({
    selector: 'app-area',
    templateUrl: './area.component.html',
    styleUrl: './area.component.scss',
    imports: [PatchComponent, PlanetComponent, RocketComponent]
})
export class AreaComponent {
    readonly area = input.required<Area>();

    protected readonly current = signal(0);
    protected readonly dust = Array.from({ length: 8 });

    private readonly flight = inject(FlightComponent, { optional: true });
    private readonly planet = viewChild.required(PlanetComponent);
    private readonly ground = viewChild.required<ElementRef<HTMLDialogElement>>('ground');
    private readonly world = { angle: 0 };
    private journey?: gsap.core.Timeline;
    private turning?: gsap.core.Timeline;
    private visiting = false;
    private leaving = false;

    constructor() {
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            const resize = new ResizeObserver(() => {
                const dialog = this.ground().nativeElement;
                if (!dialog.open || this.journey?.isActive()) return;
                this.planet().refit();
                this.stand();
            });
            resize.observe(this.ground().nativeElement);
            destroyRef.onDestroy(() => {
                resize.disconnect();
                this.journey?.kill();
                this.turning?.kill();
            });
        });
    }

    protected async land(side = 0): Promise<void> {
        const dialog = this.ground().nativeElement;
        if (dialog.open) return;

        const planet = this.planet();
        const from = planet.frame();
        const start = this.flight?.lend();
        this.visiting = true;
        this.leaving = false;
        this.current.set(side);
        this.world.angle = 0;

        document.documentElement.style.overflow = 'hidden';
        dialog.showModal();
        await planet.visit(dialog.querySelector<HTMLElement>('.space')!);

        const to = this.surface();
        const spot = this.pad(to);
        const parts = this.parts();
        const small = start ? start.height / parts.lander.offsetHeight : 0.5;
        dialog.classList.toggle('flat', !planet.live);
        gsap.set(parts.wheels, { transformOrigin: `${to.x}px ${to.y}px`, rotation: 0, autoAlpha: i => i === side ? 1 : 0 });
        this.shape(to);

        const zoom = { t: 0 };
        this.journey = gsap.timeline({ defaults: { ease: 'power3.inOut', duration: 1.6 } })
            .set(parts.lander, { x: spot.x, y: spot.y, rotation: PITCH, scale: 1, autoAlpha: 1 })
            .fromTo(parts.space, { '--night': 0 }, { '--night': 1, duration: 0.7, ease: 'power1.out' }, 0)
            .to(zoom, { t: 1, onUpdate: () => planet.show(between(from, to, zoom.t), zoom.t) }, 0)
            .fromTo(parts.lander,
                { x: start?.x ?? spot.x, scale: small, rotation: start?.angle ?? PITCH },
                { x: spot.x, scale: 1, rotation: PITCH }, 0)
            // Up and over, then down on the engine.
            .fromTo(parts.lander, { y: start?.y ?? -200 }, { y: spot.y - 170, duration: 1.15, ease: 'power2.inOut' }, 0)
            .to(parts.lander, { y: spot.y, duration: 0.75, ease: 'power2.out' }, 1.15)
            .fromTo(parts.flame, { scaleY: 0.7, transformOrigin: '50% 0%' }, { scaleY: 1.15, duration: 1.1 }, 0)
            .to(parts.flame, { scaleY: 0, duration: 0.3, ease: 'power2.in' }, 1.65)
            .add(this.kick(parts.dust), 1.45)
            .fromTo(parts.controls, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.55, ease: 'power3.out', stagger: 0.07 }, 1.35)
            .call(() => dialog.querySelector<HTMLElement>('[aria-selected=true]')?.focus({ preventScroll: true }), undefined, 1.5);
        if (reduced()) this.journey.progress(1);
    }

    protected launch(): void {
        const dialog = this.ground().nativeElement;
        if (!dialog.open || this.leaving) return;
        this.leaving = true;
        this.journey?.progress(1);
        this.turning?.progress(1);

        const planet = this.planet();
        const from = this.surface();
        const spot = this.pad(from);
        const home = this.flight?.whereabouts();
        const parts = this.parts();
        const small = home ? home.height / parts.lander.offsetHeight : 0.5;
        const zoom = { t: 1 };
        this.world.angle = gsap.utils.wrap(-180, 180, this.world.angle);

        this.journey = gsap.timeline({ defaults: { ease: 'power3.inOut', duration: 1.5 }, onComplete: () => this.away() })
            .to(parts.controls, { autoAlpha: 0, duration: 0.3, ease: 'power1.out' }, 0)
            .fromTo(parts.flame, { scaleY: 0 }, { scaleY: 1.3, duration: 0.35, ease: 'power2.out' }, 0)
            .to(parts.lander, { x: '+=2.5', duration: 0.045, repeat: 9, yoyo: true, ease: 'none' }, 0)
            .add(this.kick(parts.dust), 0.1)
            .to(parts.lander, { y: spot.y - 210, duration: 0.8, ease: 'power2.in' }, 0.45)
            .to(zoom, { t: 0, onUpdate: () => planet.show(between(planet.frame(), from, zoom.t), zoom.t) }, 0.75)
            .to(this.world, { angle: 0, onUpdate: () => planet.face(this.world.angle) }, 0.75)
            .to(parts.lander, { x: home?.x ?? spot.x, scale: small, rotation: home?.angle ?? 0 }, 0.75)
            .to(parts.lander, { y: home?.y ?? -300, duration: 1, ease: 'power2.inOut' }, 1.25)
            .to(parts.space, { '--night': 0, duration: 0.7, ease: 'power1.in' }, 1.5);
        if (reduced()) this.journey.progress(1);
    }

    protected turnTo(next: number): void {
        const last = this.current();
        if (next === last || this.leaving) return;
        this.turning?.progress(1);
        this.journey?.progress(1);

        const sides = this.area().faces.length;
        const step = 360 / sides;
        // The short way round.
        const hops = gsap.utils.wrap(-sides / 2 + 0.01, sides / 2 + 0.01, next - last);
        const sweep = Math.round(hops) * step;
        const { wheels, lander, flame, dust } = this.parts();
        const spot = this.pad(this.surface());
        this.current.set(next);

        this.turning = gsap.timeline({ defaults: { duration: 1.15, ease: 'power2.inOut' } })
            .to(this.world, { angle: `+=${sweep}`, onUpdate: () => this.planet().face(this.world.angle) }, 0)
            .fromTo(wheels[last], { rotation: 0 }, { rotation: -sweep }, 0)
            .to(wheels[last], { autoAlpha: 0, duration: 0.32, ease: 'power1.in' }, 0.08)
            .fromTo(wheels[next], { rotation: sweep }, { rotation: 0 }, 0)
            .fromTo(wheels[next], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4, ease: 'power1.out' }, 0.7)
            // The rocket hops while the ground goes by underneath.
            .to(flame, { scaleY: 0.8, duration: 0.2 }, 0)
            .to(lander, { y: spot.y - 46, duration: 0.5, ease: 'power2.out' }, 0)
            .to(lander, { y: spot.y, duration: 0.5, ease: 'power2.in' }, 0.65)
            .to(flame, { scaleY: 0, duration: 0.2 }, 1.05)
            .add(this.kick(dust), 1.1);
        if (reduced()) this.turning.progress(1);
    }

    protected onKey(event: KeyboardEvent): void {
        const sides = this.area().faces.length;
        const moves: Record<string, number> = {
            ArrowRight: this.current() + 1, ArrowLeft: this.current() - 1, Home: 0, End: sides - 1
        };
        const next = moves[event.key];
        if (next === undefined) return;
        event.preventDefault();
        this.turnTo((next + sides) % sides);
        (event.currentTarget as HTMLElement).querySelectorAll('button')[this.current()].focus();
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

    // Holds everything in place when the window changes size.
    private stand(): void {
        const frame = this.surface();
        const spot = this.pad(frame);
        const { wheels, lander } = this.parts();
        this.planet().show(frame, 1);
        this.shape(frame);
        gsap.set(wheels, { transformOrigin: `${frame.x}px ${frame.y}px` });
        gsap.set(lander, { x: spot.x, y: spot.y });
    }

    // The planet as ground: a crest across the lower part of the screen.
    private surface(): Frame {
        const { clientWidth: width, clientHeight: height } = this.ground().nativeElement;
        const r = Math.max(height * 0.95, width * 0.6);
        return { x: width / 2, y: height * (width < 800 ? 0.8 : 0.71) + r, r };
    }

    private pad({ x, y, r }: Frame): { x: number; y: number } {
        // Narrow screens see less of the curve, so the rocket stands nearer the top.
        const pitch = Math.min(PITCH, Math.asin(x * (x < 400 ? 0.5 : 0.72) / r) * 180 / Math.PI) * Math.PI / 180;
        return { x: x + r * Math.sin(pitch), y: y - r * Math.cos(pitch) };
    }

    private shape({ x, y, r }: Frame): void {
        gsap.set(this.parts().horizon, { left: x - r, top: y - r, width: 2 * r, height: 2 * r });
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
            horizon: all('.horizon')[0],
            lander: all('.lander')[0],
            flame: all('.lander .flame')[0],
            dust: all('.dust span'),
            wheels: all('.wheel'),
            controls: [...all('.bar'), ...all('.face'), ...all('.launch')]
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
