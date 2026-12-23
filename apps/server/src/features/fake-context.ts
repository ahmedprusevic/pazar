import type { ServerFeatureContext } from "../feature.ts";

type Handler = (sessionId: string, payload: unknown) => void | Promise<void>;

/** People standing on a line, for testing a feature without a server. */
export class FakeContext implements ServerFeatureContext {
  roomId = "room-1";
  #handlers = new Map<string, Handler>();
  #sent: { to: string; type: string; payload: unknown }[] = [];
  #positions: Record<string, number>;

  constructor(positions: Record<string, number>) {
    this.#positions = positions;
  }

  onMessage(type: string, handler: Handler): void {
    this.#handlers.set(type, handler);
  }
  send(to: string, type: string, payload: unknown): void {
    this.#sent.push({ to, type, payload });
  }
  broadcast(type: string, payload: unknown): void {
    for (const id of Object.keys(this.#positions)) this.send(id, type, payload);
  }
  nearby(sessionId: string, radius: number): string[] {
    const here = this.#positions[sessionId]!;
    return Object.entries(this.#positions)
      .filter(([id, x]) => id !== sessionId && Math.abs(x - here) <= radius)
      .map(([id]) => id);
  }
  nickname(sessionId: string): string | undefined {
    return sessionId in this.#positions ? sessionId : undefined;
  }
  onLeave(): void {}

  receive(from: string, type: string, payload?: unknown): void | Promise<void> {
    return this.#handlers.get(type)!(from, payload);
  }
  sentTo(to: string, type: string): unknown[] {
    return this.#sent.filter((m) => m.to === to && m.type === type).map((m) => m.payload);
  }
}
