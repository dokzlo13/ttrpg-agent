---
name: ttrpg-harness-engineering
description: |
  Maintain the .agents toolchain and generated pi/Claude/Codex adapters. Use
  for skill, prompt, tool, MCP, or adapter changes, discovery failures, and
  cache-isolation problems. Excludes live vault, import, and cache data.
---

# Harness engineering

Use `.agents/` for the shared toolchain. Treat the available tools, project
manifest and generated output as evidence of how this checkout works.

## Boundaries

Work on `.agents/`, hand-authored pi configuration and extensions, root
documentation, `.env.example`, `.gitignore` and test configuration. Regenerate
adapters through `.agents/harness sync`. Leave `.claude/settings.local.json`
to its owner. Keep global installations and user-level harness configuration
unchanged.

Never print `.env`, the environment dump, Foundry credentials or API keys.
Preserve existing uncommitted changes. Never commit user data. Commit or push
repository changes only on explicit instruction.

Leave `vault/`, `imports/`, `.agents/state/` and cache contents to the owning
tools. Never weaken the cleanup protections for model stores, recordings or
the two hand-maintained transcript YAML files. Do not run a real ingest,
embedding pass or cleanup as a diagnostic. When live evidence is needed,
switch to the relevant workflow before accessing that data.

| Need | Workflow |
|---|---|
| Vault, imports or qmd data | Start with `ttrpg-vault-navigation` |
| Search index or collection behaviour | `ttrpg-system-qmd-maintenance` |
| Books or recordings | `ttrpg-import-book-pdf` or `ttrpg-session-ingest` |
| Live Foundry connection | `ttrpg-foundry-mcp` |
| Destructive data cleanup | `ttrpg-system-data-cleanup` |

## Diagnose first

Run project commands from the repository root. Start with `git status --short`.
For discovery or environment problems run `.agents/harness doctor`. It checks
prerequisites, environment presence, vendor pins and Codex MCP discovery.
A first invocation can install the harness's own local dependency. Loading
the environment contract can create the directory skeleton.

Use `.agents/harness verify` for toolchain changes. It checks generated output
against canonical sources, shell compatibility and cleanup invariants.
Inspect the individual checks and skips. A passing doctor or verify does
not establish that every package, model, integration or CLI works.

| Symptom | Where to look |
|---|---|
| A skill is missing | Check the directory and frontmatter name, then the generated Claude symlink if relevant. Check conditional skills separately. |
| A tool only works in pi | Check whether it is a pi registration. Document the portable launcher or an explicit fallback. |
| A command cannot find qmd | Check `.agents/cli/qmd/install.sh` and the executable resolved by `.agents/env.sh`. |
| A model cache appears outside the project | Check for a bypassed launcher, inherited cache overrides or an explicit host-cache opt-in. |
| A generated file differs | Inspect both the working diff and the relevant generator before syncing. |
| Foundry registration or connection fails | Follow the Foundry skill. Distinguish registration, process startup and an already-running client's connection. |

## Contracts

### Configuration and generation

- `.agents/manifest.toml` declares tools, prerequisites, vendors, model tiers,
  prompts, chains, harnesses and project MCP registration.
- `.agents/harness-lib/sync.mjs` defines the generated outputs. Check its plan
  instead of assuming every file under a harness directory is generated.
  Hand-authored exceptions include `.pi/settings.json`, `.pi/mcp.json`
  and `.pi/extensions/`. Preserve pi's provider unless a change is requested.
- `.agents/harness sync` writes all adapters and can retire obsolete generated
  files. Review changes first and inspect the resulting diff before delivery.
- Use tier names in canonical prompt and agent declarations. Keep pi-specific
  model identifiers out of Claude commands. The chain spec owns creative
  personas and candidate schemas.

### Environment and launchers

Each `.agents/bin/<tool>` resolves the project root, exports `TTRPG_ROOT` and
sources `.agents/env.sh`. This is the required path even for MCP processes,
headless sessions and direct shell use. Avoid bare qmd, Marker and Python
invocations. Never depend on a shell function crossing a process boundary.

Keep these invariants when changing the environment.

- Keep `set -e` out of `.agents/env.sh` and `.agents/bin/*`. A probe such as a
  missing collection can legitimately return nonzero. Use `set -uo pipefail`
  in Bash launchers and explicitly handle errors that matter.
- Parse the project's simple dotenv format as data. Keep project-local cache
  assignments after dotenv parsing. Honour `TTRPG_ALLOW_HOST_CACHES=1` only
  for the intended cache variables. The recording dataset paths and the
  Foundry credential location remain project-owned.
- Keep shared shell logic valid in both Bash and zsh. Avoid Bash-only
  lowercase expansion and `type -aP`. In zsh, local variables named `path`,
  `fpath`, `cdpath`, `manpath` or `status` have special effects. In particular,
  `local path` can replace `PATH` for an entire call tree.
- Fish sources `.agents/env.fish`. This shim reads the private variable dump
  from Bash and delegates qmd commands to the launchers. Add new exported
  path variables to the dump list in `.agents/env.sh`. Never log that stream
  or let `TTRPG_ENV_DUMP` leak into a tool's stdout.

### Harness discovery

| Capability | pi | Claude Code | Codex |
|---|---|---|---|
| Project skills | Native `.agents/skills/` | Generated `.claude/skills/` symlinks | Native `.agents/skills/` |
| Project instructions | `AGENTS.md` | `CLAUDE.md` imports `AGENTS.md` | `AGENTS.md` |
| Prompt bodies | `.pi/prompts/` | `.claude/commands/` | Read `.agents/prompts/<name>.md` directly |
| Project MCP | `.mcp.json` and `.pi/mcp.json` | `.mcp.json` and enabled servers in settings | Generated `.codex/config.toml` in a trusted project |
| Convenience environment | `shellCommandPrefix` | `SessionStart` via `CLAUDE_ENV_FILE` | Parent environment via `.agents/bin/codex` |
| Creative brainstorm | pi-subagents script in `.pi/workflows/` | `.claude/workflows/` | Native collaboration if exposed, otherwise inline |

Recheck discovery and startup when harness versions change. The project
does not install a user-level Codex MCP registration. MCP processes use the
same launcher regardless of which shell hooks ran in the agent's tool shell.

## Make the change

- **Skill.** Add `.agents/skills/<name>/SKILL.md` with the matching frontmatter
  name. Update the routing in `AGENTS.md` where relevant.
- **Prompt.** Add a body without frontmatter under `.agents/prompts/` and a
  `[[prompt]]` block in the manifest. Choose the appropriate tier, effort
  and skill preload. Both pi and Claude receive the body inline. The generator
  converts pi's `$@` to Claude's `$ARGUMENTS` and adds a skill preamble where
  needed. Reference supporting files using repo-root-relative paths.
- **Tool.** Add a self-contained `.agents/cli/<name>/` package, its lockfile
  for external dependencies, a launcher and a `[[tool]]` entry. For a tool
  shared with pi, use `spec.mjs` from both the CLI argument parser and the pi
  extension. Keep one environment per tool.
- **Dependency.** Use Node.js 24+ with npm or uv for the corresponding
  tool. Load `.agents/env.sh` first so caches stay local. Update and review
  the package manifest and lock together. Use `npm ci` or
  `uv sync --locked --project <dir>` to verify reproducibility. Use the
  dedicated qmd installer for its native runtime. Keep the two Craig
  dependencies on the same upstream revision and run the SDK contract test.
- **Vendor.** Use an explicit `[[vendor]]` pin. Check
  `.agents/harness vendor status`. Use `.agents/harness vendor update <name> <ref>`
  for an authorized pin change and `.agents/harness vendor sync <name>` to
  materialize the pin. Preserve local changes in the checkout. Keep the manifest as the single pin source. Use upstream functionality
  and remove redundant adapter behavior when updating. Verify any remaining
  compatibility code against a demonstrated gap.

Leave explicitly deferred runtimes and model downloads out of bootstrap.
Document whether each requires an install command or loads on first use.

## Verify and report

Run `.agents/harness sync` after canonical changes and
`.agents/harness verify` afterwards. Review `git diff --check`,
`git status --short` and the staged or unstaged diff. Include only relevant
runtime tests. For example, from a checkout with the tool environments
installed, select the appropriate commands below.

```bash
node --test .agents/harness-lib/*.test.mjs .agents/tests/*.test.mjs
node --test .agents/cli/foundry-mcp/*.test.cjs
node --test .agents/cli/vault-frontmatter/*.test.js .agents/cli/image-gen/*.test.js
.agents/cli/book-ingest/.venv/bin/pytest .agents/cli/book-ingest/tests
.agents/cli/session-ingest/.venv/bin/pytest .agents/cli/session-ingest/tests
.agents/cli/vault-sync/.venv/bin/pytest .agents/cli/vault-sync/tests
```

For 5etools validation follow `ttrpg-rules-5etools-query` and run
`node --test .agents/cli/query-5etools/*.test.mjs` with the pinned mirror.
Use `ttrpg-foundry-mcp` for authorized live checks. A smoke test can build
the vendor, update local credentials and sign in to a world. Disconnect
the test client afterwards.

During large updates, track disk use and clean up your own finished scratch
work. Report the versions checked, remaining holds or skipped tests, and
any live behaviour that still needs verification.
