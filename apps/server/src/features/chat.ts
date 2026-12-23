import { type ChatChannel, type ChatMessage, LIMITS, parseChatSend } from "@pazar/shared";
import type { ServerFeature } from "../feature.ts";

const WINDOW_MS = 10_000;
const ALLOWED: Record<ChatChannel, number> = {
  near: LIMITS.chatNearPer10s,
  world: LIMITS.chatWorldPer10s,
};

export const chatFeature: ServerFeature = {
  name: "chat",
  register(ctx) {
    const sentAt = new Map<string, Record<ChatChannel, number[]>>();

    /** Records the message and returns false when the person is sending too fast. */
    const allow = (sessionId: string, channel: ChatChannel, now: number): boolean => {
      const history = sentAt.get(sessionId) ?? { near: [], world: [] };
      sentAt.set(sessionId, history);
      const recent = history[channel].filter((at) => now - at < WINDOW_MS);
      history[channel] = recent;
      if (recent.length >= ALLOWED[channel]) return false;
      recent.push(now);
      return true;
    };

    ctx.onMessage("chat:send", (from, payload) => {
      const nickname = ctx.nickname(from);
      if (nickname === undefined) return;
      const sent = parseChatSend(payload);
      if (!sent) return ctx.send(from, "chat:refused", { reason: "invalid" });
      const at = Date.now();
      if (!allow(from, sent.channel, at)) {
        return ctx.send(from, "chat:refused", { reason: "rate" });
      }
      const message: ChatMessage = { ...sent, from, nickname, at };
      if (sent.channel === "world") return ctx.broadcast("chat:message", message);
      for (const id of [from, ...ctx.nearby(from, LIMITS.chatNearRadius)]) {
        ctx.send(id, "chat:message", message);
      }
    });

    ctx.onLeave((sessionId) => sentAt.delete(sessionId));
  },
};
