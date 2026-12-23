import { LIMITS, type NetPose, type Pose } from "@pazar/shared";

const CELL_METRES = 20;
/** Each person's list of near people is recalculated every this many ticks, in turns. */
const REFRESH_TICKS = 5;

interface Entry {
  pose: NetPose;
  cell: number;
  near: Set<number>;
  nearKnown: boolean;
}

const cellOf = (metres: number) => Math.floor(metres / CELL_METRES);
/** Positions fit in int16 at 2 cm, so cell numbers stay far below 1024 either way. */
const cellKey = (cx: number, cz: number) => (cx + 1024) * 4096 + (cz + 1024);

// Squared distance and id packed into one number, so that a plain numeric sort orders people by
// distance. This runs 1000 times a second in a full world.
const ID_RANGE = 65536;
const DISTANCE_STEPS = 10_000;

/** Decides who hears about whom: near people every tick, everyone else in rotation. */
export class InterestGrid {
  #entries = new Map<number, Entry>();
  #cells = new Map<number, Set<Entry>>();
  #ranking = new Float64Array(1024);
  #slices = Array.from({ length: LIMITS.farSlices }, () => new Set<number>());

  set(netId: number, pose: Pose): void {
    const cell = cellKey(cellOf(pose.x), cellOf(pose.z));
    const entry = this.#entries.get(netId);
    if (!entry) {
      const added = { pose: { netId, ...pose }, cell, near: new Set<number>(), nearKnown: false };
      this.#entries.set(netId, added);
      this.#slices[netId % LIMITS.farSlices]!.add(netId);
      this.#enter(cell, added);
      return;
    }
    entry.pose = { netId, ...pose };
    if (entry.cell !== cell) {
      this.#exit(entry.cell, entry);
      this.#enter(cell, entry);
      entry.cell = cell;
    }
  }

  remove(netId: number): void {
    const entry = this.#entries.get(netId);
    if (!entry) return;
    this.#exit(entry.cell, entry);
    this.#slices[netId % LIMITS.farSlices]!.delete(netId);
    this.#entries.delete(netId);
  }

  /** Nearest first, never the person themselves. */
  near(netId: number, radius: number, max: number): number[] {
    const centre = this.#entries.get(netId)?.pose;
    if (!centre) return [];
    const { x, z } = centre;
    const maxD2 = radius * radius;
    const lastX = cellOf(x + radius);
    const lastZ = cellOf(z + radius);
    let found = 0;
    for (let cx = cellOf(x - radius); cx <= lastX; cx++) {
      for (let cz = cellOf(z - radius); cz <= lastZ; cz++) {
        const members = this.#cells.get(cellKey(cx, cz));
        if (!members) continue;
        for (const { pose } of members) {
          const d2 = (pose.x - x) ** 2 + (pose.z - z) ** 2;
          if (d2 > maxD2 || pose.netId === netId) continue;
          if (found === this.#ranking.length) this.#growRanking();
          this.#ranking[found++] = Math.floor(d2 * DISTANCE_STEPS) * ID_RANGE + pose.netId;
        }
      }
    }
    const ranked = this.#ranking.subarray(0, found).sort();
    return Array.from(ranked.subarray(0, max), (packed) => packed % ID_RANGE);
  }

  packetFor(netId: number, tick: number): NetPose[] {
    const entry = this.#entries.get(netId);
    if (!entry) return [];
    if (!entry.nearKnown || (tick + Math.floor(netId / REFRESH_TICKS)) % REFRESH_TICKS === 0) {
      entry.near = new Set(this.near(netId, LIMITS.nearRadius, LIMITS.nearMax));
      entry.nearKnown = true;
    }
    const packet: NetPose[] = [];
    for (const id of entry.near) {
      const other = this.#entries.get(id);
      if (other) packet.push(other.pose);
    }
    for (const id of this.#slices[tick % LIMITS.farSlices]!) {
      if (id !== netId && !entry.near.has(id)) packet.push(this.#entries.get(id)!.pose);
    }
    return packet;
  }

  #growRanking(): void {
    const bigger = new Float64Array(this.#ranking.length * 2);
    bigger.set(this.#ranking);
    this.#ranking = bigger;
  }

  #enter(cell: number, entry: Entry): void {
    const members = this.#cells.get(cell);
    if (members) members.add(entry);
    else this.#cells.set(cell, new Set([entry]));
  }

  #exit(cell: number, entry: Entry): void {
    const members = this.#cells.get(cell);
    members?.delete(entry);
    if (members?.size === 0) this.#cells.delete(cell);
  }
}
