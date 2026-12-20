# `.agents/` — the canonical toolchain

Everything a session needs, expressed once, harness-neutrally. `.pi/`,
`.claude/`, and `.codex/config.toml` are **adapters generated from here**. Codex
reads `.agents/skills/` natively and gets the environment contract through a
launcher.

If you are changing anything in this directory, read the
`ttrpg-harness-engineering` skill first — it holds the invariants and the
diagnosis order. This file is the map.

## Why it is polyglot

Three languages, each doing the one job it is actually good at. This is not
accretion; it is the smallest set that works:

| Language | Where | Why not something else |
|---|---|---|
| **bash** | `env.sh`, `bin/*`, `scripts/*` | The environment contract must be *sourced into* a harness's shell, and a shell function (`qmd()`) is the only thing that can wrap a command transparently. Nothing else can do this. |
| **Node** | `harness`, `harness-lib/*`, three CLI tools | The generator must emit JS workflow files containing prose full of `{braces}` — a quoting minefield in bash. The agent-facing JS tools were already Node (pi extensions are TypeScript). |
| **Python** | `cli/book-ingest`, `cli/vault-sync`, `cli/craig-stt`, `cli/session-ingest` | Marker/surya/torch are Python. `vault-sync` is Python because it sits next to them in the same problem domain. `craig-stt` pins a Python upstream (faster-whisper); `session-ingest` reads its datasets through that upstream's SDK. |

The language is an implementation detail of each tool. Callers only ever touch
`bin/<tool>`, which is uniformly bash regardless of what it execs.

## Layout

```
.agents/
├── env.sh                  THE environment contract (bash). Read this first.
├── manifest.toml           capability declarations — input to `harness sync`
├── harness                 lifecycle CLI (node)
├── harness-lib/            its implementation
│   ├── toml.mjs              thin wrapper over smol-toml
│   ├── exec.mjs              argv-based process helpers (never shell strings)
│   ├── sync.mjs              all adapter generators
│   ├── bootstrap.mjs         Tier G probe / Tier T install / Tier L report
│   ├── vendor.mjs            pinned upstream checkouts
│   └── verify.mjs            structural asserts + regenerate-and-diff
├── package.json            the harness IS an npm package (dep: smol-toml)
├── bin/                    hermetic Tier 1 entrypoints + harness launchers
├── cli/                    the tools, one isolated environment each
│   ├── _lib/spec-args.mjs    shared argv parser built from a tool's spec
│   ├── book-ingest/          python  (marker + torch + CUDA live in ITS venv)
│   ├── vault-sync/           python
│   ├── craig-stt/            python  (deps only, no source — pins the upstream GPU transcriber)
│   ├── session-ingest/       python  (post-processing; portable, no CUDA)
│   ├── query-5etools/        node
│   ├── qmd/                  node    (locked upstream runtime; explicit install.sh)
│   ├── vault-frontmatter/    node    (owns its own `yaml` dep + lockfile)
│   ├── image-gen/            node
│   └── foundry-mcp/          bash + node launcher for a vendored MCP server
├── skills/                 project skills discovered natively by pi and Codex
├── conditional-skills/     ttrpg-wsl-sync, surfaced only when configured
├── prompts/                9 canonical bodies, NO frontmatter, + _partials/
├── agents/                 pi specialist definitions
├── chains/                 multi-agent workflow specs
├── scripts/                pi-launch.sh, pi-isolated.sh, qmd-init.sh
└── state/                  durable gitignored state (Foundry credential)
```

## The three things that are load-bearing

### 1. `env.sh` — the environment contract

The contract parses simple dotenv values without shell evaluation, derives
paths from the root, configures project caches, detects the CUDA toolkit,
creates the expected directories and wraps qmd with collection provisioning
and a CPU retry. The project keeps session data and credentials separate
from disposable caches.

It is consumed in **two tiers**:

- **Tier 1 — correctness.** `bin/<tool>` resolves the repo root from
  `BASH_SOURCE`, exports `TTRPG_ROOT`, sources `env.sh`, execs. Correct with
  zero harness configuration, from any cwd, under any harness or a bare shell.
- **Tier 2 — ergonomics only.** So a bare `qmd …` also works: pi's
  `shellCommandPrefix`, Claude's `SessionStart` → `$CLAUDE_ENV_FILE` hook, and
  the `bin/codex` launcher. **Nothing may depend on Tier 2.**

Two rules that look like style but are not:

- **Never add `set -e`.** Several probes exit non-zero as normal control flow (a
  missing qmd collection is the state the code repairs; the PATH walk finds
  nothing when a binary is absent). Under errexit those abort the *calling*
  shell silently, on the fresh-clone path. Use `set -uo pipefail`.
  `harness verify` asserts this.
- **It is sourced by the user's login shell, not necessarily bash.** Keep it
  working in bash *and* zsh. Two traps, both hit for real here:
  - `${var,,}` and `type -aP` are bash-only; use `tr`, and walk `PATH` by hand
    (`for dir in $PATH` does not split under zsh).
  - **Never `local path` / `fpath` / `cdpath` / `manpath` / `status`.** In zsh
    the lowercase `path` is tied to `PATH`, so `local path=…` replaces `PATH`
    with one directory for the whole dynamic extent of the call, and every
    nested command dies with "command not found".

  `harness verify` runs both shells.

### fish

fish is not POSIX and cannot source `env.sh` at all. It gets `.agents/env.fish`,
which contains **no logic of its own**:

- environment: `TTRPG_ENV_DUMP=1 bash .agents/env.sh` prints every managed
  variable as `KEY=VALUE`; the fish file just transcribes that (splitting `PATH`
  into a fish list).
- the `qmd` / `qmd-cpu` wrappers: POSIX shell functions cannot cross into fish,
  so they are defined as fish functions delegating to `.agents/bin/qmd`, which
  applies the real wrapper in bash.

So there is one implementation, not two. Claude's `SessionStart` hook picks the
right file from `$SHELL`. And Tier 1 needs nothing: every `bin/*` carries a bash
shebang, so tools already work under fish with zero setup.

### 2. `bin/` — hermetic entrypoints

Every one is the same six lines: resolve root, export `TTRPG_ROOT`, source
`env.sh`, exec the payload. `qmd` and `qmd-cpu` call the shell *function* rather
than a binary, so they carry the collection provisioning and CPU fallback.

`env.sh` prefers qmd's locked runtime in `cli/qmd/node_modules`. Install or
restore it with `.agents/cli/qmd/install.sh`; its native backends are deliberately
excluded from bootstrap downloads. Existing external qmd installations remain
a fallback with an install hint. The `pi`/`claude`/`codex` and fallback qmd
resolvers skip `.agents/bin`, so putting this directory on `PATH` cannot cause
a fork bomb.

Skills reference these paths and never a bare tool name. A bare `qmd` or
`marker_single` runs outside the contract and writes gigabytes into `~/.cache/`.

### 3. `manifest.toml` — one place to declare capabilities

Tools, MCP servers, vendored pins, prompts, prerequisites, lazily-fetched
artifacts, and **model tiers**. Prompts declare `tier = "fast"`, never a model
ID: `openai-codex/gpt-5.6-sol` is pi routing syntax and is actively harmful in a
Claude command. A model migration is a one-line edit here.

## The tool contract: one spec, two surfaces

`query-5etools`, `vault-frontmatter` and `image-gen` are each callable as a pi
tool *and* as a CLI. Rather than hand-mirroring parameters — a guaranteed drift
source — each has a `spec.mjs`:

```
.agents/cli/<tool>/spec.mjs
        │
        ├──► cli.mjs  + _lib/spec-args.mjs   →  argv parser  (every harness)
        └──► .pi/extensions/<tool>/index.ts  →  typebox schema  (pi only)
```

Nothing is generated; both sides just import the same object. Flag names are the
parameter name in kebab-case (`entityType` → `--entity-type`). `filters` is
`Array<{field,op,value}>` and so cannot be a flat flag — it is declared
`objectList`, exposed as repeatable `--filters 'field:op:value'` (alias `--filter`) plus
`--filters-json`.

## Per-tool isolation

Each tool owns its environment; there is no shared venv.

```
cli/<tool>/
├── pyproject.toml | package.json     language-native manifest
├── .venv/ | node_modules/            ISOLATED, gitignored
├── spec.mjs                          agent-facing params, where applicable
└── src/ …
```

`book-ingest` and `vault-sync` stay separate despite both being Python: wildly
different dependency weights (marker + torch + CUDA vs three small packages) and
different constraints (`>=3.12,<3.13` vs `>=3.11`). A broken or heavy tool
cannot affect any other.

This is also why there is no global `uv tool install marker-pdf`: `marker-pdf`
is already a declared dependency of `book-ingest`, so `bin/marker-single` just
runs it out of that venv.

## Lifecycle

Use the lifecycle CLI at the repository root. Set `reviewed_tag` to the intended upstream release only when changing the mirror pin.

```bash
.agents/harness doctor                  # check setup, self-install the TOML dependency if absent
.agents/harness bootstrap --apply       # install harness deps + per-tool envs
.agents/harness sync                    # regenerate every adapter; idempotent
.agents/harness verify                  # asserts + regenerate-and-diff + smoke
.agents/harness vendor status
.agents/harness vendor update 5etools "$reviewed_tag"
.agents/harness vendor sync 5etools
```

Dependency tiers, and who installs what:

| Tier | What | Bootstrap behaviour |
|---|---|---|
| **G — global** | NVIDIA driver, Node ≥24, npm, uv, git, ripgrep, fd, jq and harness binaries | Check and report only. |
| **T — per tool** | Installed tool environments | `--apply` uses `npm ci` and `uv sync --locked` in the enabled projects. |
| **L — deferred** | Native qmd runtime, 5etools mirror, Foundry MCP, Craig, Whisper and search/PDF weights | Install qmd using `.agents/cli/qmd/install.sh` and the mirror using `.agents/harness vendor sync 5etools`. Foundry MCP and Craig can install on first use. |

The lifecycle CLI can install its own TOML parser on the first invocation.
When a harness is detected, `bootstrap --apply` syncs all adapters. For Pi
install the versioned project packages as described in the
[setup guide](../README.md#pisettingsjson). After upgrading a vendored pin
run its sync command even if an older checkout is present.

## Generated artifacts — do not edit

`harness sync` writes these; each carries a do-not-edit header and `verify`
regenerates them into memory and diffs:

| Output | From |
|---|---|
| `.claude/skills/<n>` | `.agents/skills/` scan |
| `.claude/commands/*.md` | canonical prompt body + manifest |
| `.claude/settings.json` | manifest (env hook, MCP allowlist, permissions) |
| `.claude/workflows/*.js` | `.agents/chains/*/spec.json` |
| `.pi/prompts/*.md` | canonical body **concatenated** + pi frontmatter |
| `.pi/workflows/*.js`, `.pi/agents/creative-*.md` | same chain spec |
| `.pi/agents/researcher.md`, `.pi/agents/statblock-converter.md` | `.agents/agents/*.md` and `[[pi_agent]]` in the manifest |
| `.mcp.json`, `.codex/config.toml`, `CLAUDE.md` | manifest |

Hand-authored and staying that way: `.pi/settings.json`, `.pi/mcp.json`,
`.pi/extensions/*`, and `.claude/settings.local.json` (user-owned; the generator
and the verifier both skip it).

Both Pi and Claude receive inline prompt bodies. The generator translates
argument placeholders and emits the appropriate skill preload. `CLAUDE.md`
imports the shared `AGENTS.md` contract.

## Cache layout

One root, forced project-local (unconditional, not `${VAR:-…}` — an inherited
value would break isolation silently). Escape hatch:
`TTRPG_ALLOW_HOST_CACHES=1`.

```
.cache/
├── index/          QMD_CONFIG_DIR   index.yml            rebuildable
├── xdg/            XDG_CACHE_HOME
│   ├── qmd/
│   │   ├── index.sqlite               the search index    rebuildable
│   │   └── models/    ~2.2 GB         qmd GGUFs           EXPENSIVE
│   └── datalab/       ~3.3 GB         surya/Marker        EXPENSIVE
├── sessions/       protected recordings, dataset bindings and session artifacts
├── craig-stt/      local speech model cache
├── huggingface/ torch/ uv/ npm/                           expensive
└── vendor/         pinned upstream checkouts              re-clonable
```

> **The index and the 2.2 GB model store are siblings inside
> `.cache/xdg/qmd/`. Target the named index files only. Protect
> `.cache/sessions/` separately, including datasets promoted in place from
> `scratch/`. Use the session CLI and cleanup skill for their lifecycle.

## Harness differences worth knowing

| | pi | Claude Code | Codex |
|---|---|---|---|
| `.agents/skills/` | native | via generated symlinks | native |
| `AGENTS.md` | yes | needs `CLAUDE.md` → `@AGENTS.md` | yes |
| project slash prompts | yes | yes | **none — user scope only** |
| project MCP | yes | yes (needs `"type": "stdio"`) | generated `.codex/config.toml` |
| creative workflow | `.pi/workflows/` | `.claude/workflows/` | native collaboration when available |
| tool environment | `.agents/bin/` | `.agents/bin/` | `.agents/bin/` |

The project launchers also work without any shell hook. Use them for
automation, tests of installed tools and MCP registration.
