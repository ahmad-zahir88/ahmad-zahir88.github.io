import { Component, ElementRef, Injectable, inject, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { RocketComponent } from '../rocket/rocket.component';
import { SmokeComponent } from '../smoke/smoke.component';

// The middle of the rocket on the screen, and its height.
export interface Liftoff {
    x: number;
    y: number;
    height: number;
}

// Joins the two ends of the page: the pool sends the rocket up, and the
// opening takes over once it is back at the top.
@Injectable({ providedIn: 'root' })
export class Homeward {
    flying = false;
    // Set by the opening while it has scenes to go back to.
    arrive?: () => void;
    send?: (from: Liftoff) => Promise<void>;
}

// Flies the rocket from the end of the page back to its beginning, taking the
// view along. Lies over everything, as the page's own rockets stay where they are.
@Component({
    selector: 'app-homeward',
    template: `
        <app-smoke />
        <div class="craft" #craft><app-rocket /></div>
    `,
    styles: `
        :host{
            position: fixed;
            inset: 0;
            z-index: 20;
            overflow: clip;
            pointer-events: none;
            visibility: hidden;
        }

        :host(.flying){
            visibility: visible;
        }

        app-smoke{
            position: absolute;
            inset: 0;
        }

        .craft{
            position: absolute;
            top: 0;
            left: 0;
            aspect-ratio: 120 / 270;
        }
    `,
    host: { 'aria-hidden': 'true' },
    imports: [RocketComponent, SmokeComponent]
})
export class HomewardComponent {
    private readonly homeward = inject(Homeward);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly craft = viewChild.required<ElementRef<HTMLElement>>('craft');
    private readonly smoke = viewChild.required(SmokeComponent);

    constructor() {
        this.homeward.send = from => this.fly(from);
    }

    private fly(from: Liftoff): Promise<void> {
        const root = document.documentElement;
        const craft = this.craft().nativeElement;
        const smoke = this.smoke();
        const bottom = window.scrollY;
        const at = { x: from.x, y: from.y, scroll: 0 };
        const wide = from.height * 120 / 270;
        let seen = bottom;

        this.homeward.flying = true;
        // The rockets on the page stay out of sight meanwhile.
        root.classList.add('homing');
        root.style.overflow = 'hidden';
        this.host.classList.add('flying');
        craft.style.height = `${from.height}px`;
        void smoke.warm();

        const draw = () => {
            window.scrollTo({ top: bottom * (1 - at.scroll), behavior: 'instant' });
            const climbed = seen - window.scrollY;
            seen = window.scrollY;
            craft.style.transform = `translate(${at.x - wide / 2}px, ${at.y - from.height / 2}px)`;
            smoke.shift(0, climbed * 0.35);
            for (let i = 0; i < 3; i++) {
                const side = Math.random() * 2 - 1;
                smoke.blow({
                    x: at.x + side * wide * 0.08, y: at.y + from.height * 0.46 + Math.random() * climbed * 0.35,
                    vx: side * wide * 0.5, vy: wide * (2 + Math.random()),
                    size: wide * (0.22 + Math.random() * 0.2), life: 0.6 + Math.random() * 0.5, heat: 1
                });
            }
        };

        return new Promise(done => {
            gsap.timeline({
                onUpdate: draw,
                onComplete: () => {
                    this.host.classList.remove('flying');
                    root.style.overflow = '';
                    this.homeward.flying = false;
                    this.homeward.arrive?.();
                    // Once the opening has put its own rocket behind the hill.
                    gsap.delayedCall(1.6, () => root.classList.remove('homing'));
                    done();
                }
            })
                .to(at, { y: window.innerHeight * 0.4, duration: 1, ease: 'power3.out' }, 0)
                .to(at, { x: window.innerWidth / 2, duration: 2.4, ease: 'power2.inOut' }, 0.2)
                .to(at, { scroll: 1, duration: 4.6, ease: 'power2.inOut' }, 0.15)
                .to(at, { y: -from.height, duration: 0.9, ease: 'power2.in' }, 4);
        });
    }
}
