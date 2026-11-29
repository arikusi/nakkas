#!/usr/bin/env node
/**
 * Nakkas MCP server entry point.
 *
 * MCP_TRANSPORT selects the transport:
 *   stdio (default) — one server over stdin/stdout, for local MCP clients.
 *   http            — stateless Streamable HTTP at MCP_ENDPOINT (default /mcp),
 *                     for container and hosted deployments.
 *
 * Logging: stderr only. Never stdout (it corrupts the stdio protocol).
 */

import { createServer } from "./server.js";
import { startStdio } from "./transports/stdio.js";
import { startHttp } from "./transports/http.js";

const transport = process.env.MCP_TRANSPORT ?? "stdio";

if (transport === "http") {
  await startHttp();
} else if (transport === "stdio") {
  console.error("[nakkas] MCP server starting on stdio");
  await startStdio(createServer());
} else {
  console.error(`[nakkas] unknown MCP_TRANSPORT "${transport}" (expected "stdio" or "http")`);
  process.exit(1);
}
