import { TokenVerifier } from "livekit-server-sdk";
import { expect, test } from "vitest";
import { FakeContext } from "./fake-context.ts";
import { voiceFeature, voiceSettings } from "./voice.ts";

const settings = {
  url: "ws://voice",
  key: "test-key",
  secret: "a-test-secret-that-is-long-enough!!",
};

test("access lets a person speak and listen in this world only, for ten minutes", async () => {
  const ctx = new FakeContext({ amina: 0 });
  voiceFeature(settings).register(ctx);
  await ctx.receive("amina", "voice:request");
  const [access] = ctx.sentTo("amina", "voice:access") as [{ url: string; token: string }];
  expect(access.url).toBe("ws://voice");
  const claims = await new TokenVerifier(settings.key, settings.secret).verify(access.token);
  expect(claims.sub).toBe("amina");
  expect(claims.video).toMatchObject({
    room: "room-1",
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: false,
    canPublishSources: ["microphone"],
  });
  expect(claims.video?.roomAdmin).toBeFalsy();
  expect(claims.exp! - Date.now() / 1000).toBeGreaterThan(590);
  expect(claims.exp! - Date.now() / 1000).toBeLessThan(610);
});

test("without settings voice is unavailable", async () => {
  const ctx = new FakeContext({ amina: 0 });
  voiceFeature(null).register(ctx);
  await ctx.receive("amina", "voice:request");
  expect(ctx.sentTo("amina", "voice:access")).toEqual([{ unavailable: true }]);
});

test("the public development keys are refused in production", () => {
  const env = { LIVEKIT_URL: "wss://v", LIVEKIT_API_KEY: "devkey", LIVEKIT_API_SECRET: "secret" };
  expect(voiceSettings(env)).toEqual({ url: "wss://v", key: "devkey", secret: "secret" });
  expect(() => voiceSettings({ ...env, NODE_ENV: "production" })).toThrow(/development keys/);
});

test("half-finished settings are an error, none at all is fine", () => {
  expect(voiceSettings({})).toBeNull();
  expect(() => voiceSettings({ LIVEKIT_URL: "wss://v" })).toThrow(/LIVEKIT_API_KEY/);
});
