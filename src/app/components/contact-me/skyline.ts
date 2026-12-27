// A bay city at sundown, built from a seed so it is the same on every visit.

export interface Block {
    body: string;
    lights: string;
}

function dice(seed: number): () => number {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Towers side by side along a base line, tallest towards the middle.
export function towers(seed: number, span: number, base: number, wide: [number, number], tall: [number, number], lit: number): Block {
    const roll = dice(seed);
    let body = '';
    let lights = '';
    for (let x = -10; x < span;) {
        const w = Math.round(wide[0] + roll() * (wide[1] - wide[0]));
        const middle = 1 - Math.abs((x + w / 2) / span - 0.47) * 1.7;
        const h = Math.round(tall[0] + (tall[1] - tall[0]) * Math.max(0, middle) * (0.35 + 0.65 * roll()));
        const top = base - h;
        const mid = x + w / 2;
        const crown = Math.floor(roll() * 5);
        body += `M${x} ${base}V${top}`;
        if (crown === 0) body += `H${x + w}`;
        // Stepped, slanted, domed and with a mast.
        if (crown === 1) body += `H${x + w * 0.2}V${top - 9}H${x + w * 0.36}V${top - 18}H${x + w * 0.64}V${top - 9}H${x + w * 0.8}V${top}H${x + w}`;
        if (crown === 2) body += `L${x + w} ${top - w * 0.42}`;
        if (crown === 3) body += `A${w / 2} ${w * 0.32} 0 0 1 ${x + w} ${top}`;
        if (crown === 4) body += `H${mid - 1.5}V${top - 34}H${mid + 1.5}V${top}H${x + w}`;
        body += `V${base}Z`;

        const step = w > 40 ? 9 : 8;
        for (let wy = top + 9; wy < base - 8; wy += 11) {
            for (let wx = x + 6; wx < x + w - 7; wx += step) {
                if (roll() < lit) lights += `M${wx.toFixed(0)} ${wy}h3.6v4.6h-3.6Z`;
            }
        }
        x += w + Math.round(roll() * 7);
    }
    return { body, lights };
}

// A palm: a leaning trunk and a spray of fronds, drawn from its foot at 0,0.
export function palm(seed: number, height: number, lean: number): string {
    const roll = dice(seed);
    const thick = height * 0.026;
    let path = `M${-thick} 0Q${lean * 0.2 - thick} ${-height * 0.55} ${lean - thick * 0.6} ${-height}H${lean + thick * 0.6}Q${lean * 0.2 + thick * 1.1} ${-height * 0.5} ${thick * 1.3} 0Z`;
    const fronds = 11;
    for (let i = 0; i < fronds; i++) {
        const turn = -0.42 + (i / (fronds - 1)) * (Math.PI + 0.84);
        const long = height * (0.36 + roll() * 0.12);
        const tipX = lean + Math.cos(turn) * long;
        const tipY = -height - Math.sin(turn) * long * 0.62 + long * 0.42;
        const highX = lean + Math.cos(turn) * long * 0.55;
        const highY = -height - Math.sin(turn) * long * 0.72 - long * 0.12;
        const fat = height * 0.05;
        path += `M${lean} ${-height}Q${highX.toFixed(1)} ${(highY - fat * 0.4).toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}Q${highX.toFixed(1)} ${(highY + fat).toFixed(1)} ${lean} ${(-height + thick).toFixed(1)}Z`;
    }
    return path;
}
