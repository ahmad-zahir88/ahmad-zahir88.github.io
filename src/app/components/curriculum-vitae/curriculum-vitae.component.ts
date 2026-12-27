import { Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AreaComponent } from '../area/area.component';
import { LanguagesComponent } from '../languages/languages.component';
import { AREAS } from './areas';

gsap.registerPlugin(ScrollTrigger);

@Component({
    selector: 'app-curriculum-vitae',
    templateUrl: './curriculum-vitae.component.html',
    styleUrl: './curriculum-vitae.component.scss',
    imports: [AreaComponent, LanguagesComponent]
})
export class CurriculumVitaeComponent {
    protected readonly areas = AREAS;

    // Whoever has landed once needs no telling.
    protected readonly landed = signal(false);

    // The bright ones are where each degree starts and where they end.
    protected readonly stars = [
        { x: 110, y: 170, size: 2.6 }, { x: 330, y: 118, size: 1.1 }, { x: 560, y: 212, size: 1.3 }, { x: 740, y: 140, size: 1 },
        { x: 434, y: 360, size: 2.6 }, { x: 610, y: 292, size: 1.2 }, { x: 780, y: 338, size: 1 },
        { x: 920, y: 214, size: 2.6 }, { x: 1080, y: 150, size: 3.2 }
    ];

    private readonly chart = viewChild.required<ElementRef<HTMLElement>>('chart');

    constructor() {
        const zone = inject(NgZone);
        const destroyRef = inject(DestroyRef);

        afterNextRender(() => zone.runOutsideAngular(() => {
            const chart = this.chart().nativeElement;
            const mm = gsap.matchMedia();
            // The rocket joins up the stars as it passes over them.
            mm.add('(prefers-reduced-motion: no-preference)', () => {
                gsap.fromTo(chart.querySelectorAll('.lines path'),
                    { strokeDashoffset: 1 },
                    { strokeDashoffset: 0, autoRound: false, ease: 'none', scrollTrigger: { trigger: chart, start: 'top 52%', end: 'top 8%', scrub: 0.7 } });
            });
            destroyRef.onDestroy(() => mm.revert());
        }));
    }
}
