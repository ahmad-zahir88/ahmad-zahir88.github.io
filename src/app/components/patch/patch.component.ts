import { Component, input } from '@angular/core';

export interface PatchDesign {
    above: string;
    below: string;
    motif: 'shield' | 'blocks' | 'prompt' | 'padlock' | 'word';
    word?: string; // for the motif of that name
    field: string;
    edge: string;
    thread: string;
}

let nextId = 0;

// An embroidered mission patch: merrowed edge, stitched inner line, lettering
// on the curve and a motif in the middle.
@Component({
    selector: 'app-patch',
    template: `
        <svg viewBox="-100 -100 200 200" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <path [id]="id + '-above'" d="M -61 0 A 61 61 0 0 1 61 0" />
                <path [id]="id + '-below'" d="M -73 0 A 73 73 0 0 0 73 0" />
                <pattern [id]="id + '-twill'" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
                    <rect width="2" height="5" fill="#fff" opacity="0.1" />
                </pattern>
            </defs>

            <circle r="92" [attr.fill]="design().field" />
            <circle r="86" [attr.fill]="'url(#' + id + '-twill)'" />
            <circle r="90" fill="none" [attr.stroke]="design().edge" stroke-width="13" />
            <circle r="90" fill="none" stroke="#000" stroke-opacity="0.2" stroke-width="13" stroke-dasharray="1.5 2.6" />
            <circle r="79" fill="none" [attr.stroke]="design().thread" stroke-width="1.6" stroke-dasharray="6 3.4" />

            <g class="letters" [attr.fill]="design().thread">
                <text><textPath [attr.href]="'#' + id + '-above'" startOffset="50%">{{ design().above }}</textPath></text>
                <text><textPath [attr.href]="'#' + id + '-below'" startOffset="50%">{{ design().below }}</textPath></text>
            </g>

            <g [attr.stroke]="design().thread" [attr.fill]="design().thread" stroke-linecap="round" stroke-linejoin="round">
                @switch (design().motif) {
                    @case ('shield') {
                        <path fill="none" stroke-width="5" d="M 0 -41 L 31 -30 V -3 C 31 18 17 32 0 40 C -17 32 -31 18 -31 -3 V -30 Z" />
                        <path stroke="none" [attr.fill]="design().edge" d="M 0 -31 L 22 -23 V -3 C 22 13 12 23 0 29 C -12 23 -22 13 -22 -3 V -23 Z" />
                        <path stroke="none" [attr.fill]="design().field" d="M 0 -14 A 7.5 7.5 0 0 1 4.6 -0.8 L 7 13 H -7 L -4.6 -0.8 A 7.5 7.5 0 0 1 0 -14 Z" />
                    }
                    @case ('blocks') {
                        <g stroke-width="3" fill="none">
                            <path d="M 0 -38 L 19 -27 V -5 L 0 6 L -19 -5 V -27 Z M -19 -27 L 0 -16 L 19 -27 M 0 -16 V 6" />
                            <path d="M -19 -5 L -38 6 V 28 L -19 39 L 0 28 V 6 M -38 6 L -19 17 L 0 6 M -19 17 V 39" />
                            <path d="M 19 -5 L 38 6 V 28 L 19 39 L 0 28 M 0 6 L 19 17 L 38 6 M 19 17 V 39" />
                        </g>
                        <path stroke="none" opacity="0.35" d="M 0 -38 L 19 -27 L 0 -16 L -19 -27 Z M -19 -5 L 0 6 L -19 17 L -38 6 Z M 19 -5 L 38 6 L 19 17 L 0 6 Z" />
                    }
                    @case ('prompt') {
                        <rect x="-40" y="-28" width="80" height="56" rx="7" stroke-width="4" [attr.fill]="design().edge" />
                        <path fill="none" stroke-width="7" d="M -23 -13 L -8 1 L -23 15 M 2 15 H 22" />
                    }
                    @case ('word') {
                        <text class="word" stroke="none" y="17" [style.font-size.px]="design().word!.length > 2 ? 46 : 62">{{ design().word }}</text>
                    }
                    @case ('padlock') {
                        <path fill="none" stroke-width="8" d="M -17 -4 V -18 A 17 17 0 0 1 17 -18 V -4" />
                        <rect x="-28" y="-5" width="56" height="43" rx="6" stroke="none" />
                        <path stroke="none" [attr.fill]="design().field" d="M 0 7 A 6.5 6.5 0 0 1 4 18.6 L 6 29 H -6 L -4 18.6 A 6.5 6.5 0 0 1 0 7 Z" />
                    }
                }
            </g>
        </svg>
    `,
    styles: `
        :host, svg{
            display: block;
            width: 100%;
        }

        svg{
            overflow: visible;
            filter: drop-shadow(0 0.5rem 0.6rem rgb(8 8 24 / 0.45));
        }

        .letters{
            font: 700 13.5px 'Bricolage Grotesque', 'Inter', system-ui, sans-serif;
            letter-spacing: 0.06em;
            text-anchor: middle;
        }

        .word{
            font-family: 'Bricolage Grotesque', 'Inter', system-ui, sans-serif;
            font-weight: 800;
            letter-spacing: -0.03em;
            text-anchor: middle;
        }
    `,
    host: { 'aria-hidden': 'true' }
})
export class PatchComponent {
    readonly design = input.required<PatchDesign>();

    protected readonly id = `patch-${nextId++}`;
}
