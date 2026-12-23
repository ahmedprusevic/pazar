import type { Identity } from "@pazar/shared";
import { el } from "./dom.ts";
import { showEntry, supportsWebGL2 } from "./entry.ts";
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

async function enterWorld(identity: Identity): Promise<void> {
  const net = await join(identity);
  let hide = () => {};
  net.onStatus((status) => {
    hide();
    hide = () => {};
    if (status === "reconnecting") hide = showMessage(tr("reconnecting"));
    if (status === "lost") {
      hide = showMessage(tr("lost"), {
        label: tr("rejoin"),
        run: () => {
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
