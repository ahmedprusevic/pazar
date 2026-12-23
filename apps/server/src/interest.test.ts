import { LIMITS, type Pose } from "@pazar/shared";
import { expect, test } from "vitest";
import { InterestGrid } from "./interest.ts";

const at = (x: number, z = 0): Pose => ({ x, y: 0, z, yaw: 0, anim: 0 });

function line(count: number): InterestGrid {
  const grid = new InterestGrid();
  for (let id = 0; id < count; id++) grid.set(id, at(id));
  return grid;
}

test("finds the people within the radius, nearest first", () => {
  expect(line(500).near(0, 40, 50)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
});

test("finds people on every side", () => {
  const grid = new InterestGrid();
  grid.set(1, at(-1, -1));
  grid.set(2, at(-30, 20));
  grid.set(3, at(10, -25));
  expect(grid.near(1, 40, 50).sort()).toEqual([2, 3]);
});

test("keeps only the nearest in a crowd", () => {
  const grid = new InterestGrid();
  for (let id = 0; id < 100; id++) grid.set(id, at(id * 0.1));
  expect(grid.near(0, 40, 50)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
});

test("near people are in every packet and everyone else turns up within one round", () => {
  const grid = line(500);
  const seen = new Set<number>();
  for (let tick = 0; tick < LIMITS.farSlices; tick++) {
    const ids = grid.packetFor(0, tick).map((p) => p.netId);
    expect(ids).toEqual(expect.arrayContaining([1, 20, 40]));
    expect(ids).not.toContain(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) seen.add(id);
  }
  expect(seen.size).toBe(499);
});

test("someone who walks up becomes near within half a second", () => {
  const grid = line(3);
  grid.set(2, at(500));
  for (let tick = 0; tick < 10; tick++) grid.packetFor(0, tick);
  grid.set(2, at(5));
  const later = [10, 11, 12, 13, 14, 15].map((tick) => grid.packetFor(0, tick).map((p) => p.netId));
  expect(later.at(-1)).toContain(2);
});

test("people who left never appear", () => {
  const grid = line(3);
  grid.packetFor(0, 0);
  grid.remove(1);
  expect(grid.near(0, 40, 50)).toEqual([2]);
  for (let tick = 0; tick < 20; tick++)
    expect(grid.packetFor(0, tick).map((p) => p.netId)).not.toContain(1);
  expect(grid.packetFor(1, 0)).toEqual([]);
});
