/** What a feature may do in a world. Features never touch the room itself. */
export interface ServerFeatureContext {
  roomId: string;
  onMessage(
    type: string,
    handler: (sessionId: string, payload: unknown) => void | Promise<void>,
  ): void;
  send(sessionId: string, type: string, payload: unknown): void;
  broadcast(type: string, payload: unknown): void;
  /** Session ids within the radius, without the person themselves. */
  nearby(sessionId: string, radius: number): string[];
  nickname(sessionId: string): string | undefined;
  onLeave(handler: (sessionId: string) => void): void;
}

export interface ServerFeature {
  name: string;
  register(ctx: ServerFeatureContext): void;
}
