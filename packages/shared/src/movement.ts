/** 0 idle, 1 walk, 2 run. */
export type Anim = 0 | 1 | 2;

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Radians around the Y axis. */
  yaw: number;
  anim: Anim;
}

export interface NetPose extends Pose {
  netId: number;
}

// Layout, little endian: x, y, z as int16 in 2 cm units, yaw as u8 over a full turn, anim as u8.
const POSE_BYTES = 8;
const ENTRY_BYTES = POSE_BYTES + 2;
const UNITS_PER_METRE = 50;
const TURN = Math.PI * 2;

function toUnits(metres: number): number {
  return Math.max(-32768, Math.min(32767, Math.round(metres * UNITS_PER_METRE)));
}

function writePose(view: DataView, offset: number, p: Pose): void {
  view.setInt16(offset, toUnits(p.x), true);
  view.setInt16(offset + 2, toUnits(p.y), true);
  view.setInt16(offset + 4, toUnits(p.z), true);
  view.setUint8(offset + 6, Math.round((p.yaw / TURN) * 256) & 255);
  view.setUint8(offset + 7, p.anim);
}

function readPose(view: DataView, offset: number): Pose | null {
  const anim = view.getUint8(offset + 7);
  if (anim !== 0 && anim !== 1 && anim !== 2) return null;
  return {
    x: view.getInt16(offset, true) / UNITS_PER_METRE,
    y: view.getInt16(offset + 2, true) / UNITS_PER_METRE,
    z: view.getInt16(offset + 4, true) / UNITS_PER_METRE,
    yaw: (view.getUint8(offset + 6) / 256) * TURN,
    anim,
  };
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export function encodePose(p: Pose): Uint8Array {
  const bytes = new Uint8Array(POSE_BYTES);
  writePose(viewOf(bytes), 0, p);
  return bytes;
}

export function decodePose(bytes: Uint8Array): Pose | null {
  return bytes.byteLength === POSE_BYTES ? readPose(viewOf(bytes), 0) : null;
}

export function encodePoses(list: readonly NetPose[]): Uint8Array {
  const bytes = new Uint8Array(list.length * ENTRY_BYTES);
  const view = viewOf(bytes);
  list.forEach((p, i) => {
    view.setUint16(i * ENTRY_BYTES, p.netId, true);
    writePose(view, i * ENTRY_BYTES + 2, p);
  });
  return bytes;
}

export function decodePoses(bytes: Uint8Array): NetPose[] | null {
  if (bytes.byteLength % ENTRY_BYTES !== 0) return null;
  const view = viewOf(bytes);
  const list: NetPose[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += ENTRY_BYTES) {
    const pose = readPose(view, offset + 2);
    if (!pose) return null;
    list.push({ netId: view.getUint16(offset, true), ...pose });
  }
  return list;
}
