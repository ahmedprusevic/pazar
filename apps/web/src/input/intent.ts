/** Where a person wants to go, relative to the camera: x is right, z is forward. */
export interface MoveIntent {
  x: number;
  z: number;
  run: boolean;
}

export const STILL: MoveIntent = { x: 0, z: 0, run: false };
