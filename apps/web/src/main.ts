import type { Identity } from "@pazar/shared";
import { placeholderWorld } from "@pazar/world";
import { el } from "./dom.ts";
import { showEntry, supportsWebGL2 } from "./entry.ts";
import { type ClientFeature, type ClientFeatureContext, createMuted } from "./feature.ts";
import { chatFeature } from "./features/chat.ts";
import { voiceFeature } from "./features/voice/index.ts";
import { language, tr } from "./i18n/index.ts";
import { browserStorage, loadIdentity, saveIdentity } from "./identity-store.ts";
import { connect, type Net } from "./net.ts";
import "./style.css";

const root = document.querySelector<HTMLElement>("#app")!;
document.documentElement.lang = language;
document.title = tr("title");

function serverUrl(): string {
  const configured = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (configured) return configured;
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:2567`;
}

/** Covers the page with a message and, when given, one thing to do about it. */
function showMessage(text: string, action?: { label: string; run: () => void }): () => void {
  const panel = el("div", { className: "message" }, el("p", { textContent: text }));
  panel.setAttribute("role", "status");
  if (action) {
    panel.append(el("button", { textContent: action.label, onclick: () => action.run() }));
  }
  root.append(panel);
  return () => panel.remove();
}

async function join(identity: Identity): Promise<Net> {
  while (true) {
    const hide = showMessage(tr("connecting"));
    try {
      return await connect(serverUrl(), identity);
    } catch (error) {
      console.warn("Could not join", error);
      hide();
      await new Promise<void>((resolve) => {
        const hideFailure = showMessage(tr("connectFailed"), {
          label: tr("retry"),
          run: () => {
            hideFailure();
            resolve();
          },
        });
      });
    } finally {
      hide();
    }
  }
}

/** Add new social features here. */
const features: ClientFeature[] = [chatFeature, voiceFeature()];

const isPhone = matchMedia("(pointer: coarse)").matches;

async function enterWorld(identity: Identity): Promise<void> {
  const net = await join(identity);
  const hud = el("div", { className: "hud" });
  root.append(hud);
  const hideLoading = showMessage(tr("connecting"));
  // The 3D code is large, so it is fetched only after the entry screen.
  const { openWorld } = await import("./scene/world-view.ts");
  const world = await openWorld({
    net,
    me: { sessionId: net.sessionId, netId: 0, ...identity },
    manifest: placeholderWorld,
    root,
    hud,
    quality: isPhone || new URLSearchParams(location.search).has("light") ? "phone" : "desktop",
    onGraphicsLost: () =>
      showMessage(tr("graphicsLost"), { label: tr("reload"), run: () => location.reload() }),
  });
  hideLoading();
  hud.append(
    el("p", { className: "help", textContent: tr(isPhone ? "helpTouch" : "helpKeyboard") }),
  );

  const context: ClientFeatureContext = {
    net,
    hud,
    self: world.self,
    cameraYaw: world.cameraYaw,
    muted: createMuted(),
    bubble: world.say,
    showSpeaking: world.showSpeaking,
    onFrame: world.onFrame,
  };
  const removals = features.map((feature) => feature.mount(context));

  if (import.meta.env.DEV || import.meta.env.VITE_TEST_HOOKS) {
    // For the end-to-end tests. Left out of the real production build.
    Object.assign(window, {
      __pazar: {
        self: world.self,
        cameraYaw: world.cameraYaw,
        peers: () =>
          net.peers.list().map(({ nickname, netId }) => ({
            nickname,
            pose: net.peers.poseAt(netId, performance.now()),
          })),
      },
    });
  }

  let hide = () => {};
  net.onStatus((status) => {
    hide();
    hide = () => {};
    if (status === "reconnecting") hide = showMessage(tr("reconnecting"));
    if (status === "lost") {
      hide = showMessage(tr("lost"), {
        label: tr("rejoin"),
        run: () => {
          for (const remove of removals) remove();
          world.close();
          root.replaceChildren();
          void enterWorld(identity);
        },
      });
    }
  });
}

const storage = browserStorage();
const identity = await showEntry(root, loadIdentity(storage), supportsWebGL2());
saveIdentity(storage, identity);
await enterWorld(identity);
