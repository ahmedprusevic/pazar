import { type Client, CloseCode, Room, ServerError } from "@colyseus/core";
import { Encoder } from "@colyseus/schema";
import {
  decodePose,
  encodePose,
  encodePoses,
  type Identity,
  LIMITS,
  type Pose,
  parseIdentity,
} from "@pazar/shared";
import { placeholderWorld } from "@pazar/world";
import type { ServerFeature, ServerFeatureContext } from "./feature.ts";
import { InterestGrid } from "./interest.ts";
import { Mover } from "./mover.ts";
import { Player, WorldState } from "./state.ts";
import { TickStats } from "./tick-stats.ts";

// Room for the full roster, which is sent whole to each new arrival.
Encoder.BUFFER_SIZE = 128 * 1024;

const MAX_NET_ID = 65535;
/** Each update is sent in this many bursts, so the server is never busy for one long stretch. */
const BURSTS = 5;
const BURST_MS = 1000 / LIMITS.sendHz / BURSTS;

export abstract class WorldRoom extends Room<{ state: WorldState }> {
  override maxClients = LIMITS.worldCapacity;
  override patchRate = 100;
  override maxMessagesPerSecond = 40;
  override state = new WorldState();

  protected abstract readonly features: readonly ServerFeature[];

  #world = placeholderWorld;
  #movers = new Map<string, Mover>();
  #grid = new InterestGrid();
  #sessionByNetId = new Map<number, string>();
  #leaveHandlers: ((sessionId: string) => void)[] = [];
  #nextId = 0;
  #burst = 0;
  #stats = process.env.TICK_STATS === "1" ? new TickStats(BURSTS) : null;

  override onCreate(): void {
    this.onMessageBytes("m", (client: Client, bytes: unknown) => this.#onMove(client, bytes));
    const context = this.#featureContext();
    for (const feature of this.features) feature.register(context);
    this.setTimestep(() => this.#sendPositions(), BURST_MS);
  }

  override onAuth(_client: Client, options: unknown): Identity {
    const identity = parseIdentity(options);
    if (!identity) throw new ServerError(400, "Invalid identity");
    return identity;
  }

  override onJoin(client: Client, _options: unknown, identity: Identity): void {
    const spawns = this.#world.spawns;
    const spawn = spawns[Math.floor(Math.random() * spawns.length)]!;
    const [x, y, z] = spawn.position;
    const pose: Pose = { x, y, z, yaw: spawn.yaw, anim: 0 };

    const player = new Player();
    player.netId = this.#takeId(client.sessionId);
    player.nickname = identity.nickname;
    player.avatar = identity.avatar;
    player.colour = identity.colour;
    player.connected = true;

    this.#movers.set(client.sessionId, new Mover(pose, this.#world.bounds, Date.now()));
    this.#grid.set(player.netId, pose);
    this.state.players.set(client.sessionId, player);
    client.sendBytes("fix", encodePose(pose));
  }

  override onDrop(client: Client, code?: number): void {
    // Removed for breaking the rules, not a lost connection: do not hold their place.
    if (code === CloseCode.WITH_ERROR) return;
    const player = this.state.players.get(client.sessionId);
    if (player) player.connected = false;
    // onLeave runs if they do not return in time, so a rejection needs no handling here.
    this.allowReconnection(client, LIMITS.reconnectSeconds).catch(() => {});
  }

  override onReconnect(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    // They know where they are. If they claim to be somewhere impossible, #onMove corrects them.
    player.connected = true;
  }

  override onLeave(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    this.#grid.remove(player.netId);
    this.#sessionByNetId.delete(player.netId);
    this.#movers.delete(client.sessionId);
    this.state.players.delete(client.sessionId);
    for (const handler of this.#leaveHandlers) handler(client.sessionId);
  }

  #featureContext(): ServerFeatureContext {
    return {
      roomId: this.roomId,
      onMessage: (type, handler) => {
        this.onMessage(type, (client: Client, payload: unknown) =>
          handler(client.sessionId, payload),
        );
      },
      send: (sessionId, type, payload) => this.clients.getById(sessionId)?.send(type, payload),
      broadcast: (type, payload) => this.broadcast(type, payload),
      nearby: (sessionId, radius) => {
        const player = this.state.players.get(sessionId);
        if (!player) return [];
        return this.#grid
          .near(player.netId, radius, LIMITS.worldCapacity)
          .map((netId) => this.#sessionByNetId.get(netId)!);
      },
      nickname: (sessionId) => this.state.players.get(sessionId)?.nickname,
      onLeave: (handler) => this.#leaveHandlers.push(handler),
    };
  }

  #onMove(client: Client, bytes: unknown): void {
    const player = this.state.players.get(client.sessionId);
    const mover = this.#movers.get(client.sessionId);
    if (!player || !mover || !(bytes instanceof Uint8Array)) return;
    const next = decodePose(bytes);
    if (!next) return;
    if (mover.tryMove(next, Date.now())) this.#grid.set(player.netId, next);
    else client.sendBytes("fix", encodePose(mover.pose));
  }

  #sendPositions(): void {
    const started = performance.now();
    const turn = this.#burst % BURSTS;
    const tick = Math.floor(this.#burst / BURSTS);
    for (const client of this.clients) {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.netId % BURSTS !== turn) continue;
      const packet = this.#grid.packetFor(player.netId, tick);
      // Sent even when empty: browsers take silence as a broken connection.
      client.sendBytes("p", encodePoses(packet));
    }
    this.#burst++;
    this.#stats?.add(performance.now() - started, this.clients.length);
  }

  /** Counts upwards and wraps, so an id is not reused until long after its owner left. */
  #takeId(sessionId: string): number {
    do {
      this.#nextId = (this.#nextId % MAX_NET_ID) + 1;
    } while (this.#sessionByNetId.has(this.#nextId));
    this.#sessionByNetId.set(this.#nextId, sessionId);
    return this.#nextId;
  }
}

export function worldRoomWith(features: readonly ServerFeature[]) {
  return class extends WorldRoom {
    protected override readonly features = features;
  };
}
