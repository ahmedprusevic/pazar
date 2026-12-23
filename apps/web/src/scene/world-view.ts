import { LIMITS, type Pose } from "@pazar/shared";
import type { WorldManifest } from "@pazar/world";
import { SparkRenderer } from "@sparkjsdev/spark";
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { type MoveIntent, STILL } from "../input/intent.ts";
import { Keyboard } from "../input/keyboard.ts";
import { PointerControls } from "../input/touch.ts";
import type { Net } from "../net.ts";
import type { Peer } from "../peers.ts";
import { AvatarCrowd, type CrowdMember } from "./avatars.ts";
import { FollowCamera } from "./camera.ts";
import { Walker } from "./collision.ts";
import { City, type Quality } from "./splats.ts";

const SKY = "#c9d6df";
const DETAILED: Record<Quality, number> = { phone: 30, desktop: 80 };
const MAX_PIXEL_RATIO: Record<Quality, number> = { phone: 1.5, desktop: 2 };
const SEND_EVERY_MS = 1000 / LIMITS.sendHz;
/** Nearer than this the camera would be inside one's own head. */
const HIDE_SELF_WITHIN = 0.9;
const CHECK_SECTIONS_EVERY_MS = 1000;

export interface WorldView {
  self(): Pose;
  cameraYaw(): number;
  say(sessionId: string, text: string): void;
  showSpeaking(ids: ReadonlySet<string>): void;
  onFrame(handler: (dt: number) => void): () => void;
  close(): void;
}

export async function openWorld(options: {
  net: Net;
  me: Peer;
  manifest: WorldManifest;
  root: HTMLElement;
  hud: HTMLElement;
  quality: Quality;
  /** Off only in tests on machines without a graphics card. */
  drawCity: boolean;
  onGraphicsLost: () => void;
}): Promise<WorldView> {
  const { net, me, manifest, root, hud, quality } = options;
  // Spark recommends turning antialiasing off: it does nothing for splats and costs a lot.
  const renderer = new WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO[quality]));
  renderer.domElement.className = "world";
  root.prepend(renderer.domElement);
  const stop = new AbortController();
  renderer.domElement.addEventListener("webglcontextlost", options.onGraphicsLost, {
    signal: stop.signal,
  });

  const scene = new Scene();
  scene.background = new Color(SKY);
  scene.add(new HemisphereLight("#dfe9f2", "#8a7f70", 2.2));
  const sun = new DirectionalLight("#ffe7c2", 2.4);
  sun.position.set(-20, 30, 15);
  scene.add(sun);
  const spark = new SparkRenderer({ renderer });
  scene.add(spark);

  const camera = new PerspectiveCamera(65, 1, 0.1, 600);
  const walker = await Walker.create(manifest);
  const city = new City(scene, manifest, quality);
  const crowd = new AvatarCrowd(scene, DETAILED[quality], LIMITS.worldCapacity, me.sessionId);

  let pose: Pose = walker.step({ x: 0, z: 0, run: false }, 0, 0);
  const view = new FollowCamera(camera, walker, pose.yaw);
  let arrived = false;
  const stopFixes = net.onFix((fix) => {
    walker.teleport(fix);
    pose = fix;
    if (!arrived) view.yaw = fix.yaw;
    arrived = true;
  });
  if (options.drawCity) await city.update(pose.x, pose.z);

  const keyboard = new Keyboard(window);
  const pointer = new PointerControls(renderer.domElement, hud, (dx, dy) => view.look(dx, dy));
  const intent = (): MoveIntent => {
    const keys = keyboard.intent();
    return keys.x !== 0 || keys.z !== 0 ? keys : pointer.intent();
  };

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = root;
    renderer.setSize(width, height);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  };
  const resizing = new ResizeObserver(resize);
  resizing.observe(root);
  resize();

  // After a break the server needs to hear where we are, even if we stand still.
  let sent: Pose | null = null;
  const stopStatus = net.onStatus(() => {
    sent = null;
  });

  const frameHandlers = new Set<(dt: number) => void>();
  let previous = performance.now();
  let sentAt = 0;
  let checkedAt = previous;

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = (now - previous) / 1000;
    previous = now;
    pose = walker.step(net.isConnected() ? intent() : STILL, view.yaw, dt);

    if (now - sentAt >= SEND_EVERY_MS && (!sent || differs(sent, pose))) {
      net.sendPose(pose);
      sent = pose;
      sentAt = now;
    }
    if (options.drawCity && now - checkedAt > CHECK_SECTIONS_EVERY_MS) {
      checkedAt = now;
      city.update(pose.x, pose.z).catch((error) => console.warn("A section did not load", error));
    }

    const cameraDistance = view.follow(pose);
    const people: CrowdMember[] = [];
    if (cameraDistance > HIDE_SELF_WITHIN) people.push({ peer: me, pose });
    for (const peer of net.peers.list()) {
      const at = net.peers.poseAt(peer.netId, now);
      if (at) people.push({ peer, pose: at });
    }
    crowd.update(people, camera, dt);
    for (const handler of frameHandlers) handler(dt);
    renderer.render(scene, camera);
  });

  return {
    self: () => pose,
    cameraYaw: () => view.yaw,
    say: (sessionId, text) => crowd.say(sessionId, text),
    showSpeaking: (ids) => crowd.showSpeaking(ids),
    onFrame: (handler) => {
      frameHandlers.add(handler);
      return () => frameHandlers.delete(handler);
    },
    close: () => {
      renderer.setAnimationLoop(null);
      stop.abort();
      stopFixes();
      stopStatus();
      resizing.disconnect();
      keyboard.dispose();
      pointer.dispose();
      crowd.dispose();
      city.dispose();
      walker.dispose();
      spark.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

function differs(a: Pose, b: Pose): boolean {
  return (
    a.anim !== b.anim ||
    Math.abs(a.yaw - b.yaw) > 0.02 ||
    Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 0.02
  );
}
