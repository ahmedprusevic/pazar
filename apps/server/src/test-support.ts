import { Client, type Room } from "@colyseus/sdk";
import { decodePose, decodePoses, type NetPose, type Pose } from "@pazar/shared";
import { startServer } from "./app.ts";

export const DEVICE = "3f0e7c1a-1111-4222-8333-444455556666";

export interface Person {
  room: Room;
  /** The last position the server insisted on. */
  fix: Pose | null;
  poses: Map<number, NetPose>;
}

export async function startTestServer(host?: string) {
  const { server, port } = await startServer(0, { voice: null }, host);
  const people: Person[] = [];
  return {
    port,
    server,
    async join(nickname: string, extra: object = {}): Promise<Person> {
      const room = await new Client(`ws://localhost:${port}`).joinOrCreate("world", {
        deviceId: DEVICE,
        nickname,
        avatar: "a",
        colour: 0,
        ...extra,
      });
      const person: Person = { room, fix: null, poses: new Map() };
      room.onMessage("*", () => {});
      room.onMessage("fix", (bytes: Uint8Array) => {
        person.fix = decodePose(bytes);
      });
      room.onMessage("p", (bytes: Uint8Array) => {
        for (const pose of decodePoses(bytes) ?? []) person.poses.set(pose.netId, pose);
      });
      room.reconnection.minUptime = 0;
      people.push(person);
      return person;
    },
    async stop() {
      await Promise.all(people.map(({ room }) => room.leave().catch(() => {})));
      await server.gracefullyShutdown(false);
    },
  };
}

export function until<T>(check: () => T | undefined | null | false, what: string): Promise<T> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      const value = check();
      if (value) {
        clearInterval(timer);
        resolve(value);
      } else if (Date.now() - started > 2500) {
        clearInterval(timer);
        reject(new Error(`Timed out waiting for ${what}`));
      }
    }, 10);
  });
}

export const step = (from: Pose, dx: number): Pose => ({ ...from, x: from.x + dx, anim: 1 });
