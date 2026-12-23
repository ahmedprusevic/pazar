import { expect, test } from "vitest";
import type { Box } from "./manifest.ts";
import { placeholderWorld } from "./placeholder.ts";

const boxes = placeholderWorld.sections.flatMap((s) => (s.kind === "placeholder" ? s.boxes : []));
const { min, max } = placeholderWorld.bounds;

function overlapsFootprint(box: Box, x: number, z: number): boolean {
  return (
    Math.abs(x - box.centre[0]) < box.size[0] / 2 && Math.abs(z - box.centre[2]) < box.size[2] / 2
  );
}

test("people arrive on open ground inside the bounds", () => {
  expect(placeholderWorld.spawns.length).toBeGreaterThanOrEqual(8);
  for (const { position } of placeholderWorld.spawns) {
    position.forEach((v, axis) => {
      expect(v).toBeGreaterThan(min[axis]!);
      expect(v).toBeLessThan(max[axis]!);
    });
    const above = boxes.filter((b) => b.centre[1] + b.size[1] / 2 > 0.01);
    expect(above.some((b) => overlapsFootprint(b, position[0], position[2]))).toBe(false);
  }
});

test("the ground is at height zero under every spawn", () => {
  for (const { position } of placeholderWorld.spawns) {
    const ground = boxes.find(
      (b) => overlapsFootprint(b, position[0], position[2]) && b.centre[1] + b.size[1] / 2 === 0,
    );
    expect(ground).toBeDefined();
  }
});
