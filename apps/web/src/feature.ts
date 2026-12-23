import type { Pose } from "@pazar/shared";
import type { Net } from "./net.ts";

/** People this person does not want to hear or read. Lasts for the visit. */
export interface Muted {
  has(sessionId: string): boolean;
  toggle(sessionId: string): void;
  onChange(handler: () => void): () => void;
}

export function createMuted(): Muted {
  const people = new Set<string>();
  const handlers = new Set<() => void>();
  return {
    has: (sessionId) => people.has(sessionId),
    toggle: (sessionId) => {
      if (!people.delete(sessionId)) people.add(sessionId);
      for (const handler of handlers) handler();
    },
    onChange: (handler) => {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
  };
}

/** What a feature may use. Features never touch the 3D scene or the connection directly. */
export interface ClientFeatureContext {
  net: Net;
  /** The layer above the world where a feature puts its controls. */
  hud: HTMLElement;
  self(): Pose;
  cameraYaw(): number;
  muted: Muted;
  /** Shows text above someone's head for a few seconds. */
  bubble(sessionId: string, text: string): void;
  /** Marks the people who are talking right now. */
  showSpeaking(ids: ReadonlySet<string>): void;
  onFrame(handler: (dt: number) => void): () => void;
}

export interface ClientFeature {
  name: string;
  /** Adds the feature and returns a function that removes it. */
  mount(ctx: ClientFeatureContext): () => void;
}
