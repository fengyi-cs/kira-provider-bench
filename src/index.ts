import { config } from "./config.ts";
import { handleRequest } from "./router.ts";

const server = Bun.serve({
  port: config.port,
  hostname: config.host,
  fetch: handleRequest,
});

console.log(`Server running at http://${server.hostname}:${server.port}`);
