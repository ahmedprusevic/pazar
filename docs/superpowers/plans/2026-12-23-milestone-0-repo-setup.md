# Milestone 0: Repo Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One command starts a shared 3D placeholder world where two browser windows show two avatars walking, text chatting and talking, on a core proven with 500 simulated walkers.

**Architecture:** A pnpm monorepo. A Colyseus room keeps the roster as synced state and sends positions as compact binary packets, filtered by distance. The Three.js client draws the city with Spark splats and avatars as meshes, and walks on an invisible Rapier collision world. Chat and voice are feature modules on both sides; voice audio goes through LiveKit, with the client subscribing only to nearby speakers.

**Tech Stack:** TypeScript, pnpm, Vite, Three.js, Spark, Rapier, Colyseus, LiveKit, Vitest, Playwright, Biome.

**Spec:** `docs/superpowers/specs/2026-12-23-novi-pazar-world-design.md`

## Global Constraints

- Node 24, pnpm 12, TypeScript strict everywhere. ES modules only.
- Exact pinned versions: `@colyseus/core` 0.18.30, `@colyseus/sdk` 0.18.10, `@colyseus/schema` 5.0.53, `@colyseus/ws-transport` 0.18.5, `@colyseus/testing` 0.18.6, `three` and `@types/three` 0.188.0, `@sparkjsdev/spark` 2.4.0, `@dimforge/rapier3d-compat` 0.21.0, `livekit-client` 2.26.3, `livekit-server-sdk` 2.21.0, `vite` 8.4.5, `vitest` 5.1.2, `typescript` 7.1.2, `tsx` 4.23.16, `@playwright/test` 1.66.1, `@biomejs/biome` 2.6.11. Voice server image `livekit/livekit-server:v1.14.1`.
- Metres, Y up, origin at the main spawn point.
- UI is plain TypeScript and DOM. No UI framework. User text is only ever set with `textContent`.
- Every visible string comes from `apps/web/src/i18n/sr.ts` (Serbian/Bosnian, Latin) or `en.ts`.
- World holds 500 people. Positions 10 times a second. Voice: at most 12 people, within 25 m. Microphone off by default. Voice is never recorded.
- Scene assets never go in git. The GitHub repo is public: no secrets, only `.env.example`.
- Not in this milestone: SQLite, word filter, admin tools, reports, analytics, final avatars, deployment, working capture scripts.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. Microphone refused, or voice server down: the person can still walk and chat, and sees why voice is off. (Task 9)
2. Nicknames that are blank, too long, contain HTML, or use š/č/ћ and emoji: rejected or shown exactly as typed, never run as markup. (Tasks 1, 8)
3. Phone locked or tab in the background, then reopened: the person returns in place with the same avatar, without being thrown around. (Tasks 3, 6, 10)
4. Broken or hostile packets (wrong length, out of range, unknown animation): ignored, and the room keeps running. (Tasks 1, 3)
5. No WebGL2, or browser storage blocked: a clear message for the first; the second still lets the person in. (Task 6)

## File Structure

```
package.json pnpm-workspace.yaml tsconfig.base.json biome.json vitest.config.ts compose.yaml .env.example .gitignore
.github/workflows/ci.yml
packages/shared/src/   limits.ts identity.ts chat.ts movement.ts index.ts
packages/world/src/    manifest.ts placeholder.ts index.ts
apps/server/src/       index.ts app.ts world-room.ts state.ts interest.ts mover.ts feature.ts features/{chat,voice}.ts
apps/server/scripts/   bots.ts
apps/web/src/          main.ts i18n/{index,sr,en}.ts identity-store.ts entry.ts net.ts peers.ts feature.ts
                       scene/{renderer,splats,collision,avatars,camera}.ts input/{keyboard,touch}.ts
                       features/chat.ts features/voice/{index,select,spatial}.ts
e2e/smoke.spec.ts playwright.config.ts
docs/decisions/  docs/capture-guide.md  tools/capture/README.md  README.md  CLAUDE.md
```

Workspace packages are `@pazar/shared`, `@pazar/world`, `@pazar/server`, `@pazar/web`. Libraries export TypeScript source directly (`"exports": "./src/index.ts"`); the server runs through `tsx`; only the web app is bundled.

---

### Task 1: Workspace, checks and shared rules

**Files:** Create the root config files, `.github/workflows/ci.yml`, `packages/shared/**`. Test: `packages/shared/src/*.test.ts`.

**Interfaces produced:**

```ts
// limits.ts
export const LIMITS = {
  worldCapacity: 500,
  sendHz: 10,
  walkSpeed: 3,
  runSpeed: 6,
  maxSpeed: 8,
  maxBurstMetres: 4,
  nearRadius: 40,
  nearMax: 50,
  farSlices: 10,
  nickMin: 2,
  nickMax: 20,
  chatMax: 200,
  chatNearRadius: 30,
  chatNearPer10s: 5,
  chatWorldPer10s: 1,
  voiceRadius: 25,
  voiceReleaseRadius: 30,
  voiceMax: 12,
  reconnectSeconds: 60,
} as const;
// identity.ts
export type AvatarId = "a" | "b" | "c" | "d";
export interface Identity {
  deviceId: string;
  nickname: string;
  avatar: AvatarId;
  colour: number;
} // colour 0-7
export function parseIdentity(input: unknown): Identity | null; // trims, collapses inner whitespace
// chat.ts
export type ChatChannel = "near" | "world";
export interface ChatSend {
  channel: ChatChannel;
  text: string;
}
export interface ChatMessage extends ChatSend {
  from: string;
  nickname: string;
  at: number;
} // from = sessionId
export function parseChatSend(input: unknown): ChatSend | null;
// movement.ts
export type Anim = 0 | 1 | 2; // idle, walk, run
export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: Anim;
} // yaw radians
export interface NetPose extends Pose {
  netId: number;
}
export function encodePose(p: Pose): Uint8Array; // 8 bytes
export function decodePose(b: Uint8Array): Pose | null;
export function encodePoses(list: readonly NetPose[]): Uint8Array; // 10 bytes each, netId u16 first
export function decodePoses(b: Uint8Array): NetPose[] | null;
```

Pose layout, little endian: x, y, z as int16 in 2 cm units; yaw u8 over a full turn; anim u8.

- [ ] **Step 1: Create the workspace.** First commit the approved spec and this plan as `docs: design and milestone 0 plan`. Root scripts: `lint` (`biome ci .`), `types` (`tsc --noEmit` in each package), `test` (`vitest run`), `check` (runs those three at the same time and fails if any fails). `.gitignore` covers `node_modules`, `dist`, `.env`, `test-results`, `*.ply`, `*.spz`, `*.sog`, `*.rad`, `*.radc`, and raw video.
- [ ] **Step 2: Write failing tests.**

```ts
test("pose survives a round trip within 2 cm", () => {
  const p = decodePose(encodePose({ x: -284.51, y: 1.2, z: 99.99, yaw: 3, anim: 2 }))!;
  expect(Math.abs(p.x + 284.51)).toBeLessThanOrEqual(0.02);
  expect(Math.abs(p.yaw - 3)).toBeLessThan(0.03);
  expect(p.anim).toBe(2);
});
test("bad packets are rejected", () => {
  expect(decodePose(new Uint8Array(7))).toBeNull();
  expect(decodePose(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 9]))).toBeNull();
  expect(decodePoses(new Uint8Array(11))).toBeNull();
});
test("decodes from a view into a larger buffer", () => {
  const big = new Uint8Array(20);
  big.set(encodePose({ x: 5, y: 0, z: 0, yaw: 0, anim: 1 }), 6);
  expect(decodePose(big.subarray(6, 14))!.x).toBeCloseTo(5);
});
const id = { deviceId: "3f0e7c1a-1111-4222-8333-444455556666", avatar: "a", colour: 0 };
test.each([["  Šaćir  "], ["Ћамил"], ["Pazar 🏔️"], ["<b>x</b>"]])("accepts %s", (nickname) =>
  expect(parseIdentity({ ...id, nickname })?.nickname).toBe(nickname.trim()),
);
test.each([[""], ["   "], ["a"], ["x".repeat(21)], ["a\u0000b"], ["\u202Eabc"], [42]])(
  "rejects %j",
  (nickname) => expect(parseIdentity({ ...id, nickname })).toBeNull(),
);
test("chat text is trimmed, 1 to 200 characters", () => {
  expect(parseChatSend({ channel: "near", text: " selam " })).toEqual({
    channel: "near",
    text: "selam",
  });
  expect(parseChatSend({ channel: "near", text: " " })).toBeNull();
  expect(parseChatSend({ channel: "world", text: "x".repeat(201) })).toBeNull();
  expect(parseChatSend({ channel: "admin", text: "x" })).toBeNull();
});
```

- [ ] **Step 3:** Run `pnpm test`. Expected: fails, functions missing.
- [ ] **Step 4: Implement.** Count characters by grapheme (`Intl.Segmenter`). Reject control characters and bidirectional overrides, but allow the zero-width joiner used in emoji. `deviceId` must be a UUID.
- [ ] **Step 5: Add CI** on pull requests and `master`: install with frozen lockfile, then lint, types and test as parallel jobs.
- [ ] **Step 6:** Run `pnpm check`. Expected: all pass.
- [ ] **Step 7:** Commit `feat: workspace and shared rules`.

### Task 2: World manifest and placeholder scene

**Files:** Create `packages/world/**`. Test: `packages/world/src/*.test.ts`.

**Interfaces produced:**

```ts
export type Vec3 = [number, number, number];
export interface Box { centre: Vec3; size: Vec3; colour: string }
export interface UrlSection { kind: "url"; id: string; origin: Vec3; splatUrl: string; collisionUrl: string }
export interface PlaceholderSection { kind: "placeholder"; id: string; origin: Vec3; boxes: Box[] }
export interface WorldManifest {
  version: 1; id: string; name: string;
  bounds: { min: Vec3; max: Vec3 }; spawns: { position: Vec3; yaw: number }[];
  sections: (UrlSection | PlaceholderSection)[];
}
export function parseManifest(input: unknown): WorldManifest; // throws Error naming the bad field
export const placeholderWorld: WorldManifest;
```

- [ ] **Step 1: Write failing tests:** `parseManifest(placeholderWorld)` returns an equal object; a manifest with no spawns throws `/spawns/`; one with `bounds.min[0] > bounds.max[0]` throws `/bounds/`; every placeholder spawn is inside bounds and not inside any box; there are at least 8 spawns.
- [ ] **Step 2:** Run `pnpm test packages/world`. Expected: fails.
- [ ] **Step 3: Implement.** The placeholder is a 60 x 60 m square joined to a 12 x 140 m street with box buildings on both sides, one box tower, and ground boxes whose top is y = 0.
- [ ] **Step 4:** Run the test again. Expected: pass.
- [ ] **Step 5:** Commit `feat: world manifest and placeholder scene`.

### Task 3: World server with nearby-only movement

**Files:** Create `apps/server/src/{index,app,world-room,state,interest,mover}.ts`. Test: `apps/server/src/{interest,mover,world-room}.test.ts`.

**Interfaces consumed:** Tasks 1 and 2. **Produced:**

```ts
// state.ts, using the @colyseus/schema 5 builder: schema({ ... }, "Player"), t.string(), t.uint16(), t.map(Player)
// Player: netId u16, nickname, avatar, colour u8, connected boolean.  WorldState: players: map by sessionId
// mover.ts
export class Mover {
  constructor(start: Pose, bounds: WorldManifest["bounds"], now: number);
  readonly pose: Pose;
  tryMove(next: Pose, now: number): boolean;
}
// interest.ts
export class InterestGrid {
  set(netId: number, pose: Pose): void;
  remove(netId: number): void;
  near(netId: number, radius: number, max: number): number[]; // nearest first, never self
  packetFor(netId: number, tick: number): NetPose[];
} // near ones + this tick's 1/farSlices of the rest
// app.ts
export function createApp(): Server; // room name "world"
```

Messages: client sends bytes `"m"` (one pose). Server sends bytes `"p"` (poses), and `"fix"` (one pose) when a move is refused. On join the server sends `"fix"` with the spawn pose.

- [ ] **Step 1: Write failing tests for `Mover`:** walking at 6 m/s with 100 ms steps is accepted; a 10 m jump after 100 ms is refused and `pose` is unchanged; after a 30 s silence a 3 m move is accepted but 10 m is refused; a move outside bounds is refused. Allowance refills at `maxSpeed` metres a second and is capped at `maxBurstMetres`.
- [ ] **Step 2: Write failing tests for `InterestGrid`:** with 500 people in a line 1 m apart, `near(0, 40, 50)` returns ids 1 to 40 in order; `max` is respected when 100 stand together; over `farSlices` consecutive ticks `packetFor` includes every other person at least once; removed people never appear.
- [ ] **Step 3: Write failing room tests** with `boot(createApp())`: two clients share a room and see each other's nickname; an invalid identity is refused; when A moves, B gets a `"p"` containing A's `netId`; a 3-byte `"m"` does not disconnect anyone and later moves still work; after a dropped connection A reconnects with the same `netId` and pose; after a deliberate leave A is removed from state.
- [ ] **Step 4:** Run `pnpm test apps/server`. Expected: fails.
- [ ] **Step 5: Implement.** `maxClients` and `patchRate` (100) come from `LIMITS`. Create one `world` room at startup with `autoDispose = false`, so simultaneous arrivals share it; `joinOrCreate` opens another only when it is full. Send packets from `setTimestep(..., 100)`. Use `onDrop` with `allowReconnection(client, LIMITS.reconnectSeconds)`. Set `maxMessagesPerSecond` to 40. Reuse freed `netId`s only after 10 s. `index.ts` listens on `PORT`, default 2567.
- [ ] **Step 6:** Run the tests again. Expected: pass.
- [ ] **Step 7:** Commit `feat: world server with nearby-only movement`.

### Task 4: 500-walker test

**Files:** Create `apps/server/scripts/bots.ts`; add root script `bots`.

**Interfaces:** `pnpm bots --count 500 --seconds 30 [--url ws://...]`. Without `--url` it starts its own server in a separate process, so bot work does not distort server timing. The server logs average and worst tick time every 5 s when `TICK_STATS=1`.

- [ ] **Step 1: Implement.** Bots join 25 at a time, walk at 3 m/s between random points inside bounds, and count bytes received.
- [ ] **Step 2: Make it judge itself.** Exit 1 unless all are in one room, none disconnected, average tick is under 25 ms, worst under 100 ms, and position traffic per client is under 16 kB/s. Print the numbers either way.
- [ ] **Step 3:** Run `pnpm bots --count 500 --seconds 30`. Expected: exit 0. Record the numbers and machine in `docs/decisions/0003-multiplayer.md` (Task 10 completes that file).
- [ ] **Step 4:** Commit `test: 500-walker load check`.

### Task 5: Feature modules, chat and voice access on the server

**Files:** Create `apps/server/src/feature.ts`, `features/{chat,voice}.ts`, `compose.yaml`, `.env.example`; modify `world-room.ts`. Test: `features/{chat,voice}.test.ts`.

**Interfaces produced:**

```ts
export interface ServerFeatureContext {
  roomId: string;
  onMessage(type: string, handler: (sessionId: string, payload: unknown) => void | Promise<void>): void;
  send(sessionId: string, type: string, payload: unknown): void;
  broadcast(type: string, payload: unknown): void;
  nearby(sessionId: string, radius: number): string[]; // excludes self
  nickname(sessionId: string): string | undefined;
  onLeave(handler: (sessionId: string) => void): void;
}
export interface ServerFeature { name: string; register(ctx: ServerFeatureContext): void }
export const chatFeature: ServerFeature;
export function voiceFeature(env: { url?: string; key?: string; secret?: string }): ServerFeature;
```

Messages: `chat:send` (ChatSend), `chat:message` (ChatMessage), `chat:refused` (`{ reason: "rate" | "invalid" }`), `voice:request`, `voice:access` (`{ url, token } | { unavailable: true }`).

- [ ] **Step 1: Write failing chat tests:** a near message reaches the sender and someone 10 m away but not someone 60 m away; a world message reaches all; the sixth near message within 10 s gets `chat:refused` with `rate`; the second world message within 10 s likewise; `{}` gets `invalid`; `<img src=x>` arrives unchanged.
- [ ] **Step 2: Write failing voice tests:** the token's decoded claims have `sub` equal to the sessionId, room equal to roomId, `canPublish` and `canSubscribe` true, `canPublishSources` only microphone, `canPublishData` false, and a lifetime of 10 minutes; with no settings the reply is `{ unavailable: true }`.
- [ ] **Step 3:** Run `pnpm test apps/server`. Expected: the new tests fail.
- [ ] **Step 4: Implement.** `compose.yaml` runs the pinned LiveKit image in `--dev` mode, bound to all interfaces with node IP 127.0.0.1, ports 7880/tcp, 7881/tcp, 7882/udp. `.env.example` holds `LIVEKIT_URL=ws://localhost:7880` and LiveKit's public development key pair (`devkey` / `secret`), marked as local only. The server refuses to start with those keys when `NODE_ENV=production`.
- [ ] **Step 5:** Run the tests again. Expected: pass. Then `docker compose up -d` and `curl -s localhost:7880` prints `OK`.
- [ ] **Step 6:** Commit `feat: chat and voice access`.

### Task 6: Entry screen and connection in the browser

**Files:** Create `apps/web/{index.html,vite.config.ts}`, `src/{main,identity-store,entry,net,peers}.ts`, `src/i18n/*`. Test: `src/{identity-store,entry,peers,i18n}.test.ts` (jsdom).

**Interfaces produced:**

```ts
export function loadIdentity(s: Storage | null): Identity | null;
export function saveIdentity(s: Storage | null, id: Identity): void; // never throws
export function showEntry(root: HTMLElement, saved: Identity | null): Promise<Identity>;
export type NetStatus = "connected" | "reconnecting" | "lost";
export interface Net {
  sessionId: string;
  sendPose(p: Pose): void;
  send(type: string, payload?: unknown): void;
  on(type: string, handler: (payload: any) => void): () => void;
  onFix(h: (p: Pose) => void): () => void;
  onStatus(h: (s: NetStatus) => void): () => void;
  peers: Peers;
  leave(): void;
}
export function connect(url: string, id: Identity): Promise<Net>;
export interface Peer {
  sessionId: string;
  netId: number;
  nickname: string;
  avatar: AvatarId;
  colour: number;
}
export class Peers {
  list(): Peer[];
  push(poses: NetPose[], now: number): void;
  poseAt(netId: number, now: number): Pose | null;
}
export type StringKey = keyof typeof import("./i18n/sr").sr;
export function tr(key: StringKey): string;
```

- [ ] **Step 1: Write failing tests:** `sr` and `en` have identical keys; a storage that throws still allows entry; without WebGL2 the page shows `tr("unsupported")` and no form; a saved identity pre-fills the form; a one-letter nickname shows the error and does not resolve; `poseAt` returns the midpoint between two samples 100 ms apart, turns the short way across 0/2π, holds the last pose when data stops, and jumps instead of sliding when two samples are over 20 m apart.
- [ ] **Step 2:** Run `pnpm test apps/web`. Expected: fails.
- [ ] **Step 3: Implement.** Draw peers 150 ms in the past, or 1.2 s for those only getting distant updates. On `lost`, show a rejoin button that keeps the same identity. Check WebGL2 before the entry form and show `tr("unsupported")` if missing. Entry shows four avatars, eight colours, the nickname field, and this notice:
  - sr: "Ovo je javni prostor i društveni eksperiment. Glas i poruke mogu čuti i vidjeti i drugi, ne samo oni pored tebe. Glas se ne snima."
  - en: "This is a public space and a social experiment. Others can hear and read what you say, not only the people next to you. Voice is not recorded."
- [ ] **Step 4:** Run the tests again. Expected: pass.
- [ ] **Step 5:** Add root script `dev`: start `docker compose up -d` (warn and continue if Docker is not running), then server and web together. Run it; entering a nickname connects and the server logs a join.
- [ ] **Step 6:** Commit `feat: entry screen and connection`.

### Task 7: Walkable world and avatars

**Files:** Create `src/scene/*`, `src/input/*`; modify `main.ts`. Test: `src/scene/{collision,avatars}.test.ts`, `src/input/touch.test.ts`.

**Interfaces produced:**

```ts
export interface MoveIntent {
  x: number;
  z: number;
  run: boolean;
} // length at most 1, camera-relative
export class Walker {
  static create(m: WorldManifest): Promise<Walker>;
  step(intent: MoveIntent, cameraYaw: number, dt: number): Pose;
  teleport(p: Pose): void;
}
export function loadSplats(
  scene: THREE.Scene,
  m: WorldManifest,
  quality: "phone" | "desktop",
): Promise<void>;
export class AvatarCrowd {
  constructor(scene: THREE.Scene, detailedMax: number);
  update(peers: { peer: Peer; pose: Pose }[], camera: THREE.Camera, dt: number): void;
}
export function pickDetailed(distances: { netId: number; d: number }[], max: number): Set<number>;
```

- [ ] **Step 1: Write failing tests:** `Walker` moves about 3 m in 1 s of walking and 6 m running; it stops at a building; it stays on the ground at y = 0; after a 5 s frame gap it moves at most 0.6 m and does not fall through; `pickDetailed` returns the nearest `max`; pushing the joystick beyond its rim still gives length 1.
- [ ] **Step 2:** Run `pnpm test apps/web`. Expected: fails.
- [ ] **Step 3: Implement.**
  - Splats: Spark `SplatMesh`. Placeholder sections use `constructSplats` with `pushSplat` over the box faces, about 150k in total on desktop and 60k on phones. URL sections use `{ url, paged: true }`, load within 150 m and unload beyond 200 m.
  - Collision: placeholder boxes become cuboids; URL sections load the GLB as a trimesh. Kinematic character controller, 0.3 m radius, 1.7 m tall, 0.35 m steps, frame time capped at 0.1 s.
  - Avatars: code-built low-poly people with swinging limbs, four body variants. `detailedMax` is 30 on phones and 80 on desktop; the rest share an `InstancedMesh`. Nickname labels are canvas textures drawn for the nearest 30 only.
  - Camera: third person, pulled in when a wall is in the way. Keyboard: WASD or arrows, Shift to run, drag to look; keys are ignored while typing. Touch: left half joystick, right half look.
  - On a lost WebGL context show `tr("graphicsLost")` with a reload button.
- [ ] **Step 4:** Run the tests again. Expected: pass.
- [ ] **Step 5: Look at it.** With `pnpm dev`, open two windows. Both people are visible, walls stop you, and an avatar behind a building is hidden by the splats. Save a screenshot and note the result in `docs/decisions/0002-photoreal-splats.md`: this is an open question in the spec. If avatars show through, stop and report before continuing.
- [ ] **Step 6:** Commit `feat: walkable placeholder world`.

### Task 8: Chat in the browser

**Files:** Create `src/feature.ts`, `src/features/chat.ts`; modify `main.ts`. Test: `src/features/chat.test.ts`.

**Interfaces produced:**

```ts
export interface ClientFeatureContext {
  net: Net;
  hud: HTMLElement;
  tr: typeof tr;
  self(): Pose;
  muted: {
    has(sessionId: string): boolean;
    toggle(sessionId: string): void;
    onChange(h: () => void): () => void;
  };
  bubble(sessionId: string, text: string): void;
  onFrame(h: (dt: number) => void): () => void;
}
export interface ClientFeature {
  name: string;
  mount(ctx: ClientFeatureContext): () => void;
}
```

- [ ] **Step 1: Write failing tests:** a message of `<b>x</b>` appears as literal text with no `b` element; messages from a muted person are not shown; `chat:refused` with `rate` shows `tr("chatSlowDown")`; only the last 100 messages are kept; Enter during IME composition does not send.
- [ ] **Step 2:** Run the test. Expected: fails.
- [ ] **Step 3: Implement** a panel with Nearby and Everyone tabs, a list of people with a mute button each, and bubbles above avatars for 6 s. Mutes last for the session.
- [ ] **Step 4:** Run the test. Expected: pass. Commit `feat: text chat`.

### Task 9: Live proximity voice in the browser

**Files:** Create `src/features/voice/{index,select,spatial}.ts`; modify `main.ts`. Test: `src/features/voice/{select,index}.test.ts`.

**Interfaces produced:**

```ts
export function selectVoices(
  candidates: { id: string; distance: number }[],
  current: ReadonlySet<string>,
): Set<string>;
export type VoiceState = "off" | "connecting" | "listening" | "talking" | "denied" | "unavailable";
```

- [ ] **Step 1: Write failing tests:** `selectVoices` returns at most 12, nearest first; someone at 27 m is kept if already heard but not newly added; someone at 31 m is dropped; muted people are never passed in. With a fake LiveKit room: refused microphone gives `denied` while listening continues; `{ unavailable: true }` gives `unavailable` and chat still works; a rejected connection gives `unavailable` and retries at 5, 15 and 45 s.
- [ ] **Step 2:** Run the test. Expected: fails.
- [ ] **Step 3: Implement.** Connect after entry with `autoSubscribe: false`, so people can listen before turning on a microphone. Candidates are peers with a published, unmuted microphone. Re-select 4 times a second with `publication.setSubscribed()`. Use `webAudioMix` and one `PannerNode` per person through `setWebAudioPlugins`: equal-power, linear falloff, full volume within 2 m, silent at 25 m. Move the `AudioContext` listener with the avatar. Resume audio from the entry button press, as phones require. Microphone button toggles; hold V to talk on computers. Speaking indicator from `ActiveSpeakersChanged`. Request a new token before every reconnect.
- [ ] **Step 4:** Run the test. Expected: pass.
- [ ] **Step 5: Try it** with headphones in two windows: volume falls with distance, side changes when you turn, silence beyond 25 m. Report what was and was not checked by ear.
- [ ] **Step 6:** Commit `feat: live proximity voice`.

### Task 10: End-to-end check and documentation

**Files:** Create `e2e/smoke.spec.ts`, `playwright.config.ts`, `README.md`, `CLAUDE.md`, `docs/decisions/0001-browser-first.md`, `0002-photoreal-splats.md`, `0003-multiplayer.md`, `0004-voice.md`, `docs/capture-guide.md`, `tools/capture/README.md`; modify `ci.yml`.

**Interfaces:** in development and test builds only, `window.__pazar` exposes `{ self(): Pose; peers(): { nickname: string; pose: Pose }[]; voice(): { state: VoiceState; hearing: string[] } }`.

- [ ] **Step 1: Write the smoke test** with two browser contexts, a fake microphone (`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`) and software WebGL: A and B enter; each lists the other; A holds W for 1 s and B sees A move more than 1 m; A sends "Selam" and B reads it; A turns on the microphone and B's `hearing` contains A; A goes offline for 5 s and returns with the same nickname and position within 1 m.
- [ ] **Step 2:** Run `pnpm e2e`. Expected: pass, with no uncaught page errors.
- [ ] **Step 3: Add CI jobs** for the smoke test (with the LiveKit container) and `pnpm bots --count 200 --seconds 20`, alongside the existing jobs. CI bots check connections and room count only; timing limits apply locally, because shared runners are noisy.
- [ ] **Step 4: Write the documents.** README: what it is, `pnpm install`, `pnpm dev`, the checks, trying it on a phone (microphone needs HTTPS there). CLAUDE.md: commands, unit boundaries, conventions from Global Constraints, how to add a feature module. Decisions: context, choice, consequences, one page at most. Capture guide: the first corner (Stevana Nemanje at the square), even light, early morning, locked exposure and focus, slow overlapping passes at two heights, 5 to 10 minutes, blur faces and plates, never commit footage, drone rules. `tools/capture/README.md` says the scripts come in milestone 1.
- [ ] **Step 5: Final run from a clean clone** in a temporary folder: `pnpm install && pnpm check && pnpm e2e && pnpm bots --count 500 --seconds 30`. Expected: all pass.
- [ ] **Step 6:** Commit `docs: setup, decisions and capture guide`.
