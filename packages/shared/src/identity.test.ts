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
