"use strict";

const https = require("node:https");

// Upstream summarizes socket frames but logs session IDs, socket URLs and
// server-supplied login messages, including the full response on failure.
const originalConsoleError = console.error.bind(console);
console.error = (...args) => {
  const message = args[0];
  if (typeof message === "string" && (
    message.startsWith("[FoundryClient] Got session ID:") ||
    message.startsWith("[FoundryClient] Game session bound (") ||
    message.startsWith("[FoundryClient] Connecting to WebSocket (") ||
    message.startsWith("[FoundryClient] Authentication successful:") ||
    message.startsWith("[FoundryClient] Authentication failed for ")
  )) return;
  return originalConsoleError(...args);
};

const endpoint = new URL(process.env.FOUNDRY_MCP_RESOLVED_ENDPOINT);
if (endpoint.protocol !== "https:") throw new Error("Expected an HTTPS Foundry endpoint");
const port = Number(endpoint.port || 443);
const originalRequest = https.request;

// Foundry 14.371 rotates the session cookie on successful login. The pinned
// client retains the original GET /join value for reconnects, uploads and ws.
// Keep only this process's active pair, and never inject a missing cookie.
let activeSession;
function followJoinCookie(request, isJoinPost) {
  const original = request.getHeader("Cookie");
  if (typeof original !== "string" || !/^session=[^;\s]+$/.test(original)) return;
  if (activeSession?.original === original) request.setHeader("Cookie", activeSession.current);
  if (!isJoinPost) return;

  request.once("response", response => {
    if (response.statusCode !== 200) return;
    for (const header of response.headers["set-cookie"] ?? []) {
      const cookie = header.split(";", 1)[0];
      if (cookie.startsWith("session=")) {
        activeSession = cookie === "session=" ? undefined : {original, current: cookie};
      }
    }
  });
}

https.request = function patchedRequest(input, ...args) {
  // The upstream credential has a single hostname for both HTTPS and WSS.
  // WSS parses host:port already. HTTPS sends it as the hostname on port 443.
  if (port !== 443 && input?.hostname === endpoint.host && Number(input.port) === 443) {
    input = {...input, hostname: endpoint.hostname, port};
  }
  const request = originalRequest.call(this, input, ...args);
  // ws passes the parsed domain as host, whereas the HTTP client uses hostname.
  if ((input?.hostname ?? input?.host) === endpoint.hostname && Number(input.port || 443) === port) {
    const join = input.method === "POST" && input.path === "/join";
    const upload = input.method === "POST" && input.path === "/upload";
    if (join || upload || input.path?.startsWith("/socket.io/?")) followJoinCookie(request, join);
  }
  return request;
};
