# Novi Pazar

A shared 3D piece of Novi Pazar, Serbia, that opens from a link. Pick a character, type a nickname, and walk around with whoever else is there. Talk to people near you by voice or text.

It is a social experiment at an early stage. The city is still a simple stand-in; the real square and street will be scanned next.

## Run it

Needs Node 24, pnpm 12 and Docker (for voice).

```sh
pnpm install
pnpm dev
```

Open http://localhost:5180 in two windows and enter a different nickname in each. Without Docker everything works except voice.

**Controls:** WASD or arrows to walk, Shift to run, drag to look, Enter to write, hold V to talk. On a phone, the left half of the screen walks and the right half looks.

**On your phone:** run `LAN=1 pnpm dev` and open the "Network" address it prints. Voice will not work there, because browsers only allow a microphone on https.

## Check it

| Command | What it does |
|---|---|
| `pnpm check` | Lint, types and unit tests, all at once |
| `pnpm e2e` | Two real browsers meet, walk, write and talk. Needs `docker compose up -d`, and once `pnpm exec playwright install chromium` |
| `pnpm bots` | Puts 500 simulated walkers in one world for 30 seconds and judges the result |
| `pnpm format` | Fixes formatting |

## What is where

| Folder | Contents |
|---|---|
| `apps/web` | The browser app |
| `apps/server` | The world server |
| `packages/shared` | Rules and message formats used by both |
| `packages/world` | The description of the city, and the stand-in |
| `tools/capture` | Turning footage into the city (milestone 1) |
| `docs` | [Design](docs/superpowers/specs/2026-12-23-novi-pazar-world-design.md), [decisions](docs/decisions), [how to film](docs/capture-guide.md) |

## Next

1. **Scan test:** film one corner and see how it looks and runs on real phones.
2. **The real square and street,** with proper avatars and moderation.
3. **Open the link,** first to a small group.
