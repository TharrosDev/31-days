// Colour pairs for the page: a dark ink and the light that fills it. The colours live in app/globals.css under [data-world].
// The ids are saved in visitors' browsers, so they keep their original names.
export const WORLDS = [
  { id: "night", name: "Bone" },
  { id: "desert", name: "Vermilion" },
  { id: "glacier", name: "Ice" }
];

export const WORLD_IDS = WORLDS.map(world => world.id);
