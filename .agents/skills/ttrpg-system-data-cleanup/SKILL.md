---
name: ttrpg-system-data-cleanup
description: |
  Destructive cleanup/reset procedures for the gitignored TTRPG workspace data: qmd indexes, vault notes, ingested book output, imports, and the session corpus (recordings, datasets, rendered transcripts). Use when the user asks to clean up, wipe, reset, purge, or remove vault/import/index/session data. Requires explicit scope selection, dry-run inventory, and confirmation before deleting anything. Discriminates by sub-path inside .cache: the qmd index is deletable, but the 5.5 GB of model weights beside it, the pinned vendor checkouts, .agents/state, and the irreplaceable Craig source recordings are not. Never touches .agents (the canonical project toolchain), .pi, .claude, repo files, or Obsidian settings.
---

# ttrpg-system-data-cleanup

Use this skill for destructive cleanup of **local data** in this workspace. The goal is to remove user/imported/generated content while preserving the project machinery and the expected local data structure.

This skill is intentionally conservative. If the user says only "clean up the vault" or "reset data", **do not delete yet**: ask which scope they mean.

## Non-negotiable safety rules

1. **No deletion without explicit confirmation.** First present the chosen scope, exact paths, and a dry-run inventory. Then ask for confirmation using a phrase such as:
   - `CONFIRM CLEANUP search-index`
   - `CONFIRM CLEANUP ingested-books:the-pit-in-the-forest-v1-2-basic-bx`
   - `CONFIRM CLEANUP full-data-reset`
   - `CONFIRM CLEANUP session-corpus:2026-08-08` — and this one needs a **second**
     acknowledgement; see [Retiring a whole session](#retiring-a-whole-session-session-corpusid)
2. **Stay in the project root.** Replace `/path/to/ttrpg-agent` with the confirmed absolute path. Check the Git root and project manifest before any destructive command. Check all parent symlinks against the confirmed physical paths.
3. **Only delete inside the allowed data roots** listed in this skill. Never use an unbounded `rm -rf`.
4. **Preserve container directories and settings.** Delete contents, not backbone folders. After destructive cleanup, recreate the expected folder structure with `mkdir -p`; do not rely on tracked placeholder files.
5. **Never touch protected paths** under this skill:
   - `.git/`
   - `.agents/` — the canonical project toolchain: `env.sh`, `bin/`, `cli/`, `skills/`,
     `prompts/`, `chains/`, `harness`, `manifest.toml`, and `state/`
   - `.pi/` and `.claude/` — harness adapters, settings, extensions, npm cache
   - `AGENTS.md`, `CLAUDE.md`, `.gitignore`, README/package/config files
   - `vault/.obsidian/` unless the user explicitly asks outside this skill; default is always preserve it
   - `.cache/sessions/datasets/*/source/` and the dataset's own record files
     (`dataset.json`, `segments.jsonl`, `meta.json`, `speech.jsonl`) — the
     original Craig recording and its verbatim transcription. Craig expires
     recordings, so these are **not re-downloadable**
   - `vault/transcripts/_speakers.yaml` and `vault/transcripts/_lexicon.yaml` —
     hand-maintained user data that grows session over session
6. **Require a complete manifest.** Use `mktemp` in `/tmp/` before deleting. Abort on any failed root check, inventory, sort or write. Reconfirm if the inventory has changed.
7. **Use `find ... -mindepth 1` for directory contents.** This avoids deleting required parent folders.
8. **Split destructive cleanup from qmd maintenance.** Do not run `rm`/`find -delete` and `.agents/bin/qmd update` in the same shell command. First complete deletion, recreate/verify the structure, then run qmd refresh as a separate command. If qmd fails, do not repeat deletion blindly; inspect the current state first.
9. **Never `rm` inside a dataset directory.** Use `.agents/bin/session-ingest prune`
   for decoded PCM and extracted audio. It keeps SDK records consistent and
   preserves the per-track STT cache. Deletion normally requires a chronicle. A
   hand-rolled `rm` there is one slip away from the irreplaceable class.
   Apply these protections to datasets under `.cache/sessions/scratch/`
   as well. Promotion changes the active run while leaving its dataset in
   place. Earlier runs can remain linked too.
10. **Preserve played-session records.** Always exclude `vault/notes/sessions/`
    from broad note, vault and full-data resets, including a parent named in
    `custom-paths`. A `session-corpus:<id>` request covers recording artifacts
    only. Removing a played record requires the user to name that note in
    the scope, inspect the inventory and confirm the exact target. Check
    resolved paths as well as names, including any symlinks.

## Expected local data structure

Local data roots can be absent, directories or symlinks. Recreate the
standard folder structure by sourcing the environment contract.

```bash
source ./.agents/env.sh
```

For reference, that produces:

```text
vault/notes{,/images,/mechanics,/readalouds,/sessions,/state,/npcs,/locations,/factions}
vault/library/books
vault/transcripts     # rendered session transcripts + the two _*.yaml files
imports/books  imports/source-vault  imports/fvtt-data
.cache/index          # QMD_CONFIG_DIR  — qmd index.yml
.cache/xdg            # XDG_CACHE_HOME  — qmd index.sqlite + model stores
.cache/sessions       # session corpus root
.cache/sessions/datasets   # CRAIG_STT_WORK_DIR — recordings and datasets
.cache/craig-stt      # whisper checkpoints (~3 GB, expensive class)
.cache/uv  .cache/npm  .cache/huggingface  .cache/torch
.cache/vendor         # pinned upstream checkouts
.agents/state         # durable agent state (never a cleanup target)
```

Do **not** hand-write a `mkdir -p` list here: it drifts from `env.sh` and the
old one recreated pre-migration paths (`.qmd/qmd`, `.cache/qmd/models`) that no
longer exist. `.cache/vendor/*` is deliberately not created empty — those are
git checkouts managed by `.agents/harness vendor sync`.

## Cleanup scopes

When the user has not chosen a precise scope, offer these options:

| Scope | Deletes | Preserves / notes |
|---|---|---|
| `search-index` | `.cache/xdg/qmd/index.sqlite{,-shm,-wal}` — the **files only** | Keeps `.cache/index/index.yml` (collection config) and every model store. Rebuild with `.agents/bin/qmd update`; run `.agents/bin/qmd embed` only if semantic search is needed. |
| `all-index-caches` | `.cache/xdg/qmd/index.sqlite{,-shm,-wal}` **plus** `.cache/index/index.yml` | Removes rebuildable qmd index *and* collection config. `env.sh` re-registers the collections on the next `.agents/bin/qmd` call. Must preserve every model store. Does **not** touch `.agents/`, `.pi/`, or `.claude/`. |
| `active-notes` | Markdown/content under `vault/notes/` or a selected subfolder/file | Keeps `vault/`, `vault/notes/`, `vault/.obsidian/`. **`vault/notes/sessions/` is the append-only record of play that happened** — a chronicle is not regenerable from anything once its transcript is pruned. Name it explicitly or it is not in scope. |
| `ingested-books` | Generated book folders under `vault/library/books/`, either all or selected slugs | Keeps `vault/library/books/` directory. Does not delete source PDFs in `imports/books/`. |
| `book-ingest-backups` | Confirmed stale `.<slug>.<timestamp>.bak` directories under `vault/library/books/` | Keeps current ingested content. These appear when book-ingest runs with `--keep-backup`. |
| `vault-content` | Active notes except played-session records, generated book folders and `vault/images/` if present | Keeps `vault/`, `vault/.obsidian/`, `vault/notes/`, **`vault/notes/sessions/`**, `vault/library/books/`, and **`vault/transcripts/`**. Ask before deleting any unusual top-level vault folder. |
| `imports-books` | Source PDFs/EPUBs/etc. in `imports/books/`, either all or selected files | Keeps `imports/books/` directory. Does not remove ingested markdown; pair with `ingested-books` if desired. |
| `imports-source-vault` | Contents of `imports/source-vault/` | Keeps `imports/source-vault/` directory. This removes legacy archive material used for migrations. |
| `imports-fvtt-data` | Foundry export JSON/TXT/ZIP files in `imports/fvtt-data/` | Keeps `imports/fvtt-data/` directory. |
| `imports-all` | Contents of `imports/books/`, `imports/source-vault/`, and `imports/fvtt-data/` | Keeps `imports/` and child directories. Warn about losing PDFs/archive/exports. Does **not** include the 5etools mirror — that is a vendored dependency, not user imports. |
| `transcripts-rendered` | Confirmed rendered session directories with valid IDs under `vault/transcripts/` | Preserve unrelated directories, links, `_speakers.yaml` and `_lexicon.yaml`. Rebuild from a surviving dataset with `.agents/bin/session-ingest render --session <id>`. Follow with `.agents/bin/qmd update`. |
| `session-derived` | Confirmed derived files in a named `.cache/sessions/<id>/` | Preserve `session.json`, `chronicle.freeze.json`, datasets and scratch runs. Some sidecars cost API spend to regenerate. Deleting `anchors.json` invalidates evidence links until `render` runs again. |
| `session-audio-prune` | `pcm/` and `source/extracted/` through the SDK only | Use `.agents/bin/session-ingest prune --session <id> --dry-run` before confirmation. Keep the per-track STT cache and source archive. Scratch datasets are refused. |
| `session-corpus:<id>` | One session's explicitly inventoried dataset including `source/` (the original Craig archive), sidecars and rendered transcript | **Nuclear, double confirmation.** See [Retiring a whole session](#retiring-a-whole-session-session-corpusid). Preserve played notes and freeze evidence. Never implied by any other scope, never part of `full-data-reset`, one session id at a time. |
| `full-data-reset` | `vault-content` + `imports-all` + `all-index-caches` | Preserves all backbone folders/settings, every model store, all vendored checkouts, **played-session records** (`vault/notes/sessions/`) and the **entire session corpus** (`.cache/sessions/`, `.cache/craig-stt/`, `vault/transcripts/`). Requires especially clear confirmation. |
| `vendor-checkouts` | `.cache/vendor/<name>/` for an explicitly named vendor | **Separate opt-in scope. Never part of an index, imports, or full-data reset.** Re-clonable with `.agents/harness vendor sync <name>`, but 5etools is ~440 MB with Git history and foundry-vtt-mcp needs an `npm ci` rebuild. Warn that canonical 5e lookup stops working until restored. |
| `tool-environments` | `.agents/cli/*/.venv` and `.agents/cli/*/node_modules` | Restore enabled projects with `.agents/harness bootstrap --apply` and qmd with `.agents/cli/qmd/install.sh`. Craig installs on first use. Book ingestion may require multi-GB downloads. Never part of any data reset. |
| `custom-paths` | Only explicitly listed paths under allowed data roots | Refuse anything outside the allowed roots below, and refuse the expensive and irreplaceable classes **even when explicitly listed**. |

### What lives under `.cache/`, and what may be deleted

Moving the qmd index under `.cache/` means directory-level rules are no longer
safe. Classify by sub-path, never by root:

| Class | Paths | Cleanup policy |
|---|---|---|
| **Rebuildable — safe to delete** | `.cache/xdg/qmd/index.sqlite{,-shm,-wal}`, `.cache/index/index.yml` | The only things `search-index` / `all-index-caches` may touch. |
| **Expensive — must survive every scope** | `.cache/xdg/qmd/models/` (~2.2 GB), `.cache/xdg/datalab/` (~3.3 GB), `.cache/craig-stt/` (whisper checkpoints, ~3 GB), `.cache/huggingface/`, `.cache/torch/`, `.cache/uv/`, `.cache/npm/` | Never deletable by any named scope. **Refuse even under `custom-paths`.** |
| **Vendored — costly to restore** | `.cache/vendor/5etools/`, `.cache/vendor/foundry-vtt-mcp/` | `vendor-checkouts` scope only, one named vendor at a time. |
| **Durable state — never a target** | `.agents/state/` (holds the live Foundry GM credential) | Not deletable by this skill under any scope, including `custom-paths`. |
| **Session corpus — not one class** | `.cache/sessions/**` | Splits three ways, from irreplaceable to freely regenerable. Classify with the table in [The session corpus](#the-session-corpus) below before touching anything under it. |

> **The single most dangerous mistake available in this repo.**
> `.cache/xdg/qmd/` contains **both** the rebuildable `index.sqlite` **and** the
> 2.2 GB `models/` store. Never delete that *directory* or its contents
> wholesale. Use the [index cleanup block](#index-cleanup) for named files only.
>
> A `find .cache/xdg/qmd -mindepth 1 -delete`-shaped command costs hours of
> re-downloading. Likewise, "allow `.cache/` as a cleanup root" is **not** an
> acceptable repair for any scope: it would let a routine index reset destroy
> 5.5 GB of model weights.

### The session corpus

A recorded session spreads across three places — the dataset under
`.cache/sessions/datasets/`, the derived sidecars under `.cache/sessions/<id>/`,
and the rendered markdown under `vault/transcripts/`. They look alike on disk
and are worth wildly different amounts. Classify by sub-path here too:

| Class | Paths | Cleanup policy |
|---|---|---|
| **Irreplaceable user data** | `.cache/sessions/datasets/*/source/` (the original Craig archive) and the dataset's own records: `*/dataset.json`, `*/segments.jsonl`, `*/meta.json`, `*/speech.jsonl` | **Refused under every scope, including `custom-paths`.** Craig expires recordings; once the archive is gone the session cannot be re-transcribed at any price. The only exception is the nuclear `session-corpus:<id>`, which exists precisely so this can never happen by accident. |
| **Irreplaceable user data** | `vault/transcripts/_speakers.yaml`, `vault/transcripts/_lexicon.yaml` | **Refused under every scope, no exception** — not even `session-corpus:<id>`, which is per-session while these are cumulative. Hand-maintained, grown session over session, and the lexicon is also the correction dictionary every future render depends on. |
| **Decoded audio** | `.cache/sessions/datasets/*/pcm/` (~1.9 GB), `*/source/extracted/` | Only via `.agents/bin/session-ingest prune`. Preserve the STT cache in `stt/`. |
| **Run data and bindings** | `.cache/sessions/scratch/`, `.cache/sessions/<id>/session.json` | Preserve current and historical datasets and their adoption links. Treat every scratch dataset like an original dataset. |
| **Chronicle integrity** | `.cache/sessions/<id>/chronicle.freeze.json` | Preserve with the played record. Regenerating sidecars cannot restore the original freeze evidence. |
| **Derived outputs** | Selected files under `.cache/sessions/<id>/` | Scope `session-derived`. Some stages incur OpenAI charges to rebuild. |
| **Rendered output** | `vault/transcripts/<session-id>/` | Use `transcripts-rendered`. Rebuild with `.agents/bin/session-ingest render --session <id>`. |

> **WSL disk space.** Report Linux free space separately from measured Windows
> disk usage. The VHDX can remain large after deletion. If it does, provide the
> measurements and explain manual compaction. Leave shutdown and compaction to
> the owner unless explicitly requested.

Allowed data roots for deletion are only:

```text
vault/notes/
vault/library/books/
vault/images/                       # if present, generated images only
vault/transcripts/<session-id>/     # rendered chunks only; never the _*.yaml files
imports/books/
imports/source-vault/
imports/fvtt-data/
.cache/xdg/qmd/index.sqlite{,-shm,-wal}        # named files only, never the directory
.cache/index/index.yml              # named file only
.cache/sessions/<session-id>/       # derived sidecars only
```

Keep `.cache/sessions/datasets/` and `.cache/sessions/scratch/` out of broad
and custom-path deletion, including requests that name an ancestor. Use the
SDK-backed prune workflow for regenerable audio. Retiring a whole dataset
requires the separate `session-corpus:<id>` scope.

Everything else under `.cache/` — and all of `.agents/` — is out of scope
except through the explicit `vendor-checkouts`, `tool-environments` and
`session-corpus:<id>` scopes, each of which must be requested by name.

Do not assume other `vault/*` folders are disposable. Inventory them and ask before touching them.

## Confirmation workflow

1. **Clarify scope.** If the user has not selected one of the scopes above, ask them to choose. Mention that multiple scopes can be combined.
2. **Inventory.** Run non-destructive commands only. A preview is insufficient
   for confirmation. Review the complete list from the scope's inventory step.

   ```bash
   pwd
   du -sh vault imports .cache/index .cache/xdg/qmd 2>/dev/null || true
   find "<target>" -mindepth 1 -maxdepth 2 -print | sort
   ```

   Record the size of the expensive class before and after, so a regression is
   visible rather than silent:

   ```bash
   du -sh .cache/xdg/qmd/models .cache/xdg/datalab .cache/craig-stt .cache/vendor 2>/dev/null
   ```

   For any session scope, inventory the corpus by class as well — the numbers
   are what make "2 GB of prunable audio" and "1.2 GB you can never get back"
   distinguishable to the user:

   ```bash
   du -sh .cache/sessions .cache/sessions/datasets vault/transcripts 2>/dev/null
   du -sh .cache/sessions/datasets/*/source .cache/sessions/datasets/*/pcm 2>/dev/null
   du -sh .cache/sessions/scratch/* 2>/dev/null
   .agents/bin/session-ingest doctor --json      # roots, disk by class, dataset summary
   ```

   The doctor's aggregate scratch size does not establish that a run is
   disposable. Match the requested session and recording to the active and
   historical run paths via `ttrpg-session-ingest`. Keep any unverified,
   shared or in-use path. Include the exact inventory and excluded paths in
   the confirmation. For selected book/import files, list the exact paths.
3. **Present plan.** Summarize:
   - scope(s)
   - paths to delete
   - paths explicitly preserved
   - expected follow-up (`.agents/bin/qmd update`, `.agents/bin/qmd embed`, or no index work)
4. **Ask for exact confirmation phrase.** Do not proceed on vague approval like "ok" if the paths are broad (`vault-content`, `imports-all`, `full-data-reset`).
5. **Execute only the confirmed scope.** Save a manifest in `/tmp/` immediately before deletion. Run the destructive phase as its own shell command.
6. **Recreate structure.** Ensure expected empty folders exist before doing any qmd work.
7. **Verify cleanup state.** List the remaining folder structure and confirm protected paths/imports still exist.
8. **Refresh or clear qmd as a separate step.** See [Post-cleanup qmd handling](#post-cleanup-qmd-handling).
9. **Report results.** Include deleted scope, manifest path, remaining structure paths, and any qmd command outcome.

## Command patterns

Run each template in a fresh Bash process from the verified repository
root. Use the complete inventory step for the dry run and review it before
confirmation. Check that the final inventory still matches before removing
anything. Never suppress errors in a destructive block.

Important execution rule: **run cleanup commands and qmd commands separately**. A qmd error should not obscure whether deletion succeeded or leave the agent tempted to rerun a destructive block.

After every destructive block, run a separate verification command such as:

```bash
cd -- /path/to/ttrpg-agent || exit 2
find vault -maxdepth 3 -mindepth 1 -type d -print 2>/dev/null | sort
find .cache -maxdepth 3 -mindepth 1 -type d -print 2>/dev/null | sort
find imports -maxdepth 2 -mindepth 1 -type d -print 2>/dev/null | sort
# The expensive class must be untouched by every scope:
du -sh .cache/xdg/qmd/models .cache/xdg/datalab .cache/craig-stt .cache/vendor 2>/dev/null
# And so must the irreplaceable class, whatever the scope was:
ls .cache/sessions/datasets/*/source vault/transcripts/_*.yaml 2>/dev/null
```

To recreate the standard structure, source the environment contract — it owns
the canonical skeleton, so there is no second list to keep in sync:

```bash
source ./.agents/env.sh
```

### Index cleanup

Use the matching scope for the exact named files. A missing database or config
is harmless. Keep any unrelated backups and the adjacent models directory.

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
scope=search-index  # or all-index-caches
files=(.cache/xdg/qmd/index.sqlite{,-shm,-wal})
case "$scope" in
  search-index) ;;
  all-index-caches) files+=(.cache/index/index.yml) ;;
  *) exit 2 ;;
esac
targets=()
for file in "${files[@]}"; do
  [[ ! -L "$file" ]] || exit 2
  [[ -e "$file" ]] || continue
  [[ -f "$file" ]] || exit 2
  targets+=("$file")
done
(( ${#targets[@]} )) || exit 0
manifest=$(mktemp "/tmp/ttrpg-agent-cleanup-$scope.XXXXXXXX")
printf '%s\n' "${targets[@]}" > "$manifest"
printf 'Manifest: %s\n' "$manifest"
rm -- "${targets[@]}"
```

The qmd launcher can restore the `notes`, `books`, `archive` and `transcripts`
collections. Check model stores before rebuilding with a separate command.

### Active notes and vault content

Use this block only for the entire confirmed scope. For selected paths,
follow the instructions below the block. The same block with
`scope=vault-content` handles the vault portion of `full-data-reset`.
Use the inventory loop alone for the dry run. Verify that the list excludes
`vault/notes/sessions/` and all its descendants. Run the destructive phase
only after confirmation. Recreate the skeleton in the separate environment
step above.

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
scope=active-notes  # or vault-content
case "$scope" in
  active-notes) roots=(vault/notes) ;;
  vault-content) roots=(vault/notes vault/library/books vault/images) ;;
  *) exit 2 ;;
esac
manifest=$(mktemp "/tmp/ttrpg-agent-cleanup-$scope.XXXXXXXX")
for dir in "${roots[@]}"; do
  [ -d "$dir" ] || continue
  find "$dir" -mindepth 1 -path vault/notes/sessions -prune -o -print || exit 2
done | sort > "$manifest"
printf 'Manifest: %s\n' "$manifest"
# After confirmation only:
for dir in "${roots[@]}"; do
  [ -d "$dir" ] || continue
  find "$dir" -mindepth 1 -maxdepth 1 ! -path vault/notes/sessions -exec rm -rf -- {} +
done
```

For a selected subtree, limit the inventory to that subtree. For selected
files, record the exact confirmed paths in a manifest under `/tmp` and remove
only those files. Avoid broad globs, recursive deletion of a parent directory
and re-running a discovery query with `-delete`. If a session note was
explicitly named, include its exact filename in the confirmation and preserve
the other records and the `sessions/` directory.

### Ingested books

For all ingested books:

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
manifest=$(mktemp /tmp/ttrpg-agent-cleanup-ingested-books.XXXXXXXX)
find vault/library/books -mindepth 1 -print | sort > "$manifest"
find vault/library/books -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
mkdir -p vault/library/books
printf 'Manifest: %s\n' "$manifest"
```

For selected slugs, inventory only the confirmed direct children of
`vault/library/books/`. Reject links and path components such as `..`. Use a
private manifest and delete only those exact directories.

### book-ingest backups

Book ingestion with `--keep-backup` retains the previous book directory
as `.<slug>.<YYYYMMDDhhmmss>.bak`. Inventory candidate directories, then
confirm exact names. Preserve any unrelated or unverified backups.

Inventory first:

```bash
find vault/library/books -mindepth 1 -maxdepth 1 -type d -name '.*.bak' | sort
```

For confirmed backups only, use the following template.

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
names=("<confirmed-backup-basename>")
targets=()
for name in "${names[@]}"; do
  [[ "$name" =~ ^\.[^/]+\.[0-9]{14}\.bak$ ]] || exit 2
  target="vault/library/books/$name"
  [[ -d "$target" && ! -L "$target" ]] || exit 2
  targets+=("$target")
done
(( ${#targets[@]} )) || exit 0
manifest=$(mktemp /tmp/ttrpg-agent-cleanup-book-ingest-backups.XXXXXXXX)
find "${targets[@]}" -print | sort > "$manifest"
rm -rf -- "${targets[@]}"
printf 'Manifest: %s\n' "$manifest"
```

No qmd refresh needed — the leading dot makes qmd's `**/*.md` glob
skip these directories.

### Vault content reset

After confirmation, use the [active notes block](#active-notes-and-vault-content)
with `scope=vault-content`. This preserves `vault/.obsidian/`,
`vault/notes/sessions/`, `vault/transcripts/` and unlisted top-level vault
folders. Verify that the played records from the dry run survived. Rendered
transcripts have their own `transcripts-rendered` scope.

### Imports cleanup

Run one confirmed whole-directory scope at a time. For individual files use
only the confirmed paths.

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
scope="imports-books"          # or imports-source-vault | imports-fvtt-data
case "$scope" in
  imports-books)        target="imports/books" ;;
  imports-source-vault) target="imports/source-vault" ;;
  imports-fvtt-data)    target="imports/fvtt-data" ;;
  *) echo "unknown scope: $scope" >&2; exit 2 ;;
esac
manifest=$(mktemp "/tmp/ttrpg-agent-cleanup-$scope.XXXXXXXX")
find "$target" -mindepth 1 -print | sort > "$manifest"
test -s "$manifest" || { echo "nothing to delete in $target"; exit 0; }
find "$target" -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
mkdir -p "$target"
printf 'Manifest: %s\n' "$manifest"
```

For `imports-all`, run all confirmed import cleanup blocks and then:

```bash
mkdir -p imports/books imports/source-vault imports/fvtt-data
```

The 5etools mirror is **not** part of any imports scope. It is a pinned vendor
checkout under `.cache/vendor/5etools`, not user-supplied material.

### Rendered transcripts

Inventory direct children of `vault/transcripts/` and confirm each rendered
session directory, including when removing all rendered sessions. Populate
the array with those exact IDs. Check dates against the adopted sessions.
The pattern matches the CLI's `YYYY-MM-DD[-suffix]` syntax. Reject links and
invalid session IDs before deletion. Preserve unrelated directories and files.

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
ids=("<confirmed-session-id>")
targets=()
for id in "${ids[@]}"; do
  [[ "$id" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]+)?$ ]] || exit 2
  target="vault/transcripts/$id"
  [[ -d "$target" && ! -L "$target" ]] || exit 2
  targets+=("$target")
done
(( ${#targets[@]} )) || exit 0
manifest=$(mktemp /tmp/ttrpg-agent-cleanup-transcripts-rendered.XXXXXXXX)
find "${targets[@]}" -print | sort > "$manifest"
printf 'Manifest: %s\n' "$manifest"
rm -rf -- "${targets[@]}"
```

Then, as a separate command, refresh the index so the `transcripts` collection
stops returning deleted chunks:

```bash
cd -- /path/to/ttrpg-agent || exit 2
.agents/bin/qmd update
```

Verify the hand-maintained files survived:

```bash
ls -l vault/transcripts/_speakers.yaml vault/transcripts/_lexicon.yaml
```

### Derived session data

`session-derived` targets only named sidecars in a single session directory.
Keep `session.json` (links to every adopted run), `chronicle.freeze.json`
and all datasets, including those under `scratch/`. An `adopt --promote`
operation selects the new run without relocating it. Never sweep the scratch
root. A separately requested cleanup of a disposable scratch file requires
evidence that it is outside all datasets and run bindings, a dry-run
inventory and explicit confirmation. Preserve it if there is any uncertainty.

Prefer one named session. Deleting `anchors.json` breaks every evidence link
already cited in the vault until `render` runs again, so a blanket wipe across
all sessions is rarely what the user means — confirm that explicitly.

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
id="<confirmed-session-id>"
[[ "$id" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]+)?$ ]] || exit 2
root=".cache/sessions/$id"
[[ -d "$root" && ! -L "$root" ]] || exit 2
# Narrow this list to the confirmed outputs. Never glob the session root.
targets=()
for file in qa.json turns.class.jsonl anchors.json extraction.json record.json recap.draft.md index.sqlite; do
  if [[ -f "$root/$file" && ! -L "$root/$file" ]]; then
    targets+=("$root/$file")
  fi
done
(( ${#targets[@]} )) || exit 0
manifest=$(mktemp "/tmp/ttrpg-agent-cleanup-session-derived-$id.XXXXXXXX")
printf '%s\n' "${targets[@]}" > "$manifest"
rm -- "${targets[@]}"
printf 'Manifest: %s\n' "$manifest"
```

Confirm both dataset locations and the session links survived.

```bash
du -sh .cache/sessions/datasets .cache/sessions/scratch 2>/dev/null
.agents/bin/session-ingest doctor --json
```

### Pruning session audio (`session-audio-prune`)

Use the SDK-backed CLI to remove decoded PCM and extracted audio. It
preserves the source archive, dataset records and reusable per-track STT
cache. Scratch datasets are refused even if promoted. Inventory the named
session before asking for confirmation. A dry run works before a chronicle
exists.

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
id="<confirmed-session-id>"
manifest=$(mktemp /tmp/ttrpg-agent-cleanup-prune.XXXXXXXX)
.agents/bin/session-ingest prune --session "$id" --dry-run --json | tee "$manifest"
printf 'Manifest: %s\n' "$manifest"
```

After confirmation, verify the same root and inventory. Run
`.agents/bin/session-ingest prune --session <id>` separately. Normal deletion
requires a matching chronicle. Report a refusal and leave the data intact.
Distinguish reclaimed Linux space from any measured Windows savings.

### Retiring a whole session (`session-corpus:<id>`)

The nuclear scope. It removes the dataset **including `source/`** — the original
Craig archive — alongside the derived sidecars and the rendered transcript.
Craig expires recordings, so after this the session is gone: not re-renderable,
not re-transcribable, not recoverable at any price.

Two confirmations, not one:

1. `CONFIRM CLEANUP session-corpus:<session-id>`
2. A separate acknowledgement, in the user's own words, that **the source
   recording is no longer downloadable from Craig and they accept losing it.**

Do not accept both in the same message, and do not offer this scope
unprompted — if a user asks for "space back", offer `session-audio-prune` and
`session-derived` first and show what each would reclaim. Never combine it with
another scope, and never run it for more than one session id at a time.

The template below assumes one confirmed, unshared dataset under
`.cache/sessions/datasets/`. If the session has multiple runs or a linked
scratch dataset, inventory every binding before confirmation and adapt the
exact target list to the confirmed dataset paths. Keep unconfirmed links and
the directories containing them. Never infer ownership from a directory
name or discard a linked dataset by deleting its parent.

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
id="<confirmed-session-id>"
rec="<confirmed-recording-id>"
[[ "$id" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]+)?$ ]] || exit 2
case "$rec" in ''|.|..|*/*) exit 2 ;; esac
root=".cache/sessions/$id"
dataset=".cache/sessions/datasets/$rec"
transcript="vault/transcripts/$id"
[[ -d "$root" && ! -L "$root" && -d "$dataset" && ! -L "$dataset" ]] || exit 2
[[ ! -L "$transcript" && ( ! -e "$transcript" || -d "$transcript" ) ]] || exit 2
manifest=$(mktemp "/tmp/ttrpg-agent-cleanup-session-corpus-$id.XXXXXXXX")
{
  find "$root" -mindepth 1 ! -name chronicle.freeze.json -print
  find "$dataset" -print
  if [ -d "$transcript" ]; then find "$transcript" -print; fi
} | sort > "$manifest"
find "$root" -mindepth 1 -maxdepth 1 ! -name chronicle.freeze.json -exec rm -rf -- {} +
rm -rf -- "$dataset" "$transcript"
printf 'Manifest: %s\n' "$manifest"
```

Afterwards: `.agents/bin/qmd update` as a separate command, and check that the
cumulative files and every *other* session survived:

```bash
ls -l vault/transcripts/_speakers.yaml vault/transcripts/_lexicon.yaml
ls .cache/sessions/datasets
```

### Vendored checkouts (separate opt-in scope)

Only on an explicit `vendor-checkouts` request naming the vendor. Warn first:
5etools is about 440 MB with Git history and canonical 5e lookup stops working until it
is restored; foundry-vtt-mcp needs an `npm ci` rebuild.

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
name="5etools"                       # or foundry-vtt-mcp — one named vendor only
test -d ".cache/vendor/$name" || { echo "no such vendor: $name"; exit 1; }
case "$name" in 5etools|foundry-vtt-mcp) ;; *) exit 2 ;; esac
[[ ! -L ".cache/vendor/$name" ]] || exit 2
manifest=$(mktemp "/tmp/ttrpg-agent-cleanup-vendor-$name.XXXXXXXX")
find ".cache/vendor/$name" -print | sort > "$manifest"
rm -rf -- ".cache/vendor/$name"
printf 'Manifest: %s\nRestore with: .agents/harness vendor sync %s\n' "$manifest" "$name"
```

### Tool environments (separate opt-in scope)

Only on an explicit `tool-environments` request. Rebuildable, but book-ingest's
venv pulls multi-GB torch/CUDA wheels back down.

```bash
set -euo pipefail
cd -- /path/to/ttrpg-agent || exit 2
[[ "$PWD" == "$(git rev-parse --show-toplevel)" && -f .agents/manifest.toml ]] || exit 2
manifest=$(mktemp /tmp/ttrpg-agent-cleanup-tool-environments.XXXXXXXX)
find .agents/cli -mindepth 2 -maxdepth 2 -type d \( -name .venv -o -name node_modules \) -print \
  | sort > "$manifest"
find .agents/cli -mindepth 2 -maxdepth 2 -type d \( -name .venv -o -name node_modules \) \
  -exec rm -rf -- {} +
printf 'Manifest: %s\nRun .agents/harness bootstrap --apply, then .agents/cli/qmd/install.sh for search. Craig reinstalls on first use.\n' "$manifest"
```

### Full data reset

A full reset is just the confirmed combination of:

1. `vault-content`
2. `imports-all`
3. `all-index-caches`

It does **not** include `vendor-checkouts`, `tool-environments`, or any session
scope; none of those is implied by "reset the data". In particular the session
corpus and played-session records survive a full reset. Preserve
`.cache/sessions/`, `.cache/craig-stt/`, `vault/transcripts/` and
`vault/notes/sessions/` in their entirety.

Run the individual blocks, not a single `rm -rf vault imports .cache`. Recreate
the structure afterwards by sourcing the environment contract, then confirm the
expensive and irreplaceable classes survived:

```bash
source ./.agents/env.sh
du -sh .cache/xdg/qmd/models .cache/xdg/datalab .cache/craig-stt .cache/vendor 2>/dev/null
du -sh .cache/sessions vault/transcripts vault/notes/sessions 2>/dev/null
```

## Post-cleanup qmd handling

Run qmd handling only after the destructive block has completed and the structure has been verified. Use a separate shell command:

```bash
cd -- /path/to/ttrpg-agent || exit 2
source ./.agents/env.sh
.agents/bin/qmd update
.agents/bin/qmd status
```

- If only `search-index` or `all-index-caches` was cleaned, run `.agents/bin/qmd update` to recreate index state if the user wants search available immediately.
- If vault notes or ingested books were deleted, run `.agents/bin/qmd update` so deleted docs disappear from search.
- If ingested books were deleted and not immediately re-ingested, `.agents/bin/qmd embed` is usually unnecessary.
- If `imports/source-vault` was deleted, run `.agents/bin/qmd update` so the `archive` collection stops returning stale docs.
- If rendered transcripts were deleted, run `.agents/bin/qmd update` so the `transcripts` collection stops returning deleted chunks. That collection is excluded from default search, so a stale entry there is easy to miss — refresh anyway. `.agents/bin/qmd embed` is unnecessary unless transcripts are being re-rendered immediately.
- Deleting only `.cache/sessions/` sidecars needs no qmd work at all: nothing under `.cache/` is indexed.
- If the 5etools vendor checkout was deleted, do **not** try to fix with qmd; tell the user local 5etools-backed creature/spell/item lookup will fail until `.agents/harness vendor sync 5etools` restores it.
- If `.agents/bin/qmd update` or `.agents/bin/qmd status` fails after cleanup, report that qmd refresh failed, show the error, verify the structure again, and stop. Do not rerun the destructive cleanup block unless the user reconfirms it.

See also `ttrpg-system-qmd-maintenance` for normal qmd rebuild and verification commands. Use that skill instead when the request is only "refresh/rebuild search" rather than destructive cleanup.

## Refusals and escalation

Refuse or re-clarify if:

- The user asks to delete `.agents/`, `.pi/`, `.claude/`, or repo configuration as part of "cleanup".
- A custom path resolves outside the allowed data roots.
- A path resolves into the **expensive class** — `.cache/xdg/qmd/models`,
  `.cache/xdg/datalab`, `.cache/huggingface`, `.cache/torch`, `.cache/uv`,
  `.cache/npm`. Refuse even under `custom-paths`, even when named explicitly.
  Deleting these costs a 5.5 GB re-download and is never what "reset the index"
  means. If the user genuinely wants the model caches gone, say plainly that it
  is outside this skill and ask for a separate, explicitly-scoped task.
- A path resolves into `.agents/state/` — durable state holding the live Foundry
  credential; it is never a cleanup target.
- A path resolves into the **irreplaceable class** — `.cache/sessions/datasets/*/source/`,
  or a dataset's `dataset.json` / `segments.jsonl` / `meta.json` / `speech.jsonl`,
  or `vault/transcripts/_speakers.yaml` / `_lexicon.yaml`. Refuse even under
  `custom-paths`, even when named explicitly. Craig expires recordings, so this
  is the one class in the repo that no amount of time or money restores. Deleting
  a whole session's recording is the separate `session-corpus:<id>` scope with
  its own double confirmation; the two `_*.yaml` files have no deletion path at
  all under this skill.
- A request would `rm` inside `.cache/sessions/datasets/` to reclaim space —
  including `pcm/`, `stt/` or `source/extracted/`. The CLI preserves `stt/`.
  That is `.agents/bin/session-ingest prune`, and going around the SDK is how a
  neighbouring `source/` gets caught in a glob. If `prune` refuses, report the
  refusal; do not work around it.
- A request would delete a vendor checkout or a tool environment as part of a
  data reset. Those are the separate `vendor-checkouts` / `tool-environments`
  scopes and must be requested by name.
- The user gives a broad destructive request but will not provide an exact confirmation phrase.
- The requested cleanup would remove `vault/.obsidian/`; explain that this skill preserves Obsidian settings and ask for a separate explicit maintenance task if truly needed.
