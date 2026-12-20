# query-5etools

The project exposes two ways to query the pinned mirror.

- `query_5etools` — the pi tool registered by `.pi/extensions/query-5etools/`
- `.agents/bin/query-5etools` — the hermetic CLI available in every harness

Both consume the same `spec.mjs` parameter definitions and share the query code.

## Setup and checks

Use Node.js 24 or newer. From the repository root, fetch the mirror explicitly
and run the integration tests. The tests skip if the mirror is missing.

```bash
.agents/harness vendor sync 5etools
node --test .agents/cli/query-5etools/*.test.mjs
.agents/bin/query-5etools --help
```

## Scope

Read structured creature, spell and item records from `$TTRPG_5ETOOLS_DIR`
(default `.cache/vendor/5etools`). Use `--source` to select exact books.
`--prefer-ruleset` filters by source era (`2014`, `2024` or `either`) using
5etools' `SourceUtil.isClassicSource`.

For classes, feats and other records outside these three types, use
`ttrpg-rules-5etools-native`. Its Node snippets share the tool's
`initialize5etools()` function, which loads the mirror's JS helpers and
patches JSON loading once per process.

## Output

- `summary` lists candidates.
- `json` returns records with provenance. The CLI returns an object for one
  result and an array otherwise. Truncation notices go to stderr.
- `markdown` uses the mirror's native Markdown exporter for creatures and
  compact renderers for spells and items. Item rendering falls back to a
  summary on a renderer exception.

The spell loader adds class lists. Item queries initialize the native
property and type tables before filtering or rendering.
