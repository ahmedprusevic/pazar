# Novi Pazar

A shared, photoreal 3D place in the browser with text chat and live voice. Read the [design](docs/superpowers/specs/2026-12-23-novi-pazar-world-design.md) before larger changes, and [docs/decisions](docs/decisions) before changing the stack.

## Commands

- `pnpm dev`: everything, at http://localhost:5180 (server on 2567, voice on 7880)
- `pnpm check`: lint, types and unit tests. Run before every commit.
- `pnpm test <path>`: some of the tests
- `pnpm e2e`: two real browsers. Run after touching the connection, movement, chat or voice.
- `pnpm bots`: 500 walkers. Run after touching `world-room.ts`, `interest.ts` or the packet format.

## Boundaries

- `packages/shared`: limits, validation and packet formats. Every number both sides must agree on is in `limits.ts`.
- `packages/world`: the manifest of the city. No rendering code.
- `apps/server`: the server decides. It checks everything clients send.
- `apps/web/src/scene`: the only place that knows Three.js, Spark and Rapier.
- `apps/web/src/features` and `apps/server/src/features`: social features. They use only the context they are given (`feature.ts`), never the scene or the room.

## Adding a feature

1. Put message types and validation in `packages/shared`.
2. Write a `ServerFeature` and add it to the list in `apps/server/src/app.ts`.
3. Write a `ClientFeature` and add it to the list in `apps/web/src/main.ts`.
4. Test each side with its `fake-context.ts`.

## Conventions

- Metres, Y up, origin at the main spawn point. Yaw 0 faces +Z.
- Text from people is only ever shown as plain text (`textContent` or `el()`), never as HTML.
- Every visible text is in both `i18n/sr.ts` and `i18n/en.ts`.
- Positions are binary packets, never synced state.
- The repository is public. No secrets, no raw footage, no scene files.
- Dependencies are pinned to exact versions. Do not loosen pnpm's supply-chain settings to make an install work.
