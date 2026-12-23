# 0004: Live voice by distance

Date: 2026-12-23. Status: accepted, load to be tested in milestone 2.

## Context

People should be able to talk from the first version, with up to 500 in the same place.

## Decision

- LiveKit, an open-source voice server that we run ourselves. Its cloud charges per minute for every person online.
- Each person receives only the 12 nearest people who have their microphone on, within 25 m. Someone already heard is kept until 30 m, so voices do not cut in and out.
- Volume and direction follow the positions in the world.
- The microphone starts off. Voice is never recorded.
- If voice fails, walking and chat carry on, and the screen says so.

## Evidence

Measured in two real browsers with a test sound as the microphone (`pnpm e2e`):

| Situation | Left ear | Right ear |
|---|---|---|
| Speaker 3 m away, on the left | 0.60 | 0.03 |
| Same, after turning around | 0.03 | 0.60 |
| 18 m away, straight ahead | 0.10 | 0.10 |
| Out of range | 0 | 0 |

## Consequences

- Someone with a modified client could listen beyond 25 m. It is a public space, and the entry screen says so.
- Voice cannot be filtered like text, so a moderator has to be present while the world is open.
- LiveKit's published tests cover 10 speakers and 3,000 listeners, not hundreds of possible speakers. Ours must be tested before opening.
- Production needs a domain, a certificate, TURN and real keys. The server refuses to start with the public development keys when `NODE_ENV=production`.
