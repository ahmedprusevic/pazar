// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test } from "vitest";
import { Keyboard } from "./keyboard.ts";

let keyboard: Keyboard;
beforeEach(() => {
  document.body.replaceChildren();
  keyboard = new Keyboard(window);
});
afterEach(() => keyboard.dispose());
const key = (type: string, code: string, target: EventTarget = document.body, extra = {}) =>
  target.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, ...extra }));

test("W walks forward, two keys together are not faster", () => {
  key("keydown", "KeyW");
  expect(keyboard.intent()).toEqual({ x: 0, z: 1, run: false });
  key("keydown", "ArrowRight");
  key("keydown", "ShiftLeft");
  const { x, z, run } = keyboard.intent();
  expect(Math.hypot(x, z)).toBeCloseTo(1);
  expect(run).toBe(true);
});

test("typing in a field does not walk", () => {
  const input = document.body.appendChild(document.createElement("input"));
  key("keydown", "KeyW", input);
  expect(keyboard.intent().z).toBe(0);
});

test("leaving the window releases every key", () => {
  key("keydown", "KeyW");
  window.dispatchEvent(new Event("blur"));
  expect(keyboard.intent().z).toBe(0);
});

test("browser shortcuts such as Ctrl+S do not walk", () => {
  key("keydown", "KeyS", document.body, { ctrlKey: true });
  expect(keyboard.intent().z).toBe(0);
});
