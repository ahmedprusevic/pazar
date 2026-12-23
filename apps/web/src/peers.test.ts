import type { NetPose } from "@pazar/shared";
import { beforeEach, expect, test } from "vitest";
import { NEAR_DELAY_MS, Peers } from "./peers.ts";

const at = (x: number, extra: Partial<NetPose> = {}): NetPose => ({
  netId: 7,
  x,
  y: 0,
  z: 0,
  yaw: 0,
  anim: 1,
  ...extra,
});
let peers: Peers;
beforeEach(() => {
  peers = new Peers();
  peers.add({ sessionId: "s", netId: 7, nickname: "Amina", avatar: "a", colour: 0 });
});
/** Asks for the picture shown when the given moment is on screen. */
const shown = (moment: number) => peers.poseAt(7, moment + NEAR_DELAY_MS);

function steady(until: number, x: (t: number) => number = (t) => t / 1000) {
  for (let t = 0; t <= until; t += 100) peers.push([at(x(t))], t);
}

test("lists people who are here", () => {
  expect(peers.list().map((p) => p.nickname)).toEqual(["Amina"]);
  peers.remove("s");
  expect(peers.list()).toEqual([]);
});

test("someone without a known position is not drawn", () => {
  expect(peers.poseAt(7, 1000)).toBeNull();
});

test("movement is smooth between two updates", () => {
  steady(1000);
  expect(shown(850)!.x).toBeCloseTo(0.85);
});

test("turning takes the short way round", () => {
  steady(900, () => 0);
  peers.push([at(0, { yaw: 6.2 })], 1000);
  peers.push([at(0, { yaw: 0.1 })], 1100);
  const yaw = shown(1050)!.yaw;
  expect(Math.cos(yaw)).toBeGreaterThan(0.99);
});

test("the last position holds when updates stop, and the walk stops too", () => {
  steady(1000);
  const later = peers.poseAt(7, 9000)!;
  expect(later.x).toBeCloseTo(1);
  expect(later.anim).toBe(0);
});

test("a big jump is shown at once instead of sliding across the square", () => {
  steady(1000, () => 0);
  peers.push([at(50)], 1100);
  expect(shown(1050)!.x).toBe(0);
  expect(shown(1100)!.x).toBe(50);
});

test("distant people, heard about once a second, still move smoothly", () => {
  for (let t = 0; t <= 5000; t += 1000) peers.push([at(t / 1000)], t);
  const xs = [5000, 5200, 5400, 5600].map((now) => peers.poseAt(7, now)!.x);
  const steps = xs.slice(1).map((x, i) => x - xs[i]!);
  for (const s of steps) expect(s).toBeCloseTo(0.2);
});
