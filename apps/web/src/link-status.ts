export type NetStatus = "connected" | "reconnecting" | "lost";

/** The server sends something ten times a second, so this much silence means trouble. */
const SILENCE_MS = 1500;

/**
 * Whether the connection works. A phone without signal keeps its connection open for many
 * seconds, so silence counts as broken too. Otherwise people would walk on alone and then be
 * pulled back.
 */
export class LinkStatus {
  #heardAt: number;
  #dropped = false;
  #lost = false;

  constructor(now: number) {
    this.#heardAt = now;
  }

  heard(now: number): void {
    this.#heardAt = now;
  }
  drop(): void {
    this.#dropped = true;
  }
  restore(now: number): void {
    this.#dropped = false;
    this.#heardAt = now;
  }
  lose(): void {
    this.#lost = true;
  }

  get open(): boolean {
    return !this.#dropped && !this.#lost;
  }

  at(now: number): NetStatus {
    if (this.#lost) return "lost";
    return this.#dropped || now - this.#heardAt > SILENCE_MS ? "reconnecting" : "connected";
  }
}
