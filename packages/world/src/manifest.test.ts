import { expect, test } from "vitest";
import { parseManifest } from "./manifest.ts";
import { placeholderWorld } from "./placeholder.ts";

const valid = {
  version: 1,
  id: "square",
  name: "Trg",
  bounds: { min: [-10, -1, -10], max: [10, 20, 10] },
  spawns: [{ position: [0, 0, 0], yaw: 0 }],
  sections: [
    { kind: "url", id: "s1", origin: [0, 0, 0], splatUrl: "/a.rad", collisionUrl: "/a.glb" },
  ],
};

test("accepts valid manifests unchanged", () => {
  expect(parseManifest(valid)).toEqual(valid);
  expect(parseManifest(placeholderWorld)).toEqual(placeholderWorld);
});

test.each([
  ["no spawns", { spawns: [] }, /spawns/],
  ["bounds the wrong way round", { bounds: { min: [11, 0, 0], max: [10, 1, 1] } }, /bounds/],
  ["a coordinate that is not a number", { spawns: [{ position: [0, "1", 0], yaw: 0 }] }, /spawns/],
  ["an unknown version", { version: 2 }, /version/],
  ["no sections", { sections: [] }, /sections/],
  ["an unknown section kind", { sections: [{ kind: "x", id: "a", origin: [0, 0, 0] }] }, /kind/],
  [
    "a section without a splat",
    { sections: [{ kind: "url", id: "a", origin: [0, 0, 0], collisionUrl: "/a" }] },
    /splatUrl/,
  ],
])("refuses %s", (_name, change, message) =>
  expect(() => parseManifest({ ...valid, ...change })).toThrow(message),
);
