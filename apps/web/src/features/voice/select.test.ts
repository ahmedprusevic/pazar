import { expect, test } from "vitest";
import { selectVoices } from "./select.ts";

const none = new Set<string>();

test("the twelve nearest within range are heard", () => {
  const crowd = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}`, distance: 20 - i }));
  const heard = selectVoices(crowd, none);
  expect(heard.size).toBe(12);
  expect(heard.has("p19")).toBe(true);
  expect(heard.has("p8")).toBe(true);
  expect(heard.has("p7")).toBe(false);
});

test("someone at the edge is kept once heard, but not newly added", () => {
  const edge = [{ id: "emir", distance: 27 }];
  expect(selectVoices(edge, none).size).toBe(0);
  expect(selectVoices(edge, new Set(["emir"])).has("emir")).toBe(true);
  expect(selectVoices([{ id: "emir", distance: 31 }], new Set(["emir"])).size).toBe(0);
});
