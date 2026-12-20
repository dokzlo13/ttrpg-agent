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
      getHeader(key) { return Object.entries(call.headers).find(([k]) => k.toLowerCase() === key.toLowerCase())?.[1]; },
      once(event, callback) { assert.equal(event, "response"); call.respond = callback; },
    };
  } };
  const context = {
    require: name => { assert.equal(name, "node:https"); return https; },
    URL, Buffer,
    process: { env: { FOUNDRY_MCP_RESOLVED_ENDPOINT: "https://foundry.local:30000" } },
    console: { error: (...args) => logs.push(args) },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "preload.cjs"), "utf8"), context);
  return { https, calls, logs, console: context.console };
}

test("normalize only the configured nonstandard HTTPS port, preserving native login and TLS", () => {
  const {https, calls} = load();
  const body = JSON.stringify({action: "join", userid: "abc", userId: "abc", username: "assistant"});
  const options = {hostname: "foundry.local:30000", port: 443, path: "/join", method: "POST",
    headers: {Origin: "https://foundry.local:30000"}, rejectUnauthorized: false};
  https.request(options).end(body);
  assert.equal(calls[0].options.hostname, "foundry.local");
  assert.equal(calls[0].options.port, 30000);
  assert.equal(calls[0].options.rejectUnauthorized, false);
  assert.equal(calls[0].headers.Origin, options.headers.Origin);
  assert.equal(calls[0].chunks[0], body);
  for (const original of [
    {hostname: "other.local", port: 443, path: "/join", method: "POST"},
    {hostname: "foundry.local", port: 30000, path: "/join", method: "POST"},
    new URL("https://foundry.local:30000/join"),
  ]) {
    https.request(original).end(body);
    assert.equal(calls.at(-1).options, original);
    assert.equal(calls.at(-1).options.rejectUnauthorized, undefined);
    assert.equal(calls.at(-1).headers.Origin, undefined);
  }
});

test("14.371 follows session rotation for the matching socket, upload and reconnect only", () => {
  const {https, calls} = load();
  const send = (path, method, options = {}) => {
    https.request({hostname: "foundry.local", port: 30000, path, method,
      headers: {Cookie: "session=initial"}, ...options}).end();
    return calls.at(-1);
  };
  const socket = "/socket.io/?EIO=4&transport=websocket";
  const joined = send("/join", "POST");
  joined.respond({statusCode: 200, headers: {"set-cookie": [
    "session=; Max-Age=0", "session=rotated; Path=/; HttpOnly; Secure", "other=ignored"
  ]}});
  assert.equal(send(socket, "GET").headers.Cookie, "session=rotated");
  assert.equal(send(socket, "GET", {hostname: undefined, host: "foundry.local", port: "30000"}).headers.Cookie, "session=rotated");
  assert.equal(send("/upload", "POST").headers.Cookie, "session=rotated");
  assert.equal(send(socket, "GET", {headers: {}}).headers.Cookie, undefined);
  assert.equal(send(socket, "GET", {headers: {Cookie: "session=other"}}).headers.Cookie, "session=other");
  assert.equal(send(socket, "GET", {hostname: "elsewhere.local"}).headers.Cookie, "session=initial");
  assert.equal(send(socket, "GET", {port: 443}).headers.Cookie, "session=initial");
  assert.equal(send("/unrelated", "GET").headers.Cookie, "session=initial");
  const reconnect = send("/join", "POST");
  assert.equal(reconnect.headers.Cookie, "session=rotated");
  reconnect.respond({statusCode: 200, headers: {"set-cookie": ["session=second; Secure"]}});
  assert.equal(send(socket, "GET").headers.Cookie, "session=second");
});

test("failed login and older servers do not establish a replacement session", () => {
  const {https, calls} = load();
  const options = {hostname: "foundry.local", port: 30000, path: "/join", method: "POST",
    headers: {Cookie: "session=initial"}};
  for (const response of [{statusCode: 401, headers: {"set-cookie": ["session=ignored"]}},
    {statusCode: 200, headers: {}}]) {
    https.request(options).end();
    calls.at(-1).respond(response);
    https.request({...options, method: "GET", path: "/socket.io/?EIO=4&transport=websocket"}).end();
    assert.equal(calls.at(-1).headers.Cookie, "session=initial");
  }
});

test("stderr excludes session identifiers and login response data while retaining transport errors", () => {
  const f = load();
  f.console.error("[FoundryClient] Got session ID: secret-cookie");
  f.console.error("[FoundryClient] Game session bound (sessionId=secret-cookie, userId=test)");
  f.console.error("[FoundryClient] Connecting to WebSocket (Foundry gen 13): wss://foundry.local/socket.io?session=secret-cookie");
  f.console.error("[FoundryClient] Connecting to WebSocket (Foundry gen unknown): wss://foundry.local/socket.io?session=secret-cookie");
  f.console.error("[FoundryClient] Authentication successful: private-message");
  f.console.error('[FoundryClient] Authentication failed for foundry.local: 401 - {"reason":"private-response"}');
  f.console.error("[FoundryClient] WebSocket error: connection refused");
  const text = JSON.stringify(f.logs);
  assert.doesNotMatch(text, /secret-cookie|private-message|private-response/);
  assert.match(text, /connection refused/);
});
