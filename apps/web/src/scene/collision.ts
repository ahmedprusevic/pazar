import RAPIER from "@dimforge/rapier3d-compat";
import { type Anim, LIMITS, type Pose } from "@pazar/shared";
import type { Bounds, UrlSection, WorldManifest } from "@pazar/world";
import { Mesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { MoveIntent } from "../input/intent.ts";

const RADIUS = 0.3;
const HEIGHT = 1.7;
const STEP_HEIGHT = 0.35;
const SKIN = 0.02;
const MAX_FRAME_SECONDS = 0.1;
const GRAVITY = 9.81;
/** Below the server's speed limit, so a fall is never refused. */
const MAX_FALL_SPEED = 5;
const TURN_SPEED = 12;
/** From the feet to the middle of the capsule. */
const CENTRE = HEIGHT / 2 + SKIN;

export interface Point {
  x: number;
  y: number;
  z: number;
}

/** Walks one person through the invisible collision world. */
export class Walker {
  #world: RAPIER.World;
  #body: RAPIER.Collider;
  #controller: RAPIER.KinematicCharacterController;
  #bounds: Bounds;
  #yaw = 0;
  #fallSpeed = 0;

  static async create(manifest: WorldManifest): Promise<Walker> {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    for (const section of manifest.sections) {
      if (section.kind === "url") {
        await addCollisionMesh(world, section);
        continue;
      }
      const [ox, oy, oz] = section.origin;
      for (const { centre, size } of section.boxes) {
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(
            centre[0] + ox,
            centre[1] + oy,
            centre[2] + oz,
          ),
        );
      }
    }
    return new Walker(world, manifest);
  }

  private constructor(world: RAPIER.World, manifest: WorldManifest) {
    this.#world = world;
    this.#bounds = manifest.bounds;
    this.#body = world.createCollider(RAPIER.ColliderDesc.capsule(HEIGHT / 2 - RADIUS, RADIUS));
    this.#controller = world.createCharacterController(SKIN);
    this.#controller.enableAutostep(STEP_HEIGHT, 0.2, false);
    this.#controller.enableSnapToGround(STEP_HEIGHT);
    const spawn = manifest.spawns[0]!;
    const [x, y, z] = spawn.position;
    this.teleport({ x, y, z, yaw: spawn.yaw, anim: 0 });
  }

  teleport(pose: Pose): void {
    this.#body.setTranslation({ x: pose.x, y: pose.y + CENTRE, z: pose.z });
    this.#yaw = pose.yaw;
    this.#fallSpeed = 0;
    this.#world.step();
  }

  step(intent: MoveIntent, cameraYaw: number, dt: number): Pose {
    const seconds = Math.min(dt, MAX_FRAME_SECONDS);
    const speed = intent.run ? LIMITS.runSpeed : LIMITS.walkSpeed;
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    const dx = (sin * intent.z - cos * intent.x) * speed * seconds;
    const dz = (cos * intent.z + sin * intent.x) * speed * seconds;
    const moving = dx !== 0 || dz !== 0;

    this.#fallSpeed = Math.min(MAX_FALL_SPEED, this.#fallSpeed + GRAVITY * seconds);
    this.#controller.computeColliderMovement(
      this.#body,
      { x: dx, y: -this.#fallSpeed * seconds, z: dz },
      undefined,
      undefined,
      (other) => other.handle !== this.#body.handle,
    );
    if (this.#controller.computedGrounded()) this.#fallSpeed = 0;
    const moved = this.#controller.computedMovement();
    const at = this.#body.translation();
    const { min, max } = this.#bounds;
    const next = {
      x: clamp(at.x + moved.x, min[0] + RADIUS, max[0] - RADIUS),
      y: at.y + moved.y,
      z: clamp(at.z + moved.z, min[2] + RADIUS, max[2] - RADIUS),
    };
    this.#body.setTranslation(next);
    this.#world.step();

    if (moving) this.#turnTowards(Math.atan2(dx, dz), seconds);
    const anim: Anim = !moving ? 0 : intent.run ? 2 : 1;
    return { x: next.x, y: next.y - CENTRE, z: next.z, yaw: this.#yaw, anim };
  }

  /** How far one can look from a point before something is in the way. */
  clearDistance(from: Point, direction: Point, max: number): number {
    const ray = new RAPIER.Ray(from, direction);
    const hit = this.#world.castRay(ray, max, true, undefined, undefined, this.#body);
    return hit ? hit.timeOfImpact : max;
  }

  dispose(): void {
    this.#world.free();
  }

  #turnTowards(target: number, seconds: number): void {
    const difference = Math.atan2(Math.sin(target - this.#yaw), Math.cos(target - this.#yaw));
    this.#yaw += clamp(difference, -TURN_SPEED * seconds, TURN_SPEED * seconds);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

async function addCollisionMesh(world: RAPIER.World, section: UrlSection): Promise<void> {
  const { scene } = await new GLTFLoader().loadAsync(section.collisionUrl);
  scene.position.set(...section.origin);
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
    const positions = Float32Array.from(geometry.getAttribute("position").array);
    const count = positions.length / 3;
    const index = geometry.index
      ? Uint32Array.from(geometry.index.array)
      : Uint32Array.from({ length: count }, (_, i) => i);
    world.createCollider(RAPIER.ColliderDesc.trimesh(positions, index));
  });
}
