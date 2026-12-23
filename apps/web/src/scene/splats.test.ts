import type { Box } from "@pazar/world";
import { expect, test } from "vitest";
import { surfacePoints } from "./splats.ts";

const house: Box = { centre: [10, 3, 0], size: [8, 6, 4], colour: "#c98f6b" };
const ground: Box = { centre: [0, -0.5, 0], size: [10, 1, 10], colour: "#9a9184" };

test("points cover the walls and roof but not the hidden underside", () => {
  const points = [...surfacePoints(house, 0.5)];
  expect(points.length).toBeGreaterThan(400);
  for (const {
    position: [x, y, z],
  } of points) {
    const onFace = [
      Math.abs(Math.abs(x - 10) - 4),
      Math.abs(Math.abs(z) - 2),
      Math.abs(y - 6),
    ].some((d) => d < 1e-6);
    expect(onFace).toBe(true);
    expect(y).toBeGreaterThan(0);
  }
});

test("ground gets only its top", () => {
  for (const { position } of surfacePoints(ground, 0.5)) expect(position[1]).toBe(0);
});
