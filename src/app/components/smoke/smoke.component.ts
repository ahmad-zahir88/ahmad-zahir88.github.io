import { Component, DestroyRef, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import type { Puff, SmokeScene } from './smoke-scene';

// A sheet of air to blow smoke into, in pixels from its own top left corner.
// Draws only while there is smoke in it. Without WebGL, or with reduced motion,
// it stays clear.
@Component({
    selector: 'app-smoke',
    template: `<canvas #canvas></canvas>`,
    styles: `
        :host{
            display: block;
            pointer-events: none;
        }

        canvas{
            display: block;
            width: 100%;
            height: 100%;
        }
    `,
    host: { 'aria-hidden': 'true' }
})
export class SmokeComponent {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
    private scene?: SmokeScene;
    private loading?: Promise<void>;
    private loop = 0;
    private last = 0;
    private gone = false;

    constructor() {
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            const resize = new ResizeObserver(() => this.fit());
            resize.observe(this.host);
            destroyRef.onDestroy(() => {
                this.gone = true;
                resize.disconnect();
                cancelAnimationFrame(this.loop);
                this.scene?.dispose();
            });
        });
    }

    // Fetches three.js ahead of the first puff.
    warm(): Promise<void> {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
        return this.loading ??= import('./smoke-scene').then(({ SmokeScene }) => {
            if (this.gone) return;
            this.scene = new SmokeScene(this.canvas().nativeElement);
            this.fit();
        }).catch(() => undefined);
    }

    blow(...puffs: Puff[]): void {
        void this.warm();
        if (!this.scene) return;
        puffs.forEach(puff => this.scene!.add(puff));
        if (this.loop) return;
        this.last = performance.now();
        this.loop = requestAnimationFrame(this.step);
    }

    shift(x: number, y: number): void {
        this.scene?.shift(x, y);
    }

    // Where the sheet is on the screen, for whoever moves what is under it.
    sheetTop(): number {
        return this.host.getBoundingClientRect().top;
    }

    hideBehind(x: number, y: number, r: number): void {
        this.scene?.hideBehind(x, y, r);
    }

    private fit(): void {
        const { clientWidth, clientHeight } = this.host;
        if (clientWidth && clientHeight) this.scene?.fit(clientWidth, clientHeight);
    }

    private readonly step = (now: number) => {
        this.scene!.render(Math.min(0.05, Math.max(0, now - this.last) / 1000));
        this.last = now;
        this.loop = this.scene!.busy ? requestAnimationFrame(this.step) : 0;
    };
}
