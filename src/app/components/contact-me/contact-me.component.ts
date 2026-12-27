import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, effect, inject, signal, untracked, viewChild, viewChildren } from '@angular/core';
import { gsap } from 'gsap';
import { FlightComponent } from '../flight/flight.component';
import { Homeward } from '../homeward/homeward.component';
import { ball, card, doughnut, duck, letters, lilo } from './inflatables';
import { Floater, Pool } from './pool';
import { isSmallScreen } from '../../small-screen';
import { AHEAD, BEHIND, blocks, windows } from './skyline';
import { Water } from './water';

// Shares of the section's height at which the water begins and the deck does.
const EDGE = 0.52;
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
    // Whether there is anything to play with, and whether to give the secret away.
    protected readonly playful = signal(false);
    protected readonly hint = signal(false);

    protected readonly flight = inject(FlightComponent, { optional: true });
    private readonly basin = viewChild.required<ElementRef<HTMLElement>>('basin');
    private readonly surface = viewChild.required<ElementRef<HTMLCanvasElement>>('surface');
    private readonly afloatOn = viewChild.required<ElementRef<HTMLCanvasElement>>('floats');
    private readonly anchors = viewChildren<ElementRef<HTMLAnchorElement>>('anchor');
    private readonly board = viewChild.required<ElementRef<HTMLElement>>('board');
    private readonly grip = viewChild.required<ElementRef<HTMLElement>>('grip');
    private readonly homeward = inject(Homeward);
    private presses = 0;
    private readonly quit = new AbortController();
    private pool?: Pool;
    private still = false;
    private moved = false;

    constructor() {
        const zone = inject(NgZone);
        inject(DestroyRef).onDestroy(() => this.quit.abort());

        afterNextRender(() => zone.runOutsideAngular(() => this.setAfloat()));
        effect(() => {
            if (!this.flight?.landed()) return;
            untracked(() => {
                const { x, y } = this.mooring();
                if (this.still) this.pool?.draw();
                else this.pool?.splash(x, y);
            });
        });
    }

    // Letting go of a link after dragging it about is not a click on it.
    protected follow(event: Event): void {
        // One made with the keyboard always is; it has no `detail`.
        if (this.moved && (event as MouseEvent).detail) event.preventDefault();
    }

    // The diving board gives under a push. Three of them earn a hint.
    protected press(event: Event): void {
        // The rocket cannot be dragged with a keyboard, so once the hint is
        // out the next press does it.
        const rocket = this.hint() && !(event as MouseEvent).detail && this.flight?.landed() && this.pool?.keep();
        if (rocket) return this.windUp(this.pool!, rocket.x, rocket.y);
        this.bounce(16);
        if (++this.presses === 3) this.hint.set(true);
    }

    private bounce(dip: number): void {
        const plank = this.board().nativeElement.querySelector('.plank');
        gsap.timeline({ defaults: { overwrite: true } })
            .to(plank, { '--dip': dip, duration: 0.09, ease: 'power2.out' })
            .to(plank, { '--dip': 0, duration: 1.2, ease: 'elastic.out(1.2, 0.22)' });
    }

    // The rocket has been let go here: is it on the board?
    private catch(pool: Pool, x: number, y: number): boolean {
        const tall = this.flight!.stature();
        const box = this.board().nativeElement.getBoundingClientRect();
        const basin = this.basin().nativeElement.getBoundingClientRect();
        const feet = y + tall * 0.32 + basin.top;
        const over = x + basin.left;
        if (!this.homeward.send || over < box.left - 24 || over > box.right + 24 || feet < box.top - tall * 0.35 || feet > box.bottom + tall * 0.3) return false;
        this.windUp(pool, x, y);
        return true;
    }

    // It stands on the tip of the board, which bends under the weight and
    // throws it back to the top of the page.
    private windUp(pool: Pool, x: number, y: number): void {
        const tall = this.flight!.stature();
        const plank = this.board().nativeElement.querySelector<HTMLElement>('.plank')!;
        const tip = plank.querySelector<HTMLElement>('.tip')!;
        const at = { x, y, stood: 0 };
        const stand = () => {
            const end = tip.getBoundingClientRect();
            const home = this.basin().nativeElement.getBoundingClientRect();
            const toX = end.left + end.width / 2 - home.left;
            const toY = end.top + end.height * 0.6 - home.top - tall * 0.32;
            at.x = x + (toX - x) * at.stood;
            at.y = y + (toY - y) * at.stood;
            pool.carry(at.x, at.y);
        };
        // No scrolling off while it is being wound up.
        document.documentElement.style.overflow = 'hidden';
        this.hint.set(false);
        gsap.killTweensOf(plank);
        gsap.timeline({ onUpdate: stand })
            .to(at, { stood: 1, duration: 0.4, ease: 'power2.inOut' })
            .to(plank, { '--dip': 9, duration: 0.18, ease: 'power2.out' })
            .to(plank, { '--dip': -3, duration: 0.24, ease: 'sine.inOut' })
            .to(plank, { '--dip': 15, duration: 0.3, ease: 'sine.inOut' })
            .to(plank, { '--dip': -5, duration: 0.26, ease: 'sine.inOut' })
            .to(plank, { '--dip': 26, duration: 0.42, ease: 'power2.inOut' })
            .to(plank, { '--dip': -8, duration: 0.09, ease: 'power3.in' })
            .call(() => {
                const home = this.basin().nativeElement.getBoundingClientRect();
                void this.homeward.send!({ x: at.x + home.left, y: at.y + home.top, height: tall }).then(() => pool.reset());
                this.bounce(20);
            });
    }

    private async setAfloat(): Promise<void> {
        const [icons] = await Promise.all([
            Promise.all(this.links.map(link => picture(link.icon))),
            document.fonts.load('800 80px "Bricolage Grotesque"', this.heading).catch(() => []),
            document.fonts.load('600 16px Inter').catch(() => [])
        ]);
        if (this.quit.signal.aborted) return;

        const basin = this.basin().nativeElement;
        this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const pool: Pool = this.pool = new Pool(this.afloatOn().nativeElement, this.fillWater(),
            {
                aboard: () => !!this.flight?.landed(),
                ride: (at, from, tilt, out) => {
                    this.flight?.ride({ ...from, tilt, out });
                    this.grip().nativeElement.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
                },
                catch: (x, y) => this.catch(pool, x, y)
            });

        let size = '';
        const resize = new ResizeObserver(() => {
            const { clientWidth: width, clientHeight: height } = basin;
            if (size === `${width},${height}`) return;
            size = `${width},${height}`;
            pool.fill({ width, top: height * EDGE, bottom: height * DECK }, this.toys(width, height, icons));
        });
        resize.observe(basin);
        this.afloat.set(true);

        const seen = new IntersectionObserver(entries => {
            if (this.still) return;
            if (entries.at(-1)!.isIntersecting) pool.start();
            else pool.stop();
        });
        seen.observe(basin);
        if (!this.still) {
            this.listen(pool, basin);
            this.playful.set(true);
        }

        this.quit.signal.addEventListener('abort', () => {
            resize.disconnect();
            seen.disconnect();
            pool.stop();
        });
    }

    private fillWater(): Water | null {
        try {
            return new Water(this.surface().nativeElement);
        } catch {
            return null;
        }
    }

    private listen(pool: Pool, basin: HTMLElement): void {
        const options = { passive: true, signal: this.quit.signal };
        const at = (event: PointerEvent) => {
            const box = basin.getBoundingClientRect();
            return [event.clientX - box.left, event.clientY - box.top] as const;
        };
        let holding = false;

        basin.addEventListener('pointerdown', event => {
            const [x, y] = at(event);
            this.moved = false;
            if (event.button || event.ctrlKey || (event.target as Element).closest('.board')) return;
            pool.move(x, y, event.timeStamp);
            holding = pool.grab(x, y);
        }, options);
        // On the window, so a throw can run off the edge of the pool.
        window.addEventListener('pointermove', event => {
            if (!holding && !basin.contains(event.target as Node)) return pool.leave();
            const [x, y] = at(event);
            pool.move(x, y, event.timeStamp);
            const under = holding ? null : pool.hover(x, y);
            basin.style.cursor = holding ? 'grabbing' : under === 'link' ? 'pointer' : under ? 'grab' : '';
        }, options);
        const release = () => {
            if (!holding) return;
            holding = false;
            basin.style.cursor = '';
            this.moved = pool.release();
        };
        window.addEventListener('pointerup', release, options);
        window.addEventListener('pointercancel', release, options);
    }

    // Where the water meets the rocket. Matches `#mark-land` in the styles.
    private mooring(): { x: number; y: number } {
        const { clientWidth: width, clientHeight: height } = this.basin().nativeElement;
        return { x: width * (isSmallScreen() ? 0.88 : 0.64), y: height * 0.605 };
    }

    private toys(width: number, height: number, icons: HTMLImageElement[]): Floater[] {
        const phone = isSmallScreen();
        const clamp = (low: number, value: number, high: number) => Math.max(low, Math.min(high, value));
        const type = phone ? width * 0.098 : clamp(52, width * 0.066, 112);
        const side = phone ? width * 0.205 : clamp(88, width * 0.08, 124);

        // Each letter sits a little out of step with the next, as they always have.
        const word: Floater[] = letters(this.heading, type).map((letter, i) => ({
            ...letter, kind: 'letter', x: width * (phone ? 0.2 : 0.135) + letter.at, y: height * 0.585 + (i % 2) * type * 0.05,
            dip: 0.13, lean: [-0.03, 0.04, -0.02, 0.05, -0.04, 0.02, -0.03, 0.04, -0.02][i]
        }));
        const cards: Floater[] = this.links.map((link, i) => {
            const anchor = this.anchors()[i].nativeElement;
            anchor.style.width = anchor.style.height = `${side + 10}px`;
            return {
                ...card(link.name, icons[i], side), kind: 'link', link: anchor,
                x: width * (phone ? 0.13 + i * 0.2465 : 0.135 + i * 0.125), y: height * (phone ? 0.725 : 0.765), dip: 0.1,
                lean: i % 2 ? 0.07 : -0.07
            };
        });
        const tall = this.flight?.stature() ?? 0;
        const moored = this.mooring();
        const grip = this.grip().nativeElement;
        grip.style.width = `${tall * 0.44}px`;
        grip.style.height = `${tall}px`;
        const rocket: Floater = {
            ...duck(1), width: tall * 0.44, height: tall, kind: 'rocket', x: moored.x, y: moored.y - tall * 0.21, dip: 0.29, lean: 0
        };
        const rest: Floater[] = [
            { ...ball(phone ? width * 0.15 : clamp(64, width * 0.062, 92)), kind: 'toy', x: width * (phone ? 0.62 : 0.9), y: height * (phone ? 0.86 : 0.63), dip: 0.2, lean: 0.1 },
            { ...doughnut(phone ? width * 0.21 : clamp(100, width * 0.095, 142)), kind: 'toy', x: width * (phone ? 0.12 : 0.61), y: height * 0.86, dip: 0.14, lean: 0 }
        ];
        // No room for a bed on a phone.
        if (!phone) rest.push({ ...lilo(clamp(140, width * 0.14, 210)), kind: 'toy', x: width * 0.78, y: height * 0.87, dip: 0.12, lean: -0.03 });
        const ring: Floater = {
            ...duck(phone ? width * 0.3 : clamp(130, width * 0.135, 200)), kind: 'toy',
            x: width * (phone ? 0.34 : 0.76), y: height * (phone ? 0.85 : 0.72), dip: 0.13, lean: 0
        };
        return [...word, ...cards, ring, ...rest, rocket];
    }
}

async function picture(src: string): Promise<HTMLImageElement> {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
}
