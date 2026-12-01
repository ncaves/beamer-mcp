#!/usr/bin/env node
/**
 * stdio entry point: for local MCP clients (Claude Desktop, Claude Code, Cursor...).
 * The API key comes from the BEAMER_API_KEY environment variable.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { BASE_URL, envFlag } from "./config.js";
import { createServer } from "./server.js";

const apiKey = process.env.BEAMER_API_KEY;
if (!apiKey) {
  console.error("beamer-mcp: set the BEAMER_API_KEY environment variable (Beamer > Settings > API).");
  process.exit(1);
}

const server = createServer({ apiKey, baseUrl: BASE_URL, readOnly: envFlag("BEAMER_MCP_READ_ONLY") });
await server.connect(new StdioServerTransport());
console.error("beamer-mcp running on stdio");
