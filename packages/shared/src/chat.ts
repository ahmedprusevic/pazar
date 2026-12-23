import { LIMITS } from "./limits.ts";
import { cleanText } from "./text.ts";

export type ChatChannel = "near" | "world";

export interface ChatSend {
  channel: ChatChannel;
  text: string;
}

export interface ChatMessage extends ChatSend {
  /** Session id of the sender. */
  from: string;
  nickname: string;
  /** Server time in milliseconds. */
  at: number;
}

export function parseChatSend(input: unknown): ChatSend | null {
  if (typeof input !== "object" || input === null) return null;
  const { channel, text } = input as Record<string, unknown>;
  if (channel !== "near" && channel !== "world") return null;
  const clean = cleanText(text, 1, LIMITS.chatMax);
  return clean === null ? null : { channel, text: clean };
}
