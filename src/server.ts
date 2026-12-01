import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ZodRawShape } from "zod";
import { BeamerClient, BeamerError } from "./beamer.js";
import { AT_LEAST_ONE, QUERY_RENAMES, TOOLS, type ToolDef } from "./tools.js";

export const SERVER_NAME = "beamer-mcp";
export const SERVER_VERSION = "0.1.0";

export interface ServerOptions {
  apiKey: string;
  baseUrl?: string;
  /** Only register read-only tools. */
  readOnly?: boolean;
}

const INSTRUCTIONS = `Unofficial MCP server for Beamer (getbeamer.com): changelog posts, feature requests, NPS, users and team.
- List endpoints return at most 10 items per page (users and NPS: 100). Paginate with \`page\` and use the *_count tools for totals.
- For reporting reads of posts pass saveViews=false so the read is not counted as a view in Beamer Analytics.
- beamer_list_unread_posts marks posts as read for that user unless markAsRead=false.
- Some parameters depend on the Beamer plan (Starter, Pro, Scale); a 403 usually means the plan or the API key permissions do not allow it.
- Delete tools are permanent. Prefer archiving posts (beamer_update_post archive=true).`;

function buildShape(def: ToolDef): ZodRawShape {
  const shape: ZodRawShape = {};
  for (const [k, v] of Object.entries(def.pathParams ?? {})) shape[k] = v;
  for (const [k, v] of Object.entries(def.query ?? {})) shape[k] = v.optional();
  for (const [k, v] of Object.entries(def.body ?? {})) shape[k] = v.optional();
  return shape;
}

function buildRequest(def: ToolDef, args: Record<string, unknown>) {
  let path = def.path;
  for (const key of Object.keys(def.pathParams ?? {})) {
    path = path.replace(`{${key}}`, encodeURIComponent(String(args[key])));
  }

  const renames = QUERY_RENAMES[def.name] ?? {};
  const query: Record<string, unknown> = {};
  for (const key of Object.keys(def.query ?? {})) {
    if (args[key] !== undefined) query[renames[key] ?? key] = args[key];
  }

  let body: Record<string, unknown> | undefined;
  if (def.body) {
    body = {};
    for (const key of Object.keys(def.body)) {
      if (args[key] !== undefined) body[key] = args[key];
    }
  }
  return { method: def.method, path, query, body };
}

function toText(data: unknown): string {
  if (data === null || data === undefined || data === "") return "OK (no content)";
  return typeof data === "string" ? data : JSON.stringify(data, null, 2);
}

export function createServer(opts: ServerOptions): McpServer {
  const client = new BeamerClient({ apiKey: opts.apiKey, baseUrl: opts.baseUrl });
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: INSTRUCTIONS, capabilities: { tools: {} } },
  );

  for (const def of TOOLS) {
    if (opts.readOnly && def.write) continue;

    server.registerTool(
      def.name,
      {
        title: def.title,
        description: def.description,
        inputSchema: buildShape(def),
        annotations: {
          title: def.title,
          readOnlyHint: !def.write,
          destructiveHint: !!def.destructive,
          idempotentHint: def.idempotent ?? !def.write,
          openWorldHint: true,
        },
      },
      async (args: Record<string, unknown>) => {
        const required = AT_LEAST_ONE[def.name];
        if (required && !required.some((k) => args[k] !== undefined && args[k] !== "")) {
          return {
            isError: true,
            content: [{ type: "text" as const, text: `Provide at least one of: ${required.join(", ")}.` }],
          };
        }
        try {
          const res = await client.request(buildRequest(def, args));
          const text = res.status === 204 && def.path === "/nps/email" ? "NPS email had already been sent (HTTP 204)." : toText(res.data);
          return { content: [{ type: "text" as const, text }] };
        } catch (err) {
          const message = err instanceof BeamerError ? err.message : `Unexpected error: ${String(err)}`;
          return { isError: true, content: [{ type: "text" as const, text: message }] };
        }
      },
    );
  }

  return server;
}

