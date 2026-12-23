// @vitest-environment jsdom
import { beforeEach, expect, test } from "vitest";
import { loadIdentity, saveIdentity } from "./identity-store.ts";

const identity = {
  deviceId: "3f0e7c1a-1111-4222-8333-444455556666",
  nickname: "Šaćir",
  avatar: "b" as const,
  colour: 3,
};
beforeEach(() => localStorage.clear());

test("remembers who you were", () => {
  saveIdentity(localStorage, identity);
  expect(loadIdentity(localStorage)).toEqual(identity);
});

test("ignores damaged or missing data", () => {
  expect(loadIdentity(localStorage)).toBeNull();
  localStorage.setItem("pazar.identity", "{broken");
  expect(loadIdentity(localStorage)).toBeNull();
  localStorage.setItem("pazar.identity", '{"nickname":"x"}');
  expect(loadIdentity(localStorage)).toBeNull();
});

test("blocked storage is not an error", () => {
  const blocked = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  } as unknown as Storage;
  expect(loadIdentity(blocked)).toBeNull();
  expect(() => saveIdentity(blocked, identity)).not.toThrow();
  expect(loadIdentity(null)).toBeNull();
});
