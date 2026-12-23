import { expect, test } from "vitest";
import { decodePose, decodePoses, encodePose, encodePoses } from "./movement.ts";

test("pose survives a round trip within 2 cm", () => {
  const p = decodePose(encodePose({ x: -284.51, y: 1.2, z: 99.99, yaw: 3, anim: 2 }))!;
  expect(Math.abs(p.x + 284.51)).toBeLessThanOrEqual(0.02);
  expect(Math.abs(p.yaw - 3)).toBeLessThan(0.03);
  expect(p.anim).toBe(2);
});

test("negative and full-turn yaw decode to the same direction", () => {
  const p = decodePose(encodePose({ x: 0, y: 0, z: 0, yaw: -Math.PI / 2, anim: 0 }))!;
  expect(Math.abs(p.yaw - (3 * Math.PI) / 2)).toBeLessThan(0.03);
  expect(decodePose(encodePose({ x: 0, y: 0, z: 0, yaw: 2 * Math.PI, anim: 0 }))!.yaw).toBe(0);
});

test("positions beyond the range are clamped, not wrapped to the other side", () => {
  expect(decodePose(encodePose({ x: 5000, y: 0, z: 0, yaw: 0, anim: 0 }))!.x).toBeGreaterThan(600);
});

test("bad packets are rejected", () => {
  expect(decodePose(new Uint8Array(7))).toBeNull();
  expect(decodePose(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 9]))).toBeNull();
  expect(decodePoses(new Uint8Array(11))).toBeNull();
});

test("decodes from a view into a larger buffer", () => {
  const big = new Uint8Array(20);
  big.set(encodePose({ x: 5, y: 0, z: 0, yaw: 0, anim: 1 }), 6);
  expect(decodePose(big.subarray(6, 14))!.x).toBeCloseTo(5);
});

test("a list keeps each person's id and pose", () => {
  const list = decodePoses(
    encodePoses([
      { netId: 1, x: 1, y: 0, z: 2, yaw: 0, anim: 0 },
      { netId: 60000, x: -3, y: 0, z: 4, yaw: 0, anim: 1 },
    ]),
  )!;
  expect(list.map((p) => [p.netId, p.x, p.z, p.anim])).toEqual([
    [1, 1, 2, 0],
    [60000, -3, 4, 1],
  ]);
});
