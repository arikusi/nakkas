import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

/**
 * Serve one MCP server over stdin/stdout. The default transport, kept for
 * local MCP clients (Claude Desktop, Cursor, Zed, `npx nakkas`).
 */
export async function startStdio(server: McpServer): Promise<void> {
  await server.connect(new StdioServerTransport());
}
