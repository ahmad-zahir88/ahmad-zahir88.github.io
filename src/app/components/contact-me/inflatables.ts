// Things to float in the pool, each drawn once and then moved about as a
// picture. Flat shapes with one soft light, like everything else on the page.

const SHARP = 2;
const SHADE = 'rgb(4 36 46 / 0.32)';

export interface Toy {
    sprite: HTMLCanvasElement;
    width: number;
    height: number;
    bleed: number; // room round the edge for its shadow
}

function toy(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void): Toy {
    const bleed = 14;
    const sprite = document.createElement('canvas');
    sprite.width = Math.ceil((width + bleed * 2) * SHARP);
    sprite.height = Math.ceil((height + bleed * 2) * SHARP);
    const context = sprite.getContext('2d')!;
    context.scale(SHARP, SHARP);
    context.translate(bleed, bleed);
    paint(context);
    return { sprite, width, height, bleed };
}

// Shadows are in canvas pixels, whatever the scale.
function drop(context: CanvasRenderingContext2D, x: number, y: number, blur: number): void {
    context.shadowColor = SHADE;
    context.shadowOffsetX = x * SHARP;
    context.shadowOffsetY = y * SHARP;
    context.shadowBlur = blur * SHARP;
}

const FACE = '"Bricolage Grotesque", Inter, system-ui, sans-serif';

// Each letter on its own, with how far along the word its middle lies.
export function letters(text: string, size: number): (Toy & { at: number })[] {
    const ruler = document.createElement('canvas').getContext('2d')!;
    ruler.font = `800 ${size}px ${FACE}`;
    let at = 0;
    return Array.from(text).flatMap(letter => {
        const wide = ruler.measureText(letter).width;
        const start = at;
        at += wide + size * 0.01;
        if (letter === ' ') return [];
        const height = size * 0.8;
        return [{
            ...toy(wide, height, context => {
                context.font = ruler.font;
                drop(context, -1.5, 3, 5);
                context.fillStyle = '#ffffff';
                context.fillText(letter, 0, height * 0.96);
            }),
            at: start + wide / 2
        }];
    });
}

// A plain square of card with an icon and its name on it.
export function card(name: string, icon: HTMLImageElement, side: number): Toy {
    return toy(side, side, context => {
        const paper = context.createLinearGradient(0, 0, 0, side);
        paper.addColorStop(0, '#ffffff');
        paper.addColorStop(1, '#eef4f5');
        context.save();
        drop(context, -2, 4, 8);
        context.fillStyle = paper;
        context.beginPath();
        context.roundRect(0, 0, side, side, 4);
        context.fill();
        context.restore();

        const box = side * 0.4;
        const scale = box / Math.max(icon.width, icon.height);
        context.drawImage(icon, (side - icon.width * scale) / 2, side * 0.14 + (box - icon.height * scale) / 2, icon.width * scale, icon.height * scale);
        context.fillStyle = '#10243a';
        context.font = `600 ${Math.max(12, side * 0.15)}px Inter, system-ui, sans-serif`;
        context.textAlign = 'center';
        context.fillText(name, side / 2, side * 0.76);
    });
}

// The rubber ring with a duck's head, water showing through the middle.
export function duck(width: number): Toy {
    const height = width * 88 / 180;
    return toy(width, height, context => {
        context.scale(width / 180, width / 180);
        const ellipse = (x: number, y: number, rx: number, ry: number) => {
            context.beginPath();
            context.ellipse(x, y, rx, ry, 0, 0, 7);
        };
        const body = context.createRadialGradient(110, 30, 0, 95, 53, 92);
        body.addColorStop(0, '#ffe550');
        body.addColorStop(1, '#efc21d');

        context.fillStyle = body;
        ellipse(95, 53, 84, 34);
        context.fill();
        // The inside of the far wall, then the hole itself.
        context.fillStyle = '#d9a51a';
        ellipse(95, 44, 60, 16);
        context.fill();
        context.globalCompositeOperation = 'destination-out';
        ellipse(95, 49, 58, 13);
        context.fill();
        context.globalCompositeOperation = 'source-over';

        context.fillStyle = '#f7d331';
        context.fill(new Path2D('M31.5 29C31.5 44.8 38 58 27 58C16 58 10.5 51.7 10.5 36C10.5 20.3 12 0 27 0C34 0 41.2 7.5 31.5 29Z'));
        context.fillStyle = '#ff8a2f';
        ellipse(9.7, 23.5, 9.7, 3.6);
        context.fill();
        context.fillStyle = '#120202';
        ellipse(18, 12.5, 2.3, 2);
        context.fill();
    });
}
