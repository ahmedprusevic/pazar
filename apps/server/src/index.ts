import { startServer } from "./app.ts";
import { voiceSettings } from "./features/voice.ts";

const voice = voiceSettings(process.env);
if (!voice)
  console.warn("Voice is off: set the LIVEKIT_ variables from .env.example to turn it on.");
const { port } = await startServer(Number(process.env.PORT ?? 2567), { voice });
console.log(`World server is listening on port ${port}`);
