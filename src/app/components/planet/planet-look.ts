// What a planet looks like. Kept apart from the scene so that components can
// describe one without pulling three.js into the first download.
export interface PlanetLook {
    surface: 'networked' | 'banded' | 'terraced';
    // Networked: deep, shallow, land, highland. Banded: strata, north to south.
    // Terraced: layers, lowest first.
    colors: string[];
    air: string;
    roll: number;    // degrees, clockwise on screen
    seconds: number; // one full turn
    ring?: { style: 'plates' | 'beads'; color: string };
    moons?: string[]; // a colour for each
}

// Where a planet appears: centre and radius, in pixels.
export interface Frame {
    x: number;
    y: number;
    r: number;
}
