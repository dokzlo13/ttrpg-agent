---
name: ttrpg-system-qmd-maintenance
description: |
  Maintain the local qmd index after major vault/import moves, deletions, book
  ingests, or qmd oddities. Use when the user asks to reindex, refresh search,
  rebuild the database, fix stale qmd results, or verify collections.
---

# ttrpg-system-qmd-maintenance

Use this skill when search results are stale, documents were moved/deleted, book ingests changed,
or the user asks to "reindex", "refresh qmd", "rebuild search", or "fix the database".

## Project qmd shape

The environment contract `.agents/env.sh` makes qmd project-local and registers four
non-overlapping collections:

| Collection | Source |
|---|---|
| `notes` | `vault/notes/` active authored campaign notes and prep |
| `books` | `vault/library/books/` generated book-ingest output |
| `archive` | `imports/source-vault/` optional legacy notes, excluded from default queries |
| `transcripts` | `vault/transcripts/` rendered table speech, excluded from default queries |

The locked runtime lives in `.agents/cli/qmd/`. Install it with
`.agents/cli/qmd/install.sh`. The launcher prefers it over a global fallback.
Before a runtime upgrade, take a consistent SQLite backup and copy the collection
configuration. Opening the index with a new qmd can migrate its schema. Use the
isolated test below to check the runtime without opening the real index.

QMD indexes the source folders directly. Its rebuildable index and reusable
models have separate paths under the project cache root.

| Path | What it is | Rebuildable? |
|---|---|---|
| `.cache/xdg/qmd/index.sqlite*` | the search index | ✅ yes — `.agents/bin/qmd update` / `.agents/bin/qmd embed` |
| `.cache/index/index.yml` | collection config | ✅ yes — `env.sh` re-registers collections |
| `.cache/xdg/qmd/models/` | qmd GGUFs, ~2.2 GB | ❌ **re-download only** |
| `.cache/xdg/datalab/` | surya/Marker models, ~3.3 GB | ❌ **re-download only** |
| `.cache/huggingface`, `.cache/torch`, `.cache/uv`, `.cache/npm` | tool caches | ❌ expensive |
| `.cache/vendor/` | pinned upstream checkouts | ❌ re-clone + rebuild |

> The index and the 2.2 GB model store are **siblings** inside
> `.cache/xdg/qmd/`. Never delete that directory or sweep its contents — always
> name `index.sqlite*` explicitly.

`XDG_CACHE_HOME` points at `.cache/xdg` directly.

## Normal refresh

Use after ordinary note edits, moves, deletions, or migrations:

```bash
.agents/bin/qmd update
.agents/bin/qmd status
```

This should remove deleted docs and index new/changed files.

## Refresh with embeddings

Use after significant new content, especially book ingests or large batches of notes:

```bash
.agents/bin/qmd update
.agents/bin/qmd embed
.agents/bin/qmd status
```

If embeddings are slow, tell the user before running `.agents/bin/qmd embed` unless they already asked for a full refresh.

## Verification checks

After structural changes or suspected duplication:

```bash
.agents/bin/qmd collection list
.agents/bin/qmd collection show notes
.agents/bin/qmd collection show books
.agents/bin/qmd collection show archive
.agents/bin/qmd collection show transcripts
.agents/bin/qmd ls notes | head
.agents/bin/qmd ls books | head
```

Expected:

- `notes` path is `.../vault/notes`.
- `books` path is `.../vault/library/books`.
- `archive` path is `.../imports/source-vault` and is marked `[excluded]` in `.agents/bin/qmd collection list`.
- `transcripts` path is `.../vault/transcripts` and is also marked `[excluded]`.
- `.agents/bin/qmd ls notes` should not show `vault/library/books/...` files.
- `.agents/bin/qmd ls books` should show ingested book chunks when books have been ingested.

For a missing or misdirected collection, check the configured paths with
`.agents/bin/qmd collection show`. Reapply the project's collection definitions
and exclusions with `TTRPG_QMD_FORCE_CONFIG=1 .agents/bin/qmd collection list`,
then run a normal refresh and check the paths again. This can replace a
misdirected collection registration. Use the project's configured index and
avoid creating a second one with `.agents/bin/qmd init`.

Use `.agents/bin/qmd-cpu doctor` for diagnostics when GPU initialization fails.
The doctor may report expected project overrides such as `QMD_CONFIG_DIR` and
`XDG_CACHE_HOME`. Check the reported paths before acting on its recommendations.

For a requested embedding rebuild, `.agents/bin/qmd embed -f` rebuilds vectors
without changing source documents or deleting model files. Verify completion,
`.agents/bin/qmd doctor`, and a scoped semantic query; exit status alone is not a
coverage check. The status "Updated" timestamp reflects source-file modification
times, so unchanged files can display an old date after a successful refresh.

## Full rebuild

If an update and collection repair still leave stale or duplicate documents,
use `ttrpg-system-data-cleanup` for the `search-index` scope. Follow its dry-run
and confirmation steps before any deletion. Once that workflow finishes,
refresh the index separately.

```bash
.agents/bin/qmd update
.agents/bin/qmd embed
.agents/bin/qmd status
```

This preserves `.cache/index/index.yml` configuration and every model store. Skip
`.agents/bin/qmd embed` when semantic search is not needed immediately.

## Index cleanup for broader data cleanup

If the user asks to "clean up", "wipe", "purge", or "reset" vault/import/index data, use
`ttrpg-system-data-cleanup` first. That skill defines destructive scopes, confirmation requirements, and
protected paths. This skill is for qmd health and rebuilds, not broad deletion.

For qmd specifically:

- **Search-index cleanup** deletes only `.cache/xdg/qmd/index.sqlite*` and preserves collection config and every model store.
- **All-index-caches cleanup** additionally deletes `.cache/index/index.yml`.
  This removes rebuildable qmd index/config state only. Everything else under `.cache/` — the model stores, the tool caches and `.cache/vendor/` — must survive, and `.agents/`, `.pi/` and `.claude/` are never touched. Discriminate by sub-path, not by root.
- After deleting vault notes, ingested books, or archive imports, run `.agents/bin/qmd update` so deleted docs
  disappear from search results.
- After deleting ingested books without re-ingesting, `.agents/bin/qmd embed` is usually unnecessary.
- Never delete `.agents/`, `.pi/`, or `.claude/` as qmd maintenance; qmd maintenance is limited to
  rebuildable qmd index/config state.

## Isolated smoke test

With the locked runtime installed, test the real launcher against synthetic
documents in a temporary project.

```bash
node --test .agents/tests/qmd-runtime.test.mjs
```

Confirm the isolated index test ran. It skips if the runtime is missing.
It checks search before and after removing a synthetic note, archive/transcript
exclusions and retrieval by exact path and docid. No live notes are modified.

## Common fixes

- **`Collection not found: books,notes`**: collection names were comma-joined. Use repeated flags:
  `.agents/bin/qmd query "term" -c books -c notes`.
- **Book chunks appear in `notes` results**: verify `.agents/bin/qmd collection show notes` points at `vault/notes`
  and repair the registration before considering a rebuild.
- **Archive results appear unexpectedly**: run `.agents/bin/qmd collection exclude archive` and search archive only with `-c archive`.
- **No new notes appear**: run `.agents/bin/qmd update`; verify `.agents/bin/qmd collection show notes` points at `vault/notes`.
- **Semantic results are poor after ingest**: run `.agents/bin/qmd embed` after `.agents/bin/qmd update`.
