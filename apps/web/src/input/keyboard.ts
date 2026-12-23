import type { MoveIntent } from "./intent.ts";

const KEYS: Record<string, [x: number, z: number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function isTyping(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("input, textarea, select") !== null;
}

export class Keyboard {
  #held = new Set<string>();
  #stop = new AbortController();

  constructor(source: Window) {
    const { signal } = this.#stop;
    source.addEventListener(
      "keydown",
      (event) => {
        if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
        this.#held.add(event.code);
        if (event.code.startsWith("Arrow")) event.preventDefault();
      },
      { signal },
    );
    source.addEventListener("keyup", (event) => this.#held.delete(event.code), { signal });
    source.addEventListener("blur", () => this.#held.clear(), { signal });
  }

  intent(): MoveIntent {
    let x = 0;
    let z = 0;
    for (const code of this.#held) {
      x += KEYS[code]?.[0] ?? 0;
      z += KEYS[code]?.[1] ?? 0;
    }
    const length = Math.hypot(x, z);
    if (length > 1) {
      x /= length;
      z /= length;
    }
    return { x, z, run: this.#held.has("ShiftLeft") || this.#held.has("ShiftRight") };
  }

  dispose(): void {
    this.#stop.abort();
  }
}
