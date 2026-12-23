import { LIMITS, type Pose } from "@pazar/shared";
import type { Bounds } from "@pazar/world";

/**
 * Holds one person's accepted position. Movement is paid for from an allowance that refills at
 * the top speed, so uneven network timing is tolerated but teleporting is not.
 */
export class Mover {
  #pose: Pose;
  #bounds: Bounds;
  #allowance: number = LIMITS.maxBurstMetres;
  #refilledAt: number;

  constructor(start: Pose, bounds: Bounds, now: number) {
    this.#pose = start;
    this.#bounds = bounds;
    this.#refilledAt = now;
  }

  get pose(): Pose {
    return this.#pose;
  }

  tryMove(next: Pose, now: number): boolean {
    const refill = ((now - this.#refilledAt) / 1000) * LIMITS.maxSpeed;
    this.#allowance = Math.min(LIMITS.maxBurstMetres, this.#allowance + refill);
    this.#refilledAt = now;

    const from = this.#pose;
    const distance = Math.hypot(next.x - from.x, next.y - from.y, next.z - from.z);
    if (distance > this.#allowance || !this.#inBounds(next)) return false;
    this.#allowance -= distance;
    this.#pose = next;
    return true;
  }

  #inBounds({ x, y, z }: Pose): boolean {
    const { min, max } = this.#bounds;
    return x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2];
  }
}
