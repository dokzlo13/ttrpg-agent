# /cleanup

You are handling a potentially destructive data cleanup request. Check
`ttrpg-vault-navigation` for data boundaries before inventory. Follow
`ttrpg-system-data-cleanup` for scope, confirmation and execution.

Do **not** delete anything just because this prompt was invoked.

1. Determine the intended scope from the user's input, if possible. **The skill's
   scope table is authoritative** — read it rather than trusting this summary:

   | Scope | Deletes |
   |---|---|
   | `search-index` | `.cache/xdg/qmd/index.sqlite{,-shm,-wal}`, named files only |
   | `all-index-caches` | the above plus `.cache/index/index.yml` |
   | `active-notes` | Selected content in `vault/notes/`. Played-session records require explicit scope. |
   | `ingested-books` | generated folders in `vault/library/books/` |
   | `book-ingest-backups` | stale `.<slug>.<timestamp>.bak` artifacts |
   | `vault-content` | active vault content, preserving `vault/.obsidian/`, `vault/notes/sessions/` and `vault/transcripts/` |
   | `imports-books` | source PDFs/EPUBs in `imports/books/` |
   | `imports-source-vault` | legacy archive import |
   | `imports-fvtt-data` | Foundry exports in `imports/fvtt-data/` |
   | `imports-all` | the three `imports/` scopes above |
   | `transcripts-rendered` | Explicitly inventoried rendered session directories with valid IDs only. Preserve unrelated folders and links. |
   | `session-derived` | Named derived sidecars under `.cache/sessions/<id>/`. Preserve the adoption link, freeze record and scratch datasets. |
   | `session-audio-prune` | Use `.agents/bin/session-ingest prune --session <id> --dry-run` first. Only decoded PCM and extracted audio are reclaimable. Preserve the STT cache and source archive. |
   | `session-corpus:<id>` | **nuclear, double confirmation** — one session's dataset *including* `source/`, its sidecars, and its rendered transcript |
   | `full-data-reset` | `vault-content` + `imports-all` + `all-index-caches` |
   | `custom-paths` | only explicit allowed paths under the data roots |
   | `vendor-checkouts` | **opt-in only**, one named vendor under `.cache/vendor/` |
   | `tool-environments` | **opt-in only**, `.agents/cli/*/.venv` and `node_modules` |

   Four things this prompt must never get wrong:
   - There is **no** `imports-5etools` scope. The 5etools mirror is a pinned
     vendor checkout, not user imports; removing it is `vendor-checkouts`, and
     it is never implied by `imports-all` or `full-data-reset`.
   - The qmd index lives *beside* the 2.2 GB model store in `.cache/xdg/qmd/`.
     Index scopes delete **named files**, never that directory.
   - `.cache/sessions/datasets/*/source/` (the original Craig archive, which
     Craig expires and nobody can re-download) and
     `vault/transcripts/_speakers.yaml` / `_lexicon.yaml` are refused under
     **every** scope, `custom-paths` included. The one exception is
     `session-corpus:<id>` for the archive; the two `_*.yaml` files have no
     deletion path at all.
   - Preserve scratch runs linked to active or historical adoptions.
     Promotion keeps datasets at their existing paths. Preserve played-session
     records in `vault/notes/sessions/` unless the user names the exact note
     and confirms it. No session scope is part of
     `full-data-reset`. Never `rm` inside a dataset directory — space comes back
     through `.agents/bin/session-ingest prune`, and if it refuses, that is the
     answer.
2. If the scope is missing or ambiguous, ask the user to choose one or more scopes. Do not proceed.
3. Inventory the target paths with non-destructive commands and summarize what will be deleted and preserved. Record the size of the expensive class before and after.
4. Ask for an exact confirmation phrase like `CONFIRM CLEANUP <scope>`.
   `session-corpus:<id>` needs a **second**, separate acknowledgement in the
   user's own words that the source recording is gone for good — never accept
   both in the same message.
5. Only after exact confirmation, execute the matching destructive command pattern from `ttrpg-system-data-cleanup` as its own shell command. Verify the repository root and write the complete inventory to a private manifest in `/tmp` first. Abort before deletion if any check or write fails or the targets differ from the approved list.
6. Recreate the expected structure with `source ./.agents/env.sh` before any qmd work; do not hand-write a `mkdir -p` list and do not rely on tracked placeholder files.
7. Refresh qmd in a separate shell command when relevant. If qmd fails, inspect/report; do not rerun destructive cleanup without fresh confirmation.
8. Report the manifest path in `/tmp` and verify all protected data outside the confirmed scope. On WSL, distinguish free space inside Linux from Windows space actually recovered. The VHDX may remain large. Leave shutdown and compaction to the owner.

User input: $@
