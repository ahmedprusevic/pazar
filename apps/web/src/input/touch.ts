import { el } from "../dom.ts";
import { type MoveIntent, STILL } from "./intent.ts";

const RIM_PX = 56;
const DEAD_ZONE = 0.12;

/** Turns a thumb's distance from where it landed into a direction. Screen y points down. */
export function stickIntent(dx: number, dy: number, rim: number): MoveIntent {
  const pushed = Math.hypot(dx, dy) / rim;
  if (pushed < DEAD_ZONE) return STILL;
  const scale = pushed > 1 ? 1 / pushed : 1;
  return { x: (dx / rim) * scale, z: 0 - (dy / rim) * scale, run: pushed >= 1 };
}

/**
 * Dragging looks around. On touch screens the left half is a joystick that appears under the
 * thumb and the right half looks.
 */
export class PointerControls {
  #intent: MoveIntent = STILL;
  #stop = new AbortController();
  #stick = el("div", { className: "stick", hidden: true }, el("div", { className: "knob" }));

  constructor(surface: HTMLElement, hud: HTMLElement, look: (dx: number, dy: number) => void) {
    const { signal } = this.#stop;
    const knob = this.#stick.firstElementChild as HTMLElement;
    hud.append(this.#stick);
    let walking: { id: number; x: number; y: number } | null = null;
    let looking: { id: number; x: number; y: number } | null = null;

    surface.addEventListener(
      "pointerdown",
      (event) => {
        (document.activeElement as HTMLElement | null)?.blur();
        const start = { id: event.pointerId, x: event.clientX, y: event.clientY };
        surface.setPointerCapture(event.pointerId);
        const leftHalf = event.clientX < surface.clientWidth / 2;
        if (event.pointerType === "touch" && leftHalf && !walking) {
          walking = start;
          this.#stick.style.translate = `${start.x}px ${start.y}px`;
          knob.style.translate = "0 0";
          this.#stick.hidden = false;
        } else looking ??= start;
      },
      { signal },
    );
    surface.addEventListener(
      "pointermove",
      (event) => {
        if (walking?.id === event.pointerId) {
          const dx = event.clientX - walking.x;
          const dy = event.clientY - walking.y;
          this.#intent = stickIntent(dx, dy, RIM_PX);
          const shrink = Math.min(1, RIM_PX / Math.max(1, Math.hypot(dx, dy)));
          knob.style.translate = `${dx * shrink}px ${dy * shrink}px`;
        } else if (looking?.id === event.pointerId) {
          look(event.clientX - looking.x, event.clientY - looking.y);
          looking = { id: event.pointerId, x: event.clientX, y: event.clientY };
        }
      },
      { signal },
    );
    const release = (event: PointerEvent) => {
      if (walking?.id === event.pointerId) {
        walking = null;
        this.#intent = STILL;
        this.#stick.hidden = true;
      }
      if (looking?.id === event.pointerId) looking = null;
    };
    surface.addEventListener("pointerup", release, { signal });
    surface.addEventListener("pointercancel", release, { signal });
  }

  intent(): MoveIntent {
    return this.#intent;
  }

  dispose(): void {
    this.#stop.abort();
    this.#stick.remove();
  }
}
