// What a planet looks like. Kept apart from the scene so that components can
// describe one without pulling three.js into the first download.
export interface PlanetLook {
    surface: 'networked' | 'banded';
    // Networked: deep, shallow, land, highland. Banded: strata, north to south.
    colors: string[];
    air: string;
    roll: number;    // degrees, clockwise on screen
    seconds: number; // one full turn
    ring: { style: 'plates' | 'film'; color: string };
}

// Where a planet appears: centre and radius, in pixels.
export interface Frame {
    x: number;
    y: number;
    r: number;
}
