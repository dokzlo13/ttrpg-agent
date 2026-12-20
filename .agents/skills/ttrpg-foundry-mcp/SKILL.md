---
name: ttrpg-foundry-mcp
description: Configure, bootstrap, smoke-test, reconnect, or troubleshoot the live Foundry VTT MCP integration. Use when the user asks to connect the agent to a running Foundry world, set or rotate Foundry MCP credentials, diagnose WSL/host/TLS connectivity, verify live MCP tools, or update TheStranjer/foundry-vtt-mcp. Do not load for ordinary use of already-connected Foundry MCP tools.
compatibility: Requires Node.js/npm, Git, Foundry VTT with an active world, and iproute2 for automatic WSL host discovery.
---

# Live Foundry VTT MCP

This project runs the unmodified `TheStranjer/foundry-vtt-mcp` server through
the hermetic entrypoint `.agents/bin/foundry-mcp` (which applies the environment
contract, then execs `.agents/cli/foundry-mcp/run.sh`). Read
[`../../cli/foundry-mcp/README.md`](../../cli/foundry-mcp/README.md) before
changing setup or launcher behavior.

**Always launch via `.agents/bin/foundry-mcp`.** MCP servers are spawned by the
harness itself, not by its Bash tool, so they never see pi's
`shellCommandPrefix` or Claude's `$CLAUDE_ENV_FILE`. On every harness, MCP is a
Tier-1-only path — the hermetic entrypoint is the sole thing that gives the
server the right vendor and credential paths.

### How each harness is configured

| Harness | MCP config | Notes |
|---|---|---|
| pi | `.pi/mcp.json` with pi-mcp-adapter | lazy connection, per-server trust, timeout in seconds |
| Claude Code | root `.mcp.json` + `enabledMcpjsonServers` in `.claude/settings.json` | entries **must** carry `"type": "stdio"` or Claude silently drops them |
| Codex | generated `.codex/config.toml` | available only when Codex runs in this trusted project |

**If a Codex session reports no Foundry tools at all, check project discovery
first:**

```bash
cd /path/to/ttrpg-agent
.agents/bin/codex mcp get foundry-vtt                        # reads .codex/config.toml
.agents/harness doctor                           # checks project discovery and global isolation
```

Codex attaches MCP servers at session start, so restart Codex after changing
MCP registration. If tools are already present and only Foundry restarted,
use the instance reconnect procedure below first.

## Boundaries

- Do not install a Foundry module; this adapter logs in as a normal Foundry user.
- Do not ask the user to paste a durable password into chat. Have them update
  the gitignored `.env` locally. A temporary test password explicitly supplied
  by the user may be used for the requested test.
- Do not commit `.env`, `.agents/state/foundry-credentials.json`, the upstream
  clone at `.cache/vendor/foundry-vtt-mcp`, or world data. The credential lives
  under `.agents/state/` (gitignored, and never a cleanup target) precisely so
  no cache-purge scope can destroy it.
- Keep upstream source unmodified. Put compatibility behavior in this project's
  launcher/preload. The sole upstream pin is the `foundry-vtt-mcp` vendor in `.agents/manifest.toml`. Use the upstream login and identity resolution. Remove compatibility logic once upstream handles the remaining port and session-cookie cases.
- Prefer read-only MCP calls for smoke tests. Ask before destructive or broad
  write operations in the live world.
- **Never leave an MCP session connected to a world that is being played.** It
  logs in as a real user and is `isGM`; see below.

## The GM-election hazard

A connected MCP session is a headless client that registers **no module code**.
That matters because of how Foundry and socketlib pick the GM that answers
relayed work:

```js
// Foundry core
get isGM() { return this.hasRole(USER_ROLES.ASSISTANT); }         // role >= 3
get activeGM() { return this.getDesignatedUser(u => u.active && u.isGM); }
//   "the active Gamemaster (non-assistant if possible)"
//   "Returns a User with the highest role among the qualifying Users"

// socketlib, _handleRequest
case RECIPIENT_TYPES.ONE_GM:
  if (!game.users.activeGM?.isSelf) return;      // exactly ONE client responds
```

So every `executeAsGM` call — which is how midi-qol, chris-premades and similar
automation service player-initiated workflows — is answered by `activeGM` and
nobody else. If the MCP user wins that election, the call is delivered to a
client with no handlers registered: the player's promise never resolves and
never rejects. The symptom is **player item/spell use that hangs silently, with
no console error**, while the same action works for the GM.

Two mitigations, both required:

1. **Assistant (role 3), not Gamemaster (role 4).** `activeGM` returns the
   highest role, so a real role-4 Gamemaster always outranks MCP. At role 4 the
   two tie and the winner is order-dependent.
2. **End the maintenance session before play.** The smoke test closes its
   transport and checks the child exited. Disconnect manual sessions through
   the harness. If needed, use `pgrep -af '[f]oundry-vtt-mcp/build/server[.]js'`
   to inspect remaining processes. Only stop a process you can identify
   as your own maintenance client. Preserve other sessions.

## Live reads

Check the running server's tool list. The pinned server exposes
`get_documents` for paginated summaries and `get_document` for one record.
Supply `collection` (for example `actors` or `journal`), use
`requested_fields` for targeted data, and follow `next_offset` until null.
Check `oversized` before advancing a page. For compendiums obtain the pack ID
with `get_compendiums` and pass `pack`. Prefer IDs over names. Check
`isError` and validate the response before relying on data or reporting
success. Reread the affected fields after a write. If Foundry returns
`retryAfter` on a world snapshot, wait for the cooldown and reconnect before
using cached metadata.

## Initial setup

1. Confirm Foundry is running with the target world active.
2. Have the user create a dedicated Foundry account and give it **Assistant GM
   (role 3), not Gamemaster (role 4)** — see [The GM-election
   hazard](#the-gm-election-hazard) for why. Assistant still satisfies
   `User#isGM` (which is `hasRole(ASSISTANT)`, not `role === GAMEMASTER`), so
   MCP keeps GM-level read/write on actors, items, scenes and journals. It
   cannot change user roles or GM-only settings. Check the world's
   `SETTINGS_MODIFY` permission for other world settings, including module
   settings. Keep the MCP account at Assistant for routine maintenance.
3. Configure the gitignored project `.env`:

   ```dotenv
   FOUNDRY_MCP_USER=MCP
   FOUNDRY_MCP_PASSWORD='replace-locally'
   FOUNDRY_MCP_HOST=auto
   FOUNDRY_MCP_PORT=30000
   FOUNDRY_MCP_ALLOW_SELF_SIGNED=true
   ```

   Host forms:
   - `auto`: under WSL, detect the Windows host from the default route.
   - `localhost`: direct local/forwarded connection.
   - a hostname or IP: direct connection.

   Keep the numeric port in `FOUNDRY_MCP_PORT`. HTTPS/WSS is fixed by the
   upstream adapter.

4. Verify the MCP registration for your harness points `foundry-vtt` at
   `.agents/bin/foundry-mcp` (see the table above), not at `run.sh` directly.
5. Run the end-to-end smoke test:

   ```bash
   .agents/cli/foundry-mcp/smoke-test.sh
   ```

6. Under pi, `/reload` after changing `.mcp.json` or `.pi/mcp.json`; under
   Claude Code or Codex, restart the session after MCP registration changes.
   Changes to `.env` or the launcher require restarting the MCP server process
   so bootstrap runs again; selecting a cached instance does not reload them.

The runtime bootstrap checks the active world and stores the configured user ID
or username in the upstream credential cache with mode `0600`. It then starts
MCP. The upstream client resolves the other identifier at login. Bootstrap
leaves an unchanged cache alone, so an already-configured Codex session can
start in a read-only sandbox. It never creates Foundry users.

## Diagnostics

Work from the network inward:

```bash
# Resolved WSL Windows-host gateway
ip route show default

# Foundry reachability; -k is appropriate only for the configured self-signed cert
curl -ksS https://$(ip route show default | awk 'NR==1 {print $3}'):30000/api/status

# Syntax and independent end-to-end validation
bash -n .agents/cli/foundry-mcp/run.sh
bash -n .agents/cli/foundry-mcp/install.sh
node --check .agents/cli/foundry-mcp/bootstrap.cjs
node --check .agents/cli/foundry-mcp/preload.cjs
.agents/bin/foundry-mcp --print-endpoint
.agents/cli/foundry-mcp/smoke-test.sh
```

Distinguish a disconnected Foundry socket from a missing or failed MCP server.
When the Foundry tools still respond after a world/server restart:

1. Call `show_credentials` to identify the configured instance; it omits passwords.
2. Call `choose_foundry_instance` with that entry's `_id` or `item_order`, even
   if it is marked `currently_active`. That marker does not prove the socket
   is connected. Selecting the same entry reconnects and authenticates again.
3. Confirm with `get_world`; check the world ID and core/system versions.

This uses the existing server's tools on any harness that exposes them. It
does not rerun bootstrap or reload credentials, endpoint settings, or launcher
code. Restart the MCP server process after those inputs change, or when the
new world needs a different user ID. If the reconnect fails, use the diagnostics
below rather than repeatedly authenticating.

When tools are missing or the MCP server itself is unresponsive, use the
harness's available lifecycle controls:

- **pi** — a live gateway you can drive mid-session:
  1. `mcp({})` for server status.
  2. `mcp({server: "foundry-vtt"})` for discovered tools.
  3. `mcp({connect: "foundry-vtt"})` if disconnected.
- **Claude Code / Codex** — if no server lifecycle control is exposed, restart
  the session to relaunch the MCP process. Confirm the configuration first with
  `.agents/bin/foundry-mcp --print-endpoint`. A disconnected Foundry socket
  alone does not require this when the instance-selection tools above work.

On every harness, finish by calling the read-only `get_world` tool (its exposed
name may carry a server prefix).

Common failures:

- **No active world:** launch the world, not only Foundry's setup screen.
- **Identity lookup failed.** Check the configured username for a unique match.
  Upstream tries the exact name first, then a case-insensitive match. Use
  `FOUNDRY_MCP_USER_ID` for disambiguation. It takes precedence if both are set.
- **Authentication failed:** synchronize the Foundry password and `.env`.
- **Certificate failure:** use `FOUNDRY_MCP_ALLOW_SELF_SIGNED=true` only for a
  known self-signed endpoint.
- **Wrong WSL address:** use `FOUNDRY_MCP_HOST=auto`; avoid pinning a transient
  WSL gateway address.
- **Direct/non-WSL environment:** set `FOUNDRY_MCP_HOST` to a hostname or IP and
  set `FOUNDRY_MCP_PORT` separately.

## Updating upstream

Review the upstream changes and choose a specific commit. Use the manifest
as the only pin. The installer delegates to vendor sync. After an authorized
pin change, rebuild even if an old server is already installed.

```bash
.agents/harness vendor update foundry-vtt-mcp "$reviewed_commit"
.agents/harness vendor sync foundry-vtt-mcp
.agents/harness vendor status
node --test .agents/cli/foundry-mcp/*.test.cjs
```

Use the [launcher guide](../../cli/foundry-mcp/README.md) to check production
dependencies and run the live smoke test with `--reconnect` outside play.
Confirm the installed tool names and update examples when they change.
