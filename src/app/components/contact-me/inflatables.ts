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

// A ball in six panels, seen from a little above.
export function ball(width: number): Toy {
    return toy(width, width, context => {
        context.scale(width / 100, width / 100);
        context.beginPath();
        context.arc(50, 50, 49, 0, 7);
        context.clip();
        context.fillStyle = '#fffaf0';
        context.fillRect(0, 0, 100, 100);
        // The panels meet at a cap near the top.
        const panel = (color: string, path: string) => {
            context.fillStyle = color;
            context.fill(new Path2D(path));
        };
        panel('#e2483d', 'M58 22 C 30 26 8 40 -4 66 L -4 10 L 40 -6 Z');
        panel('#3a81e8', 'M58 22 C 42 44 36 74 42 104 L 84 104 C 82 72 74 44 58 22 Z');
        panel('#ffd24a', 'M58 22 C 76 24 92 34 106 52 L 106 6 L 72 -6 Z');
        context.fillStyle = '#fffaf0';
        context.beginPath();
        context.ellipse(58, 22, 9, 6.5, -0.15, 0, 7);
        context.fill();
        const light = context.createRadialGradient(66, 28, 8, 48, 52, 58);
        light.addColorStop(0, 'rgb(255 255 255 / 0.35)');
        light.addColorStop(0.45, 'rgb(255 255 255 / 0)');
        light.addColorStop(1, 'rgb(60 20 60 / 0.3)');
        context.fillStyle = light;
        context.fillRect(0, 0, 100, 100);
    });
}

// A ring iced like a doughnut, with a bite taken out.
export function doughnut(width: number): Toy {
    const height = width * 92 / 180;
    return toy(width, height, context => {
        context.scale(width / 180, width / 180);
        const ellipse = (x: number, y: number, rx: number, ry: number) => {
            context.beginPath();
            context.ellipse(x, y, rx, ry, 0, 0, 7);
        };
        context.fillStyle = '#d99a55';
        ellipse(90, 52, 88, 38);
        context.fill();
        const icing = context.createLinearGradient(150, 0, 30, 80);
        icing.addColorStop(0, '#ff9cc0');
        icing.addColorStop(1, '#ea6397');
        context.fillStyle = icing;
        context.fill(new Path2D('M90 8 C 142 8 172 26 172 46 C 172 58 162 56 156 63 C 150 70 142 62 132 69 C 122 78 112 68 98 74 C 84 80 74 69 60 73 C 46 76 42 65 30 64 C 18 63 8 58 8 46 C 8 26 38 8 90 8 Z'));
        ['#fff6e2', '#ffd24a', '#3a81e8', '#7fd8c4'].forEach((color, i) => {
            context.strokeStyle = color;
            context.lineWidth = 4.5;
            context.lineCap = 'round';
            for (let k = 0; k < 4; k++) {
                const turn = (k * 4 + i) * 0.3927 + 0.2;
                const x = 90 + Math.cos(turn) * 64;
                const y = 41 + Math.sin(turn) * 23;
                context.beginPath();
                context.moveTo(x - 4 * Math.cos(turn * 3), y - 3 * Math.sin(turn * 3));
                context.lineTo(x + 4 * Math.cos(turn * 3), y + 3 * Math.sin(turn * 3));
                context.stroke();
            }
        });
        // The inside of the far wall, then the hole.
        context.fillStyle = '#b9743a';
        ellipse(90, 41, 40, 13);
        context.fill();
        context.globalCompositeOperation = 'destination-out';
        ellipse(90, 45, 38, 10);
        context.fill();
        ellipse(174, 30, 14, 12);
        context.fill();
        ellipse(160, 16, 11, 9);
        context.fill();
    });
}

// An air bed, lying away from the viewer.
export function lilo(width: number): Toy {
    const height = width * 70 / 200;
    return toy(width, height, context => {
        context.scale(width / 200, width / 200);
        const across = (t: number, y: number) => 30 - y * 0.42 + t * 166;
        const tubes = 7;
        context.lineJoin = 'round';
        for (let i = 0; i < tubes; i++) {
            const pillow = i === tubes - 1;
            const a = i / tubes;
            const b = (i + 1) / tubes;
            const up = pillow ? 6 : 0;
            const path = new Path2D(`M${across(a, 4)} ${10 - up} Q ${across((a + b) / 2, 0)} ${1 - up} ${across(b, 4)} ${10 - up} L ${across(b, 58)} ${54 - up} Q ${across((a + b) / 2, 66)} ${68 - up / 2} ${across(a, 58)} ${54 - up} Z`);
            context.fillStyle = pillow ? '#ffd24a' : i % 2 ? '#fff6e2' : '#ff7a5c';
            context.fill(path);
            const round = context.createLinearGradient(across(a, 30), 0, across(b, 30), 0);
            round.addColorStop(0, 'rgb(90 20 50 / 0.28)');
            round.addColorStop(0.45, 'rgb(255 255 255 / 0)');
            round.addColorStop(0.75, 'rgb(255 255 255 / 0.4)');
            round.addColorStop(1, 'rgb(90 20 50 / 0.1)');
            context.fillStyle = round;
            context.fill(path);
        }
    });
}
