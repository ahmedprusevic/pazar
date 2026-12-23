# 0002: Photoreal city from scans (Gaussian splatting)

Date: 2026-12-23. Status: accepted, to be confirmed by the scan test in milestone 1.

## Context

The city should look real, open from a link and run on phones. Modelling by hand is slow and expensive. Streaming a game engine from cloud graphics cards costs money for every person online.

## Decision

- Film the real place, turn it into splats, and draw them with Spark on Three.js (WebGL2).
- Avatars are ordinary 3D models. An invisible collision world, separate from the splats, decides where people can walk.
- The city is a manifest of sections, so that it can grow piece by piece. Until there is a scan, a generated stand-in made of real splats is used.
- TypeScript, not Rust: the graphics card is the likely limit, and the physics library is already Rust. WebGPU is compared with WebGL2 on the real scan in milestone 1.

## Evidence

Buildings made of splats do hide the people behind them. The documentation did not say so, so we checked it with two browser windows:

| Behind the tower | Beside the tower |
|---|---|
| ![Nobody visible](images/behind-tower.jpg) | ![Person visible](images/beside-tower.jpg) |

With 450 simulated walkers in view, an Apple M3 Pro at 1200 x 750 held 60 frames a second, with a worst frame of 19 ms over 3 seconds.

## Not known yet

- Performance on real phones. Nothing has been measured on one.
- How a real scan behaves. Its splats are far more numerous, but also smaller. The large ones in the stand-in fade people's feet slightly into the ground.
- What streaming `.rad` files needs from the file host.

## Consequences

- Time of day is mostly fixed in the scan, and changes in the city mean filming again.
- Splats have no surfaces, so every section also needs a collision mesh.
