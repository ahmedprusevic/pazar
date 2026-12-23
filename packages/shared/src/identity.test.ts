import { expect, test } from "vitest";
import { parseIdentity } from "./identity.ts";

const id = { deviceId: "3f0e7c1a-1111-4222-8333-444455556666", avatar: "a", colour: 0 };

test.each([["  Šaćir  "], ["Ћамил"], ["Pazar 🏔️"], ["<b>x</b>"], ["👨‍👩‍👧 dom"]])(
  "accepts %s",
  (nickname) => expect(parseIdentity({ ...id, nickname })?.nickname).toBe(nickname.trim()),
);

test("collapses inner whitespace", () => {
  expect(parseIdentity({ ...id, nickname: "Novi   Pazar" })?.nickname).toBe("Novi Pazar");
});

test.each([[""], ["   "], ["a"], ["x".repeat(21)], ["a\u0000b"], ["\u202Eabc"], ["a\u200B"], [42]])(
  "rejects %j",
  (nickname) => expect(parseIdentity({ ...id, nickname })).toBeNull(),
);

test.each([[{ avatar: "z" }], [{ colour: 8 }], [{ colour: 1.5 }], [{ deviceId: "me" }]])(
  "rejects %j",
  (bad) => expect(parseIdentity({ ...id, nickname: "Amina", ...bad })).toBeNull(),
);

test("rejects something that is not an object", () => {
  expect(parseIdentity(null)).toBeNull();
  expect(parseIdentity("x")).toBeNull();
});

test.each([
  ["Hangul filler", "\u3164\u3164"],
  ["Braille blank", "\u2800\u2800"],
  ["soft hyphen", "\u00AD\u00AD"],
  ["Arabic letter mark", "\u061C\u061C"],
  ["joiners alone", "\u200D\u200D"],
  ["variation selectors alone", "\uFE0F\uFE0F"],
  ["a letter and a hidden joiner", "ab\u200D"],
  ["combining marks alone", "\u0301 \u0301"],
])("rejects a name with something hidden or nothing to see: %s", (_name, nickname) =>
  expect(parseIdentity({ ...id, nickname })).toBeNull(),
);

test.each([["👍🏽 ok"], ["❤️❤️"], ["🇷🇸🇧🇦"], ["👩🏽‍🚀 Lejla"], ["Ć̣ira"]])(
  "accepts emoji and accents: %s",
  (nickname) => expect(parseIdentity({ ...id, nickname })?.nickname).toBe(nickname),
);
