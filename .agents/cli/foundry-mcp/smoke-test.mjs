#!/usr/bin/env node

import {createRequire} from "node:module";
import {setTimeout as delay} from "node:timers/promises";
import path from "node:path";

// Use the SDK shipped with the pinned server through its public exports.
const root = path.resolve(import.meta.dirname, "../../..");
const require = createRequire(path.join(root, ".cache/vendor/foundry-vtt-mcp/package.json"));
const {Client} = require("@modelcontextprotocol/sdk/client/index.js");
const {StdioClientTransport} = require("@modelcontextprotocol/sdk/client/stdio.js");

const transport = new StdioClientTransport({
  command: path.join(root, ".agents/bin/foundry-mcp"),
  stderr: "inherit",
});
const client = new Client({name: "ttrpg-agent-foundry-smoke-test", version: "1.0.0"});
const checked = [];

async function call(name, args = {}) {
  const reply = await client.callTool({name, arguments: args});
  if (reply.isError) throw new Error(`${name} returned an MCP error`);
  let result;
  try {
    result = JSON.parse(reply.content[0].text);
  } catch {
    throw new Error(`${name} returned an unexpected response`);
  }
  if (result?.retryAfter) {
    throw new Error(`Foundry throttled ${name}. Wait for the cooldown and rerun the test.`);
  }
  if (!result || result.error) throw new Error(`${name} did not return data`);
  checked.push(name);
  return result;
}

let pid;
let toolCount;
try {
  await client.connect(transport);
  pid = transport.pid;
  const {tools} = await client.listTools();
  toolCount = tools.length;
  for (const name of ["get_world", "get_documents", "get_document", "get_compendiums"]) {
    if (!tools.some(t => t.name === name)) throw new Error(`Missing ${name}. Sync the Foundry vendor.`);
  }

  const page = await call("get_documents", {collection: "actors", limit: 1});
  if (!Array.isArray(page.documents) || page.returned !== page.documents.length || page.returned > 1) {
    throw new Error("Unexpected actor page");
  }
  if (page.returned) {
    const id = page.documents[0]._id;
    const actor = await call("get_document", {collection: "actors", id, requested_fields: ["type"]});
    if (!id || actor._id !== id) throw new Error("Actor ID mismatch");
  }
  // Both pack discovery and get_world share one snapshot per connection.
  // Reconnect before either call so this check requests the snapshot once.
  if (process.argv.includes("--reconnect")) {
    const switched = await call("choose_foundry_instance", {item_order: 0});
    if (!switched.success) throw new Error("Reconnect failed");
  }
  const packs = await call("get_compendiums");
  if (!Array.isArray(packs)) throw new Error("Expected a list of compendiums");
  const state = await call("get_world");
  if (!state.world?.id || !state.release?.generation) throw new Error("Missing world metadata");
} finally {
  // A stray assistant can receive socketlib requests without handling them.
  // Let the SDK close its own child. Fail the check if the child survives.
  pid ??= transport.pid;
  await client.close();
  if (pid) {
    for (let i = 0; i < 20; i++) {
      try { process.kill(pid, 0); } catch (error) {
        if (error.code === "ESRCH") break;
        throw error;
      }
      if (i === 19) throw new Error(`Foundry MCP process ${pid} survived client.close()`);
      await delay(50);
    }
  }
}

console.log(JSON.stringify({ok: true, toolCount, checked}, null, 2));
