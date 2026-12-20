# vault-sync

Use `.agents/bin/vault-sync` to inspect a Markdown note in
`imports/source-vault/` or copy it to a new file under `vault/notes/`.
The agent chooses the destination and handles any editorial work.

## Workflow

1. Load `ttrpg-vault-navigation` and `ttrpg-import-archive-vault` when the
   user asks for an archive promotion. Use `ttrpg-library-search` with
   `-c archive` to locate material if needed.
2. Inspect the candidate, then read the note. Decide whether to copy it,
   extract a fact, merge it into existing prep, or leave it in the archive.
3. For a copy, use `ttrpg-vault-authoring` to choose a destination. Reserve
   `vault/notes/sessions/` for `ttrpg-session-chronicle`. Avoid writing to
   the generated projections under `vault/notes/state/`.
4. Review the dry-run plan, especially where attachments will land. After
   copying, add appropriate frontmatter, body wikilinks and `## Connections`.

## Commands

Run from the repository root. The following example previews a single
promotion with attachments and then performs it. Omit `--copy-attachments`
from both commands for a note-only copy.

```bash
.agents/bin/vault-sync list --filter "*.md"

.agents/bin/vault-sync inspect \
  "imports/source-vault/messy/Lord Blackthorne.md"

.agents/bin/vault-sync copy \
  "imports/source-vault/messy/Lord Blackthorne.md" \
  "vault/notes/npcs/lord-blackthorne.md" \
  --copy-attachments --dry-run

.agents/bin/vault-sync copy \
  "imports/source-vault/messy/Lord Blackthorne.md" \
  "vault/notes/npcs/lord-blackthorne.md" \
  --copy-attachments
```

## What to expect

- `list` reports path, body line count, file size and title. Its glob
  matches the filename or repository-relative path.
- `inspect` reports metadata, headings, wikilinks, embeds and local
  Markdown images. The title comes from the first H1 or the filename.
- `copy` requires a source under the archive root and a new `.md` destination
  under the active notes root. It preserves the original and copies UTF-8
  text without changing frontmatter or links. Line endings may be normalized.
- `--copy-attachments` includes resolvable local non-Markdown files under
  the source note's directory. It preserves their relative paths beside the
  new note. Check references to files elsewhere separately.
- Existing note or attachment destinations cause the copy to fail.
  A dry run prints the plan without writing the note or attachments.

## Testing

Use the project's isolated environment from the repository root. The
tests use temporary archive and notes directories.

```bash
.agents/cli/vault-sync/.venv/bin/pytest .agents/cli/vault-sync/tests
```
