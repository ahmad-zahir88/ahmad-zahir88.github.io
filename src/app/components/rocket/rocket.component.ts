import { Component } from '@angular/core';

let nextId = 0;

// The rocket drawing, shared by the launch and the flight that follows it.
// It fills its parent; whoever flies it moves the parent and scales `.flame`.
@Component({
    selector: 'app-rocket',
    template: `
        <svg viewBox="0 0 120 270" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <clipPath [id]="hull">
                    <path d="M60 8 C 90 38 96 112 92 200 L 28 200 C 24 112 30 38 60 8 Z" />
                </clipPath>
            </defs>

            <g class="flame">
                <path class="flame-outer" d="M44 212 C 44 234 52 254 60 270 C 68 254 76 234 76 212 Z" />
                <path class="flame-inner" d="M51 212 C 51 228 55 242 60 252 C 65 242 69 228 69 212 Z" />
            </g>

            <path d="M40 198 L 80 198 L 74 214 L 46 214 Z" fill="#4b4550" />

            <path d="M32 140 L 6 196 L 6 222 L 34 198 Z" fill="#e2483d" />
            <path d="M88 140 L 114 196 L 114 222 L 86 198 Z" fill="#c23a31" />

            <g [attr.clip-path]="'url(#' + hull + ')'">
                <rect x="0" y="0" width="120" height="210" fill="#f4efe6" />
                <rect x="74" y="0" width="46" height="210" fill="#ddd4c4" />
                <rect x="0" y="0" width="120" height="62" fill="#e2483d" />
                <rect x="74" y="0" width="46" height="62" fill="#c23a31" />
                <rect x="0" y="150" width="120" height="9" fill="#e2483d" />
            </g>

            <circle cx="60" cy="100" r="17" fill="#3a81e8" stroke="#cfc5b3" stroke-width="5" />
            <path d="M51 94 A 11 11 0 0 1 62 88" fill="none" stroke="#dbe9ff" stroke-width="3" stroke-linecap="round" />

            <rect x="55" y="168" width="10" height="46" rx="3" fill="#c23a31" />
        </svg>
    `,
    styles: `
        :host, svg{
            display: block;
            width: 100%;
            height: 100%;
        }

        svg{
            overflow: visible;
        }

        .flame-outer{
            fill: #ff7a2f;
        }

        .flame-inner{
            fill: #ffe066;
        }

        .flame-outer, .flame-inner{
            transform-box: fill-box;
            transform-origin: 50% 0;
            animation: flicker 0.14s ease-in-out infinite alternate;
        }

        .flame-inner{
            animation-duration: 0.1s;
        }

        @keyframes flicker{
            from { transform: scaleY(0.86) scaleX(1.04); }
            to { transform: scaleY(1.08) scaleX(0.96); }
        }

        @media (prefers-reduced-motion: reduce){
            .flame-outer, .flame-inner{
                animation: none;
            }
        }
    `
})
export class RocketComponent {
    // Clip paths are looked up document-wide, so each rocket needs its own.
    protected readonly hull = `rocket-hull-${nextId++}`;
}
