// Proportions the flight path shares with the planet scene.

// The planet has radius 1 and its canvas shows this much either side of it,
// which leaves room for a ring.
export const VIEW = 5 / 3;

// The camera's angle of view, narrow enough to keep the disc round, and so how
// many planet radii away it stands. Lettering laid over the surface uses the
// same distance to sit flush with it.
export const LENS = 16;
export const DISTANCE = VIEW / Math.tan(LENS / 2 * Math.PI / 180);

// Degrees the north pole is tipped towards the viewer.
export const TILT = 20;
