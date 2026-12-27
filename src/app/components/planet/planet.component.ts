import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, input, output, viewChild } from '@angular/core';
import { VIEW } from './planet-frame';
import { Frame, PlanetLook } from './planet-look';
import type { PlanetScene } from './planet-scene';

// A planet that turns on its axis, faster while the page scrolls and by hand
// if dragged. A tap asks to land on it. three.js loads on its own once a planet is near the screen;
// until then, or without WebGL, a plain shaded disc stands in.
@Component({
    selector: 'app-planet',
    template: `<canvas #canvas></canvas>`,
    styles: `
        :host{
            position: relative;
            display: block;
            aspect-ratio: 1;
            cursor: zoom-in;
            touch-action: pan-y;
        }

        :host(:active){
            cursor: grabbing;
        }

        :host::before{
            content: '';
            position: absolute;
            inset: 20%;
            border-radius: 50%;
            background: radial-gradient(circle at 68% 28%, var(--near), var(--far) 78%);
        }

        :host(.live)::before{
            display: none;
        }

        canvas{
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
        }
    `,
    host: {
        'aria-hidden': 'true',
        '[style.--near]': 'look().colors[1]',
        '[style.--far]': 'look().colors[0]'
    }
})
export class PlanetComponent {
    readonly look = input.required<PlanetLook>();
    readonly tapped = output<void>();

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
    private readonly quit = new AbortController();
    private scene?: PlanetScene;
    private loop = 0;
    private visible = false;
    private turning = false;
    private away?: HTMLElement;

    constructor() {
        const zone = inject(NgZone);
        const destroyRef = inject(DestroyRef);

        afterNextRender(() => zone.runOutsideAngular(() => {
            const still = window.matchMedia('(prefers-reduced-motion: reduce)');
            const near = new IntersectionObserver(async entries => {
                this.visible = entries.at(-1)!.isIntersecting;
                this.turning = false;
                cancelAnimationFrame(this.loop);
                if (!this.visible) return;
                await this.load();
                // It may have scrolled away while loading.
                if (this.quit.signal.aborted || !this.scene || !this.visible) return;
                if (still.matches) this.scene.render(0);
                else this.spin();
            }, { rootMargin: '40%' });
            near.observe(this.host);

            const resize = new ResizeObserver(() => {
                if (!this.away) this.settle();
            });
            resize.observe(this.host);

            this.listen(still.matches);

            destroyRef.onDestroy(() => {
                near.disconnect();
                resize.disconnect();
                cancelAnimationFrame(this.loop);
                this.quit.abort();
                this.scene?.dispose();
            });
        }));
    }

    // Where the planet is on the screen right now.
    frame(): Frame {
        const box = this.host.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2, r: box.width / 2 / VIEW };
    }

    // Lends the picture to a larger stage, still turning, so that the planet can
    // be zoomed without a second copy of it. `leave` brings it home.
    async visit(stage: HTMLElement): Promise<void> {
        await this.load();
        this.away = stage;
        stage.append(this.canvas().nativeElement);
        this.refit();
    }

    // Whether there is a scene to show, or only the stand-in disc.
    get live(): boolean {
        return !!this.scene;
    }

    refit(): void {
        if (this.away) this.scene?.fit(this.away.clientWidth, this.away.clientHeight, 1.5);
    }

    leave(): void {
        this.away = undefined;
        this.host.append(this.canvas().nativeElement);
        this.settle();
    }

    show(frame: Frame, zoom: number, side?: 1 | -1): void {
        this.scene?.show(frame, zoom, side);
        this.paint();
    }

    turn(angle: number): void {
        this.scene?.turn(angle);
        this.paint();
    }

    // The loop draws every frame anyway; only a still planet needs asking.
    private paint(): void {
        if (!this.turning) this.scene?.render(0);
    }

    private async load(): Promise<void> {
        if (this.scene) return;
        try {
            const { PlanetScene } = await import('./planet-scene');
            // Another visit may have finished loading first.
            if (this.scene || this.quit.signal.aborted) return;
            this.scene = new PlanetScene(this.canvas().nativeElement, this.look());
        } catch {
            return; // No WebGL, or no connection: the disc stays.
        }
        this.settle();
        this.host.classList.add('live');
    }

    // Fills its own box on the page.
    private settle(): void {
        const side = this.host.clientWidth;
        this.scene?.fit(side, side);
        this.show({ x: side / 2, y: side / 2, r: side / 2 / VIEW }, 0);
    }

    private spin(): void {
        this.turning = true;
        let last = performance.now();
        const step = (now: number) => {
            // The first frame can be stamped slightly before it was asked for.
            this.scene!.render(Math.min(0.05, Math.max(0, now - last) / 1000));
            last = now;
            this.loop = requestAnimationFrame(step);
        };
        cancelAnimationFrame(this.loop);
        this.loop = requestAnimationFrame(step);
    }

    private listen(still: boolean): void {
        const options = { passive: true, signal: this.quit.signal };
        let held: number | null = null;
        let dragged = 0;

        this.host.addEventListener('pointerdown', e => {
            if (e.button || e.ctrlKey) return;
            held = e.clientX;
            dragged = 0;
        }, options);
        window.addEventListener('pointermove', e => {
            if (held === null) return;
            dragged += Math.abs(e.clientX - held);
            if (!still) this.scene?.nudge((e.clientX - held) * 0.05);
            held = e.clientX;
        }, options);
        window.addEventListener('pointerup', () => { held = null; }, options);
        window.addEventListener('pointercancel', () => { held = null; }, options);
        // A drag spins it; only a clean tap lands.
        this.host.addEventListener('click', () => { if (dragged < 6) this.tapped.emit(); }, options);

        if (still) return;
        let scrolled = window.scrollY;
        window.addEventListener('scroll', () => {
            this.scene?.nudge((window.scrollY - scrolled) * 0.004);
            scrolled = window.scrollY;
        }, options);
    }
}
