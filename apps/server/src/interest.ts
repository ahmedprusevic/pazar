import { LIMITS, type NetPose, type Pose } from "@pazar/shared";

const CELL_METRES = 20;
/** Each person's list of near people is recalculated every this many ticks, in turns. */
const REFRESH_TICKS = 5;

interface Entry {
  pose: NetPose;
  cell: string;
  near: Set<number>;
  nearKnown: boolean;
}

function cellKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

/** Decides who hears about whom: near people every tick, everyone else in rotation. */
export class InterestGrid {
  #entries = new Map<number, Entry>();
  #cells = new Map<string, Set<number>>();
  #slices = Array.from({ length: LIMITS.farSlices }, () => new Set<number>());

  set(netId: number, pose: Pose): void {
    const cell = cellKey(Math.floor(pose.x / CELL_METRES), Math.floor(pose.z / CELL_METRES));
    const entry = this.#entries.get(netId);
    if (!entry) {
      this.#entries.set(netId, {
        pose: { netId, ...pose },
        cell,
        near: new Set(),
        nearKnown: false,
      });
      this.#slices[netId % LIMITS.farSlices]!.add(netId);
      this.#enter(cell, netId);
      return;
    }
    entry.pose = { netId, ...pose };
    if (entry.cell !== cell) {
      this.#exit(entry.cell, netId);
      this.#enter(cell, netId);
      entry.cell = cell;
    }
  }

  remove(netId: number): void {
    const entry = this.#entries.get(netId);
    if (!entry) return;
    this.#exit(entry.cell, netId);
    this.#slices[netId % LIMITS.farSlices]!.delete(netId);
    this.#entries.delete(netId);
  }

  /** Nearest first, never the person themselves. */
  near(netId: number, radius: number, max: number): number[] {
    const centre = this.#entries.get(netId)?.pose;
    if (!centre) return [];
    const found: { id: number; d2: number }[] = [];
    const reach = (v: number) => Math.floor(v / CELL_METRES);
    for (let cx = reach(centre.x - radius); cx <= reach(centre.x + radius); cx++) {
      for (let cz = reach(centre.z - radius); cz <= reach(centre.z + radius); cz++) {
        for (const id of this.#cells.get(cellKey(cx, cz)) ?? []) {
          if (id === netId) continue;
          const { x, z } = this.#entries.get(id)!.pose;
          const d2 = (x - centre.x) ** 2 + (z - centre.z) ** 2;
          if (d2 <= radius * radius) found.push({ id, d2 });
        }
      }
    }
    return found
      .sort((a, b) => a.d2 - b.d2)
      .slice(0, max)
      .map((f) => f.id);
  }

  packetFor(netId: number, tick: number): NetPose[] {
    const entry = this.#entries.get(netId);
    if (!entry) return [];
    if (!entry.nearKnown || (tick + netId) % REFRESH_TICKS === 0) {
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

  #enter(cell: string, netId: number): void {
    const members = this.#cells.get(cell);
    if (members) members.add(netId);
    else this.#cells.set(cell, new Set([netId]));
  }

  #exit(cell: string, netId: number): void {
    const members = this.#cells.get(cell);
    members?.delete(netId);
    if (members?.size === 0) this.#cells.delete(cell);
  }
}
