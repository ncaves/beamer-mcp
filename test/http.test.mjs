// End-to-end test: runs the HTTP server against a fake Beamer API.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";

const MCP_PORT = 3911;
const calls = [];
let fake, proc;

before(async () => {
  fake = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      calls.push({ method: req.method, url: req.url, key: req.headers["beamer-api-key"], body });
      if (req.headers["beamer-api-key"] !== "good-key") {
        res.writeHead(401).end("Unauthorized");
        return;
      }
      res.setHeader("content-type", "application/json");
      if (req.url === "/v0/ping") return res.end(JSON.stringify({ name: "Beamer" }));
      if (req.url.startsWith("/v0/posts?")) return res.end(JSON.stringify([{ id: 1, published: true }]));
      if (req.method === "POST" && req.url === "/v0/posts") return res.writeHead(201).end(body);
      if (req.method === "DELETE") return res.writeHead(204).end();
      res.end("{}");
    });
  });
  await new Promise((r) => fake.listen(0, r));
  proc = spawn(process.execPath, ["dist/http.js"], {
    env: { ...process.env, PORT: String(MCP_PORT), BEAMER_API_BASE_URL: `http://127.0.0.1:${fake.address().port}/v0`, BEAMER_API_KEY: "" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((r) => proc.stdout.once("data", r));
});

after(() => {
  proc?.kill();
  fake?.close();
});

async function rpc(method, params, { key = "good-key", path = "/mcp" } = {}) {
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  if (key) headers.authorization = `Bearer ${key}`;
  const res = await fetch(`http://127.0.0.1:${MCP_PORT}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return { status: res.status, body: await res.json() };
}

test("rejects requests without a key", async () => {
  const r = await rpc("tools/list", {}, { key: null });
  assert.equal(r.status, 401);
});

test("initialize works", async () => {
  const r = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
  assert.equal(r.body.result.serverInfo.name, "beamer-mcp");
});

test("lists all tools, and only read tools in read-only mode", async () => {
  const all = await rpc("tools/list", {});
  const ro = await rpc("tools/list", {}, { path: "/mcp?readonly=1" });
  assert.ok(all.body.result.tools.length >= 45);
  assert.ok(ro.body.result.tools.length < all.body.result.tools.length);
  assert.ok(ro.body.result.tools.every((t) => t.annotations.readOnlyHint));
});

test("forwards the Bearer key as Beamer-Api-Key", async () => {
  const r = await rpc("tools/call", { name: "beamer_ping", arguments: {} });
  assert.match(r.body.result.content[0].text, /Beamer/);
  assert.equal(calls.at(-1).key, "good-key");
});

test("maps query params", async () => {
  await rpc("tools/call", { name: "beamer_list_posts", arguments: { published: true, maxResults: 5, saveViews: false } });
  assert.equal(calls.at(-1).url, "/v0/posts?published=true&saveViews=false&maxResults=5");
});

test("sends JSON body on create", async () => {
  await rpc("tools/call", { name: "beamer_create_post", arguments: { title: ["Hi"], content: ["<p>x</p>"], publish: false } });
  assert.deepEqual(JSON.parse(calls.at(-1).body), { title: ["Hi"], content: ["<p>x</p>"], publish: false });
});

test("path params and 204", async () => {
  const r = await rpc("tools/call", { name: "beamer_delete_post", arguments: { postId: 42 } });
  assert.equal(calls.at(-1).url, "/v0/posts/42");
  assert.match(r.body.result.content[0].text, /OK/);
});

test("Beamer errors come back as tool errors", async () => {
  const r = await rpc("tools/call", { name: "beamer_ping", arguments: {} }, { key: "bad-key" });
  assert.equal(r.body.result.isError, true);
  assert.match(r.body.result.content[0].text, /401/);
});

test("at-least-one guard", async () => {
  const r = await rpc("tools/call", { name: "beamer_delete_users", arguments: {} });
  assert.equal(r.body.result.isError, true);
});

test("accepts the key in the URL path", async () => {
  const r = await rpc("tools/call", { name: "beamer_ping", arguments: {} }, { key: null, path: "/mcp/good-key" });
  assert.match(r.body.result.content[0].text, /Beamer/);
});

test("accepts the key in the query string", async () => {
  const r = await rpc("tools/call", { name: "beamer_ping", arguments: {} }, { key: null, path: "/mcp?api_key=good-key" });
  assert.match(r.body.result.content[0].text, /Beamer/);
});
