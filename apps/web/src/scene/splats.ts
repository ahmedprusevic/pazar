import type { Box, PlaceholderSection, UrlSection, Vec3, WorldManifest } from "@pazar/world";
import { SplatMesh } from "@sparkjsdev/spark";
import { Color, LinearSRGBColorSpace, Quaternion, type Scene, Vector3 } from "three";

export type Quality = "phone" | "desktop";

const SPACING: Record<Quality, number> = { desktop: 0.45, phone: 0.7 };
const LOAD_WITHIN = 150;
const UNLOAD_BEYOND = 200;

interface SurfacePoint {
  position: Vec3;
  normal: Vec3;
  colour: string;
  /** Slight brightness changes keep flat walls from looking like plastic. */
  shade: number;
}

/** Points over the visible faces of a box: the top, and the walls if it stands above ground. */
export function* surfacePoints(box: Box, spacing: number): Generator<SurfacePoint> {
  const [cx, cy, cz] = box.centre;
  const [w, h, d] = box.size;
  const isGround = cy + h / 2 <= 0;
  const at = (length: number, count: number, i: number) =>
    -length / 2 + (length * (i + 0.5)) / count;
  const shade = (i: number, j: number) => 0.94 + (((i * 7919 + j * 104729) % 97) / 97) * 0.12;

  const across = Math.max(1, Math.round(w / spacing));
  const along = Math.max(1, Math.round(d / spacing));
  const up = Math.max(1, Math.round(h / spacing));
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < along; j++) {
      yield {
        position: [cx + at(w, across, i), cy + h / 2, cz + at(d, along, j)],
        normal: [0, 1, 0],
        colour: box.colour,
        shade: shade(i, j),
      };
    }
  }
  if (isGround) return;
  for (let j = 0; j < up; j++) {
    const y = cy + at(h, up, j);
    for (const side of [-1, 1]) {
      for (let i = 0; i < across; i++) {
        const x = at(w, across, i);
        yield {
          position: [cx + x, y, cz + (side * d) / 2],
          normal: [0, 0, side],
          colour: facade(box, x, y),
          shade: shade(i, j) * 0.85,
        };
      }
      for (let i = 0; i < along; i++) {
        const z = at(d, along, i);
        yield {
          position: [cx + (side * w) / 2, y, cz + z],
          normal: [side, 0, 0],
          colour: facade(box, z, y),
          shade: shade(i, j) * 0.95,
        };
      }
    }
  }
}

/** Rows of dark windows, so that height and distance can be judged. */
function facade(box: Box, along: number, y: number): string {
  const column = (((along % 3) + 3) % 3) - 1.5;
  const row = (((y - 0.4) % 3) + 3) % 3;
  return Math.abs(column) < 0.7 && row > 0.8 && row < 2.3 ? "#33414d" : box.colour;
}

function placeholderMesh(section: PlaceholderSection, quality: Quality): SplatMesh {
  const spacing = SPACING[quality];
  const mesh = new SplatMesh({
    constructSplats: (splats) => {
      const flat = new Vector3(spacing * 0.6, spacing * 0.6, 0.02);
      const forward = new Vector3(0, 0, 1);
      for (const box of section.boxes) {
        for (const point of surfacePoints(box, spacing)) {
          const facing = new Quaternion().setFromUnitVectors(forward, new Vector3(...point.normal));
          // Splats store display colours directly, so the usual conversion to linear is skipped.
          const colour = new Color()
            .setStyle(point.colour, LinearSRGBColorSpace)
            .multiplyScalar(point.shade);
          splats.pushSplat(new Vector3(...point.position), flat, facing, 1, colour);
        }
      }
    },
  });
  mesh.position.set(...section.origin);
  return mesh;
}

function scannedMesh(section: UrlSection): SplatMesh {
  const mesh = new SplatMesh({ url: section.splatUrl, paged: true });
  mesh.position.set(...section.origin);
  return mesh;
}

/** Keeps the sections near the viewer in the scene. */
export class City {
  #scene: Scene;
  #manifest: WorldManifest;
  #quality: Quality;
  #loaded = new Map<string, SplatMesh>();

  constructor(scene: Scene, manifest: WorldManifest, quality: Quality) {
    this.#scene = scene;
    this.#manifest = manifest;
    this.#quality = quality;
  }

  /** Resolves when everything near the given place can be seen. */
  async update(x: number, z: number): Promise<void> {
    const arriving: Promise<unknown>[] = [];
    for (const section of this.#manifest.sections) {
      const distance = Math.hypot(section.origin[0] - x, section.origin[2] - z);
      const mesh = this.#loaded.get(section.id);
      const isPlaceholder = section.kind === "placeholder";
      if (!mesh && (isPlaceholder || distance < LOAD_WITHIN)) {
        const added = isPlaceholder
          ? placeholderMesh(section, this.#quality)
          : scannedMesh(section);
        this.#loaded.set(section.id, added);
        this.#scene.add(added);
        arriving.push(added.initialized);
      } else if (mesh && !isPlaceholder && distance > UNLOAD_BEYOND) {
        this.#loaded.delete(section.id);
        this.#scene.remove(mesh);
        mesh.dispose();
      }
    }
    await Promise.all(arriving);
  }

  dispose(): void {
    for (const mesh of this.#loaded.values()) mesh.dispose();
    this.#loaded.clear();
  }
}
