import type { Pose } from "@pazar/shared";
import { expect, test } from "vitest";
import { Mover } from "./mover.ts";

const bounds = {
  min: [-100, -2, -100] as [number, number, number],
  max: [100, 20, 100] as [number, number, number],
};
const at = (x: number, y = 0): Pose => ({ x, y, z: 0, yaw: 0, anim: 1 });

test("running at 6 m/s is accepted", () => {
  const mover = new Mover(at(0), bounds, 0);
  for (let i = 1; i <= 100; i++) expect(mover.tryMove(at(i * 0.6), i * 100)).toBe(true);
  expect(mover.pose.x).toBeCloseTo(60);
});

test("running at 12 m/s is refused before long", () => {
  const mover = new Mover(at(0), bounds, 0);
  const results = Array.from({ length: 60 }, (_, i) =>
    mover.tryMove(at((i + 1) * 1.2), (i + 1) * 100),
  );
  expect(results).toContain(false);
});

test("a 15 m jump is refused and leaves the person where they were", () => {
  const mover = new Mover(at(0), bounds, 0);
  expect(mover.tryMove(at(15), 100)).toBe(false);
  expect(mover.pose.x).toBe(0);
});

test("a long silence does not save up a long jump", () => {
  const mover = new Mover(at(0), bounds, 0);
  expect(mover.tryMove(at(15), 30_000)).toBe(false);
  expect(mover.tryMove(at(3), 30_000)).toBe(true);
});

test("leaving the bounds is refused", () => {
  const mover = new Mover(at(99), bounds, 0);
  expect(mover.tryMove(at(101), 1000)).toBe(false);
  expect(mover.tryMove(at(99, -3), 1000)).toBe(false);
});

test("running on through a short network stall is accepted when it all arrives at once", () => {
  const mover = new Mover(at(0), bounds, 0);
  for (let i = 1; i <= 15; i++) expect(mover.tryMove(at(i * 0.6), 1500)).toBe(true);
});
