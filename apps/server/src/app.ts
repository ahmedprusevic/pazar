import type { AddressInfo } from "node:net";
import { defineRoom, defineServer, matchMaker, type Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { WorldRoom } from "./world-room.ts";

export function createApp(): Server {
  return defineServer({
    transport: new WebSocketTransport({ maxPayload: 4096 }),
    rooms: { world: defineRoom(WorldRoom) },
    greet: false,
  });
}

/** Port 0 picks a free port. */
export async function startServer(port: number): Promise<{ server: Server; port: number }> {
  const server = createApp();
  await server.listen(port);
  // One world exists from the start, so people arriving together do not open one each.
  await matchMaker.createRoom("world", {});
  const address = server.transport.server?.address() as AddressInfo;
  return { server, port: address.port };
}
