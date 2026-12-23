import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 5180, strictPort: true, host: process.env.LAN === "1" },
  build: { target: "es2023", chunkSizeWarningLimit: 6000 },
});
