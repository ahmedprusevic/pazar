# 0003: One shared world, positions filtered by distance

Date: 2026-12-23. Status: accepted.

## Context

Up to 500 people should be in one place together, on phones as well as computers. Sending everyone's position to everyone would be about 250,000 positions per update. Colyseus has no built-in filtering by distance, and its docs advise against `StateView` for large data.

## Decision

- The roster (nickname, avatar, colour) is ordinary Colyseus state. Positions are separate binary packets.
- Each person hears about the 50 nearest people within 40 m ten times a second, and about everyone else once a second.
- The server checks speed and bounds, and sends people back to their last accepted position after an impossible move.
- Each update goes out in five bursts, so the server never stalls for long.
- We use `@colyseus/core` directly. The `colyseus` package pulls a dependency from a git repository, which our supply-chain settings block.

## Evidence

`pnpm bots --count 500 --seconds 30`, Apple M3 Pro in everyday use (busy, antivirus running), server and walkers on the same machine:

| Measure | Result | Limit |
|---|---|---|
| Worlds | 1 | 1 |
| Lost connections | 0 | 0 |
| Work per full update | 29.69 ms | 50 ms of the 100 ms available |
| Longest single burst | 73.74 ms | 100 ms |
| Position data per person | 9.1 kB/s | 16 kB/s |

Roughly 10 ms per update is our own work; most of the rest is the operating system sending to 500 connections.

## Consequences

- One world runs on one processor core and cannot be split across machines. 500 is comfortable; several thousand would need a different design.
- This does not cover voice or real internet connections. Both are tested on the real server before opening.
