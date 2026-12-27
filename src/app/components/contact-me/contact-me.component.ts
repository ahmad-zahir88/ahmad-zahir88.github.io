import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, effect, inject, signal, untracked, viewChild, viewChildren } from '@angular/core';
import { FlightComponent } from '../flight/flight.component';
import { card, duck, letters } from './inflatables';
import { Floater, Sea } from './sea';
import { palm, towers } from './skyline';

// Shares of the bay's height at which the two lanes of water lie.
const LANES: [number, number] = [0.62, 0.8];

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
        far: towers(7, 1600, 360, [34, 74], [90, 285], 0),
        mid: towers(21, 1600, 360, [30, 62], [58, 215], 0.3),
        near: towers(40, 1600, 360, [34, 70], [26, 120], 0.42)
    };

    protected readonly hotels = [
        { x: 250, wall: '#f58fb0', neon: '#7ff0e6' },
        { x: 372, wall: '#7fcfd0', neon: '#ff6fa8' },
        { x: 640, wall: '#ffb58c', neon: '#ff6fa8' },
        { x: 980, wall: '#c493e6', neon: '#7ff0e6' },
        { x: 1104, wall: '#f58fb0', neon: '#ffe3ad' },
        { x: 1330, wall: '#7fcfd0', neon: '#ff6fa8' }
    ];

    protected readonly groves = [
        { side: 'left', trees: [{ x: -96, path: palm(3, 235, 34) }, { x: -20, path: palm(11, 160, -16) }] },
        { side: 'right', trees: [{ x: 100, path: palm(5, 250, -40) }, { x: 34, path: palm(17, 175, 20) }, { x: -44, path: palm(29, 125, -12) }] }
    ];

    protected readonly afloat = signal(false);

    private readonly flight = inject(FlightComponent, { optional: true });
    private readonly bay = viewChild.required<ElementRef<HTMLElement>>('bay');
    private readonly far = viewChild.required<ElementRef<HTMLCanvasElement>>('far');
    private readonly near = viewChild.required<ElementRef<HTMLCanvasElement>>('near');
    private readonly anchors = viewChildren<ElementRef<HTMLAnchorElement>>('anchor');
    private readonly quit = new AbortController();
    private sea?: Sea;
    private moved = false;

    constructor() {
        const zone = inject(NgZone);
        inject(DestroyRef).onDestroy(() => this.quit.abort());

        afterNextRender(() => zone.runOutsideAngular(() => this.setAfloat()));
        effect(() => {
            if (this.flight?.landed()) untracked(() => this.sea?.splash(this.shape().mooring));
        });
    }

    // Letting go of a link after dragging it about is not a click on it.
    protected follow(event: Event): void {
        if (this.moved) event.preventDefault();
    }

    private async setAfloat(): Promise<void> {
        const [icons] = await Promise.all([
            Promise.all(this.links.map(link => picture(link.icon))),
            document.fonts.load('800 80px "Bricolage Grotesque"', this.heading).catch(() => []),
            document.fonts.load('700 16px Inter').catch(() => [])
        ]);
        if (this.quit.signal.aborted) return;

        const bay = this.bay().nativeElement;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const sea = this.sea = new Sea(this.near().nativeElement, this.far().nativeElement,
            () => this.shape(), (rise, tilt) => { if (this.flight?.landed()) this.flight.ride(rise, tilt); });

        let size = '';
        const fill = () => {
            const { clientWidth: width, clientHeight: height } = bay;
            if (size === `${width},${height}`) return;
            size = `${width},${height}`;
            sea.fill(width, height, [height * LANES[0], height * LANES[1]], this.toys(width, icons));
        };
        const resize = new ResizeObserver(fill);
        resize.observe(bay);
        this.afloat.set(true);

        const seen = new IntersectionObserver(([entry]) => {
            if (still) return;
            if (entry.isIntersecting) sea.start();
            else sea.stop();
        });
        seen.observe(bay);
        if (!still) this.listen(sea, bay);

        this.quit.signal.addEventListener('abort', () => {
            resize.disconnect();
            seen.disconnect();
            sea.stop();
        });
    }

    private listen(sea: Sea, bay: HTMLElement): void {
        const options = { passive: true, signal: this.quit.signal };
        const at = (event: PointerEvent) => {
            const box = bay.getBoundingClientRect();
            return [event.clientX - box.left, event.clientY - box.top] as const;
        };
        let holding = false;

        bay.addEventListener('pointerdown', event => {
            const [x, y] = at(event);
            this.moved = false;
            sea.move(x, y, event.timeStamp);
            holding = sea.grab(x, y);
        }, options);
        // On the window, so a throw can run off the edge of the bay.
        window.addEventListener('pointermove', event => {
            if (!holding && !bay.contains(event.target as Node)) return;
            const [x, y] = at(event);
            sea.move(x, y, event.timeStamp);
            bay.style.cursor = holding ? 'grabbing' : sea.find(x, y) ? 'grab' : '';
        }, options);
        const release = () => {
            if (!holding) return;
            holding = false;
            this.moved = sea.release();
        };
        window.addEventListener('pointerup', release, options);
        window.addEventListener('pointercancel', release, options);
    }

    private shape(): { mooring: number; sun: number } {
        const width = this.bay().nativeElement.clientWidth;
        return { mooring: width * (width < 800 ? 0.84 : 0.66), sun: width * 0.58 };
    }

    private toys(width: number, icons: HTMLImageElement[]): Floater[] {
        const phone = width < 800;
        const clamp = (low: number, value: number, high: number) => Math.max(low, Math.min(high, value));
        const type = phone ? width * 0.128 : clamp(60, width * 0.08, 150);
        const side = phone ? width * 0.175 : clamp(88, width * 0.078, 132);
        const places = phone ? [0.12, 0.32, 0.52, 0.72] : [0.13, 0.26, 0.39, 0.52];

        // Heavy, and tied down: they rock with the water but hardly travel.
        const word: Floater[] = letters(this.heading, type).map(letter => ({
            ...letter, lane: 0, x: width * 0.075 + letter.at, dip: 0.34, mass: 9, tether: 64
        }));
        const cards: Floater[] = this.links.map((link, i) => {
            const anchor = this.anchors()[i].nativeElement;
            anchor.style.width = anchor.style.height = `${side}px`;
            return {
                ...card(link.name, icons[i], side), lane: 1, x: width * places[i], dip: 0.38, mass: 1,
                lean: [-0.09, 0.07, -0.05, 0.1][i], link: anchor
            };
        });
        const ducky: Floater = {
            ...duck(side * (phone ? 1.35 : 1.5)), lane: 1, x: width * (phone ? 0.87 : 0.79), dip: 0.33, mass: 1.5
        };
        return [...word, ...cards, ducky];
    }
}

async function picture(src: string): Promise<HTMLImageElement> {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
}
