---
name: ttrpg-library-search
description: |
  Hybrid qmd search across ingested books, active vault notes, optional legacy
  archive prose, and — only on explicit request — rendered session transcripts.
  Use for "find/remember/where is this discussed" tasks whose answer is a
  passage, scene, lore note, campaign note, or something said at the table. For
  canonical creature/spell/item/class mechanics, query 5etools first.
---

# ttrpg-library-search

## When to use this skill

Use it for **prose lookup** — anywhere the answer is a passage, scene, statblock,
or note rather than a structured record. Examples:

- "Where is the *mind flayer* discussed in my supplements?"
- "Find every read-aloud about a forest at night."
- "Which adventures have a haunted lighthouse?"
- "Did I write notes about the Blackthorne family already?"

**Use `ttrpg-rules-5etools-query` + `query_5etools` first** when the question is a structured canonical filter:
"every CR 5–7 fey in MM", "all 3rd-level evocation spells", "rare weapons".
Use `ttrpg-rules-5etools-native` for class/subclass/feat/background records.

## Four collections, one tool

| Collection | What's in it | When to query |
|---|---|---|
| `books` | Ingested PDFs under `vault/library/books/` | "find … in my books" |
| `notes` | Active authored notes under `vault/notes/` | "did I already write …" |
| `archive` | Optional read-only legacy vault under `imports/source-vault/` | only when user explicitly asks for old notes |
| `transcripts` | Rendered session transcripts under `vault/transcripts/` | only when the user explicitly wants what was *said at the table* |

Start with `books` for library questions or `notes` for campaign questions.
Use a separate `-c` for each collection. Add `archive` only on explicit request.
Across multiple collections, increase `-n` or run separate searches when a
larger collection dominates the results.

### `transcripts` — what was SAID, not what is TRUE

`transcripts` is **excluded from default search** and must be requested by name
(`-c transcripts`). That exclusion is deliberate: prep and lore retrieval must
never be polluted with hours of verbatim table speech, most of which is jokes,
rules arguments, and out-of-character chatter.

- `notes` contains canon, drafts and prep. Check the note's status and provenance
  before treating it as established campaign truth.
- `transcripts` answers **"what was said at the table"** — verbatim speech, with
  a timestamp and a speaker, adjudicating nothing.

When the two disagree, that is a **contradiction finding for the owner**:
surface both, cite each, and let them decide. Never silently prefer the
transcript over canon, and never silently prefer canon over a recording.

```bash
# Explicit, and only when the question is about table speech
.agents/bin/qmd search "некромантия Вазгар" -c transcripts
.agents/bin/qmd get 'qmd://transcripts/session-id/01-000-015.md:40:15'  # substitute the returned URI and line window
```

Quote as `[hh:mm:ss] **Speaker**: …`. If the question already gives a speaker or
a time window, `.agents/bin/session-ingest grep` is cheaper and exact — see
`ttrpg-session-ingest`. Never `cat`/Read a rendered chunk and never paste one
into the response: a single chunk is ~15 minutes of speech.

## Optional frontmatter scout

`vault_frontmatter` (pi tool; `.agents/bin/vault-frontmatter` elsewhere) is a
read-only scout for YAML/frontmatter facets in
`vault/notes/` and `vault/library/books/`. Use it to narrow the search and then
read the text for evidence. QMD 2.9's `--filter` reads explicitly declared
`qmd.metadata` fields only. Ordinary top-level YAML such as `status`, `type`,
`tags` and page numbers still needs the frontmatter scout. A qmd metadata
query can miss those documents.

Good uses:

- Broad/thematic requests where tags or structural fields may narrow the first pass
  ("horror advice in Heroes of Horror", "all session notes still draft").
- Browsing a named ingested book before searching: `values field=tags`,
  `fields`, or page/section filters.
- Finding candidate files by exact metadata: `tags`, `type`, `status`, `source`,
  `book`, `section`, `page_start`, `page_end`, `system`/`systems`.
- `inspect` instead of a head/read command when you only need frontmatter, title,
  qmd URI, page range, tags, type/status/source, or a tiny preview.

Skip it when:

- The user asks for an exact proper noun, named item, named NPC, or named chapter;
  start with `.agents/bin/qmd search`.
- The user asks for canonical creature/spell/item mechanics; use 5etools first.
- Metadata would be likely to hide relevant material. Missing tags/frontmatter never
  means the content is absent.

After `vault_frontmatter find` returns candidates, **read or `.agents/bin/qmd get` the actual
files before quoting or summarizing**. Combine tag/frontmatter candidates with qmd
hits when recall matters.

Example broad workflow:

```text
1. vault_frontmatter values {collection: books, book: heroes-of-horror, field: tags}
2. vault_frontmatter find {book: heroes-of-horror, match: any, filters: tags contains gm-advice/horror/encounter}
3. .agents/bin/qmd query "dread suspense mood isolation horror adventure" -c books
4. .agents/bin/qmd get/read the strongest union of hits before synthesizing
```

## Modes

qmd supports three search modes. Pick the cheapest one that answers the question:

1. **`.agents/bin/qmd search <terms>`** — BM25 keyword search. Fast and cheap.
   First choice for proper-noun lookups ("Vecna", "Dunemark", "Blackthorne").
2. **`.agents/bin/qmd query "<question>"`** — hybrid search with query expansion + vector + rerank.
   Use for fuzzy semantic questions where keywords aren't obvious, or after BM25 misses.
3. **`.agents/bin/qmd vsearch "<phrase>"`** — pure vector. Rarely the best choice; reach
   for it only when keyword search misses and the question is conceptual.

After a hit, **always use `.agents/bin/qmd get`** before quoting or summarizing.
Use the returned `qmd://` URI for an exact source path or quote the `#`-prefixed
docid so the shell won't treat it as a comment. A suffix such as `:40:15`
retrieves 15 lines starting at line 40. Use a short window for transcripts.

## Known-path scoping

To search within a known book or notes folder, query its collection and
retain only hits with the matching qmd URI prefix.

```bash
collection="books"
book_slug="the-pit-in-the-forest-v1-2-basic-bx"
.agents/bin/qmd search "charcoal burners" -c "$collection" --all --json \
  | jq --arg p "qmd://$collection/$book_slug/" '[.[]|select(.file|startswith($p))]'
```

Verify paths with `.agents/bin/qmd ls <collection>/<path>`. Use the same guard for hybrid
queries, raising candidate/result limits because filtering happens after
retrieval. Book slugs are indexed in generated frontmatter and may improve
lexical recall; note filenames and folder names are not exact search filters.
Always `.agents/bin/qmd get` retained hits. For absence claims, read the scoped files—search
alone is not proof of absence. Do not create overlapping collections for paths.

## Concrete invocations

```bash
# Cheap keyword pass first
.agents/bin/qmd search "mind flayer ceremorphosis" -c books

# Hybrid/semantic pass when keywords are vague
.agents/bin/qmd query "scene where players are interrogated by guards" -c books

# Combine collections by repeating -c; comma-joined names are invalid
.agents/bin/qmd query "Dunemark" -c books -c notes

# Read a hit using the docid from the search output
.agents/bin/qmd get '#abc123'
```

If nothing relevant is returned, **say so** rather than fabricating. Suggest the
user might need to ingest the relevant book.

## Index location & freshness

The index lives at `.cache/xdg/qmd/index.sqlite`, with collection config at
`.cache/index/index.yml`. Preserve the model store at `.cache/xdg/qmd/models/`
and the other heavyweight caches. Use `.agents/bin/qmd` in every harness,
including pi's noninteractive mode. After a book ingest, follow the CLI's
ordered `next_steps`. After large note edits, refresh with `.agents/bin/qmd update`.

For major moves/deletions, stale results, collection path problems, duplicated book chunks,
or full rebuilds, read `ttrpg-system-qmd-maintenance`.

## Don't

- Don't paste a 10-page chunk into the response. Summarize, cite the doc-id,
  and offer to pull more if needed.
- Don't claim something "isn't in the books" without trying both `query` and
  `search`. They surface different things.
- Don't add `-c transcripts` to a prep or lore search, and don't quote table
  speech as campaign fact. It is excluded from default search on purpose.
