/**
 * Fills one world with simulated walkers and judges the result.
 *   pnpm bots --count 500 --seconds 30 [--url ws://host:port] [--no-timing]
 * Without --url it starts its own server in a separate process.
 */
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Client, type Room } from "@colyseus/sdk";
import { decodePose, encodePose, LIMITS, type Pose } from "@pazar/shared";
import { placeholderWorld } from "@pazar/world";

const { values } = parseArgs({
  options: {
    count: { type: "string", default: "500" },
    seconds: { type: "string", default: "30" },
    url: { type: "string" },
    "no-timing": { type: "boolean", default: false },
  },
});
const count = Number(values.count);
const seconds = Number(values.seconds);
const MAX_AVERAGE_MS = 50; // half of the 100 ms between updates
const MAX_WORST_BURST_MS = 100;
const MAX_BYTES_PER_SECOND = 16_000;
const JOIN_BATCH = 25;
const TEST_PORT = 28567;

interface Tick {
  people: number;
  averageMs: number;
  worstBurstMs: number;
}
const ticks: Tick[] = [];

async function startOwnServer(): Promise<{ url: string; stop: () => void }> {
  const child = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { ...process.env, PORT: String(TEST_PORT), TICK_STATS: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  process.on("exit", () => child.kill());
  await new Promise<void>((resolve, reject) => {
    child.on("exit", (code) => reject(new Error(`The server stopped with code ${code}`)));
    child.stdout.on("data", (chunk: Buffer) => {
      for (const line of chunk.toString().split("\n")) {
        if (line.startsWith("TICK ")) ticks.push(JSON.parse(line.slice(5)) as Tick);
        if (line.includes("listening")) resolve();
      }
    });
  });
  return { url: `ws://localhost:${TEST_PORT}`, stop: () => child.kill() };
}

class Bot {
  bytes = 0;
  dropped = false;
  #room: Room;
  #pose: Pose | null = null;
  #target = randomPoint();

  constructor(room: Room) {
    this.#room = room;
    room.onMessage("*", () => {});
    room.onMessage("fix", (bytes: Uint8Array) => {
      this.#pose = decodePose(bytes);
    });
    room.onMessage("p", (bytes: Uint8Array) => {
      this.bytes += bytes.byteLength;
    });
    room.onDrop(() => {
      this.dropped = true;
    });
  }

  get roomId(): string {
    return this.#room.roomId;
  }

  step(): void {
    if (!this.#pose) return;
    const dx = this.#target.x - this.#pose.x;
    const dz = this.#target.z - this.#pose.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 1) {
      this.#target = randomPoint();
      return;
    }
    const stride = LIMITS.walkSpeed / LIMITS.sendHz / distance;
    this.#pose = {
      ...this.#pose,
      x: this.#pose.x + dx * stride,
      z: this.#pose.z + dz * stride,
      yaw: Math.atan2(dx, dz),
      anim: 1,
    };
    this.#room.sendBytes("m", encodePose(this.#pose));
  }
}

function randomPoint(): { x: number; z: number } {
  const { min, max } = placeholderWorld.bounds;
  const between = (a: number, b: number) => a + 1 + Math.random() * (b - a - 2);
  return { x: between(min[0], max[0]), z: between(min[2], max[2]) };
}

const target = values.url ? { url: values.url, stop: () => {} } : await startOwnServer();
const bots: Bot[] = [];
while (bots.length < count) {
  const batch = Math.min(JOIN_BATCH, count - bots.length);
  const joined = await Promise.all(
    Array.from({ length: batch }, async (_, i) => {
      const room = await new Client(target.url).joinOrCreate("world", {
        deviceId: randomUUID(),
        nickname: `Bot ${bots.length + i}`,
        avatar: "a",
        colour: i % 8,
      });
      return new Bot(room);
    }),
  );
  bots.push(...joined);
}
console.log(`${bots.length} walkers joined; measuring for ${seconds} s`);

for (const bot of bots) bot.bytes = 0;
const measuredFrom = Date.now();
const walking = setInterval(() => {
  for (const bot of bots) bot.step();
}, 1000 / LIMITS.sendHz);
await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
clearInterval(walking);
const elapsed = (Date.now() - measuredFrom) / 1000;

const full = ticks.filter((t) => t.people === count);
const result = {
  walkers: bots.length,
  worlds: new Set(bots.map((b) => b.roomId)).size,
  dropped: bots.filter((b) => b.dropped).length,
  averageUpdateMs: full.length
    ? Number((full.reduce((sum, t) => sum + t.averageMs, 0) / full.length).toFixed(2))
    : null,
  worstBurstMs: full.length ? Math.max(...full.map((t) => t.worstBurstMs)) : null,
  bytesPerSecondEach: Math.round(bots.reduce((sum, b) => sum + b.bytes, 0) / count / elapsed),
};
console.log(result);

const problems: string[] = [];
if (result.worlds !== 1) problems.push("walkers were split between worlds");
if (result.dropped > 0) problems.push("walkers lost their connection");
if (result.bytesPerSecondEach === 0) problems.push("no positions arrived");
if (result.bytesPerSecondEach > MAX_BYTES_PER_SECOND) problems.push("too much traffic per person");
if (!values.url && !values["no-timing"]) {
  if (result.averageUpdateMs === null || result.worstBurstMs === null)
    problems.push("the server reported no timings");
  else {
    if (result.averageUpdateMs >= MAX_AVERAGE_MS) problems.push("average update too slow");
    if (result.worstBurstMs >= MAX_WORST_BURST_MS) problems.push("a single burst took too long");
  }
}
target.stop();
for (const problem of problems) console.error(`FAILED: ${problem}`);
if (problems.length === 0) console.log("PASSED");
process.exit(problems.length === 0 ? 0 : 1);
