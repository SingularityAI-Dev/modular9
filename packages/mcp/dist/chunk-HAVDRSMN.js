#!/usr/bin/env node

// src/server.ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { join, dirname } from "path";

// src/tools/index.ts
function registerAllTools(_server) {
}

// src/resources/index.ts
function registerAllResources(_server) {
}

// src/server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = dirname(__filename);
var pkg = JSON.parse(
  readFileSync(join(__dirname, "../package.json"), "utf8")
);
function createServer() {
  const server = new McpServer({
    name: "logic-md",
    version: pkg.version
  });
  server.setToolRequestHandlers();
  server.setResourceRequestHandlers();
  registerAllTools(server);
  registerAllResources(server);
  return server;
}

export {
  createServer
};
