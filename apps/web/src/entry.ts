import { AVATAR_IDS, type AvatarId, type Identity, parseIdentity } from "@pazar/shared";
import { el } from "./dom.ts";
import { tr } from "./i18n/index.ts";
import { COLOURS } from "./palette.ts";

/** Outline drawings of the four placeholder characters, matching their shapes in the world. */
const FIGURES: Record<AvatarId, string> = {
  a: "M20 6a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM12 23h16v22h-4v19h-8V45h-4Z",
  b: "M20 10a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM8 27h24v20h-5v17H13V47H8Z",
  c: "M20 5c7 0 9 5 9 11v8H11v-8c0-6 2-11 9-11ZM13 25h14l5 24h-7v15h-10V49H8Z",
  d: "M11 9h22v3h-6v8a7 7 0 0 1-14 0v-8h-2ZM13 25h14v21h-3v18h-8V46h-3Z",
};

function figure(id: AvatarId): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 40 68");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", FIGURES[id]);
  svg.append(path);
  return svg;
}

function choice(
  name: string,
  value: string,
  checked: boolean,
  label: string,
  content: Node | string,
): HTMLLabelElement {
  const input = el("input", { type: "radio", name, value });
  input.defaultChecked = checked;
  input.setAttribute("aria-label", label);
  return el("label", { className: `choice ${name}` }, input, content);
}

export function supportsWebGL2(): boolean {
  return document.createElement("canvas").getContext("webgl2") !== null;
}

/** Shows the entry screen and resolves once the person has chosen who to be. */
export function showEntry(
  root: HTMLElement,
  saved: Identity | null,
  supported: boolean,
): Promise<Identity> {
  const heading = el("h1", { textContent: tr("title") });
  if (!supported) {
    root.replaceChildren(
      el("main", { className: "entry" }, heading, el("p", { textContent: tr("unsupported") })),
    );
    return new Promise(() => {});
  }

  const deviceId = saved?.deviceId ?? newDeviceId();
  const startColour = saved?.colour ?? Math.floor(Math.random() * COLOURS.length);
  const nickname = el("input", {
    name: "nickname",
    value: saved?.nickname ?? "",
    enterKeyHint: "go",
  });
  nickname.setAttribute("autocomplete", "nickname");
  const error = el("p", { className: "error" });
  error.setAttribute("role", "alert");

  const avatars = el(
    "fieldset",
    {},
    el("legend", { textContent: tr("avatar") }),
    ...AVATAR_IDS.map((id, i) =>
      choice("avatar", id, id === (saved?.avatar ?? "a"), `${tr("avatar")} ${i + 1}`, figure(id)),
    ),
  );
  const colours = el(
    "fieldset",
    {},
    el("legend", { textContent: tr("colour") }),
    ...COLOURS.map((colour, i) => {
      const swatch = el("span", { className: "swatch" });
      swatch.style.background = colour;
      return choice("colour", String(i), i === startColour, `${tr("colour")} ${i + 1}`, swatch);
    }),
  );
  const form = el(
    "form",
    { noValidate: true },
    avatars,
    colours,
    el("label", { className: "nickname" }, tr("nickname"), nickname),
    error,
    el("button", { type: "submit", textContent: tr("enter") }),
  );
  const showColour = () =>
    form.style.setProperty("--chosen", COLOURS[Number(new FormData(form).get("colour"))] ?? "");
  form.addEventListener("change", showColour);

  root.replaceChildren(
    el(
      "main",
      { className: "entry" },
      heading,
      el("p", { textContent: tr("tagline") }),
      form,
      el("p", { className: "notice", textContent: tr("notice") }),
    ),
  );
  showColour();

  return new Promise((resolve) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const identity = parseIdentity({
        deviceId,
        nickname: data.get("nickname"),
        avatar: data.get("avatar"),
        colour: Number(data.get("colour")),
      });
      if (!identity) {
        error.textContent = tr("nicknameInvalid");
        nickname.focus();
        return;
      }
      root.replaceChildren();
      resolve(identity);
    });
  });
}

/** `crypto.randomUUID` is missing on plain http, which is how phones reach a dev machine. */
function newDeviceId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
