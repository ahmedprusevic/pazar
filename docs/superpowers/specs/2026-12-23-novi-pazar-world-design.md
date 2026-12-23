# Novi Pazar World: design

Status: approved by the owner, 2026-12-23.

Items marked **[owner]** were stated or chosen by the project owner. Items marked **[call]** are proposals made for them and can be overruled.

## Intent

A shared, photoreal piece of Novi Pazar (Serbia) that anyone can enter from a link. You pick an avatar, type a nickname, and you are there with whoever else is online. **[owner]**

It is a social experiment **[owner]**: put real people in a familiar place together and see what happens. So it must go live early, be cheap to run, and be easy to change. **[call]**

## Goals

- Reach the world from a link with an avatar and nickname, with no install or account. **[owner: avatar and nickname; call: no account]**
- See other people move in real time and talk by live voice and text chat. **[owner]**
- Up to 500 people live at once **[owner]**, in one shared world rather than split into separate copies. **[call on the reading]**
- The place looks photoreal and locals recognise it. **[owner]**
- Works on mid-range phones and on computers. **[call]**
- New social features can be added without changing the core. **[owner wants later features such as voting; call: module design]**

## Non-goals for the first version

- The whole city. Only the first area below.
- Voting, quests, economy, user-made avatars, day/night cycle, native apps.
- Recorded voice messages. Live voice replaces them for now.

## Anti-goals

- Beautiful but empty: anything that slows joining or spreads people out.
- Runs only on a gaming PC.
- Costs that rise sharply when many people come.
- A place where local people get harassed and nobody can stop it.

## Approaches

1. **Scan the real place (Gaussian splatting). Chosen by the owner.** Most realism for the effort and cheap to serve. Lighting is mostly baked in, changes need new scans, and phones limit detail.
2. **Model by hand.** Full control and phone-friendly, but slowest and most expensive to make.
3. **Unreal streamed from cloud GPUs.** Highest ceiling, but GPU cost grows with players and models are still needed.

**Language and graphics API. [owner agreed]** TypeScript throughout, starting on WebGL2 through Spark. Rust was considered: drawing is likely limited by the graphics card, Rapier is already Rust, and the server has headroom, so it would slow changes for little gain. A single slow part can move to Rust later. WebGPU suits large scans but is not on every device, so it is tested in milestone 1.

## First area

The area the owner outlined on a map **[owner]**: Trg Gazi Isa-bega Isakovića from the Raška river, then Stevana Nemanje north to the Stane Bačanin crossing. It includes the Ras museum, the west side up to the 28. novembra pedestrian street, and the long curved building on AVNOJ-a.

About 570 m long, up to 200 m wide, about 4.6 hectares including buildings (estimated from the screenshot). Approximate boundary, lat, lon: 43.14507, 20.51959; 43.14444, 20.51949; 43.14316, 20.51916; 43.14176, 20.51875; 43.14068, 20.5183; 43.14004, 20.51784; 43.1405, 20.51702; 43.14102, 20.51734; 43.14184, 20.51678; 43.14233, 20.51659; 43.1427, 20.51787; 43.14331, 20.51872; 43.14452, 20.51916.

The whole outline is the first release. It is filmed and stored as separate sections, starting with the square, and sections load as people approach. **[call]** Outdoor space only; no interiors. **[call]** Stevana Nemanje carries traffic, so film early in the morning.

The corner filmed for milestone 1 is where Stevana Nemanje meets the square. Everyone arrives on the square.

## Constraints and known facts

- Spark documents rule-of-thumb budgets of 1-2M splats on Android, 1-3M on iPhone and 1-5M on computers. Its LoD defaults are 1M Android, 1.5M iOS, 2.5M desktop.
- Spark uses WebGL2. Its streaming format is chunked `.rad`, built with its `build-lod` tool, which needs Rust.
- `splat-transform` can produce a collision GLB from a splat. Its docs recommend floor fill for outdoor scenes. Units and axes are not documented, so we set our own convention.
- Drone filming in Serbia needs flight approval and a separate filming permit. The first capture is from the ground.
- Not confirmed by documentation: characters being hidden correctly behind splats, and the hosting requirements for `.rad` streaming. Milestone 1 tests both.
- LiveKit, an open-source voice server: a room must fit on one machine; clients can choose whose audio they receive. Published audio test: 10 speakers to 3,000 listeners on 16 cores. That is not our pattern of many possible speakers, so we must test ours. The free cloud plan stops at 100 connections.
- Colyseus: a room lives in one process, has no built-in nearby-only filtering, and its docs warn against `StateView` for large datasets. We write our own filtering for positions.

## Architecture **[call]**

pnpm monorepo, TypeScript throughout, Node 24.

| Unit              | Purpose                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`        | Vite + Three.js + Spark client. Entry screen, world rendering, avatar control, chat and voice UI. Plain TypeScript and DOM for UI; no UI framework. |
| `apps/server`     | Colyseus server. Rooms, presence, movement validation, chat, voice access, moderation.                                                              |
| Voice server      | Self-hosted LiveKit, run locally in development. The game server issues access tokens.                                                              |
| `packages/shared` | Message types, state schema, limits and validation used by both apps.                                                                               |
| `packages/world`  | World manifest type and loader: list of sections (splat URL, collision URL), spawn points, bounds, scale.                                           |
| `tools/capture`   | Scripts and written guide: from trained splat to cleaned, scaled, streamed splat plus collision mesh.                                               |
| `docs/`           | This design, decision records, capture guide.                                                                                                       |

**World convention:** metres, Y up, origin at the main spawn point. Each scene is a manifest plus asset files. Scene assets are not stored in git; they live in object storage and are referenced by URL. The repo contains a small generated placeholder scene so everything runs without a scan.

**Rendering:** Spark draws the city; avatars are normal animated GLTF characters. The collision mesh is invisible and Rapier uses it for walking. Camera is third person. Phones use on-screen joystick and drag-to-look; computers use WASD and mouse.

**Multiplayer:** one world holds 500 people; a second copy opens only above that. The client moves its own avatar immediately and sends its position about 10 times a second. The server rejects impossible speed and out-of-bounds positions. It divides the area into a grid and sends compact binary position updates: nearby people often, distant people rarely. The list of who is online (ID, nickname, avatar) is ordinary Colyseus state.

**Drawing a crowd:** the nearest avatars are fully animated (about 30 on phones, more on computers); the rest are simplified instanced figures. Exact numbers come from device tests.

**Voice:** live and proximity-based. You hear roughly the 12 nearest people talking within about 25 m, quieter with distance and placed left or right. Microphone is off until you turn it on, with push-to-talk on computers. A speaking indicator shows above avatars. Voice is never recorded. It is a public space: a modified client could listen beyond its range, which is accepted and stated in the entry notice. Worst case is roughly 0.4 Mbps per listener, or 200 Mbps for 500 people (estimate).

**Avatars:** a small set of ready-made, slightly stylised characters with colour choices, under a licence permitting this use. Making your own comes later.

**Identity:** a random ID, nickname and avatar saved on the device. Nicknames need not be unique. Voting will need stronger identity later.

**Chat:** text to people nearby, with bubbles above avatars and a scrollback panel, plus a slower whole-world channel. Length and rate limits. Messages are not stored, except recent messages attached to a report.

**Feature modules:** each social feature registers its own messages, server handlers and UI through one small interface. Chat and voice are the first two modules and prove the interface. No plugin marketplace or dynamic loading.

**Moderation:** nickname and chat word filter (Serbian and Bosnian, Latin and Cyrillic, plus English), local mute (text and voice), report, server-side voice mute, and admin kick or temporary ban using a server-side secret. Bans by device ID and IP are easy to evade; accepted for the experiment. Voice cannot be word-filtered and is not recorded, so a voice report has no evidence attached; a moderator must be present during open hours.

**Persistence:** SQLite on the server for reports, bans and simple counts.

**Measurement:** visits, time spent, message count, returning devices. A short notice on the entry screen says so. No message contents in analytics.

**Languages:** Serbian/Bosnian (Latin) and English, with text kept in locale files.

**Hosting:** static client and scene files on a CDN with object storage; one server for Colyseus and LiveKit, split in two if load tests require it. Voice needs a domain, certificate and TURN. Provider chosen at deployment. No always-on GPU.

**Failure behaviour:** lost connection shows a reconnecting state and rejoins with the same avatar; a failed scene load shows a retry; unsupported devices get a clear message.

## Capture and privacy

- If photoreal and smooth on phones conflict, phones get lower detail and computers the full version. **[call]**
- Filmed by the owner or a friend with a good phone; spending limited to occasional GPU rental and one or two servers. **[call, owner has not named a person or budget]**
- Ground-level phone or camera footage, in even light, at a quiet time, overlapping passes at two heights.
- Blur faces and number plates before training.
- Training runs occasionally on a rented GPU or desktop app, not on the server.

## Milestones

Each gets its own plan. The first plan covers milestone 0 only.

0. **Repo setup.** The structure above; web and server start with one command; two browser windows show two avatars walking, chatting and talking in the placeholder scene; lint, type check, tests and CI; README, CLAUDE.md and decision records. **This is the outcome the owner asked for.**
   - Included: collision, server movement checks, the feature-module interface with chat and voice on it, chat length and rate limits, proximity voice with local mute, nearby-only position updates, a bot script that puts 500 simulated walkers in one world, keyboard/mouse and basic touch controls, simple reconnect, locale files with both languages.
   - Later: SQLite, moderation, measurement, final avatars, deployment (milestone 2), and working capture scripts (milestone 1; milestone 0 has only the written filming guide).
1. **Scan test.** One filmed corner running on a real phone. Pass: recognisable to locals, about 30 fps on a mid-range Android, first view under 10 seconds on 4G, avatars correctly hidden behind walls. If it fails, revisit the approach before more capture. Run the same scan in Spark (WebGL2) and in a WebGPU renderer on the same phones, and keep the better one. **[owner agreed]**
2. **First real place.** Capture of the whole outlined area, section by section, avatar set, entry screen, moderation, measurement. Load test with 500 walkers and realistic voice on the real server before opening.
3. **Open the link** to a small group, then wider. Then pick what is next: voting, more area.

Milestones 0 and 1 are independent, so filming can happen at any time.

## Testing

Unit tests for shared validation, movement checks and chat limits. Server integration tests with simulated clients joining, moving and chatting. One browser smoke test: two clients see each other. A 500-bot run checks server tick time and per-client bandwidth. Look and performance are checked by hand on real devices.

## To settle before opening the link publicly

Who handles reports, the minimum age, who is responsible for stored personal data, and how long it is kept. None of this affects milestone 0. With live voice this matters more: if nobody can watch, open only at set hours.

## Left to the builder

Exact package versions, provided they are mutually compatible; file layout inside each unit; visual styling of the first UI; test runner configuration; placeholder scene contents.
