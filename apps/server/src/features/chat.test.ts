import { LIMITS } from "@pazar/shared";
import { beforeEach, expect, test, vi } from "vitest";
import { chatFeature } from "./chat.ts";
import { FakeContext } from "./fake-context.ts";

let ctx: FakeContext;
beforeEach(() => {
  vi.useFakeTimers();
  ctx = new FakeContext({ amina: 0, emir: 10, far: 60 });
  chatFeature.register(ctx);
  return () => vi.useRealTimers();
});

const near = (text: string) => ({ channel: "near", text });
const world = (text: string) => ({ channel: "world", text });

test("a nearby message reaches the sender and people close by only", () => {
  ctx.receive("amina", "chat:send", near("selam"));
  expect(ctx.sentTo("amina", "chat:message")).toMatchObject([
    { from: "amina", nickname: "amina", text: "selam", channel: "near" },
  ]);
  expect(ctx.sentTo("emir", "chat:message")).toHaveLength(1);
  expect(ctx.sentTo("far", "chat:message")).toHaveLength(0);
});

test("a world message reaches everyone", () => {
  ctx.receive("amina", "chat:send", world("selam svima"));
  for (const id of ["amina", "emir", "far"]) expect(ctx.sentTo(id, "chat:message")).toHaveLength(1);
});

test("the sixth nearby message within ten seconds is refused, and allowed again later", () => {
  for (let i = 0; i < LIMITS.chatNearPer10s + 1; i++)
    ctx.receive("amina", "chat:send", near(`${i}`));
  expect(ctx.sentTo("amina", "chat:message")).toHaveLength(5);
  expect(ctx.sentTo("amina", "chat:refused")).toEqual([{ reason: "rate" }]);
  vi.advanceTimersByTime(10_001);
  ctx.receive("amina", "chat:send", near("again"));
  expect(ctx.sentTo("amina", "chat:message")).toHaveLength(6);
});

test("the second world message within ten seconds is refused without blocking nearby chat", () => {
  ctx.receive("amina", "chat:send", world("1"));
  ctx.receive("amina", "chat:send", world("2"));
  ctx.receive("amina", "chat:send", near("3"));
  expect(ctx.sentTo("amina", "chat:refused")).toEqual([{ reason: "rate" }]);
  expect(ctx.sentTo("amina", "chat:message")).toHaveLength(2);
});

test("a malformed message is refused", () => {
  ctx.receive("amina", "chat:send", {});
  expect(ctx.sentTo("amina", "chat:refused")).toEqual([{ reason: "invalid" }]);
});

test("text that looks like markup arrives unchanged", () => {
  ctx.receive("amina", "chat:send", near("<img src=x>"));
  expect(ctx.sentTo("emir", "chat:message")).toMatchObject([{ text: "<img src=x>" }]);
});
