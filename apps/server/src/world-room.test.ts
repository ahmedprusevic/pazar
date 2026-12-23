import { matchMaker } from "@colyseus/core";
import { type ChatMessage, encodePose } from "@pazar/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { DEVICE, type Person, startTestServer, step, until } from "./test-support.ts";

let world: Awaited<ReturnType<typeof startTestServer>>;
beforeAll(async () => {
  world = await startTestServer();
});
afterAll(() => world.stop());

/** How `viewer` sees `other` in the roster. */
const player = (viewer: Person, other: Person) =>
  // biome-ignore lint/suspicious/noExplicitAny: the SDK's state is untyped without a shared schema class
  (viewer.room.state as any)?.players?.get(other.room.sessionId);

test("people who arrive at the same moment share one world and see each other's names", async () => {
  const people = await Promise.all(["Amina", "Emir", "Šaćir"].map((name) => world.join(name)));
  expect(new Set(people.map((r) => r.room.roomId)).size).toBe(1);
  await until(() => player(people[0]!, people[2]!)?.nickname === "Šaćir", "the name");
});

test("an invalid identity is refused", async () => {
  await expect(world.join("x")).rejects.toThrow(/identity/i);
});

test("others receive a person's movement", async () => {
  const a = await world.join("Walker");
  const b = await world.join("Watcher");
  const spawn = await until(() => a.fix, "the spawn position");
  a.room.sendBytes("m", encodePose(step(spawn, 1)));
  const netId = await until(() => player(b, a)?.netId, "the roster");
  const pose = await until(() => {
    const p = b.poses.get(netId);
    return p && Math.abs(p.x - spawn.x - 1) < 0.05 && p;
  }, "the new position");
  expect(pose.anim).toBe(1);
});

test("an impossible jump is answered with the real position", async () => {
  const a = await world.join("Jumper");
  const spawn = await until(() => a.fix, "the spawn position");
  a.fix = null;
  a.room.sendBytes("m", encodePose(step(spawn, 20)));
  expect((await until(() => a.fix, "the correction")).x).toBeCloseTo(spawn.x, 1);
});

test("broken packets are ignored and the person can carry on", async () => {
  const a = await world.join("Broken");
  const spawn = await until(() => a.fix, "the spawn position");
  a.room.sendBytes("m", new Uint8Array(3));
  a.room.sendBytes("m", new Uint8Array([0, 0, 0, 0, 0, 0, 0, 200]));
  a.room.sendBytes("m", encodePose(step(spawn, 1)));
  a.fix = null;
  a.room.sendBytes("m", encodePose(step(spawn, 30)));
  expect((await until(() => a.fix, "the correction")).x).toBeCloseTo(spawn.x + 1, 1);
});

test("a dropped connection comes back as the same person in the same place", async () => {
  const a = await world.join("Phone");
  const b = await world.join("Friend");
  const spawn = await until(() => a.fix, "the spawn position");
  const netId = await until(() => player(b, a)?.netId, "the roster");
  a.room.sendBytes("m", encodePose(step(spawn, 2)));
  await new Promise((resolve) => setTimeout(resolve, 150));
  let back = false;
  a.room.onReconnect(() => {
    back = true;
  });
  a.room.leave(false);
  await until(() => player(b, a)?.connected === false, "the away mark");
  await until(() => back, "the reconnection");
  // They carry on from where they were, without being moved.
  a.fix = null;
  a.room.sendBytes("m", encodePose(step(spawn, 3)));
  await until(() => Math.abs((b.poses.get(netId)?.x ?? 1e9) - spawn.x - 3) < 0.05, "the next step");
  expect(a.fix).toBeNull();
  await until(() => player(b, a)?.connected === true, "the return");
  expect(player(b, a).netId).toBe(netId);
});

test("someone who leaves disappears", async () => {
  const a = await world.join("Leaver");
  const b = await world.join("Stayer");
  await until(() => player(b, a), "the roster");
  await a.room.leave();
  await until(() => !player(b, a), "the removal");
});

test("a tampered client that sends the wrong kind of message only removes itself", async () => {
  const bad = await world.join("Tampered");
  const b = await world.join("Bystander");
  await until(() => player(b, bad), "the roster");
  bad.room.reconnection.enabled = false;
  bad.room.send("m", { x: 1 });
  await until(() => !player(b, bad), "the removal");
  expect(player(b, b).connected).toBe(true);
});

test("chat works through the real server", async () => {
  const a = await world.join("Amina");
  const b = await world.join("Emir");
  const heard: ChatMessage[] = [];
  b.room.onMessage("chat:message", (message: ChatMessage) => heard.push(message));
  a.room.send("chat:send", { channel: "near", text: "selam" });
  const message = await until(() => heard[0], "the message");
  expect(message).toMatchObject({ from: a.room.sessionId, nickname: "Amina", text: "selam" });
});

test("voice is reported as unavailable when it is not set up", async () => {
  const a = await world.join("Amina");
  const replies: unknown[] = [];
  a.room.onMessage("voice:access", (reply) => replies.push(reply));
  a.room.send("voice:request");
  expect(await until(() => replies[0], "the reply")).toEqual({ unavailable: true });
});

test("clients cannot open worlds of their own", async () => {
  const response = await fetch(`http://localhost:${world.port}/matchmake/create/world`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ deviceId: DEVICE, nickname: "Creator", avatar: "a", colour: 0 }),
  });
  expect(response.ok).toBe(false);
  expect(await matchMaker.query({ name: "world" })).toHaveLength(1);
});
