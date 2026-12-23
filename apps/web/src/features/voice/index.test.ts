// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { tr } from "../../i18n/index.ts";
import { fakeContext } from "../fake-context.ts";
import { voiceFeature } from "./index.ts";
import type { VoiceRoom, VoiceRoomEvents } from "./room.ts";

class FakeRoom implements VoiceRoom {
  static all: FakeRoom[] = [];
  static refuseConnection = false;
  micRefused = false;
  mic = false;
  speakers: string[] = [];
  heard = new Set<string>();
  closed = false;
  events: VoiceRoomEvents;
  constructor(events: VoiceRoomEvents) {
    this.events = events;
    FakeRoom.all.push(this);
  }
  async connect() {
    if (FakeRoom.refuseConnection) throw new Error("no route");
  }
  async setMicrophone(on: boolean) {
    if (on && this.micRefused) throw new DOMException("no", "NotAllowedError");
    this.mic = on;
  }
  openMicrophones = () => this.speakers;
  setHeard(id: string, on: boolean) {
    if (on) this.heard.add(id);
    else this.heard.delete(id);
  }
  heardNow = () => [...this.heard];
  place() {}
  moveListener() {}
  close() {
    this.closed = true;
  }
}

let world: ReturnType<typeof fakeContext>;
let unmount: () => void;
const tick = () => vi.advanceTimersByTimeAsync(0);
const button = () => world.ctx.hud.querySelector<HTMLButtonElement>(".voice button")!;
const status = () => world.ctx.hud.querySelector(".voice [role=status]")!.textContent;
const requests = () => world.sent.filter((m) => m.type === "voice:request").length;
const room = () => FakeRoom.all.at(-1)!;
const key = (type: string, target: EventTarget = document.body) =>
  target.dispatchEvent(new KeyboardEvent(type, { code: "KeyV", bubbles: true }));

async function grant() {
  world.receive("voice:access", { url: "ws://voice", token: "t" });
  await tick();
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeRoom.all = [];
  FakeRoom.refuseConnection = false;
  document.body.replaceChildren();
  world = fakeContext();
  unmount = voiceFeature((events) => new FakeRoom(events)).mount(world.ctx);
});
afterEach(() => {
  unmount();
  vi.useRealTimers();
});

test("people can listen without turning on their microphone", async () => {
  expect(status()).toBe(tr("voiceConnecting"));
  await grant();
  expect(status()).toBe(tr("voiceListening"));
  expect(room().mic).toBe(false);
});

test("the button turns the microphone on and off", async () => {
  await grant();
  button().click();
  await tick();
  expect(room().mic).toBe(true);
  expect(status()).toBe(tr("voiceTalking"));
  expect(button().getAttribute("aria-pressed")).toBe("true");
  button().click();
  await tick();
  expect(room().mic).toBe(false);
});

test("holding V talks only while it is held, and not while writing", async () => {
  await grant();
  key("keydown");
  await tick();
  expect(room().mic).toBe(true);
  key("keyup");
  await tick();
  expect(room().mic).toBe(false);
  key("keydown", document.body.appendChild(document.createElement("input")));
  await tick();
  expect(room().mic).toBe(false);
});

test("switching to another window while holding V stops talking", async () => {
  await grant();
  key("keydown");
  await tick();
  window.dispatchEvent(new Event("blur"));
  await tick();
  expect(room().mic).toBe(false);
});

test("a refused microphone is explained and listening goes on", async () => {
  await grant();
  room().micRefused = true;
  button().click();
  await tick();
  expect(status()).toBe(tr("voiceDenied"));
  world.peers.add({ sessionId: "s1", netId: 1, nickname: "E", avatar: "a", colour: 0 });
  world.peers.push([{ netId: 1, x: 5, y: 0, z: 0, yaw: 0, anim: 0 }], performance.now());
  room().speakers = ["s1"];
  world.frame(1);
  expect(room().heard.has("s1")).toBe(true);
});

test("only people nearby who are not muted are heard", async () => {
  await grant();
  for (const [i, x] of [5, 60, 6].entries()) {
    world.peers.add({ sessionId: `s${i}`, netId: i, nickname: "E", avatar: "a", colour: 0 });
    world.peers.push([{ netId: i, x, y: 0, z: 0, yaw: 0, anim: 0 }], performance.now());
  }
  room().speakers = ["s0", "s1", "s2"];
  world.ctx.muted.toggle("s2");
  world.frame(1);
  expect([...room().heard]).toEqual(["s0"]);
  world.ctx.muted.toggle("s0");
  world.frame(1);
  expect(room().heard.size).toBe(0);
});

test("a server without voice says so and does not keep asking", async () => {
  world.receive("voice:access", { unavailable: true });
  await vi.advanceTimersByTimeAsync(120_000);
  expect(status()).toBe(tr("voiceUnavailable"));
  expect(requests()).toBe(1);
});

test("a failed connection is retried after 5, 15 and 45 seconds with new access each time", async () => {
  FakeRoom.refuseConnection = true;
  await grant();
  expect(status()).toBe(tr("voiceUnavailable"));
  for (const [wait, expected] of [
    [5, 2],
    [15, 3],
    [45, 4],
  ] as const) {
    await vi.advanceTimersByTimeAsync(wait * 1000 - 100);
    expect(requests()).toBe(expected - 1);
    await vi.advanceTimersByTimeAsync(200);
    expect(requests()).toBe(expected);
    await grant();
  }
  await vi.advanceTimersByTimeAsync(300_000);
  expect(requests()).toBe(4);
  FakeRoom.refuseConnection = false;
  button().click(); // Asking by hand always tries again.
  expect(requests()).toBe(5);
  await grant();
  expect(status()).not.toBe(tr("voiceUnavailable"));
});

test("losing the voice server later leads to a retry", async () => {
  await grant();
  room().events.onDisconnected();
  expect(status()).toBe(tr("voiceUnavailable"));
  await vi.advanceTimersByTimeAsync(5100);
  await grant();
  expect(status()).toBe(tr("voiceListening"));
});

test("a server that never answers counts as a failure", async () => {
  await vi.advanceTimersByTimeAsync(10_100);
  expect(status()).toBe(tr("voiceUnavailable"));
});

test("leaving closes the voice connection", async () => {
  await grant();
  unmount();
  expect(room().closed).toBe(true);
  expect(world.ctx.hud.childElementCount).toBe(0);
});
