// Each world is 16 linear-ish RGB colours for the sky shader, in this order:
// zenith night, zenith dawn, low sky night, low sky dawn, horizon glow, dawn light, nebula A, nebula B,
// moon night, moon dawn, halo night, halo dawn, earthshine, far ridge night, far ridge dawn, near ridge.
// Page colours (accent, ink) live per world in app/globals.css under [data-world].
export const WORLDS = [
  {
    id: "night",
    name: "Violet night",
    swatch: "#5a3aa0",
    palette: [
      [0.016, 0.012, 0.058], [0.018, 0.045, 0.105], [0.125, 0.062, 0.28], [0.085, 0.25, 0.33],
      [0.34, 0.11, 0.46], [0.3, 0.88, 0.72], [0.48, 0.14, 0.58], [0.14, 0.52, 0.56],
      [0.8, 0.8, 0.99], [0.76, 1.0, 0.92], [0.58, 0.38, 0.98], [0.45, 1.0, 0.85],
      [0.085, 0.055, 0.17], [0.07, 0.035, 0.15], [0.04, 0.13, 0.17], [0.012, 0.008, 0.03]
    ]
  },
  {
    id: "desert",
    name: "Ember desert",
    swatch: "#d0662f",
    palette: [
      [0.035, 0.012, 0.018], [0.06, 0.03, 0.05], [0.25, 0.075, 0.05], [0.42, 0.17, 0.08],
      [0.55, 0.16, 0.06], [1.0, 0.62, 0.3], [0.62, 0.2, 0.1], [0.4, 0.12, 0.3],
      [1.0, 0.86, 0.74], [1.0, 0.8, 0.58], [1.0, 0.48, 0.28], [1.0, 0.74, 0.4],
      [0.16, 0.05, 0.03], [0.1, 0.035, 0.025], [0.2, 0.08, 0.04], [0.03, 0.01, 0.008]
    ]
  },
  {
    id: "glacier",
    name: "Glacier world",
    swatch: "#7cc6e8",
    palette: [
      [0.008, 0.022, 0.045], [0.02, 0.06, 0.11], [0.06, 0.17, 0.27], [0.12, 0.34, 0.44],
      [0.16, 0.42, 0.62], [0.7, 0.95, 1.0], [0.18, 0.46, 0.8], [0.36, 0.92, 0.7],
      [0.86, 0.93, 1.0], [0.94, 1.0, 1.0], [0.55, 0.8, 1.0], [0.75, 1.0, 0.98],
      [0.04, 0.08, 0.14], [0.06, 0.12, 0.18], [0.12, 0.22, 0.3], [0.008, 0.02, 0.035]
    ]
  }
];

export const WORLD_IDS = WORLDS.map(world => world.id);
