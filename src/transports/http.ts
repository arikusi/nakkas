/**
 * Stateless Streamable HTTP transport.
 *
 * Opt-in: `MCP_TRANSPORT=http` (the default remains stdio). Each POST builds a
 * fresh McpServer and transport, so there is no session state to leak or expire;
 * artifacts live in the process-wide store (`src/artifacts.ts`) and therefore
 * survive across requests in the same process.
 *
 * Environment:
 *   PORT                 listening port (default 8000)
 *   MCP_BIND             bind address (default 127.0.0.1)
 *   MCP_ENDPOINT         MCP path (default /mcp)
 *   MCP_ALLOWED_HOSTS    comma-separated Host allowlist; empty means loopback
 *                        hosts plus the bind address only
 *   MCP_ALLOWED_ORIGINS  comma-separated Origin allowlist; empty refuses every
 *                        cross-origin request (non-browser clients send no
 *                        Origin and are unaffected)
 *   MCP_MAX_BODY_BYTES   request body cap (default 4 MiB)
 */

import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "../server.js";
import { VERSION } from "../version.js";

const DEFAULT_PORT = 8000;
const DEFAULT_BIND = "127.0.0.1";
const DEFAULT_ENDPOINT = "/mcp";
const DEFAULT_MAX_BODY_BYTES = 4 * 1024 * 1024;
const LOOPBACK_HOSTS = ["127.0.0.1", "localhost", "::1", "[::1]"];

export interface HttpConfig {
  port: number;
  bind: string;
  endpoint: string;
  allowedHosts: string[];
  allowedOrigins: string[];
  maxBodyBytes: number;
}

function splitList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function resolveHttpConfig(env: NodeJS.ProcessEnv = process.env): HttpConfig {
  const port = Number.parseInt(env.PORT ?? "", 10);
  const maxBodyBytes = Number.parseInt(env.MCP_MAX_BODY_BYTES ?? "", 10);
  return {
    port: Number.isFinite(port) ? port : DEFAULT_PORT,
    bind: env.MCP_BIND?.trim() || DEFAULT_BIND,
    endpoint: env.MCP_ENDPOINT?.trim() || DEFAULT_ENDPOINT,
    allowedHosts: splitList(env.MCP_ALLOWED_HOSTS),
    allowedOrigins: splitList(env.MCP_ALLOWED_ORIGINS),
    maxBodyBytes:
      Number.isFinite(maxBodyBytes) && maxBodyBytes > 0 ? maxBodyBytes : DEFAULT_MAX_BODY_BYTES,
  };
}

function hostnameOf(hostHeader: string | undefined): string {
  if (hostHeader === undefined) return "";
  // Strip the port, keeping IPv6 literals intact (`[::1]:8000` -> `[::1]`).
  return hostHeader.startsWith("[")
    ? hostHeader.slice(0, hostHeader.indexOf("]") + 1)
    : hostHeader.replace(/:\d+$/, "");
}

function hostAllowed(hostHeader: string | undefined, cfg: HttpConfig): boolean {
  const host = hostnameOf(hostHeader);
  if (cfg.allowedHosts.length > 0) return cfg.allowedHosts.includes(host);
  return host === "" || LOOPBACK_HOSTS.includes(host) || host === cfg.bind;
}

function originAllowed(origin: string | undefined, cfg: HttpConfig): boolean {
  // Non-browser MCP clients do not send Origin; only a present, unknown Origin
  // is a cross-origin attempt.
  if (origin === undefined) return true;
  return cfg.allowedOrigins.includes(origin);
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

class BodyTooLargeError extends Error {
  constructor(limit: number) {
    super(`Request body exceeds the ${limit}-byte limit.`);
    this.name = "BodyTooLargeError";
  }
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new BodyTooLargeError(limit));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function jsonRpcError(code: number, message: string): { jsonrpc: "2.0"; error: { code: number; message: string }; id: null } {
  return { jsonrpc: "2.0", error: { code, message }, id: null };
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  cfg: HttpConfig
): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (req.method === "GET" && url.pathname === "/health") {
    sendJson(res, 200, { status: "ok", name: "nakkas", version: VERSION });
    return;
  }

  if (url.pathname !== cfg.endpoint) {
    sendJson(res, 404, { error: "not_found" });
    return;
  }

  if (req.method !== "POST") {
    res.writeHead(405, { allow: "POST" });
    res.end();
    return;
  }

  if (!hostAllowed(req.headers.host, cfg)) {
    sendJson(res, 403, { error: "host_not_allowed" });
    return;
  }

  if (!originAllowed(req.headers.origin, cfg)) {
    sendJson(res, 403, { error: "origin_not_allowed" });
    return;
  }

  let body: unknown;
  try {
    const raw = await readBody(req, cfg.maxBodyBytes);
    body = JSON.parse(raw.toString("utf8"));
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      sendJson(res, 413, jsonRpcError(-32600, error.message));
      return;
    }
    sendJson(res, 400, jsonRpcError(-32700, "Parse error: the request body is not valid JSON."));
    return;
  }

  const server = createServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  } finally {
    await transport.close();
    await server.close();
  }
}

/**
 * Start the HTTP server. `overrides` exists for tests (ephemeral port); the
 * process entry point calls it with no arguments and lets the environment
 * decide the configuration.
 */
export async function startHttp(
  overrides: Partial<HttpConfig> = {}
): Promise<{ port: number; close: () => Promise<void> }> {
  const cfg: HttpConfig = { ...resolveHttpConfig(), ...overrides };

  const httpServer = createHttpServer((req, res) => {
    void handleRequest(req, res, cfg).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[nakkas] http request ERROR — ${message}`);
      if (!res.headersSent) {
        sendJson(res, 500, jsonRpcError(-32603, "Internal server error."));
      } else {
        res.end();
      }
    });
  });

  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(cfg.port, cfg.bind, () => {
      httpServer.off("error", reject);
      resolve();
    });
  });

  const address = httpServer.address() as AddressInfo;
  console.error(
    `[nakkas] MCP server v${VERSION} listening on http://${cfg.bind}:${address.port}${cfg.endpoint}`
  );

  return {
    port: address.port,
    close: () =>
      new Promise<void>((resolve, reject) => {
        httpServer.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
