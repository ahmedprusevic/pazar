import type { AvatarId, NetPose, Pose } from "@pazar/shared";

export interface Peer {
  sessionId: string;
  netId: number;
  nickname: string;
  avatar: AvatarId;
  colour: number;
}

/** People are drawn slightly in the past, so there is always a next position to move towards. */
export const NEAR_DELAY_MS = 150;
/** Distant people are heard about once a second. */
const FAR_DELAY_MS = 1200;
const FAR_GAP_MS = 400;
const JUMP_METRES = 20;
const KEEP_MS = 3000;
const STOPPED_AFTER_MS = 500;
const TURN = Math.PI * 2;

interface Track {
  samples: { at: number; pose: Pose }[];
  delay: number;
}

export class Peers {
  #people = new Map<string, Peer>();
  #tracks = new Map<number, Track>();

  add(peer: Peer): void {
    this.#people.set(peer.sessionId, peer);
  }

  remove(sessionId: string): void {
    const peer = this.#people.get(sessionId);
    if (!peer) return;
    this.#people.delete(sessionId);
    this.#tracks.delete(peer.netId);
  }

  has(sessionId: string): boolean {
    return this.#people.has(sessionId);
  }

  get(sessionId: string): Peer | undefined {
    return this.#people.get(sessionId);
  }

  list(): Peer[] {
    return [...this.#people.values()];
  }

  push(poses: readonly NetPose[], now: number): void {
    for (const { netId, ...pose } of poses) {
      const track = this.#tracks.get(netId);
      if (!track) {
        this.#tracks.set(netId, { samples: [{ at: now, pose }], delay: NEAR_DELAY_MS });
        continue;
      }
      const gap = now - track.samples.at(-1)!.at;
      // Ease between the two delays, so nobody skips when they come near or walk away.
      const target = gap > FAR_GAP_MS ? FAR_DELAY_MS : NEAR_DELAY_MS;
      const change = Math.max(-gap / 2, Math.min(gap / 2, target - track.delay));
      track.delay += change;
      track.samples.push({ at: now, pose });
      while (track.samples.length > 2 && track.samples[1]!.at < now - KEEP_MS) {
        track.samples.shift();
      }
    }
  }

  poseAt(netId: number, now: number): Pose | null {
    const track = this.#tracks.get(netId);
    if (!track) return null;
    const time = now - track.delay;
    const { samples } = track;
    const next = samples.findIndex((s) => s.at > time);
    if (next === -1) {
      const last = samples.at(-1)!;
      return time - last.at > STOPPED_AFTER_MS ? { ...last.pose, anim: 0 } : last.pose;
    }
    if (next === 0) return samples[0]!.pose;
    const from = samples[next - 1]!;
    const to = samples[next]!;
    return between(from.pose, to.pose, (time - from.at) / (to.at - from.at));
  }
}

function between(a: Pose, b: Pose, t: number): Pose {
  if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > JUMP_METRES) return a;
  const turn = ((((b.yaw - a.yaw) % TURN) + TURN * 1.5) % TURN) - TURN / 2;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    yaw: a.yaw + turn * t,
    anim: b.anim,
  };
}
