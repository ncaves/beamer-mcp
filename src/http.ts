/**
 * Streamable HTTP entry point (stateless). Each request carries its own Beamer
 * API key, so one deployment can serve many Beamer accounts:
 *
 *   Authorization: Bearer <BEAMER_API_KEY>
 *
 * (`Beamer-Api-Key: <key>` is accepted too.) Keys are never stored or logged.
 */
import express, { type Request, type Response } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { BASE_URL, envFlag } from "./config.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";
import { TOOLS } from "./tools.js";

const PORT = Number(process.env.PORT ?? 3000);
// Unset HOST = listen on all interfaces, IPv4 and IPv6 (health checks may hit ::1).
const HOST = process.env.HOST || undefined;
const GLOBAL_READ_ONLY = envFlag("BEAMER_MCP_READ_ONLY");
// Optional single-tenant fallback: use this key when the request brings none.
const FALLBACK_KEY = process.env.BEAMER_API_KEY || "";

function extractApiKey(req: Request): string | null {
  // Key embedded in the URL (/mcp/<key>) for clients that cannot send headers
  // (claude.ai and ChatGPT custom connectors).
  const fromPath = typeof req.params?.apiKey === "string" ? req.params.apiKey.trim() : "";
  if (fromPath) return fromPath;
  const fromQuery = String(req.query.api_key ?? req.query.apiKey ?? "").trim();
  if (fromQuery) return fromQuery;
  const auth = req.header("authorization");
  if (auth) {
    const m = auth.match(/^Bearer\s+(.+)$/i);
    if (m) return m[1].trim() || null;
  }
  const header = req.header("beamer-api-key");
  if (header) return header.trim() || null;
  return FALLBACK_KEY || null;
}

function wantsReadOnly(req: Request): boolean {
  if (GLOBAL_READ_ONLY) return true;
  const h = (req.header("x-beamer-read-only") ?? "").toLowerCase();
  const q = String(req.query.readonly ?? req.query.readOnly ?? "").toLowerCase();
  return ["1", "true", "yes"].includes(h) || ["1", "true", "yes"].includes(q);
}

function jsonRpcError(res: Response, status: number, code: number, message: string) {
  res.status(status).json({ jsonrpc: "2.0", error: { code, message }, id: null });
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));

app.get("/", (_req, res) => {
  res.json({
    name: SERVER_NAME,
    version: SERVER_VERSION,
    description: "Unofficial MCP server for the Beamer API",
    mcp_endpoint: "/mcp",
    auth: "Authorization: Bearer <your Beamer API key>  (or POST /mcp/<your Beamer API key>)",
    tools: TOOLS.length,
    read_only: GLOBAL_READ_ONLY,
    source: "https://github.com/ncaves/beamer-mcp",
  });
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

const handleMcp = async (req: Request, res: Response) => {
  const apiKey = extractApiKey(req);
  if (!apiKey) {
    res.setHeader("WWW-Authenticate", 'Bearer realm="beamer-mcp", error="invalid_token"');
    jsonRpcError(res, 401, -32001, "Missing Beamer API key. Send it as 'Authorization: Bearer <BEAMER_API_KEY>'.");
    return;
  }

  const server = createServer({ apiKey, baseUrl: BASE_URL, readOnly: wantsReadOnly(req) });
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
    enableJsonResponse: true,
  });
  res.on("close", () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("MCP request failed:", err instanceof Error ? err.message : err);
    if (!res.headersSent) jsonRpcError(res, 500, -32603, "Internal server error");
  }
};

app.post("/mcp", handleMcp);
app.post("/mcp/:apiKey", handleMcp);

// Stateless server: no SSE stream and no sessions to delete.
for (const path of ["/mcp", "/mcp/:apiKey"]) {
  app.get(path, (_req, res) => jsonRpcError(res, 405, -32000, "Method not allowed. Use POST."));
  app.delete(path, (_req, res) => jsonRpcError(res, 405, -32000, "Method not allowed. Use POST."));
}

const onListen = () => {
  console.log(`${SERVER_NAME} ${SERVER_VERSION} listening on http://${HOST ?? "*"}:${PORT}/mcp (${TOOLS.length} tools${GLOBAL_READ_ONLY ? ", read-only" : ""})`);
};
if (HOST) app.listen(PORT, HOST, onListen);
else app.listen(PORT, onListen);
