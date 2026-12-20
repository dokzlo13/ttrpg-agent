# Foundry VTT MCP launcher

Project-local launcher for the unmodified
[`TheStranjer/foundry-vtt-mcp`](https://github.com/TheStranjer/foundry-vtt-mcp)
server. It connects Linux or WSL to a running Foundry world over HTTPS/WSS.
Use `.agents/bin/foundry-mcp` as the stdio command in every harness. It
applies project paths and settings even if the shell hooks never ran.

The vendor checkout lives at `.cache/vendor/foundry-vtt-mcp` and the private
credential at `.agents/state/foundry-credentials.json`. Preserve the credential
during cache maintenance. Never print it, include it in reports or commit it.

## Requirements

- Node.js and npm (the project currently runs Node.js 24)
- Git
- `ip` from `iproute2` when using WSL gateway discovery
- Network access to GitHub during the first installation
- Foundry VTT running with an active world
- A dedicated Foundry user created in that world

No Foundry-side module is required. The installer removes build-only
dependencies after compilation.

The manifest pins the upstream code. Vendor sync uses `npm ci` and the
upstream `prepare` script to compile it. It then uses npm's compatible update
resolution for production packages, omitting development dependencies and
leaving the vendor's tracked files untouched. This allows upstream-supported
fixes to the SDK and WebSocket library. Runtime patches may change on the
next sync. Check the installed tree with `npm ls` and
`npm audit --omit=dev --no-package-lock` under the environment contract.

Keep raw WebSocket logging off for normal use. `WEBSOCKETS_DIRECTORY` opts
into upstream frame logging and can record private world data.

## Configuration

Put secrets and local connection settings in the gitignored project `.env`:

```dotenv
FOUNDRY_MCP_USER=MCP
FOUNDRY_MCP_PASSWORD='replace-me'
FOUNDRY_MCP_HOST=auto
FOUNDRY_MCP_PORT=30000
FOUNDRY_MCP_ALLOW_SELF_SIGNED=true
```

`FOUNDRY_MCP_HOST` is deliberately only a host selector:

| Value | Behavior |
|---|---|
| `auto` | Under WSL, discover the Windows host from the current default route |
| `localhost` | Connect directly to localhost |
| `foundry.example.test` | Connect directly to a named host |
| `172.21.64.1` | Connect directly to an IP address |

Configure the numeric port separately with `FOUNDRY_MCP_PORT`. HTTPS/WSS is
fixed because that is what the upstream adapter supports; there is no separate
protocol or full-endpoint setting.

Optional identity settings:

```dotenv
FOUNDRY_MCP_WORLD=my-world
FOUNDRY_MCP_USER_ID=FoundryDocumentId
```

Set `FOUNDRY_MCP_WORLD` to restrict the launcher to a single world. A configured
user ID takes priority over a username. The upstream client looks up the
other field through Foundry's join data. Name lookup tries an exact match
first, then a unique case-insensitive match. Use an ID for ambiguous names.

The Foundry user must already exist. The launcher does not create users or
change their roles/passwords. Use a dedicated **Assistant GM (role 3)** account.
A role-4 MCP account can win Foundry's active-GM election and receive socketlib
automation requests that its headless client cannot answer. Keep the real GM at
role 4, and disconnect MCP when the maintenance task finishes. Assistant GM can
read and edit game documents. Check the world's `SETTINGS_MODIFY` permission
before updating a module setting. Foundry reserves some core settings and
user administration for a full Gamemaster.

## Lifecycle

`.mcp.json` / `.pi/mcp.json` launch `.agents/bin/foundry-mcp`, which applies the environment contract and then execs `run.sh`. On each start it:

1. loads `.env`;
2. resolves the endpoint, including current WSL gateway discovery;
3. installs the pinned upstream revision under `.cache/vendor/foundry-vtt-mcp` if absent;
4. reads `/api/status` and verifies that a world is active;
5. enforces any configured world guard and writes the native credential
   fields, including `allow_insecure_tls`, to a mode-0600 file when needed;
6. starts the pinned upstream server with the compatibility preload.

Upstream handles identity resolution, TLS policy, the v14 join payload,
the Origin header and socket selection. The preload normalizes a nonstandard
HTTPS port and follows a session cookie replaced by a successful login.
Foundry 14.371 rotates that cookie. Without this step the pinned client
successfully authenticates but receives a null socket session. Only a
matching cookie for the configured endpoint's login, socket or upload is
updated. The mapping stays in memory. The preload also suppresses log
messages containing session identifiers or server-supplied login responses.

## Reading documents

Use the advertised tools. The pinned release has two document readers.

- `get_documents` takes a `collection` such as `actors`, `items`, `journal` or
  `settings`. It returns summary records by default. Follow `next_offset`
  until null. An `oversized` entry needs a narrower field selection.
- `get_document` takes a collection and an ID or name. Prefer a stable ID.
  Without `requested_fields` it returns the full record. Use only the fields
  needed for the task, especially for large documents.
- For compendiums, find the pack ID using `get_compendiums` and pass `pack`
  to the reader. A repeated display name can refer to a different document.

For example, find an actor and read the selected actor's hit points.

```jsonl
{"collection":"actors","limit":10,"requested_fields":["type","folder"]}
{"collection":"actors","id":"<actor-id>","requested_fields":["system.attributes.hp"]}
```

Check errors and the actual response shape. A server cooldown response
containing `retryAfter` is not world data. The upstream client caches world
metadata and compendium discovery per connection. If a cooldown was cached,
wait the indicated interval, reconnect and verify the world. Read back
the affected fields after any authorized write.

### Reconnect after Foundry restarts

If the MCP tools still respond but `get_world` reports "Not connected to
FoundryVTT server", call `show_credentials`, then `choose_foundry_instance`
with the configured entry's `_id` or `item_order`. Selecting the same instance
reconnects and authenticates again. Verify with `get_world`; the credentials
list's `currently_active` marker alone does not establish socket health.

This path works through the server's own tools, including under Claude Code
and Codex when those tools are exposed. It reuses cached connection details;
it does not rerun bootstrap or reload `.env`. Restart the MCP process for
changed credentials, endpoint, world/user identity, or launcher code. If the
process is unavailable and the harness exposes no lifecycle control, restart
the agent session.

## Install and test

For a fresh workspace, launching the server installs the vendor if absent.
After pulling a changed pin, run the sync step explicitly before restarting
your MCP session. Review a new upstream commit before changing the pin.

```bash
# Only when intentionally changing the pin
.agents/harness vendor update foundry-vtt-mcp "$reviewed_commit"

# Install the declared revision
.agents/harness vendor sync foundry-vtt-mcp
.agents/harness vendor status
node --test .agents/cli/foundry-mcp/*.test.cjs
```

Outside play, with a world running and authorization to connect, use
`.agents/cli/foundry-mcp/smoke-test.sh`. Add `--reconnect` to exercise
`choose_foundry_instance` against the same connection. The test discovers
tools, checks an actor page, reads one actor if available, lists packs,
validates world metadata and checks that its child exited. It prints a
summary without document content. It authenticates a real user but does
not edit world documents.

## Password rotation

Change the password in Foundry User Management and update
`FOUNDRY_MCP_PASSWORD` in the local `.env`. Restart the MCP server so the
launcher can refresh its credential. Selecting the same instance alone
does not reload changed credentials.
