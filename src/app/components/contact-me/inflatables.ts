// Pool toys, drawn once and then floated about as pictures.

const SHARP = 2;

function toy(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * SHARP);
    canvas.height = Math.ceil(height * SHARP);
    const context = canvas.getContext('2d')!;
    context.scale(SHARP, SHARP);
    paint(context);
    return canvas;
}

// Colours only what is already painted: vinyl lit from the upper left.
function gloss(context: CanvasRenderingContext2D, width: number, height: number, shade: string): void {
    context.globalCompositeOperation = 'source-atop';
    const down = context.createLinearGradient(0, height * 0.35, 0, height);
    down.addColorStop(0, 'rgb(0 0 0 / 0)');
    down.addColorStop(1, shade);
    context.fillStyle = down;
    context.fillRect(0, 0, width, height);
    const shine = context.createRadialGradient(width * 0.3, height * 0.16, 0, width * 0.3, height * 0.16, height * 0.42);
    shine.addColorStop(0, 'rgb(255 255 255 / 0.75)');
    shine.addColorStop(1, 'rgb(255 255 255 / 0)');
    context.fillStyle = shine;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'source-over';
}

export interface Toy {
    sprite: HTMLCanvasElement;
    width: number;
    height: number;
}

const FACE = '"Bricolage Grotesque", Inter, system-ui, sans-serif';

// How far each letter sits along the word, as well as its picture.
export function letters(text: string, size: number): (Toy & { at: number })[] {
    const ruler = document.createElement('canvas').getContext('2d')!;
    ruler.font = `800 ${size}px ${FACE}`;
    const puff = size * 0.13;
    const height = size * 1.18;
    let at = 0;

    return Array.from(text).flatMap(letter => {
        const wide = ruler.measureText(letter).width;
        const start = at;
        at += wide + size * 0.055;
        if (letter === ' ') return [];
        const width = wide + puff * 2.4;
        const sprite = toy(width, height, context => {
            context.font = ruler.font;
            context.textAlign = 'center';
            context.lineJoin = 'round';
            const x = width / 2;
            const y = size * 0.92;
            // A white tube round the outside, the letter itself in pink.
            context.strokeStyle = '#fff6f2';
            context.lineWidth = puff * 2;
            context.strokeText(letter, x, y);
            context.fillStyle = '#ff3d8b';
            context.fillText(letter, x, y);
            gloss(context, width, height, 'rgb(150 20 110 / 0.42)');
            context.strokeStyle = 'rgb(200 40 110 / 0.35)';
            context.lineWidth = size * 0.016;
            context.strokeText(letter, x, y);
        });
        return [{ sprite, width, height, at: start + wide / 2 }];
    });
}

export function card(name: string, icon: CanvasImageSource, size: number): Toy {
    const sprite = toy(size, size, context => {
        const round = size * 0.2;
        const rim = size * 0.055;
        context.fillStyle = '#ffa9c6';
        context.beginPath();
        context.roundRect(1, 1, size - 2, size - 2, round);
        context.fill();
        context.fillStyle = '#fff8f4';
        context.beginPath();
        context.roundRect(rim, rim, size - rim * 2, size - rim * 2, round * 0.8);
        context.fill();
        gloss(context, size, size, 'rgb(190 60 130 / 0.3)');

        // Name and icon ride high, clear of the waterline.
        context.fillStyle = '#35164f';
        context.font = `700 ${size * 0.155}px Inter, system-ui, sans-serif`;
        context.textAlign = 'center';
        context.fillText(name, size / 2, size * 0.225);
        const { width, height } = icon as HTMLImageElement;
        const scale = size * 0.33 / Math.max(width, height);
        context.drawImage(icon, (size - width * scale) / 2, size * 0.29, width * scale, height * scale);
    });
    return { sprite, width: size, height: size };
}

export function duck(width: number): Toy {
    const height = width * 0.86;
    const sprite = toy(width, height, context => {
        context.scale(width / 200, width / 200);
        const paint = (color: string, d: string) => {
            context.fillStyle = color;
            context.fill(new Path2D(d));
        };
        paint('#ffd21f', 'M28 104 C 30 82 58 86 84 94 C 112 102 142 96 164 68 C 174 56 190 66 187 90 C 182 136 150 162 102 162 C 56 162 26 140 28 104 Z');
        paint('#ffd21f', 'M36 56 A 37 37 0 1 1 110 56 A 37 37 0 1 1 36 56 Z');
        paint('#ff7a2f', 'M42 50 C 26 44 9 50 8 60 C 7 71 26 75 44 70 Z');
        gloss(context, 200, 172, 'rgb(214 84 20 / 0.5)');
        paint('#f0b400', 'M94 112 C 112 98 148 98 154 112 C 150 134 112 140 94 112 Z');
        paint('#c94f12', 'M10 61 C 22 63 32 63 42 60 L 42 63 C 32 66 22 66 11 64 Z');
        paint('#2a1140', 'M56 46 A 6.5 7.5 0 1 1 69 46 A 6.5 7.5 0 1 1 56 46 Z');
        paint('#ffffff', 'M58 43 A 2.4 2.4 0 1 1 62.8 43 A 2.4 2.4 0 1 1 58 43 Z');
    });
    return { sprite, width, height };
}
