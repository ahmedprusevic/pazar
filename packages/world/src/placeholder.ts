import type { Box, Spawn, WorldManifest } from "./manifest.ts";

const SQUARE_HALF = 30;
const STREET_HALF = 6;
const STREET_LENGTH = 140;
const STREET_END = -SQUARE_HALF - STREET_LENGTH;
const FACADES = ["#d9c7a3", "#c98f6b", "#e4ddd0", "#b7a58c", "#a8b3a2"];

function onGround(x: number, z: number, w: number, h: number, d: number, colour: string): Box {
  return { centre: [x, h / 2, z], size: [w, h, d], colour };
}

/** Ground slabs whose top is at height zero. */
function ground(): Box[] {
  return [
    { centre: [0, -0.5, 0], size: [SQUARE_HALF * 2, 1, SQUARE_HALF * 2], colour: "#9a9184" },
    {
      centre: [0, -0.5, -SQUARE_HALF - STREET_LENGTH / 2],
      size: [SQUARE_HALF * 2, 1, STREET_LENGTH],
      colour: "#5f6063",
    },
  ];
}

function streetBuildings(): Box[] {
  const depth = SQUARE_HALF - STREET_HALF;
  const plots = 10;
  const width = STREET_LENGTH / plots;
  return Array.from({ length: plots }, (_, i) => {
    const z = -SQUARE_HALF - width * (i + 0.5);
    const x = STREET_HALF + depth / 2;
    // Heights and gaps vary so that places are easy to tell apart.
    const colour = (n: number) => FACADES[n % FACADES.length]!;
    return [
      onGround(-x, z, depth, 7 + ((i * 3) % 5) * 2, width - 1, colour(i)),
      onGround(x, z, depth, 6 + ((i * 4) % 5) * 2, width - 1, colour(i + 2)),
    ];
  }).flat();
}

function spawns(): Spawn[] {
  const ring = Array.from({ length: 11 }, (_, i): Spawn => {
    const angle = (i / 11) * Math.PI * 2;
    return { position: [Math.sin(angle) * 6, 0, Math.cos(angle) * 6], yaw: Math.PI };
  });
  return [{ position: [0, 0, 0], yaw: Math.PI }, ...ring];
}

/** A simple stand-in square and street, used until the real scan exists. */
export const placeholderWorld: WorldManifest = {
  version: 1,
  id: "placeholder",
  name: "Trg i ulica",
  bounds: { min: [-SQUARE_HALF, -2, STREET_END], max: [SQUARE_HALF, 20, SQUARE_HALF] },
  spawns: spawns(),
  sections: [
    {
      kind: "placeholder",
      id: "square-and-street",
      origin: [0, 0, 0],
      boxes: [...ground(), ...streetBuildings(), onGround(16, -14, 5, 18, 5, "#cfc6b8")],
    },
  ],
};
