import { startServer } from "./app.ts";

const { port } = await startServer(Number(process.env.PORT ?? 2567));
console.log(`World server is listening on port ${port}`);
