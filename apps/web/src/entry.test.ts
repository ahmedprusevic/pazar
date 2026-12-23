// @vitest-environment jsdom
import { beforeEach, expect, test } from "vitest";
import { showEntry } from "./entry.ts";
import { tr } from "./i18n/index.ts";

let root: HTMLElement;
beforeEach(() => {
  document.body.replaceChildren();
  root = document.body.appendChild(document.createElement("div"));
});
const field = () => root.querySelector<HTMLInputElement>("input[name=nickname]")!;
const submit = () => root.querySelector("form")!.requestSubmit();
const settled = async (p: Promise<unknown>) =>
  Promise.race([p.then(() => true), new Promise((r) => setTimeout(() => r(false), 20))]);

test("enters with the chosen nickname, avatar and colour", async () => {
  const entered = showEntry(root, null, true);
  field().value = "  Šaćir ";
  root.querySelector<HTMLInputElement>("input[name=avatar][value=c]")!.click();
  root.querySelector<HTMLInputElement>("input[name=colour][value='5']")!.click();
  submit();
  const identity = await entered;
  expect(identity).toMatchObject({ nickname: "Šaćir", avatar: "c", colour: 5 });
  expect(identity.deviceId).toMatch(/^[0-9a-f-]{36}$/);
  expect(root.childElementCount).toBe(0);
});

test("a returning person finds their choices filled in and keeps their device id", async () => {
  const saved = {
    deviceId: "3f0e7c1a-1111-4222-8333-444455556666",
    nickname: "Amina",
    avatar: "d" as const,
    colour: 2,
  };
  const entered = showEntry(root, saved, true);
  expect(field().value).toBe("Amina");
  submit();
  expect(await entered).toEqual(saved);
});

test("a one-letter nickname is explained and does not enter", async () => {
  const entered = showEntry(root, null, true);
  field().value = "x";
  submit();
  expect(await settled(entered)).toBe(false);
  expect(root.querySelector("[role=alert]")!.textContent).toBe(tr("nicknameInvalid"));
});

test("the notice about public space and recording is shown", () => {
  showEntry(root, null, true);
  expect(root.textContent).toContain(tr("notice"));
});

test("without WebGL2 there is an explanation and no form", () => {
  showEntry(root, null, false);
  expect(root.textContent).toContain(tr("unsupported"));
  expect(root.querySelector("form")).toBeNull();
});
