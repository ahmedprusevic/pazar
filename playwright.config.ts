import { defineConfig } from "@playwright/test";

// Separate ports, so the tests can run while `pnpm dev` is open.
const SERVER_PORT = "2577";
const WEB_PORT = "5181";
// A production build with test hooks, kept apart from the real one.
const OUT = "node_modules/.e2e-dist";
const graphics =
  process.platform === "darwin" && !process.env.SOFTWARE_GRAPHICS
    ? ["--use-angle=metal"]
    : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  fullyParallel: true,
  workers: 3,
  forbidOnly: !!process.env.CI,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: "en-GB",
    viewport: { width: 640, height: 420 },
    channel: "chromium",
    launchOptions: {
      args: [
        ...graphics,
        "--ignore-gpu-blocklist",
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: [
    {
      command: "pnpm --filter @pazar/server exec tsx --env-file=../../.env.example src/index.ts",
      env: { PORT: SERVER_PORT },
      port: Number(SERVER_PORT),
    },
    {
      command: `pnpm --filter @pazar/web exec vite build --outDir ${OUT} --emptyOutDir --logLevel warn && pnpm --filter @pazar/web exec vite preview --outDir ${OUT} --port ${WEB_PORT} --strictPort`,
      env: { VITE_SERVER_URL: `ws://localhost:${SERVER_PORT}`, VITE_TEST_HOOKS: "1" },
      port: Number(WEB_PORT),
    },
  ],
});
