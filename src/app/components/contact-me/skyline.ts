// A quiet city behind the pool: a few wide blocks, set by hand, doing the job
// the hills do at the start of the page.

type Top = 'flat' | 'dome';
type Block = [x: number, width: number, height: number, top?: Top];

// Blocks along a base line at y = 0, as one shape.
export function blocks(row: Block[]): string {
    const r = 9;
    return row.map(([x, w, h, top]) => top === 'dome'
        ? `M${x} 0V${w * 0.32 - h}A${w / 2} ${w * 0.32} 0 0 1 ${x + w} ${w * 0.32 - h}V0Z`
        : `M${x} 0V${r - h}A${r} ${r} 0 0 1 ${x + r} ${-h}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${r - h}V0Z`).join('');
}

// Windows as columns by rows, centred on a block and hung from its roof.
export function windows([x, w, h]: Block, columns: number, rows: number): string {
    const gap = 26;
    const left = x + (w - (columns - 1) * gap) / 2 - 6;
    return Array.from({ length: columns * rows }, (_, i) =>
        `M${left + (i % columns) * gap} ${20 - h + Math.floor(i / columns) * 28}h12v15h-12Z`).join('');
}

export const BEHIND: Block[] = [
    [34, 128, 118], [206, 104, 172, 'dome'], [372, 136, 104], [548, 112, 186], [716, 140, 122],
    [1010, 118, 168], [1168, 108, 126, 'dome'], [1352, 134, 150], [1512, 120, 96]
];

export const AHEAD: Block[] = [
    [-30, 124, 74], [122, 102, 126], [276, 124, 66, 'dome'], [448, 108, 138], [616, 146, 78],
    [828, 122, 108, 'dome'], [1090, 124, 128], [1256, 118, 72], [1424, 128, 112]
];
