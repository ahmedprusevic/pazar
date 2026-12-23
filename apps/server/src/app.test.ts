import type { AddressInfo } from "node:net";
import { matchMaker } from "@colyseus/core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startTestServer, until } from "./test-support.ts";

// In a file of its own: Colyseus keeps its worlds per process, so stopping one server
// empties the list of every other one.
let world: Awaited<ReturnType<typeof startTestServer>>;
beforeAll(async () => {
  world = await startTestServer("127.0.0.1");
});
afterAll(() => world.stop());

test("the server can be kept to this computer", () => {
  expect((world.server.transport.server!.address() as AddressInfo).address).toBe("127.0.0.1");
});

test("someone alone still hears from the server, so silence means a broken connection", async () => {
  const a = await world.join("Alone");
  let packets = 0;
  a.room.onMessage("p", () => packets++);
  await until(() => packets >= 3, "three packets");
  await a.room.leave();
});

test("the first world stays open when everyone leaves, an extra one closes", async () => {
  const worlds = async () => (await matchMaker.query({ name: "world" })).map((r) => r.roomId);
  const [first] = await worlds();
  const a = await world.join("First");
  await matchMaker.getLocalRoomById(first!).lock();
  const b = await world.join("Second");
  expect(await worlds()).toEqual([first, b.room.roomId]);

  await Promise.all([a.room.leave(), b.room.leave()]);
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(await worlds()).toEqual([first]);
});
