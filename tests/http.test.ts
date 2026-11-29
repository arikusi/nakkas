/**
 * Streamable HTTP transport: initialize, tools, artifact reuse, guards.
 * The server is started on an ephemeral port so the suite never collides with
 * a running nakkas instance.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { startHttp } from "../src/transports/http.js";

const CONFIG = {
  canvas: { width: 200, height: 120 },
  elements: [{ type: "rect", width: 120, height: 60, fill: "#1f4e79" }],
};

type Started = Awaited<ReturnType<typeof startHttp>>;

function textOf(content: Array<{ type: string; text?: string }>): string {
  return content
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("\n");
}

describe("HTTP transport", () => {
  let started: Started;
  let client: Client;

  beforeAll(async () => {
    started = await startHttp({ port: 0, bind: "127.0.0.1" });
    client = new Client({ name: "nakkas-http-test", version: "0.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${started.port}/mcp`))
    );
  });

  afterAll(async () => {
    await client.close();
    await started.close();
  });

  it("serves a health endpoint", async () => {
    const response = await fetch(`http://127.0.0.1:${started.port}/health`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { status: string; name: string };
    expect(body).toMatchObject({ status: "ok", name: "nakkas" });
  });

  it("lists the three tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(["preview", "render_svg", "save"]);
  });

  it("renders and reuses an artifact across requests", async () => {
    const rendered = await client.callTool({ name: "render_svg", arguments: CONFIG });
    expect(rendered.isError).toBeFalsy();
    expect(rendered.content.some((block) => block.type === "image")).toBe(true);

    const artifact = /artifact "(art-\d+)"/.exec(textOf(rendered.content as never))?.[1];
    expect(artifact).toBeDefined();

    const preview = await client.callTool({
      name: "preview",
      arguments: { artifact, width: 120 },
    });
    expect(preview.isError).toBeFalsy();
    expect(preview.content.some((block) => block.type === "image")).toBe(true);
  });

  it("rejects a cross-origin request when no origin is allowed", async () => {
    const response = await fetch(`http://127.0.0.1:${started.port}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(response.status).toBe(403);
  });

  it("rejects a malformed JSON body", async () => {
    const response = await fetch(`http://127.0.0.1:${started.port}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    });
    expect(response.status).toBe(400);
  });
});
