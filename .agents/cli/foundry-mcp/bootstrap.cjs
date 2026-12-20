"use strict";

const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");

const endpoint = new URL(process.env.FOUNDRY_MCP_RESOLVED_ENDPOINT || "");
const credentialsPath = process.env.FOUNDRY_CREDENTIALS;
const username = process.env.FOUNDRY_MCP_USER;
const configuredUserId = process.env.FOUNDRY_MCP_USER_ID;
const password = process.env.FOUNDRY_MCP_PASSWORD;
const allowSelfSigned = process.env.FOUNDRY_MCP_ALLOW_SELF_SIGNED === "true";

if (endpoint.protocol !== "https:") throw new Error("Resolved Foundry MCP endpoint must use https:");
if (!credentialsPath) throw new Error("FOUNDRY_CREDENTIALS is required");
if (!password) throw new Error("FOUNDRY_MCP_PASSWORD is required");
if (!configuredUserId && !username) {
  throw new Error("Set FOUNDRY_MCP_USER (preferred) or FOUNDRY_MCP_USER_ID");
}

async function getWorldStatus() {
  const response = await new Promise((resolve, reject) => {
    const request = https.get(new URL("/api/status", endpoint), {
      rejectUnauthorized: !allowSelfSigned,
      timeout: 10000,
    }, resolve);
    request.on("timeout", () => request.destroy(new Error("Foundry status request timed out")));
    request.on("error", reject);
  });
  if (response.statusCode !== 200) {
    response.resume();
    throw new Error(`Foundry /api/status returned HTTP ${response.statusCode}`);
  }
  response.setEncoding("utf8");
  let body = "";
  for await (const chunk of response) body += chunk;
  const status = JSON.parse(body);
  if (!status.world) throw new Error("Foundry has no active world");
  return status;
}

async function main() {
  const status = await getWorldStatus();
  const configuredWorld = process.env.FOUNDRY_MCP_WORLD;
  if (configuredWorld && configuredWorld !== status.world) {
    throw new Error(`Active Foundry world is "${status.world}", expected "${configuredWorld}"`);
  }

  // Pass one identity. The upstream client resolves its counterpart on login.
  const credentials = [{
    _id: process.env.FOUNDRY_MCP_CONNECTION_ID || status.world,
    hostname: endpoint.host,
    ...(configuredUserId ? {userid: configuredUserId} : {username}),
    allow_insecure_tls: allowSelfSigned,
    password,
  }];

  const serialized = `${JSON.stringify(credentials, null, 2)}\n`;
  try {
    const current = fs.readFileSync(credentialsPath, "utf8");
    const mode = fs.statSync(credentialsPath).mode & 0o777;
    if (current === serialized && mode === 0o600) {
      console.error(`[foundry-vtt-mcp] Credentials already current for world "${status.world}" at ${endpoint.host}`);
      return;
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  fs.mkdirSync(path.dirname(credentialsPath), {recursive: true});
  const temporaryPath = `${credentialsPath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, serialized, {mode: 0o600});
  fs.renameSync(temporaryPath, credentialsPath);
  fs.chmodSync(credentialsPath, 0o600);
  console.error(`[foundry-vtt-mcp] Prepared credentials for world "${status.world}" at ${endpoint.host}`);
}

main().catch(error => {
  console.error(`[foundry-vtt-mcp] Bootstrap failed: ${error.message}`);
  process.exit(1);
});
