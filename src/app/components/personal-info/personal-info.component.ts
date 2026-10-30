import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface Star {
    x: number;
    y: number;
    size: number;
}

// Sky colours from noon to night; the last one matches the CV section below.
const SKY = ['#ffd707', '#f2a541', '#c4566e', '#5b3a5e', '#352e2e'];

@Component({
    selector: 'app-personal-info',
    templateUrl: './personal-info.component.html',
    styleUrls: ['./personal-info.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class PersonalInfoComponent implements AfterViewInit, OnDestroy {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly zone = inject(NgZone);
    private mm?: gsap.MatchMedia;

    @ViewChild('stage') stage!: ElementRef<HTMLElement>;

    // Deterministic scatter so the night sky is the same on every visit.
    readonly stars: Star[] = Array.from({ length: 18 }, (_, i) => ({
        x: (i * 37 + 11) % 96 + 2,
        y: (i * 23 + 7) % 48 + 4,
        size: i % 5 === 0 ? 4 : 2
    }));

    ngAfterViewInit(): void {
        this.zone.runOutsideAngular(() => {
            this.mm = gsap.matchMedia();
            // Reduced-motion visitors keep the static stacked layout.
            this.mm.add('(prefers-reduced-motion: no-preference)', () => {
                const hostEl = this.host.nativeElement;
                hostEl.classList.add('motion');

                const q = gsap.utils.selector(this.stage.nativeElement);
                const tl = gsap.timeline({
                    defaults: { ease: 'none' },
                    scrollTrigger: {
                        trigger: hostEl,
                        start: 'top top',
                        end: 'bottom bottom',
                        scrub: 0.6,
                        invalidateOnRefresh: true
                    }
                });
                const below = () => window.innerHeight;

                // Noon: the name holds, then lifts away as the hills rise.
                tl.to(q('.scroll-hint'), { autoAlpha: 0, duration: 0.3 }, 0)
                  .to(q('#beat-day'), { yPercent: -12, autoAlpha: 0, duration: 1.2, ease: 'power1.in' }, 1)
                  .fromTo(q('#far-hill'), { yPercent: 100 }, { yPercent: 0, duration: 2, ease: 'power2.out' }, 1)
                  .fromTo(q('#near-hill'), { yPercent: 100 }, { yPercent: 0, duration: 2, ease: 'power2.out' }, 1.4)
                  .to(q('#sun'), { yPercent: 40, duration: 2 }, 1)

                // Afternoon: About me sits fully in frame long enough to read.
                  .fromTo(q('#beat-about'), { autoAlpha: 0, y: 32 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 3.2)
                  .to(q('#beat-about'), { autoAlpha: 0, y: -24, duration: 0.7, ease: 'power1.in' }, 5.6)

                // Sunset into night.
                  .to(this.stage.nativeElement, { keyframes: SKY.slice(1).map(c => ({ backgroundColor: c })), duration: 2.6 }, 5.6)
                  .to(q('#sun'), { y: below, duration: 2 }, 5.6)
                  .to(q('#far-hill'), { backgroundColor: '#24402f', duration: 2 }, 6)
                  .to(q('#near-hill'), { backgroundColor: '#16271d', duration: 2 }, 6)
                  .fromTo(q('#moon'), { y: below }, { y: 0, duration: 2, ease: 'power2.out' }, 6.6)
                  .fromTo(q('.star'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 1, stagger: { each: 0.05, from: 'random' } }, 7)

                // Night: the closing line arrives once the sky is dark enough for white text.
                  .fromTo(q('#beat-night'), { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 8.2)
                // The hills sink away so the night sky runs straight into the CV section.
                  .to(q('.hill'), { yPercent: 100, duration: 1.4, ease: 'power1.in' }, 8.8);

                return () => hostEl.classList.remove('motion');
            });
        });
    }

    ngOnDestroy(): void {
        this.mm?.revert();
    }
}
