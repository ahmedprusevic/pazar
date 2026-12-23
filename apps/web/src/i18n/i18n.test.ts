import { expect, test } from "vitest";
import { en } from "./en.ts";
import { pickLanguage } from "./index.ts";
import { sr } from "./sr.ts";

test("both languages have the same texts, none empty", () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(sr).sort());
  for (const text of [...Object.values(en), ...Object.values(sr)]) expect(text).not.toBe("");
});

test.each([
  [["sr-RS"], "sr"],
  [["bs"], "sr"],
  [["hr-HR"], "sr"],
  [["de-DE", "bs-BA"], "sr"],
  [["en-GB", "sr"], "en"],
  [["fr"], "en"],
  [[], "en"],
])("a browser set to %j gets %s", (languages, expected) => {
  expect(pickLanguage(languages)).toBe(expected);
});
