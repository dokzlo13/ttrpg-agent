---
name: ttrpg-rules-5etools-native
description: |
  Native 5etools JS workflow for records outside query_5etools, such as classes,
  subclasses, feats and backgrounds, or for edition and renderer details.
---

# Native 5etools records

For creature, spell and item lookups start with `ttrpg-rules-5etools-query`.
Use this skill when the query tool lacks a record type or field you need.
Treat the pinned mirror at `$TTRPG_5ETOOLS_DIR` as read-only. If it is absent,
the project command to fetch it is `.agents/harness vendor sync 5etools`.

## Read a class progression

Run a short, standalone Node process from the repository root. Reuse the query
tool's initializer so renderer imports and the JSON loader match the pinned
mirror. Change the working directory **inside that process** before calling
native loaders. Their indexes, cross-references and item type tables use
paths relative to the mirror.

```bash
node --input-type=module <<'EOF'
import { initialize5etools } from "./.agents/cli/query-5etools/query-5etools.js";
const { repoRoot, DataUtil, Parser } = await initialize5etools();
process.chdir(repoRoot);
const data = await DataUtil.loadJSON("data/class/class-paladin.json");
for (const source of ["PHB", "XPHB"]) {
  const features = data.classFeature.filter(f =>
    f.className === "Paladin" && f.classSource === source && f.level === 5);
  console.log(source, features.map(f => [f.name, Parser.sourceJsonToFull(f.source), f.page]));
}
EOF
```

The `classFeatures` array contains a flat list of references. Its index is
unrelated to class level. Use `classFeature` records for level and text.
Check both `classSource` (which version of the class) and `source` (where the
feature is printed). For optional features, check which references the
requested class grants. For subclasses use `subclassFeature` and also match
`subclassShortName` and `subclassSource`. Cite the source file, source code and
page when available.

## Native loaders and Markdown

For cross-record work use the same initializer. Loading all spells adds
class lists that a raw spell JSON file can lack. Loading the item reference
tables before rendering prevents errors that may otherwise appear on a
later timer.

```bash
node --input-type=module <<'EOF'
import { initialize5etools } from "./.agents/cli/query-5etools/query-5etools.js";
const { repoRoot, DataUtil, Renderer, RendererMarkdown } = await initialize5etools();
process.chdir(repoRoot);
const spells = await DataUtil.spell.pLoadAll();
const spell = spells.find(s => s.name === "Fireball" && s.source === "XPHB");
console.log(RendererMarkdown.spell.getCompactRenderedString(spell));

const monsters = await DataUtil.monster.pLoadAll();
const monster = monsters.find(m => m.name === "Goblin" && m.source === "MM");
console.log(await RendererMarkdown.exporting.pGetMarkdownDoc({ ents: [monster], prop: "monster" }));

const { baseitem } = await DataUtil.loadJSON("data/items-base.json");
const weapon = baseitem.find(i => i.name === "Longsword" && i.source === "XPHB");
await Renderer.item.pPopulatePropertyAndTypeReference();
console.log(RendererMarkdown.item.getCompactRenderedString(weapon));
EOF
```

Inspect the pinned data for exact fields. Useful helpers include
`Parser.monTypeToFullObj(type)`, `Parser.sizeAbvToFull(size)`,
`Parser.alignmentListToFull(alignment)`, `Parser.spLevelSchoolMetaToFull(level, school, meta, subschools)`,
and `DataUtil.itemType.unpackUid(type)` for source-qualified item types.
Promote recurring queries to the shared query tool and spec.
