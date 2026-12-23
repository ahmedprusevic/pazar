import { type SchemaType, schema, t } from "@colyseus/schema";

export const Player = schema(
  {
    netId: t.uint16(),
    nickname: t.string(),
    avatar: t.string(),
    colour: t.uint8(),
    connected: t.boolean(),
  },
  "Player",
);
export type Player = SchemaType<typeof Player>;

/** The roster only. Positions travel separately, filtered by distance. */
export const WorldState = schema({ players: t.map(Player) }, "WorldState");
export type WorldState = SchemaType<typeof WorldState>;
