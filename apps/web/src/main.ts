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
import type { openWorld, WorldView } from "./scene/world-view.ts";
import "./style.css";

type OpenWorld = typeof openWorld;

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

const load3D = () => import("./scene/world-view.ts");

/** Returns null when the 3D view cannot be downloaded or started. */
async function open3D(options: Parameters<OpenWorld>[0]): Promise<WorldView | null> {
  try {
    return await (await load3D()).openWorld(options);
  } catch (error) {
    console.error("The 3D view did not start", error);
    return null;
  }
}

const testing = Boolean(import.meta.env.DEV || import.meta.env.VITE_TEST_HOOKS);
const asked = new URLSearchParams(location.search);
const isPhone = matchMedia("(pointer: coarse)").matches;

async function enterWorld(identity: Identity): Promise<void> {
  const net = await join(identity);
  const hud = el("div", { className: "hud" });
  root.append(hud);
  const hideLoading = showMessage(tr("connecting"));
  const world = await open3D({
    net,
    me: { sessionId: net.sessionId, netId: 0, ...identity },
    manifest: placeholderWorld,
    root,
    hud,
    quality: isPhone || asked.has("light") ? "phone" : "desktop",
    drawCity: !(testing && asked.has("nocity")),
    onGraphicsLost: () =>
      showMessage(tr("graphicsLost"), { label: tr("reload"), run: () => location.reload() }),
  });
  hideLoading();
  if (!world) {
    net.leave();
    showMessage(tr("connectFailed"), { label: tr("reload"), run: () => location.reload() });
    return;
  }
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

  if (testing) {
    // For the end-to-end tests. Left out of the real production build.
    Object.assign(window, {
      __pazar: {
        self: world.self,
        cameraYaw: world.cameraYaw,
        send: net.send,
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
      // At once, not on return: nobody should stay audible after being told they are gone.
      for (const remove of removals) remove();
      hide = showMessage(tr("lost"), {
        label: tr("rejoin"),
        run: () => {
          world.close();
          root.replaceChildren();
          void enterWorld(identity);
        },
      });
    }
  });
}

const storage = browserStorage();
const supported = supportsWebGL2();
// The 3D code is large, so it downloads while the person is still choosing a character.
if (supported) load3D().catch(() => {});
const identity = await showEntry(root, loadIdentity(storage), supported);
saveIdentity(storage, identity);
await enterWorld(identity);
