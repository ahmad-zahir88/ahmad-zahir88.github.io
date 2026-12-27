import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

// A golden record drifting through space, with a hello in every language spoken.
@Component({
    selector: 'app-record',
    templateUrl: './record.component.html',
    styleUrl: './record.component.scss',
    host: { role: 'region', 'aria-labelledby': 'languages-heading' }
})
export class RecordComponent {
    // Read across: the ones from home go on the left, the learnt ones on the right.
    protected readonly languages = [
        { code: 'id', name: 'Indonesian', hello: 'Halo', level: 'Native' },
        { code: 'en', name: 'English', hello: 'Hello', level: 'Proficient' },
        { code: 'jv', name: 'Javanese', hello: 'Sugeng rawuh', level: 'Native' },
        { code: 'ar', name: 'Arabic', hello: 'مرحبا', level: 'Intermediate' },
        { code: 'ms', name: 'Malay', hello: 'Apa khabar', level: 'Advanced' },
        { code: 'fr', name: 'French', hello: 'Bonjour', level: 'Intermediate' }
    ];

    protected readonly grooves = Array.from({ length: 19 }, (_, i) => 84 + i * 6);

    protected readonly rays = Array.from({ length: 14 }, (_, i) => ({
        turn: i * 360 / 14 + (i * 37) % 11,
        from: 80,
        to: 118 + (i * 53) % 68,
        dash: ['14 5 3 5', '22 6', '8 5', '30 5 4 5'][i % 4]
    }));

    private readonly disc = viewChild.required<ElementRef<HTMLElement>>('disc');

    constructor() {
        const zone = inject(NgZone);
        const destroyRef = inject(DestroyRef);

        afterNextRender(() => zone.runOutsideAngular(() => {
            const disc = this.disc().nativeElement;
            const mm = gsap.matchMedia();
            // Turned by the page as it goes by, and by hand.
            mm.add('(prefers-reduced-motion: no-preference)', () => {
                gsap.fromTo(disc, { rotation: -80 }, {
                    rotation: 110, ease: 'none',
                    scrollTrigger: { trigger: disc.parentElement, start: 'top bottom', end: 'bottom top', scrub: 0.8 }
                });
                const svg = disc.firstElementChild!;
                const whirl = () => gsap.to(svg, { rotation: '+=540', transformOrigin: '50% 50%', duration: 3.2, ease: 'power3.out', overwrite: true });
                disc.addEventListener('click', whirl);
                return () => disc.removeEventListener('click', whirl);
            });
            destroyRef.onDestroy(() => mm.revert());
        }));
    }
}
