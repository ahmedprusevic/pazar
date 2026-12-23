# Capture tools

Scripts that turn footage into a section of the city will live here. They come in milestone 1, once there is a first test recording to build them against.

Planned steps:

1. Blur faces and number plates.
2. Train the splat, on a rented graphics card or in a desktop app.
3. Clean it, scale it to metres, turn it Y up, and place it relative to the main spawn point.
4. Build the streaming file with Spark's `build-lod` tool (`--rad-chunked`, needs Rust).
5. Build the collision mesh with `splat-transform` (`--voxel-floor-fill`, meant for outdoor scenes).
6. Upload both files and add the section to the world manifest.

How to film is described in [docs/capture-guide.md](../../docs/capture-guide.md).
