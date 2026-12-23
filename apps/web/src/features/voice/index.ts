import { el } from "../../dom.ts";
import type { ClientFeature } from "../../feature.ts";
import { type StringKey, tr } from "../../i18n/index.ts";
import { isTyping } from "../../input/keyboard.ts";
import { LiveKitVoiceRoom, type VoiceRoom, type VoiceRoomEvents } from "./room.ts";
import { selectVoices } from "./select.ts";

export type VoiceState = "connecting" | "listening" | "talking" | "denied" | "unavailable";

const STATUS: Record<VoiceState, StringKey> = {
  connecting: "voiceConnecting",
  listening: "voiceListening",
  talking: "voiceTalking",
  denied: "voiceDenied",
  unavailable: "voiceUnavailable",
};
const RETRY_AFTER_MS = [5_000, 15_000, 45_000];
const ANSWER_WITHIN_MS = 10_000;
const CHOOSE_EVERY_SECONDS = 0.25;
const TALK_KEY = "KeyV";

type Access = { url: string; token: string } | { unavailable: true };

export function voiceFeature(
  createRoom: (events: VoiceRoomEvents) => VoiceRoom = (events) => new LiveKitVoiceRoom(events),
): ClientFeature {
  return {
    name: "voice",
    mount(ctx) {
      let state: VoiceState = "connecting";
      let room: VoiceRoom | null = null;
      let connected = false;
      let failures = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let heard = new Set<string>();
      let waited = 0;
      // What the person wants, and what the microphone was last told. Turning it on takes a
      // moment, so a quick press and release must still end with it off.
      let wanted = false;
      let applying = false;
      let microphone = false;
      let heldByKey = false;

      const status = el("span");
      status.setAttribute("role", "status");
      const button = el("button", { type: "button" });
      const panel = el("div", { className: "voice" }, button, status);
      ctx.hud.append(panel);

      const show = (next: VoiceState) => {
        state = next;
        status.textContent = tr(STATUS[state]);
        button.textContent = tr(wanted ? "micOff" : "micOn");
        button.setAttribute("aria-pressed", String(wanted));
        panel.dataset.state = state;
      };

      const closeRoom = () => {
        room?.close();
        room = null;
        connected = false;
        microphone = false;
        heard = new Set();
        ctx.showSpeaking(new Set());
      };

      const fail = () => {
        clearTimeout(timer);
        closeRoom();
        wanted = false;
        show("unavailable");
        const wait = RETRY_AFTER_MS[failures++];
        if (wait !== undefined) timer = setTimeout(request, wait);
      };

      const request = () => {
        clearTimeout(timer);
        closeRoom();
        show("connecting");
        ctx.net.send("voice:request");
        timer = setTimeout(fail, ANSWER_WITHIN_MS);
      };

      const stopAccess = ctx.net.on("voice:access", async (access: Access) => {
        if (state !== "connecting" || room) return;
        clearTimeout(timer);
        if ("unavailable" in access) return show("unavailable");
        const joining = createRoom({
          onDisconnected: () => {
            if (room === joining) fail();
          },
          onSpeaking: (ids) => {
            if (room === joining) ctx.showSpeaking(ids);
          },
        });
        room = joining;
        try {
          await joining.connect(access.url, access.token);
        } catch (error) {
          console.warn("Voice did not connect", error);
          if (room === joining) fail();
          return;
        }
        if (room !== joining) return;
        connected = true;
        failures = 0;
        show("listening");
        void applyMicrophone();
      });

      const applyMicrophone = async () => {
        if (applying) return;
        applying = true;
        while (room && connected && microphone !== wanted) {
          const using = room;
          const on = wanted;
          try {
            await using.setMicrophone(on);
            if (room !== using) continue;
            microphone = on;
            show(on ? "talking" : "listening");
          } catch (error) {
            console.warn("The microphone did not start", error);
            if (room !== using) continue;
            wanted = microphone = false;
            show("denied");
          }
        }
        applying = false;
      };

      const want = (on: boolean) => {
        wanted = on;
        if (on && state === "unavailable") {
          failures = 0;
          request();
          return;
        }
        show(state);
        void applyMicrophone();
      };

      button.addEventListener("click", () => want(!wanted));
      const listeners = new AbortController();
      const { signal } = listeners;
      window.addEventListener(
        "keydown",
        (event) => {
          if (event.code !== TALK_KEY || event.repeat || wanted) return;
          if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
          if (!connected) return;
          heldByKey = true;
          want(true);
        },
        { signal },
      );
      const releaseKey = () => {
        if (!heldByKey) return;
        heldByKey = false;
        want(false);
      };
      window.addEventListener(
        "keyup",
        (event) => {
          if (event.code === TALK_KEY) releaseKey();
        },
        { signal },
      );
      window.addEventListener("blur", releaseKey, { signal });

      const stopFrames = ctx.onFrame((dt) => {
        if (!room || !connected) return;
        const me = ctx.self();
        room.moveListener(me, ctx.cameraYaw());
        const now = performance.now();
        const poseOf = (id: string) => {
          const peer = ctx.net.peers.get(id);
          return peer ? ctx.net.peers.poseAt(peer.netId, now) : null;
        };
        for (const id of heard) {
          const pose = poseOf(id);
          if (pose) room.place(id, pose);
        }

        waited += dt;
        if (waited < CHOOSE_EVERY_SECONDS) return;
        waited = 0;
        const candidates = room.openMicrophones().flatMap((id) => {
          const pose = ctx.muted.has(id) ? null : poseOf(id);
          return pose
            ? [{ id, distance: Math.hypot(pose.x - me.x, pose.y - me.y, pose.z - me.z) }]
            : [];
        });
        const next = selectVoices(candidates, heard);
        for (const id of heard) if (!next.has(id)) room.setHeard(id, false);
        // Repeated for people already heard, in case their microphone was published anew.
        for (const id of next) room.setHeard(id, true);
        heard = next;
        panel.dataset.hearing = String(room.heardNow().length);
      });

      request();
      return () => {
        clearTimeout(timer);
        listeners.abort();
        stopAccess();
        stopFrames();
        closeRoom();
        panel.remove();
      };
    },
  };
}
