// @vitest-environment jsdom
import type { ChatMessage } from "@pazar/shared";
import { beforeEach, expect, test } from "vitest";
import { tr } from "../i18n/index.ts";
import { chatFeature } from "./chat.ts";
import { fakeContext } from "./fake-context.ts";

let world: ReturnType<typeof fakeContext>;
let unmount: () => void;
beforeEach(() => {
  document.body.replaceChildren();
  world = fakeContext();
  unmount = chatFeature.mount(world.ctx);
});

const message = (text: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  channel: "near",
  text,
  from: "s1",
  nickname: "Emir",
  at: 0,
  ...extra,
});
const log = () => world.ctx.hud.querySelector("[role=log]")!;
const input = () => world.ctx.hud.querySelector<HTMLInputElement>("input[name=message]")!;
const enter = (extra: KeyboardEventInit = {}) =>
  input().dispatchEvent(
    new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...extra }),
  );

test("markup in a message or a name is shown as plain text", () => {
  world.receive("chat:message", message("<b>x</b>", { nickname: "<i>E</i>" }));
  expect(log().textContent).toContain("<b>x</b>");
  expect(log().textContent).toContain("<i>E</i>");
  expect(log().querySelector("b, i")).toBeNull();
  expect(world.bubbles).toEqual([{ sessionId: "s1", text: "<b>x</b>" }]);
});

test("a muted person is neither listed nor shown above their head", () => {
  world.ctx.muted.toggle("s1");
  world.receive("chat:message", message("hej"));
  expect(log().textContent).not.toContain("hej");
  expect(world.bubbles).toEqual([]);
});

test("Enter sends to the chosen channel and empties the field", () => {
  input().value = "selam";
  enter();
  expect(world.sent).toEqual([{ type: "chat:send", payload: { channel: "near", text: "selam" } }]);
  expect(input().value).toBe("");
  world.ctx.hud.querySelector<HTMLInputElement>("input[value=world]")!.click();
  input().value = "svima";
  enter();
  expect(world.sent[1]!.payload).toEqual({ channel: "world", text: "svima" });
});

test("an empty message is not sent", () => {
  input().value = "   ";
  enter();
  expect(world.sent).toEqual([]);
});

test("Enter that only finishes composing a character does not send", () => {
  input().value = "に";
  enter({ isComposing: true });
  expect(world.sent).toEqual([]);
});

test("sending too fast is explained and the text is given back", () => {
  input().value = "peta";
  enter();
  world.receive("chat:refused", { reason: "rate" });
  expect(world.ctx.hud.querySelector("[role=status]")!.textContent).toBe(tr("chatSlowDown"));
  expect(input().value).toBe("peta");
});

test("a refused message does not overwrite something newly typed", () => {
  input().value = "peta";
  enter();
  input().value = "nova";
  world.receive("chat:refused", { reason: "rate" });
  expect(input().value).toBe("nova");
});

test("only the last 100 messages are kept", () => {
  for (let i = 0; i < 120; i++) world.receive("chat:message", message(`poruka-${i}.`));
  expect(log().childElementCount).toBe(100);
  expect(log().textContent).not.toContain("poruka-19.");
  expect(log().textContent).toContain("poruka-20.");
});

test("people can be muted and unmuted from the list", () => {
  world.peers.add({ sessionId: "s1", netId: 1, nickname: "Emir", avatar: "a", colour: 0 });
  world.frame(2);
  const button = () => world.ctx.hud.querySelector<HTMLButtonElement>(".people li button")!;
  expect(button().textContent).toBe(tr("mute"));
  button().click();
  expect(world.ctx.muted.has("s1")).toBe(true);
  expect(button().textContent).toBe(tr("unmute"));
});

test("removing the feature cleans up", () => {
  unmount();
  expect(world.ctx.hud.childElementCount).toBe(0);
});
