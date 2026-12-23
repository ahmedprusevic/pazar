import type { ClientFeatureContext } from "../feature.ts";
import { createMuted } from "../feature.ts";
import { Peers } from "../peers.ts";

// biome-ignore lint/suspicious/noExplicitAny: messages have any shape
type Handler = (payload: any) => void;

/** A world with no server and no 3D view, for testing features. */
export function fakeContext() {
  const handlers = new Map<string, Set<Handler>>();
  const frames = new Set<(dt: number) => void>();
  const sent: { type: string; payload: unknown }[] = [];
  const bubbles: { sessionId: string; text: string }[] = [];
  const peers = new Peers();
  const ctx: ClientFeatureContext = {
    net: {
      sessionId: "me",
      peers,
      isConnected: () => true,
      sendPose: () => {},
      send: (type, payload) => void sent.push({ type, payload }),
      on: (type, handler) => {
        const set = handlers.get(type) ?? new Set();
        handlers.set(type, set.add(handler));
        return () => set.delete(handler);
      },
      onFix: () => () => {},
      onStatus: () => () => {},
      leave: () => {},
    },
    hud: document.body.appendChild(document.createElement("div")),
    self: () => ({ x: 0, y: 0, z: 0, yaw: 0, anim: 0 }),
    cameraYaw: () => 0,
    muted: createMuted(),
    bubble: (sessionId, text) => void bubbles.push({ sessionId, text }),
    showSpeaking: () => {},
    onFrame: (handler) => {
      frames.add(handler);
      return () => frames.delete(handler);
    },
  };
  return {
    ctx,
    sent,
    bubbles,
    peers,
    receive: (type: string, payload: unknown) => {
      for (const handler of handlers.get(type) ?? []) handler(payload);
    },
    frame: (dt: number) => {
      for (const handler of frames) handler(dt);
    },
  };
}
