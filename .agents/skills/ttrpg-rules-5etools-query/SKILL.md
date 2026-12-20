---
name: ttrpg-rules-5etools-query
description: |
  Structured canonical D&D 5e queries over the local 5etools mirror. Use first
  for creature, spell, and item records, statblocks, spell/item text, and
  filterable CR/level/source/type/school/rarity lists. For other record types
  use ttrpg-rules-5etools-native.
---

# Structured 5etools queries

Use the local mirror first for creature, spell and item mechanics. For
classes, subclasses, feats, backgrounds and unsupported schema or renderer
questions, use `ttrpg-rules-5etools-native`. For references in books and notes,
use `ttrpg-vault-navigation` followed by `ttrpg-library-search`.

## Tool and CLI

Prefer the pi tool `query_5etools` when available. Use
`.agents/bin/query-5etools` from the repository root in any harness.
The CLI and pi extension share the query implementation and parameter
definitions in `.agents/cli/query-5etools/spec.mjs`.

CLI flags use kebab-case, e.g. `entityType` → `--entity-type` and
`preferRuleset` → `--prefer-ruleset`. Repeat flags for arrays, e.g.
`--type fey --type undead`. Run `.agents/bin/query-5etools --help` for the
full list.

## Examples

Use a name and a source together for a single statblock.

```bash
.agents/bin/query-5etools --entity-type creature --name goblin --source MM \
  --output markdown --limit 1
```

```text
query_5etools({ entityType: "creature", name: "goblin", source: ["MM"],
                output: "markdown", limit: 1 })
```

For groups, use the relevant structured filters.

```bash
.agents/bin/query-5etools --entity-type creature --cr 5..7 --type fey \
  --output summary
.agents/bin/query-5etools --entity-type spell --level 3 --class wizard \
  --school V --concentration --output summary
.agents/bin/query-5etools --entity-type item --rarity rare \
  --kind weapon --attunement --output summary
```

```text
query_5etools({ entityType: "creature", cr: "5..7", type: ["fey"] })
query_5etools({ entityType: "spell", level: "3", class: ["wizard"],
                school: ["V"], concentration: true })
query_5etools({ entityType: "item", rarity: ["rare"], kind: ["weapon"],
                attunement: true })
```

## Source and results

`preferRuleset` filters by the mirror's source eras. `2014` selects classic
sources and `2024` selects sources from the revised Player’s Handbook onward,
including supplements. The default `either` keeps both. For a specific book,
use `--source PHB` or `--source XPHB` (similarly `MM` / `XMM`, `DMG` / `XDMG`).
Check source and page before quoting.

Name searches match substrings and rank exact names first. The tool defaults
to 10 results and caps requests at 50. Narrow broad searches by source,
level, type or other filters. A truncated list cannot establish absence.

- `summary` gives a candidate list.
- `json` returns records with provenance. The CLI writes one returned record
  as an object, zero or multiple records as an array, and truncation notices
  to stderr.
- `markdown` uses native 5etools rendering when available.

## Missing mirror

The mirror requires an explicit `.agents/harness vendor sync 5etools` from the
project root. The query tool reports a missing checkout without downloading
anything. If the mirror is unavailable, use the book workflow above and
mention the limitation.
