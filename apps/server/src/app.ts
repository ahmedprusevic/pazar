import type { AddressInfo } from "node:net";
import { defineRoom, defineServer, matchMaker, type Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { chatFeature } from "./features/chat.ts";
import { type VoiceSettings, voiceFeature } from "./features/voice.ts";
import { worldRoomWith } from "./world-room.ts";

export interface AppSettings {
  voice: VoiceSettings | null;
}

export function createApp({ voice }: AppSettings): Server {
  return defineServer({
    transport: new WebSocketTransport({ maxPayload: 4096 }),
    rooms: { world: defineRoom(worldRoomWith([chatFeature, voiceFeature(voice)])) },
    greet: false,
  });
}

/** Port 0 picks a free port. */
export async function startServer(
  port: number,
  settings: AppSettings,
): Promise<{ server: Server; port: number }> {
  const server = createApp(settings);
  await server.listen(port);
  // One world exists from the start, so people arriving together do not open one each.
  await matchMaker.createRoom("world", {});
  const address = server.transport.server?.address() as AddressInfo;
  return { server, port: address.port };
}
