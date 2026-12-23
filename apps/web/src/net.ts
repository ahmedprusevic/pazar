import { Client, type Room } from "@colyseus/sdk";
import {
  type AvatarId,
  decodePose,
  decodePoses,
  encodePose,
  type Identity,
  type Pose,
} from "@pazar/shared";
import { LinkStatus, type NetStatus } from "./link-status.ts";
import { Peers } from "./peers.ts";

const CHECK_LINK_EVERY_MS = 250;

export interface Net {
  sessionId: string;
  peers: Peers;
  /** False while the connection is broken or silent. Moving then would only be undone. */
  isConnected(): boolean;
  sendPose(pose: Pose): void;
  send(type: string, payload?: unknown): void;
  // biome-ignore lint/suspicious/noExplicitAny: each feature knows the shape of its own messages
  on(type: string, handler: (payload: any) => void): () => void;
  /** The server insists on this position: on arrival, after a reconnect or an impossible move. */
  onFix(handler: (pose: Pose) => void): () => void;
  onStatus(handler: (status: NetStatus) => void): () => void;
  leave(): void;
}

interface RosterEntry {
  netId: number;
  nickname: string;
  avatar: AvatarId;
  colour: number;
}
type Roster = Map<string, RosterEntry>;

class Listeners<T> {
  #handlers = new Set<(value: T) => void>();
  add(handler: (value: T) => void): () => void {
    this.#handlers.add(handler);
    return () => this.#handlers.delete(handler);
  }
  emit(value: T): void {
    for (const handler of this.#handlers) handler(value);
  }
}

export async function connect(url: string, identity: Identity): Promise<Net> {
  const room: Room = await new Client(url).joinOrCreate("world", identity);
  // Handlers are added in this same turn, before the next message can arrive.
  const peers = new Peers();
  const fixes = new Listeners<Pose>();
  const statuses = new Listeners<NetStatus>();
  let lastFix: Pose | null = null;
  let status: NetStatus = "connected";

  const link = new LinkStatus(performance.now());
  const update = () => {
    const next = link.at(performance.now());
    if (next === status) return;
    status = next;
    statuses.emit(next);
  };
  const checking = setInterval(update, CHECK_LINK_EVERY_MS);

  // Keep trying for longer than the 60 s the server holds a place.
  Object.assign(room.reconnection, { minUptime: 0, maxRetries: 25, maxDelay: 4000 });
  room.onDrop(() => {
    link.drop();
    update();
  });
  room.onReconnect(() => {
    link.restore(performance.now());
    update();
  });
  room.onLeave(() => {
    clearInterval(checking);
    link.lose();
    update();
  });
  room.onError((code, message) => console.warn("World connection error", code, message));

  room.onMessage("fix", (bytes: Uint8Array) => {
    lastFix = decodePose(bytes);
    if (lastFix) fixes.emit(lastFix);
  });
  room.onMessage("p", (bytes: Uint8Array) => {
    link.heard(performance.now());
    update();
    const poses = decodePoses(bytes);
    if (poses) peers.push(poses, performance.now());
  });

  const syncRoster = () => {
    const roster = (room.state as { players?: Roster } | undefined)?.players;
    if (!roster) return;
    for (const { sessionId } of peers.list()) if (!roster.has(sessionId)) peers.remove(sessionId);
    roster.forEach(({ netId, nickname, avatar, colour }, sessionId) => {
      if (sessionId !== room.sessionId && !peers.has(sessionId)) {
        peers.add({ sessionId, netId, nickname, avatar, colour });
      }
    });
  };
  room.onStateChange(syncRoster);
  syncRoster();

  // Closing the tab means leaving. Without this the server would hold the place for a minute.
  const leaveOnClose = (event: PageTransitionEvent) => {
    if (!event.persisted) void room.leave();
  };
  window.addEventListener("pagehide", leaveOnClose);
  room.onLeave(() => window.removeEventListener("pagehide", leaveOnClose));

  return {
    sessionId: room.sessionId,
    peers,
    isConnected: () => status === "connected",
    // Nothing is queued while offline: old positions would be refused on return.
    sendPose: (pose) => {
      if (link.open) room.sendBytes("m", encodePose(pose));
    },
    send: (type, payload) => {
      if (link.open) room.send(type, payload);
    },
    on: (type, handler) => room.onMessage(type, handler),
    onFix: (handler) => {
      if (lastFix) handler(lastFix);
      return fixes.add(handler);
    },
    onStatus: (handler) => {
      handler(status);
      return statuses.add(handler);
    },
    leave: () => void room.leave(),
  };
}
