import type { AvatarId, Pose } from "@pazar/shared";
import {
  type BufferGeometry,
  type Camera,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  type Scene,
  SphereGeometry,
  type Sprite,
  Vector3,
} from "three";
import { COLOURS } from "../palette.ts";
import type { Peer } from "../peers.ts";
import { createLabel, disposeLabel } from "./labels.ts";

const LABELLED = 30;
const SPEECH_MS = 6000;
const SKIN_TONES = ["#e8bd9b", "#d9a47c", "#c68c63", "#f0cdb0"];
const TROUSERS = "#2c313a";
/** Tints for the letters of a name. */
const TALKING = "#7dff9b";
const SILENT = "#ffffff";
const HAIR = "#3a2a20";

/** Width, height and depth of each character relative to the first. */
const BUILD: Record<AvatarId, [number, number, number]> = {
  a: [1, 1.03, 1],
  b: [1.28, 0.97, 1.22],
  c: [0.92, 0.97, 0.95],
  d: [1.05, 1, 1.05],
};

/** Steps per second and swing in radians for idle, walking and running. */
const GAIT = [
  { rate: 0, swing: 0 },
  { rate: 1.9, swing: 0.55 },
  { rate: 2.9, swing: 0.95 },
] as const;

type PartName =
  "head" | "torso" | "leftArm" | "rightArm" | "leftLeg" | "rightLeg" | "hair" | "cap" | "skirt";

interface Part {
  geometry: BufferGeometry;
  /** Where the part is attached, in metres from the feet. */
  at: Vector3;
  /** Which way it swings while walking. */
  swing: -1 | 0 | 1;
  colour: (person: Peer) => string;
  worn: (avatar: AvatarId) => boolean;
}

const clothes = (person: Peer) => COLOURS[person.colour] ?? COLOURS[0];
const skin = (person: Peer) => SKIN_TONES[person.netId % SKIN_TONES.length]!;
const always = () => true;

/** A limb hangs down from the point it is attached at. */
function limb(radius: number, length: number): BufferGeometry {
  return new CapsuleGeometry(radius, length, 3, 8).translate(0, -length / 2, 0);
}

function buildParts(): Record<PartName, Part> {
  const arm = { geometry: limb(0.055, 0.5), colour: clothes, worn: always };
  const leg = { geometry: limb(0.08, 0.68), colour: () => TROUSERS, worn: always };
  return {
    head: {
      geometry: new SphereGeometry(0.135, 14, 12),
      at: new Vector3(0, 1.58, 0),
      swing: 0,
      colour: skin,
      worn: always,
    },
    torso: {
      geometry: new CapsuleGeometry(0.17, 0.36, 4, 12).scale(1.12, 1, 0.75),
      at: new Vector3(0, 1.13, 0),
      swing: 0,
      colour: clothes,
      worn: always,
    },
    leftArm: { ...arm, at: new Vector3(0.245, 1.38, 0), swing: -1 },
    rightArm: { ...arm, at: new Vector3(-0.245, 1.38, 0), swing: 1 },
    leftLeg: { ...leg, at: new Vector3(0.095, 0.77, 0), swing: 1 },
    rightLeg: { ...leg, at: new Vector3(-0.095, 0.77, 0), swing: -1 },
    hair: {
      geometry: new SphereGeometry(0.155, 14, 12).scale(1, 1.25, 1).translate(0, -0.03, -0.045),
      at: new Vector3(0, 1.6, 0),
      swing: 0,
      colour: () => HAIR,
      worn: (avatar) => avatar === "c",
    },
    cap: {
      geometry: new CylinderGeometry(0.14, 0.15, 0.09, 14),
      at: new Vector3(0, 1.69, 0),
      swing: 0,
      colour: () => TROUSERS,
      worn: (avatar) => avatar === "d",
    },
    skirt: {
      geometry: new ConeGeometry(0.34, 0.62, 14, 1, true).translate(0, -0.12, 0),
      at: new Vector3(0, 0.86, 0),
      swing: 0,
      colour: clothes,
      worn: (avatar) => avatar === "c",
    },
  };
}

export interface CrowdMember {
  peer: Peer;
  pose: Pose;
}

/** The nearest `max` people. */
export function pickDetailed(distances: { netId: number; d: number }[], max: number): Set<number> {
  const nearest = [...distances].sort((a, b) => a.d - b.d).slice(0, max);
  return new Set(nearest.map((p) => p.netId));
}

/** Draws everyone with about ten draw calls: near people with moving limbs, the rest as figures. */
export class AvatarCrowd {
  #scene: Scene;
  #detailedMax: number;
  #parts: { part: Part; mesh: InstancedMesh }[];
  #figures: InstancedMesh;
  #material = new MeshStandardMaterial({ roughness: 0.85 });
  #strides = new Map<number, number>();
  #names = new Map<string, Sprite>();
  #speech = new Map<string, { label: Sprite; until: number }>();

  #speaking: ReadonlySet<string> = new Set();
  #self: string;

  constructor(scene: Scene, detailedMax: number, capacity: number, self: string) {
    this.#self = self;
    this.#scene = scene;
    this.#detailedMax = detailedMax;
    this.#parts = Object.values(buildParts()).map((part) => ({
      part,
      mesh: this.#instanced(part.geometry, detailedMax),
    }));
    const figure = new CapsuleGeometry(0.22, 1.25, 3, 8).translate(0, 0.85, 0);
    this.#figures = this.#instanced(figure, capacity);
  }

  update(people: readonly CrowdMember[], camera: Camera, dt: number): void {
    const eye = camera.position;
    const distances = people.map(({ peer, pose }) => ({
      netId: peer.netId,
      d: Math.hypot(pose.x - eye.x, pose.z - eye.z),
    }));
    const detailed = pickDetailed(distances, this.#detailedMax);
    const labelled = pickDetailed(distances, LABELLED);

    for (const { mesh } of this.#parts) mesh.count = 0;
    this.#figures.count = 0;
    const strides = new Map<number, number>();
    for (const { peer, pose } of people) {
      if (detailed.has(peer.netId)) {
        const stride = (this.#strides.get(peer.netId) ?? 0) + dt * GAIT[pose.anim].rate;
        strides.set(peer.netId, stride);
        this.#drawDetailed(peer, pose, stride);
      } else {
        place(this.#figures, matrixOf(pose, peer.avatar), clothes(peer));
      }
    }
    this.#strides = strides;
    for (const mesh of [this.#figures, ...this.#parts.map((p) => p.mesh)]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.#updateLabels(people, labelled);
  }

  say(sessionId: string, text: string): void {
    const previous = this.#speech.get(sessionId);
    if (previous) disposeLabel(previous.label);
    const label = createLabel(text, "speech");
    label.visible = false;
    this.#scene.add(label);
    this.#speech.set(sessionId, { label, until: performance.now() + SPEECH_MS });
  }

  showSpeaking(ids: ReadonlySet<string>): void {
    this.#speaking = ids;
  }

  dispose(): void {
    for (const label of this.#names.values()) disposeLabel(label);
    for (const { label } of this.#speech.values()) disposeLabel(label);
    for (const mesh of [this.#figures, ...this.#parts.map((p) => p.mesh)]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.#material.dispose();
  }

  #instanced(geometry: BufferGeometry, capacity: number): InstancedMesh {
    const mesh = new InstancedMesh(geometry, this.#material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false; // Its people are all over the city.
    mesh.setColorAt(0, new Color());
    this.#scene.add(mesh);
    return mesh;
  }

  #drawDetailed(peer: Peer, pose: Pose, stride: number): void {
    const body = matrixOf(pose, peer.avatar);
    const angle = Math.sin(stride * Math.PI) * GAIT[pose.anim].swing;
    for (const { part, mesh } of this.#parts) {
      if (!part.worn(peer.avatar)) continue;
      const turn = new Quaternion().setFromEuler(new Euler(angle * part.swing, 0, 0));
      const local = new Matrix4().compose(part.at, turn, new Vector3(1, 1, 1));
      place(mesh, local.premultiply(body), part.colour(peer));
    }
  }

  #updateLabels(people: readonly CrowdMember[], labelled: Set<number>): void {
    const present = new Map(people.map((p) => [p.peer.sessionId, p]));
    for (const [sessionId, label] of this.#names) {
      const person = present.get(sessionId);
      if (person && labelled.has(person.peer.netId)) continue;
      disposeLabel(label);
      this.#names.delete(sessionId);
    }
    for (const { peer, pose } of people) {
      // One's own name would only block the view.
      if (peer.sessionId === this.#self || !labelled.has(peer.netId)) continue;
      let label = this.#names.get(peer.sessionId);
      if (!label) {
        label = createLabel(peer.nickname, "name");
        this.#names.set(peer.sessionId, label);
        this.#scene.add(label);
      }
      label.material.color.set(this.#speaking.has(peer.sessionId) ? TALKING : SILENT);
      label.position.set(pose.x, pose.y + 1.9, pose.z);
    }
    for (const [sessionId, { label, until }] of this.#speech) {
      const person = present.get(sessionId);
      if (!person || performance.now() > until) {
        disposeLabel(label);
        this.#speech.delete(sessionId);
        continue;
      }
      label.visible = true;
      label.position.set(person.pose.x, person.pose.y + 2.25, person.pose.z);
    }
  }
}

function matrixOf(pose: Pose, avatar: AvatarId): Matrix4 {
  return new Matrix4().compose(
    new Vector3(pose.x, pose.y, pose.z),
    new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), pose.yaw),
    new Vector3(...BUILD[avatar]),
  );
}

function place(mesh: InstancedMesh, matrix: Matrix4, colour: string): void {
  mesh.setMatrixAt(mesh.count, matrix);
  mesh.setColorAt(mesh.count, new Color(colour));
  mesh.count++;
}
