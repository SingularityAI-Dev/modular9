#!/usr/bin/env node
import {
  createServer
} from "./chunk-BZJ2AAGE.js";

// src/transport/stdio.ts
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
async function startStdio(server2) {
  const transport = new StdioServerTransport();
  await server2.connect(transport);
}

// src/transport/http.ts
import { createServer as createHttpServer } from "http";
import { randomUUID } from "crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
async function startHttp(server2, port2) {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID()
  });
  await server2.connect(transport);
  const httpServer = createHttpServer((req, res) => {
    transport.handleRequest(req, res).catch((err) => {
      process.stderr.write(`HTTP handler error: ${String(err)}
`);
    });
  });
  httpServer.listen(port2, () => {
    process.stderr.write(`@logic-md/mcp listening on http://localhost:${port2}
`);
  });
}

// src/index.ts
var useHttp = process.argv.includes("--http");
var portIdx = process.argv.indexOf("--port");
var port = portIdx !== -1 ? parseInt(process.argv[portIdx + 1], 10) : 3e3;
process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
process.on("unhandledRejection", (reason) => {
  process.stderr.write(`Unhandled rejection: ${String(reason)}
`);
  process.exit(1);
});
process.stdin.on("close", () => process.exit(0));
var server = createServer();
if (useHttp) {
  await startHttp(server, port);
} else {
  await startStdio(server);
}
