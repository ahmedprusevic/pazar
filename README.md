# Novi Pazar

A shared 3D piece of Novi Pazar, Serbia, in the browser. Pick a character, type a nickname, walk around, and talk to people near you by voice or text. Early stage: the city is still a simple stand-in.

## Local setup

You need:

- [Node](https://nodejs.org) 24 or newer
- pnpm 12: `npm install -g pnpm@12`
- [Docker](https://www.docker.com/products/docker-desktop/), running. Only voice needs it.

```sh
git clone git@github.com:ahmedprusevic/pazar.git
cd pazar
pnpm install
pnpm dev
```

Open http://localhost:5180 in two windows and enter a different nickname in each.

To stop, press Ctrl+C, then run `docker compose down` to stop the voice server.

**Controls:** WASD or arrows to walk, Shift to run, drag to look, Enter to write, hold V to talk.

**Settings:** none needed. To change any, copy `.env.example` to `.env`.

**On your phone:** run `LAN=1 pnpm dev` and open the "Network" address it prints. Voice does not work this way, because browsers only allow a microphone on https.

**If it does not start:** ports 5180 (web), 2567 (server) and 7880 to 7882 (voice) must be free.

## Checks

| Command | What it does |
|---|---|
| `pnpm check` | Lint, types and unit tests. Run before every commit |
| `pnpm format` | Fixes formatting |
| `pnpm e2e` | Tests in real browsers. First run `docker compose up -d` and, once, `pnpm exec playwright install chromium` |
| `pnpm bots` | 500 simulated walkers for 30 seconds |

## More

[Design](docs/superpowers/specs/2026-12-23-novi-pazar-world-design.md) · [Decisions](docs/decisions) · [How to film the city](docs/capture-guide.md) · [Code layout and conventions](CLAUDE.md)
