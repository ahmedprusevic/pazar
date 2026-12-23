import { LIMITS } from "./limits.ts";
import { cleanText } from "./text.ts";

export const AVATAR_IDS = ["a", "b", "c", "d"] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];
export const COLOUR_COUNT = 8;

export interface Identity {
  deviceId: string;
  nickname: string;
  avatar: AvatarId;
  colour: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseIdentity(input: unknown): Identity | null {
  if (typeof input !== "object" || input === null) return null;
  const { deviceId, nickname, avatar, colour } = input as Record<string, unknown>;
  const cleanNickname = cleanText(nickname, LIMITS.nickMin, LIMITS.nickMax);
  if (cleanNickname === null) return null;
  if (typeof deviceId !== "string" || !UUID.test(deviceId)) return null;
  const knownAvatar = AVATAR_IDS.find((id) => id === avatar);
  if (!knownAvatar) return null;
  if (!Number.isInteger(colour)) return null;
  const colourIndex = colour as number;
  if (colourIndex < 0 || colourIndex >= COLOUR_COUNT) return null;
  return { deviceId, nickname: cleanNickname, avatar: knownAvatar, colour: colourIndex };
}
