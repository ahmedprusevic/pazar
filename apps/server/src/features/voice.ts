import { AccessToken, TrackSource } from "livekit-server-sdk";
import type { ServerFeature } from "../feature.ts";

export interface VoiceSettings {
  url: string;
  key: string;
  secret: string;
}

/** LiveKit's own published development key. Anyone can sign tokens with it. */
const DEVELOPMENT_KEY = "devkey";
const TOKEN_LIFETIME = "10m";

/** Returns null when voice is not set up at all. */
export function voiceSettings(env: Record<string, string | undefined>): VoiceSettings | null {
  const names = ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"];
  const [url, key, secret] = names.map((name) => env[name]);
  if (!url && !key && !secret) return null;
  if (!url || !key || !secret) {
    throw new Error(`Voice needs all of ${names.join(", ")}`);
  }
  if (env.NODE_ENV === "production" && key === DEVELOPMENT_KEY) {
    throw new Error("Voice is using LiveKit's public development keys. Set real ones.");
  }
  return { url, key, secret };
}

export function voiceFeature(settings: VoiceSettings | null): ServerFeature {
  return {
    name: "voice",
    register(ctx) {
      ctx.onMessage("voice:request", async (sessionId) => {
        if (!settings) return ctx.send(sessionId, "voice:access", { unavailable: true });
        const token = new AccessToken(settings.key, settings.secret, {
          identity: sessionId,
          ttl: TOKEN_LIFETIME,
        });
        token.addGrant({
          room: ctx.roomId,
          roomJoin: true,
          canPublish: true,
          canPublishSources: [TrackSource.MICROPHONE],
          canPublishData: false,
          canSubscribe: true,
        });
        ctx.send(sessionId, "voice:access", { url: settings.url, token: await token.toJwt() });
      });
    },
  };
}
