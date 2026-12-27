import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, effect, inject, signal, untracked, viewChild, viewChildren } from '@angular/core';
import { FlightComponent } from '../flight/flight.component';
import { card, duck, letters } from './inflatables';
import { Floater, Sea } from './sea';
import { AHEAD, BEHIND, blocks, windows } from './skyline';

// Shares of the pool's height at which the two lanes of water lie, and the deck.
const LANES: [number, number] = [0.605, 0.765];
const DECK = 0.92;

@Component({
    selector: 'app-contact-me',
    templateUrl: './contact-me.component.html',
    styleUrl: './contact-me.component.scss'
})
export class ContactMeComponent {
    protected readonly heading = 'Contact me';

    protected readonly links = [
        { name: 'Email', href: 'mailto:ahmadzahir88@gmail.com', icon: 'assets/email.svg', external: false },
        { name: 'LinkedIn', href: 'https://linkedin.com/in/ahmadzahir88', icon: 'assets/linkedin.png', external: true },
        { name: 'GitHub', href: 'https://github.com/ahmad-zahir88', icon: 'assets/github.png', external: true },
        { name: 'Instagram', href: 'https://instagram.com/ahmadzahir88', icon: 'assets/instagram.png', external: true }
    ];

    // Percentages of the way down; the ones in front pass over the rocket.
    protected readonly clouds = [
        { left: 6, top: 47, width: 17, front: false },
        { left: 82, top: 56, width: 12, front: false },
        { left: 37, top: 67, width: 18, front: true },
        { left: 18, top: 78, width: 11, front: false },
        { left: 74, top: 88, width: 18, front: true },
        { left: -4, top: 97, width: 15, front: false }
    ];

    protected readonly city = {
        behind: blocks(BEHIND),
        ahead: blocks(AHEAD),
        windows: windows(AHEAD[1], 2, 2) + windows(AHEAD[3], 2, 3) + windows(AHEAD[6], 3, 2)
    };

    protected readonly afloat = signal(false);

    private readonly flight = inject(FlightComponent, { optional: true });
    private readonly pool = viewChild.required<ElementRef<HTMLElement>>('pool');
    private readonly water = viewChild.required<ElementRef<HTMLCanvasElement>>('water');
    private readonly anchors = viewChildren<ElementRef<HTMLAnchorElement>>('anchor');
    private readonly quit = new AbortController();
    private sea?: Sea;
    private moved = false;

    constructor() {
        const zone = inject(NgZone);
        inject(DestroyRef).onDestroy(() => this.quit.abort());

        afterNextRender(() => zone.runOutsideAngular(() => this.setAfloat()));
        effect(() => {
            if (this.flight?.landed()) untracked(() => this.sea?.splash(this.mooring()));
        });
    }

    // Letting go of a link after dragging it about is not a click on it.
    protected follow(event: Event): void {
        if (this.moved) event.preventDefault();
    }

    private async setAfloat(): Promise<void> {
        const [icons] = await Promise.all([
            Promise.all(this.links.map(link => picture(link.icon))),
            document.fonts.load('800 80px "Bricolage Grotesque"', this.heading).catch(() => [])
        ]);
        if (this.quit.signal.aborted) return;

        const pool = this.pool().nativeElement;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const sea = this.sea = new Sea(this.water().nativeElement, () => this.mooring(),
            (rise, tilt) => { if (this.flight?.landed()) this.flight.ride(rise, tilt); });

        let size = '';
        const fill = () => {
            const { clientWidth: width, clientHeight: height } = pool;
            if (size === `${width},${height}`) return;
            size = `${width},${height}`;
            sea.fill(width, height, [height * LANES[0], height * LANES[1]], height * DECK, this.toys(width, icons));
        };
        const resize = new ResizeObserver(fill);
        resize.observe(pool);
        this.afloat.set(true);

        const seen = new IntersectionObserver(([entry]) => {
            if (still) return;
            if (entry.isIntersecting) sea.start();
            else sea.stop();
        });
        seen.observe(pool);
        if (!still) this.listen(sea, pool);

        this.quit.signal.addEventListener('abort', () => {
            resize.disconnect();
            seen.disconnect();
            sea.stop();
        });
    }

    private listen(sea: Sea, pool: HTMLElement): void {
        const options = { passive: true, signal: this.quit.signal };
        const at = (event: PointerEvent) => {
            const box = pool.getBoundingClientRect();
            return [event.clientX - box.left, event.clientY - box.top] as const;
        };
        let holding = false;

        pool.addEventListener('pointerdown', event => {
            const [x, y] = at(event);
            this.moved = false;
            sea.move(x, y, event.timeStamp);
            holding = sea.grab(x, y);
        }, options);
        // On the window, so a throw can run off the edge of the pool.
        window.addEventListener('pointermove', event => {
            if (!holding && !pool.contains(event.target as Node)) return;
            const [x, y] = at(event);
            sea.move(x, y, event.timeStamp);
            const under = holding ? null : sea.hover(x, y);
            pool.style.cursor = holding ? 'grabbing' : under === 'link' ? 'pointer' : under ? 'grab' : '';
        }, options);
        const release = () => {
            if (!holding) return;
            holding = false;
            this.moved = sea.release();
        };
        window.addEventListener('pointerup', release, options);
        window.addEventListener('pointercancel', release, options);
    }

    // Where the rocket comes down, across the pool.
    private mooring(): number {
        const width = this.pool().nativeElement.clientWidth;
        return width * (width < 800 ? 0.88 : 0.64);
    }

    private toys(width: number, icons: HTMLImageElement[]): Floater[] {
        const phone = width < 800;
        const clamp = (low: number, value: number, high: number) => Math.max(low, Math.min(high, value));
        const type = phone ? width * 0.108 : clamp(52, width * 0.066, 112);
        const side = clamp(56, width * 0.062, 96);
        const places = phone ? [0.11, 0.295, 0.48, 0.665] : [0.12, 0.24, 0.36, 0.48];

        // Heavy, and tied down: they rock with the water but hardly travel. Each
        // sits a little out of step with the next, as they always have.
        const word: Floater[] = letters(this.heading, type).map((letter, i) => ({
            ...letter, lane: 0, x: width * (phone ? 0.2 : 0.135) + letter.at, dip: 0.2 + (i % 2) * 0.07, mass: 9, tether: 64,
            lean: [-0.03, 0.04, -0.02, 0.05, -0.04, 0.02, -0.03, 0.04, -0.02][i]
        }));
        const cards: Floater[] = this.links.map((_, i) => {
            const anchor = this.anchors()[i].nativeElement;
            anchor.style.width = anchor.style.height = `${side}px`;
            return {
                ...card(icons[i], side), lane: 1, x: width * places[i], dip: 0.22, mass: 1,
                lean: i % 2 ? 0.105 : -0.105, link: anchor
            };
        });
        const ring: Floater = {
            ...duck(phone ? width * 0.22 : clamp(130, width * 0.135, 200)), lane: 1, x: width * (phone ? 0.875 : 0.74), dip: 0.3, mass: 1.6
        };
        return [...word, ...cards, ring];
    }
}

async function picture(src: string): Promise<HTMLImageElement> {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
}
