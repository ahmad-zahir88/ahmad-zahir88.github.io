import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { gsap } from 'gsap';
import { Observer } from 'gsap/Observer';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AWS_SECURITY, Certificate } from '../curriculum-vitae/areas';
import { Homeward } from '../homeward/homeward.component';
import { PatchComponent } from '../patch/patch.component';
import { RocketComponent } from '../rocket/rocket.component';
import { SmokeComponent } from '../smoke/smoke.component';
import { isSmallScreen } from '../../small-screen';

gsap.registerPlugin(Observer, ScrollTrigger);

interface Cloud {
    top: number;      // % of the screen height
    width: number;    // vw
    duration: number; // seconds to cross the sky once
    offset: number;   // how far across (0-1) it already is on load
}

// Sky colours on the way up; the last one matches the CV section below.
const ASCENT = ['#5f9dd0', '#36578a', '#2f3557', '#2a2740'];

// Scenes the intro steps through, one per scroll gesture.
const SCENES = ['sky', 'hills', 'rocket'];

// Wheel events closer together than this belong to the same gesture
// (including trackpad momentum), so a hard flick still moves one scene.
const GESTURE_GAP_MS = 180;

// Someone still turning the wheel this long after a scene has settled wants the
// next one, even without a pause in between.
const REST_MS = 700;

@Component({
    selector: 'app-personal-info',
    templateUrl: './personal-info.component.html',
    styleUrls: ['./personal-info.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [PatchComponent, RocketComponent, SmokeComponent]
})
export class PersonalInfoComponent implements AfterViewInit, OnDestroy {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly zone = inject(NgZone);
    private readonly homeward = inject(Homeward);
    private mm?: gsap.MatchMedia;

    @ViewChild('stage') stage!: ElementRef<HTMLElement>;
    @ViewChild(SmokeComponent) smoke!: SmokeComponent;

    // Set while there is a rocket to raise.
    private ignite?: () => void;

    protected readonly badges: (Pick<Certificate, 'name' | 'patch'> & { url?: string })[] = [
        {
            name: 'INTP', url: 'https://www.16personalities.com/intp-personality',
            patch: { above: 'PERSONALITY', below: 'TYPE', motif: 'word', word: 'INTP', field: '#6b3f8f', edge: '#ffe066', thread: '#fff3d6' }
        },
        AWS_SECURITY,
        {
            name: '4+ years in software',
            patch: { above: 'YEARS IN', below: 'SOFTWARE', motif: 'word', word: '4+', field: '#b8352f', edge: '#fff3d6', thread: '#fff3d6' }
        }
    ];

    // Weighted to the left on load to balance the sun on the right.
    readonly cloudLayers: { name: string; clouds: Cloud[] }[] = [
        { name: 'far', clouds: [
            { top: 12, width: 8, duration: 170, offset: 0.2 },
            { top: 29, width: 6, duration: 190, offset: 0.42 },
            { top: 8, width: 7, duration: 180, offset: 0.9 }
        ] },
        { name: 'near', clouds: [
            { top: 18, width: 17, duration: 95, offset: 0.27 },
            { top: 36, width: 12, duration: 115, offset: 0.62 },
            { top: 5, width: 14, duration: 105, offset: 0.04 }
        ] }
    ];

    ngAfterViewInit(): void {
        this.zone.runOutsideAngular(() => {
            this.mm = gsap.matchMedia();
            // Reduced-motion visitors get the still scene and normal scrolling.
            this.mm.add('(prefers-reduced-motion: no-preference)', () => this.setUpMotion());
        });
    }

    ngOnDestroy(): void {
        this.mm?.revert();
    }

    // The red button.
    protected press(): void {
        this.zone.runOutsideAngular(() => this.ignite?.());
    }

    private setUpMotion(): () => void {
        const hostEl = this.host.nativeElement;
        const root = document.documentElement;
        const q = gsap.utils.selector(this.stage.nativeElement);
        const hostQ = gsap.utils.selector(hostEl);
        const screen = () => window.innerHeight;
        // Scale a hill about the bottom-centre of the screen, expressed in the
        // hill's own box (its rig is positioned in the stage, untransformed).
        const groundOrigin = (_: number, el: HTMLElement) => {
            const rig = el.parentElement!;
            return `${window.innerWidth / 2 - rig.offsetLeft}px ${screen() - rig.offsetTop}px`;
        };
        hostEl.classList.add('motion');
        // How far the job title moves up once the hook above it has gone.
        const closeUp = () => {
            const role = q('.role')[0] as HTMLElement;
            return (q('.hook')[0] as HTMLElement).offsetTop - role.offsetTop;
        };

        // ---- Stepped intro: plays scene to scene, never scrubbed ----
        const intro = gsap.timeline({ paused: true, defaults: { duration: 1.2, ease: 'power3.inOut' } });
        intro.addLabel('sky')
             // The camera drops: hills rise into frame and the name recedes.
             .fromTo(q('.hill-rig'), { y: () => screen() * 0.7 }, { y: 0, stagger: 0.08 }, 'sky')
             .fromTo(q('#rocket-rig'), { y: () => screen() * 0.7 }, { y: 0 }, 'sky')
             .to(q('#title-rig'), { scale: 0.7, y: () => -screen() * (isSmallScreen() ? 0.31 : 0.27) }, 'sky')
             .to(q('.role'), { y: closeUp }, 'sky')
             .fromTo(q('#badges'), { autoAlpha: 0, y: () => closeUp() + 40 }, { autoAlpha: 1, y: closeUp, duration: 0.8, ease: 'power3.out' }, 'sky+=0.6')
             .to(q('#sun-rig'), { y: () => -screen() * 0.05 }, 'sky')
             .to(q('#clouds-far'), { y: () => -screen() * 0.08 }, 'sky')
             .to(q('#clouds-near'), { y: () => -screen() * 0.16 }, 'sky')
             .to(q('.scroll-hint, .hook'), { autoAlpha: 0, duration: 0.4 }, 'sky')
             // Out of reach of the Tab key until it can be seen.
             .fromTo(q('#red-button, #dare'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, 'sky+=0.8')
             .addLabel('hills')
             // The rocket rises out from behind the front hill.
             .fromTo(q('.flame'), { scale: 0, transformOrigin: '50% 0%' }, { scale: 1, duration: 0.4, ease: 'power2.out' }, 'hills')
             .to(q('.cap'), { y: 13, duration: 0.12, ease: 'power2.out' }, 'hills')
             .to(q('#dare'), { opacity: 0, duration: 0.2 }, 'hills')
             .fromTo(q('#cue'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35 }, 'hills+=1')
             .to(q('#rocket-rig'), { y: () => -screen() * 0.32, duration: 1.4, ease: 'power2.out' }, 'hills+=0.15')
             .addLabel('rocket');

        // ---- Scrubbed launch: native scroll, parallax exit ----
        const launch = gsap.timeline({
            defaults: { ease: 'none' },
            scrollTrigger: {
                trigger: hostEl,
                start: 'top top',
                end: 'bottom bottom',
                scrub: 0.8,
                invalidateOnRefresh: true,
                // The scenes are measured in screens too; measure them again.
                onRefreshInit: () => {
                    const at = intro.time();
                    intro.revert({ kill: false }).invalidate().progress(1).time(at);
                }
            }
        });
        launch.to(q('#title, #badges'), { autoAlpha: 0, duration: 2 }, 0)
              .to(q('#red-button, #cue'), { autoAlpha: 0, duration: 1.2 }, 0.3)
              // Away it goes: small and nearly out of frame by the time the
              // hills are gone, which leaves the middle to the quote.
              .to(q('#rocket'), { y: () => -screen() * 0.2, duration: 3, ease: 'power1.inOut' }, 0)
              .to(q('#rocket'), { y: () => -screen() * 0.53, scale: 0.3, duration: 3.4, ease: 'power1.inOut' }, 3)
              // Out of the atmosphere, the moon drifts into view and the rocket
              // banks toward it as it climbs out of frame.
              .fromTo(q('#moon-rig'), { autoAlpha: 0, y: () => -screen() * 0.35 }, { autoAlpha: 1, y: 0, duration: 3, ease: 'power1.out' }, 5)
              .to(q('#rocket'), { y: () => -screen() * 0.85, x: () => -window.innerWidth * 0.1, rotation: -18, duration: 2.4, ease: 'power2.in' }, 6.6)
              // The trail clears before the quote comes up in its place.
              .to(q('app-smoke'), { autoAlpha: 0, duration: 0.8 }, 5.8)
              .fromTo(hostQ('#quote-beat'), { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 1.2, ease: 'power3.out' }, 6.6)
              // The camera climbs with the rocket, so the ground drops away and
              // shrinks toward the bottom of the frame, easing apart to the sides.
              // The nearer hill moves more (parallax). About me rides with it.
              .to(q('#front-hill-slide'), { x: () => -window.innerWidth * 0.18, y: () => screen() * 0.5, scale: 0.35, transformOrigin: groundOrigin, duration: 7, ease: 'power1.in' }, 0.3)
              .to(q('#back-hill-slide'), { x: () => window.innerWidth * 0.14, y: () => screen() * 0.4, scale: 0.42, transformOrigin: groundOrigin, duration: 7, ease: 'power1.in' }, 0.5)
              .to(q('#about'), { autoAlpha: 0, duration: 2 }, 1.2)
              // Climbing through the clouds: they stream down past the rocket.
              .to(q('#clouds-near .cloud-pan'), { y: () => screen() * 1.4, duration: 5, ease: 'power1.in' }, 0.3)
              .to(q('#clouds-far .cloud-pan'), { y: () => screen() * 0.8, duration: 6, ease: 'power1.in' }, 0.3)
              .to(q('.cloud-layer'), { autoAlpha: 0, duration: 2 }, 4)
              .to(q('#sun'), { y: () => screen() * 1.5, duration: 7, ease: 'power1.in' }, 0.5)
              .to(this.stage.nativeElement, { keyframes: ASCENT.map(c => ({ backgroundColor: c })), duration: 7 }, 1.5)
              // Leaving the atmosphere: the pale horizon glow thins out first.
              .to(q('#haze'), { autoAlpha: 0, duration: 3.5 }, 1.5)
              .fromTo(q('#stars'), { autoAlpha: 0, y: () => -screen() * 0.4 }, { autoAlpha: 1, y: 0, duration: 3, ease: 'power1.out' }, 4.5)
              .to(q('#stars'), { y: () => screen() * 0.3, duration: 2.5 }, 7.5);

        // ---- Smoke ----
        const smoke = this.smoke;
        const nozzle = q('#rocket .flame')[0] as unknown as SVGGElement;
        let owed = 0;
        let blast = 0;
        let climbed = window.scrollY;
        const exhaust = (_: number, ms: number) => {
            const seconds = Math.min(ms, 50) / 1000;
            const climb = window.scrollY - climbed;
            climbed = window.scrollY;
            blast = Math.max(0, blast - seconds);
            // Lit once the rocket is on its way up from behind the hill.
            if (this.homeward.flying || scene < SCENES.length - 1 || intro.time() < intro.labels['hills'] + 0.1) return;
            const at = nozzle.getBoundingClientRect();
            const box = this.stage.nativeElement.getBoundingClientRect();
            if (at.bottom < -20 || box.bottom < 0) return;
            // Smoke left behind falls away as the view climbs.
            smoke.shift(0, climb * 0.5);
            const flying = window.scrollY > 4;
            const wide = at.width;
            // Enough for the time passed, and to close the gap it has climbed.
            owed += seconds * (blast > 0 ? 80 : flying ? 45 : 16) + (flying ? Math.min(12, Math.max(0, climb) * 0.5 / (wide * 0.45)) : 0);
            for (; owed >= 1; owed--) {
                const side = Math.random() * 2 - 1;
                smoke.blow({
                    x: at.left + wide / 2 - box.left + side * wide * 0.25,
                    y: at.top - box.top + at.height * (flying ? 0.95 : 0.6) + (flying ? Math.random() * Math.max(0, climb) * 0.5 : 0),
                    // On the ground it is thrown out sideways; in the air, straight down.
                    vx: flying ? side * wide * 1.1 : side * wide * (blast > 0 ? 19 : 7),
                    vy: flying ? wide * (4.5 + Math.random() * 2) : -Math.random() * wide * (blast > 0 ? 3 : 1.6),
                    size: wide * (flying ? 0.8 + Math.random() * 0.55 : 1.1 + Math.random() * 1.1),
                    life: flying ? 0.8 + Math.random() * 0.5 : 1.5 + Math.random() * 1.1,
                    heat: flying ? 1 : 0.5
                });
            }
        };
        gsap.ticker.add(exhaust);

        // ---- Gesture stepping ----
        let scene = 0;
        let locked = false;
        let playing = false;
        let lastEvent = 0;
        let atTopSince = 0;
        let restedAt = Infinity;

        const lock = (on: boolean) => {
            locked = on;
            root.style.overflow = on ? 'hidden' : '';
            // The room kept for the scrollbar shows the page's colour, not a
            // gradient, so it is given the colour of the sky.
            root.style.background = on ? '#8ecdf0' : '';
        };

        const goTo = (next: number) => {
            playing = true;
            restedAt = Infinity;
            scene = next;
            if (next > 0) void smoke.warm();
            if (next === SCENES.length - 1) blast = 1.7;
            intro.tweenTo(SCENES[next], {
                onComplete: () => {
                    playing = false;
                    restedAt = performance.now();
                    // Once the rocket is up, the very next scroll should start the launch.
                    if (next === SCENES.length - 1) lock(false);
                }
            });
        };

        // The page went on without the scenes: a jump to a planet with Tab, to a
        // word found in the page, or to the end.
        const release = () => {
            gsap.killTweensOf(intro);
            intro.progress(1);
            scene = SCENES.length - 1;
            playing = false;
            lock(false);
        };

        // All the way back up means back to the opening sky.
        const rewind = () => {
            const open = () => {
                // Still waiting when the motion has been taken away.
                if (locked || window.scrollY > 0 || !hostEl.classList.contains('motion')) return;
                lock(true);
                goTo(0);
            };
            if (window.scrollY > 0) window.addEventListener('scrollend', open, { once: true });
            else open();
        };

        this.homeward.arrive = rewind;

        const step = (dir: 1 | -1, fromWheel: boolean) => {
            if (this.homeward.flying) return;
            const now = performance.now();
            const freshGesture = !fromWheel || now - lastEvent > GESTURE_GAP_MS || (locked && now - restedAt > REST_MS);
            lastEvent = now;
            if (playing || !freshGesture) return;

            if (locked) {
                if (dir > 0 ? scene < SCENES.length - 1 : scene > 0) goTo(scene + dir);
            } else if (dir < 0 && window.scrollY <= 0 && now - atTopSince > 250) {
                // Back at the top of the launch: hand control back to the scenes.
                lock(true);
                goTo(scene - 1);
            }
        };

        this.ignite = () => {
            if (playing) return;
            if (locked) return goTo(SCENES.length - 1);
            // Already standing ready: rev the engine and point down the page again.
            blast = 0.6;
            gsap.fromTo(q('#rocket'), { x: -3 }, { x: 3, duration: 0.05, repeat: 9, yoyo: true, ease: 'none', onComplete: () => { gsap.set(q('#rocket'), { x: 0 }); } });
            gsap.fromTo(q('#cue svg'), { y: 0 }, { y: 10, duration: 0.18, repeat: 3, yoyo: true, ease: 'power2.out' });
        };

        const observer = Observer.create({
            target: window,
            type: 'wheel,touch',
            tolerance: 8,
            onChangeY: self => {
                const e = self.event as Event;
                const down = e.type === 'wheel' ? self.deltaY > 0 : self.deltaY < 0;
                step(down ? 1 : -1, true);
            }
        });

        const onKey = (e: KeyboardEvent) => {
            if (e.defaultPrevented) return;
            if (e.key === 'End' && locked) return release();
            if (e.key === 'Home' && !locked) return rewind();
            // Space presses the button that has the focus.
            if (e.key === ' ' && (e.target as Element).closest?.('button, a')) return;
            const forward = ['ArrowDown', 'PageDown', ' '].includes(e.key);
            const back = ['ArrowUp', 'PageUp'].includes(e.key);
            if (!forward && !back) return;
            if (locked) e.preventDefault();
            step(forward ? 1 : -1, false);
        };

        const onScroll = () => {
            if (window.scrollY > 0) {
                atTopSince = Infinity;
                if (locked) release();
            } else if (atTopSince === Infinity) {
                atTopSince = performance.now();
            }
        };

        window.addEventListener('keydown', onKey);
        window.addEventListener('scroll', onScroll, { passive: true });

        // A reload mid-page resumes the launch; from the top, start in the sky.
        if (window.scrollY > 0) {
            scene = SCENES.length - 1;
            intro.progress(1);
            atTopSince = Infinity;
        } else {
            // Render the opening frame explicitly; a paused timeline doesn't on its own.
            intro.progress(1).progress(0);
            lock(true);
        }

        return () => {
            observer.kill();
            gsap.ticker.remove(exhaust);
            this.ignite = undefined;
            this.homeward.arrive = undefined;
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('scroll', onScroll);
            lock(false);
            hostEl.classList.remove('motion');
        };
    }
}
