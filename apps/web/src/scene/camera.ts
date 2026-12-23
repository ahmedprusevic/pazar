import type { Pose } from "@pazar/shared";
import { type PerspectiveCamera, Vector3 } from "three";
import type { Walker } from "./collision.ts";

const DISTANCE = 4.5;
const TARGET_HEIGHT = 1.6;
const WALL_MARGIN = 0.25;
const LOOK_SPEED = 0.005;
const MIN_PITCH = -0.5;
const MAX_PITCH = 1.1;

/** Follows from behind and moves closer when a wall is in the way. */
export class FollowCamera {
  yaw: number;
  #pitch = 0.18;
  #camera: PerspectiveCamera;
  #walker: Walker;

  constructor(camera: PerspectiveCamera, walker: Walker, yaw: number) {
    this.#camera = camera;
    this.#walker = walker;
    this.yaw = yaw;
  }

  look(dx: number, dy: number): void {
    this.yaw -= dx * LOOK_SPEED;
    this.#pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, this.#pitch + dy * LOOK_SPEED));
  }

  /** Returns how far the camera is from the person. */
  follow(pose: Pose): number {
    const target = new Vector3(pose.x, pose.y + TARGET_HEIGHT, pose.z);
    const flat = Math.cos(this.#pitch);
    const back = new Vector3(
      -Math.sin(this.yaw) * flat,
      Math.sin(this.#pitch),
      -Math.cos(this.yaw) * flat,
    );
    const clear = this.#walker.clearDistance(target, back, DISTANCE + WALL_MARGIN);
    const distance = Math.max(0.1, clear - WALL_MARGIN);
    this.#camera.position.copy(target).addScaledVector(back, distance);
    this.#camera.lookAt(target);
    return distance;
  }
}
