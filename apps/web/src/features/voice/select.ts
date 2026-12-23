import { LIMITS } from "@pazar/shared";

export interface VoiceCandidate {
  id: string;
  distance: number;
}

/**
 * Picks whom to listen to: the nearest people talking. Someone already heard may step slightly
 * further away before being dropped, so voices at the edge do not cut in and out.
 */
export function selectVoices(
  candidates: readonly VoiceCandidate[],
  current: ReadonlySet<string>,
): Set<string> {
  const inRange = candidates.filter(
    ({ id, distance }) =>
      distance <= (current.has(id) ? LIMITS.voiceReleaseRadius : LIMITS.voiceRadius),
  );
  inRange.sort((a, b) => a.distance - b.distance);
  return new Set(inRange.slice(0, LIMITS.voiceMax).map((c) => c.id));
}
