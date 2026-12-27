import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, signal, viewChild, viewChildren } from '@angular/core';
import type { AstronautScene } from './astronaut-scene';

// Seconds each greeting takes, the first time he is met.
const TURN = 1.25;

// An astronaut saying hello in every language spoken. three.js loads once he is
// near the screen; until then, or without WebGL, a picture of him stands in.
@Component({
    selector: 'app-languages',
    templateUrl: './languages.component.html',
    styleUrl: './languages.component.scss',
    host: { role: 'region', 'aria-labelledby': 'languages-heading' }
})
export class LanguagesComponent {
    // Read across: the ones from home go on the left, the learnt ones on the right.
    protected readonly languages = [
        { code: 'id', name: 'Indonesian', hello: 'Selamat datang', level: 'Native' },
        { code: 'en', name: 'English', hello: 'Hello', level: 'Proficient' },
        { code: 'jv', name: 'Javanese', hello: 'Sugeng rawuh', level: 'Native' },
        { code: 'ar', name: 'Arabic', hello: 'مرحبا', level: 'Intermediate' },
        { code: 'ms', name: 'Malay', hello: 'Apa khabar', level: 'Advanced' },
        { code: 'fr', name: 'French', hello: 'Bonjour', level: 'Intermediate' }
    ];

    protected readonly live = signal(false);
    protected readonly saying = signal(-1);

    private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
    private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
    private readonly bubbles = viewChildren<ElementRef<HTMLElement>>('bubble');
    private readonly quit = new AbortController();
    private scene?: AstronautScene;
    private loading?: Promise<void>;
    private loop = 0;
    private visible = false;
    private last = 0;
    // Counts down to the next greeting, while there are any left to make.
    private wait = 0.5;
    private queue = this.languages.map((_, i) => i);
    private hush = 0;

    constructor() {
        const zone = inject(NgZone);
        inject(DestroyRef).onDestroy(() => this.quit.abort());

        afterNextRender(() => zone.runOutsideAngular(() => {
            const stage = this.stage().nativeElement;
            const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            const near = new IntersectionObserver(async entries => {
                this.visible = entries.at(-1)!.isIntersecting;
                cancelAnimationFrame(this.loop);
                if (!this.visible) return;
                await (this.loading ??= this.load());
                // He may have scrolled away while loading.
                if (this.quit.signal.aborted || !this.scene || !this.visible) return;
                cancelAnimationFrame(this.loop);
                if (still) return this.scene.render(0);
                this.last = performance.now();
                this.loop = requestAnimationFrame(this.step);
            }, { rootMargin: '30%' });
            near.observe(stage);

            const resize = new ResizeObserver(() => {
                this.fit();
                if (still) this.scene?.render(0);
            });
            resize.observe(stage);
            if (!still) this.listen(stage);

            this.quit.signal.addEventListener('abort', () => {
                near.disconnect();
                resize.disconnect();
                cancelAnimationFrame(this.loop);
                this.scene?.dispose();
            });
        }));
    }

    private async load(): Promise<void> {
        try {
            const { AstronautScene } = await import('./astronaut-scene');
            if (this.quit.signal.aborted) return;
            this.scene = new AstronautScene(this.canvas().nativeElement);
            this.fit();
            this.live.set(true);
        } catch {
            // The picture stays.
        }
    }

    private fit(): void {
        const { clientWidth, clientHeight } = this.stage().nativeElement;
        if (clientWidth && clientHeight) this.scene?.fit(clientWidth, clientHeight);
    }

    private listen(stage: HTMLElement): void {
        const options = { passive: true, signal: this.quit.signal };
        // His eyes follow the pointer.
        window.addEventListener('pointermove', event => {
            if (!this.visible || !this.scene) return;
            const box = stage.getBoundingClientRect();
            this.scene.look((event.clientX - box.left - box.width / 2) / box.width / 0.8, -(event.clientY - box.top - box.height * 0.3) / box.height / 0.8);
        }, options);
        // Startled into the next one.
        stage.addEventListener('click', () => this.say((this.saying() + 1) % this.languages.length, true), options);
        this.bubbles().forEach(({ nativeElement: bubble }, i) => {
            bubble.addEventListener('pointerenter', () => this.say(i), options);
        });
    }

    private say(which: number, loud = false): void {
        // Whoever joins in need not hear out the rest.
        this.queue = [];
        this.greet(which, loud);
    }

    private greet(which: number, loud = false): void {
        this.saying.set(which);
        this.hush = 1.1;
        this.scene?.say(loud);
    }

    private readonly step = (now: number) => {
        const seconds = Math.min(0.05, Math.max(0, now - this.last) / 1000);
        this.last = now;
        if (this.hush > 0 && (this.hush -= seconds) <= 0 && !this.queue.length) this.saying.set(-1);
        if (this.queue.length && this.inView()) {
            this.wait -= seconds;
            if (this.wait <= 0) {
                this.wait = TURN;
                this.greet(this.queue.shift()!);
            }
        }
        this.scene!.render(seconds);
        this.loop = requestAnimationFrame(this.step);
    };

    private inView(): boolean {
        const { top, bottom } = this.stage().nativeElement.getBoundingClientRect();
        const middle = (top + bottom) / 2;
        return middle > 0 && middle < window.innerHeight * 0.85;
    }
}
