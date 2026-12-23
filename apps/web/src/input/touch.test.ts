import { expect, test } from "vitest";
import { stickIntent } from "./touch.ts";

const length = (i: { x: number; z: number }) => Math.hypot(i.x, i.z);

test("pushing up walks forward, right walks right", () => {
  expect(stickIntent(0, -30, 60)).toMatchObject({ x: 0, z: 0.5, run: false });
  expect(stickIntent(30, 0, 60)).toMatchObject({ x: 0.5, run: false });
});

test("beyond the rim is full speed and no more", () => {
  const intent = stickIntent(300, -300, 60);
  expect(length(intent)).toBeCloseTo(1);
  expect(intent.run).toBe(true);
});

test("a resting thumb does not move you", () => {
  expect(length(stickIntent(3, 2, 60))).toBe(0);
});
