import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface Star {
    x: number;
    y: number;
    size: number;
}

// Sky colours on the way up; the last one matches the CV section below.
const ASCENT = ['#f0b23a', '#9a5f45', '#4d3b3a', '#352e2e'];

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

    // Deterministic scatter so the sky is the same on every visit.
    readonly stars: Star[] = Array.from({ length: 28 }, (_, i) => ({
        x: (i * 37 + 11) % 96 + 2,
        y: (i * 29 + 7) % 96 + 2,
        size: i % 6 === 0 ? 4 : 2
    }));

    // Horizontal drift of each smoke puff at liftoff, in rocket widths.
    readonly puffs = [-1.4, -0.9, -0.4, 0.4, 0.9, 1.4];

    ngAfterViewInit(): void {
        this.zone.runOutsideAngular(() => {
            this.mm = gsap.matchMedia();
            // Reduced-motion visitors keep the static stacked layout.
            this.mm.add('(prefers-reduced-motion: no-preference)', () => {
                const hostEl = this.host.nativeElement;
                hostEl.classList.add('motion');

                const q = gsap.utils.selector(this.stage.nativeElement);
                const screen = () => window.innerHeight;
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

                // On the pad: the name gives way to About me.
                tl.to(q('.scroll-hint'), { autoAlpha: 0, duration: 0.3 }, 0)
                  .to(q('#beat-day'), { yPercent: -12, autoAlpha: 0, duration: 1.2, ease: 'power1.in' }, 1)
                  .fromTo(q('#beat-about'), { autoAlpha: 0, y: 32 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 2.2)
                  .to(q('#beat-about'), { autoAlpha: 0, y: 24, duration: 0.6, ease: 'power1.in' }, 4.2)

                // Ignition.
                  .fromTo(q('#flame'), { scale: 0 }, { scale: 1, transformOrigin: '50% 0%', duration: 0.4, ease: 'power2.out' }, 4.5)
                  .fromTo(q('.puff'),
                      { scale: 0.2, autoAlpha: 0.9, xPercent: 0 },
                      { scale: 2.4, autoAlpha: 0, xPercent: i => this.puffs[i] * 160, duration: 1.4, ease: 'power2.out', stagger: 0.04 }, 4.6)
                  .to(q('#rocket svg'), { x: 1.5, duration: 0.05, repeat: 9, yoyo: true }, 4.6)

                // Liftoff: the camera rides with the rocket, so the world falls away beneath it.
                  .to(q('#rocket'), { y: () => -screen() * 0.12, duration: 1.6, ease: 'power2.inOut' }, 5)
                  .to(q('#near-hill'), { yPercent: 110, duration: 2.2, ease: 'power2.in' }, 5.1)
                  .to(q('#far-hill'), { yPercent: 110, duration: 2.6, ease: 'power2.in' }, 5.1)
                  .to(q('#sun'), { y: () => screen() * 1.3, duration: 3.2, ease: 'power1.in' }, 5.1)
                  .to(this.stage.nativeElement, { keyframes: ASCENT.map(c => ({ backgroundColor: c })), duration: 2.8 }, 5.2)

                // Space: stars stream past to sell the speed.
                  .fromTo(q('#stars'), { autoAlpha: 0, y: () => -screen() * 0.4 }, { autoAlpha: 1, y: 0, duration: 1.4, ease: 'power1.out' }, 6.2)
                  .to(q('#stars'), { y: () => screen() * 0.35, duration: 3 }, 7.6)
                  .fromTo(q('#beat-night'), { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 7.8)

                // The rocket climbs out of frame as the CV section arrives.
                  .to(q('#rocket'), { y: () => -screen() * 1.1, duration: 1.4, ease: 'power2.in' }, 9.2);

                return () => hostEl.classList.remove('motion');
            });
        });
    }

    ngOnDestroy(): void {
        this.mm?.revert();
    }
}
