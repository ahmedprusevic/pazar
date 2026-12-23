import type { WorldManifest } from "@pazar/world";
import { beforeEach, expect, test } from "vitest";
import { Walker } from "./collision.ts";

const world: WorldManifest = {
  version: 1,
  id: "test",
  name: "Test",
  bounds: { min: [-50, -2, -50], max: [50, 20, 50] },
  spawns: [{ position: [0, 0, 0], yaw: 0 }],
  sections: [
    {
      kind: "placeholder",
      id: "s",
      origin: [0, 0, 0],
      boxes: [
        { centre: [0, -0.5, 0], size: [200, 1, 200], colour: "#fff" },
        { centre: [0, 2, 10], size: [10, 4, 2], colour: "#fff" }, // wall from z = 9
        { centre: [-5, 0.1, 0], size: [2, 0.2, 10], colour: "#fff" }, // kerb
      ],
    },
  ],
};
const NORTH = { x: 0, z: 1, run: false };
let walker: Walker;
beforeEach(async () => {
  walker = await Walker.create(world);
  walker.teleport({ x: 0, y: 0, z: 0, yaw: 0, anim: 0 });
  return () => walker.dispose();
});

function walk(seconds: number, intent = NORTH, cameraYaw = 0) {
  let pose = walker.step(intent, cameraYaw, 1 / 60);
  for (let i = 1; i < seconds * 60; i++) pose = walker.step(intent, cameraYaw, 1 / 60);
  return pose;
}

test("walking covers about 3 m in a second and running 6", () => {
  const walked = walk(1);
  expect(walked.z).toBeCloseTo(3, 0);
  expect(walked.anim).toBe(1);
  walker.teleport({ x: 0, y: 0, z: 0, yaw: 0, anim: 0 });
  const ran = walk(1, { ...NORTH, run: true });
  expect(ran.z).toBeGreaterThan(5.8);
  expect(ran.anim).toBe(2);
});

test("direction follows the camera", () => {
  const forward = walk(1, NORTH, Math.PI / 2);
  expect(forward.x).toBeGreaterThan(2.8);
  walker.teleport({ x: 0, y: 0, z: 0, yaw: 0, anim: 0 });
  expect(walk(1, { x: 1, z: 0, run: false }).x).toBeLessThan(-2.8); // right of north is west
});

test("a wall stops you", () => {
  const pose = walk(5);
  expect(pose.z).toBeGreaterThan(8);
  expect(pose.z).toBeLessThan(9);
});

test("feet stay on the ground", () => {
  expect(Math.abs(walk(2, { x: 0.7, z: 0.3, run: false }, Math.PI).y)).toBeLessThan(0.05);
});

test("a kerb is stepped onto", () => {
  expect(walk(1.6, { x: 1, z: 0, run: false }).y).toBeGreaterThan(0.15);
});

test("a five second pause does not fling you or drop you through the ground", () => {
  walk(0.5);
  const before = walk(0.1);
  const after = walker.step({ ...NORTH, run: true }, 0, 5);
  expect(after.z - before.z).toBeLessThanOrEqual(0.61);
  expect(Math.abs(after.y)).toBeLessThan(0.05);
});

test("standing still is idle", () => {
  expect(walk(0.2, { x: 0, z: 0, run: false }).anim).toBe(0);
});

test("the camera is told how far away a wall behind it is", () => {
  expect(walker.clearDistance({ x: 0, y: 1.5, z: 5 }, { x: 0, y: 0, z: 1 }, 10)).toBeCloseTo(4, 1);
  expect(walker.clearDistance({ x: 0, y: 1.5, z: 5 }, { x: 0, y: 0, z: -1 }, 10)).toBe(10);
});
