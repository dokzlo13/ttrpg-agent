const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

function load() {
  const calls = [], logs = [];
  const https = { request(options) {
    const call = { options, chunks: [], headers: { ...options.headers } };
    calls.push(call);
    return {
      headersSent: false,
      write(chunk) { call.chunks.push(chunk); return true; },
      end(chunk) { if (chunk) call.chunks.push(chunk); return this; },
      setHeader(key, value) { call.headers[key] = value; },
      hasHeader(key) { return Object.keys(call.headers).some(header => header.toLowerCase() === key.toLowerCase()); },
    };
  } };
  const context = {
    require: name => { assert.equal(name, "node:https"); return https; },
    URL, Buffer,
    process: { env: { FOUNDRY_MCP_RESOLVED_ENDPOINT: "https://foundry.local:30000", FOUNDRY_MCP_ALLOW_SELF_SIGNED: "true" } },
    console: { error: (...args) => logs.push(args) },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "preload.cjs"), "utf8"), context);
  return { https, calls, logs, console: context.console };
}

test("v14 join payload and length are adapted only for the configured endpoint", () => {
  const f = load();
  const body = JSON.stringify({ action: "join", userid: "assistant", password: "test-only" });
  f.https.request({ hostname: "foundry.local:30000", port: 443, path: "/join", method: "POST" }).end(body);
  const call = f.calls[0], parsed = JSON.parse(call.chunks[0]);
  assert.equal(parsed.userId, "assistant");
  assert.equal(call.options.port, 30000);
  assert.equal(call.options.rejectUnauthorized, false);
  assert.equal(call.headers.Origin, "https://foundry.local:30000");
  assert.equal(call.headers["Content-Length"], Buffer.byteLength(call.chunks[0]));
  f.https.request({ hostname: "other.local", port: 443, path: "/join", method: "POST" }).end(body);
  assert.equal(f.calls[1].chunks[0], body);
  assert.equal(f.calls[1].options.rejectUnauthorized, undefined);
  assert.equal(f.calls[1].headers.Origin, undefined);
});

test("v14.368 join origin is scoped and does not override explicit headers", () => {
  const f = load();
  const endpoint = { hostname: "foundry.local", port: 30000, path: "/join", method: "POST" };
  f.https.request({ ...endpoint, headers: { origin: "https://explicit.example" } }).end();
  assert.equal(f.calls[0].headers.origin, "https://explicit.example");
  assert.equal(f.calls[0].headers.Origin, undefined);
  f.https.request({ ...endpoint, path: "/other" }).end();
  f.https.request({ ...endpoint, method: "GET" }).end();
  f.https.request({ ...endpoint, port: 443 }).end();
  for (const call of f.calls.slice(1)) assert.equal(call.headers.Origin, undefined);
});

test("stderr excludes raw world data and session identifiers while retaining errors", () => {
  const f = load();
  f.console.error('[FoundryClient] WebSocket message: {"private":"world data"}');
  f.console.error("[FoundryClient] Got session ID: secret-cookie");
  f.console.error("[FoundryClient] Game session bound (sessionId=secret-cookie, userId=test)");
  f.console.error("[FoundryClient] Connecting to WebSocket (Foundry gen 13): wss://foundry.local/socket.io?session=secret-cookie");
  f.console.error("[FoundryClient] Connecting to WebSocket (Foundry gen unknown): wss://foundry.local/socket.io?session=secret-cookie");
  f.console.error('[FoundryClient] Sending updateActor: {"private":"actor data"}');
  f.console.error("[FoundryClient] WebSocket error: connection refused");
  const text = JSON.stringify(f.logs);
  assert.doesNotMatch(text, /secret-cookie|world data|actor data/);
  assert.match(text, /connection refused/);
  assert.match(text, /Sending updateActor/);
});
