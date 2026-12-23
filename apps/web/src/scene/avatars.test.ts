import { expect, test } from "vitest";
import { pickDetailed } from "./avatars.ts";

test("the nearest people are drawn in detail", () => {
  const people = [5, 1, 9, 3, 7].map((d) => ({ netId: d * 10, d }));
  expect(pickDetailed(people, 3)).toEqual(new Set([10, 30, 50]));
  expect(pickDetailed(people, 10).size).toBe(5);
  expect(pickDetailed([], 3).size).toBe(0);
});
