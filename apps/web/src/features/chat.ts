import { type ChatChannel, type ChatMessage, LIMITS } from "@pazar/shared";
import { el } from "../dom.ts";
import type { ClientFeature, ClientFeatureContext } from "../feature.ts";
import { tr } from "../i18n/index.ts";
import { isTyping } from "../input/keyboard.ts";

const KEPT_MESSAGES = 100;
const LISTED_PEOPLE = 50;
const REFRESH_PEOPLE_SECONDS = 1;

export const chatFeature: ClientFeature = {
  name: "chat",
  mount(ctx) {
    let channel: ChatChannel = "near";
    let lastSent = "";

    const log = el("div", { className: "log" });
    log.setAttribute("role", "log");
    const status = el("p", { className: "status" });
    status.setAttribute("role", "status");
    const input = el("input", {
      name: "message",
      placeholder: tr("chatPlaceholder"),
      maxLength: LIMITS.chatMax,
      autocomplete: "off",
      enterKeyHint: "send",
    });
    input.setAttribute("aria-label", tr("chatPlaceholder"));

    const tab = (value: ChatChannel, label: string) => {
      const radio = el("input", { type: "radio", name: "channel", value });
      radio.defaultChecked = value === channel;
      radio.addEventListener("change", () => {
        channel = value;
      });
      return el("label", { className: "tab" }, radio, el("span", { textContent: label }));
    };

    const send = () => {
      const text = input.value.trim();
      if (!text) return;
      lastSent = text;
      status.textContent = "";
      ctx.net.send("chat:send", { channel, text });
      input.value = "";
    };
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") input.blur();
      // While composing, Enter only confirms the character being written.
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      send();
    });

    const people = peopleList(ctx);
    const panel = el(
      "details",
      { className: "chat", open: !matchMediaSafe("(pointer: coarse)") },
      el("summary", { textContent: tr("chatPlaceholder") }),
      people.element,
      log,
      status,
      el("div", { className: "tabs" }, tab("near", tr("chatNear")), tab("world", tr("chatWorld"))),
      el(
        "div",
        { className: "compose" },
        input,
        el("button", { type: "button", textContent: tr("send"), onclick: send }),
      ),
    );
    ctx.hud.append(panel);

    const focusOnEnter = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || isTyping(event.target)) return;
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      panel.open = true;
      input.focus();
    };
    window.addEventListener("keydown", focusOnEnter);

    const stopMessages = ctx.net.on("chat:message", (message: ChatMessage) => {
      if (ctx.muted.has(message.from)) return;
      const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
      log.append(
        el(
          "p",
          { className: message.channel },
          el("strong", { textContent: message.nickname }),
          ` ${message.text}`,
        ),
      );
      while (log.childElementCount > KEPT_MESSAGES) log.firstElementChild!.remove();
      if (atBottom) log.scrollTop = log.scrollHeight;
      ctx.bubble(message.from, message.text);
    });
    const stopRefusals = ctx.net.on("chat:refused", ({ reason }: { reason: string }) => {
      status.textContent = tr(reason === "rate" ? "chatSlowDown" : "chatInvalid");
      if (!input.value) input.value = lastSent;
    });

    return () => {
      window.removeEventListener("keydown", focusOnEnter);
      stopMessages();
      stopRefusals();
      people.stop();
      panel.remove();
    };
  },
};

/** The nearest people, each with a mute button. */
function peopleList(ctx: ClientFeatureContext) {
  const list = el("ul");
  const count = el("summary");
  const element = el("details", { className: "people" }, count, list);
  let shown = "";
  let waited = Number.POSITIVE_INFINITY;

  const refresh = () => {
    waited = 0;
    const me = ctx.self();
    const now = performance.now();
    const everyone = ctx.net.peers.list();
    count.textContent = `${tr("people")} (${everyone.length + 1})`;
    const nearest = everyone
      .map((peer) => {
        const pose = ctx.net.peers.poseAt(peer.netId, now);
        return { peer, d: pose ? Math.hypot(pose.x - me.x, pose.z - me.z) : 1e9 };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, LISTED_PEOPLE)
      .map(({ peer }) => peer)
      // A steady order, so that buttons do not move under a finger as people walk.
      .sort((a, b) => a.nickname.localeCompare(b.nickname) || a.netId - b.netId);
    const next = nearest.map((p) => `${p.sessionId}${ctx.muted.has(p.sessionId)}`).join();
    if (next === shown) return;
    shown = next;
    list.replaceChildren(
      ...nearest.map(({ sessionId, nickname }) => {
        const label = tr(ctx.muted.has(sessionId) ? "unmute" : "mute");
        const button = el("button", {
          type: "button",
          textContent: label,
          onclick: () => ctx.muted.toggle(sessionId),
        });
        button.setAttribute("aria-label", `${label}: ${nickname}`);
        return el("li", {}, el("span", { textContent: nickname }), button);
      }),
    );
  };
  refresh();
  const stopFrames = ctx.onFrame((dt) => {
    waited += dt;
    if (waited >= REFRESH_PEOPLE_SECONDS) refresh();
  });
  const stopMuted = ctx.muted.onChange(refresh);
  return {
    element,
    stop: () => {
      stopFrames();
      stopMuted();
    },
  };
}

function matchMediaSafe(query: string): boolean {
  return globalThis.matchMedia?.(query).matches ?? false;
}
