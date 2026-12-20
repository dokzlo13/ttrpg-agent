import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { initialize5etools, query5etools } from "./query-5etools.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const hasCorpus = fs.existsSync(path.join(root, ".cache/vendor/5etools/data/items-base.json"));
const corpus = { skip: hasCorpus ? false : "Run .agents/harness vendor sync 5etools for this integration test" };

function runCli(...args) {
  const result = spawnSync(path.join(root, ".agents/bin/query-5etools"), args,
    { cwd: root, encoding: "utf8", timeout: 30_000 });
  assert.equal(result.status, 0, result.stderr || String(result.error));
  assert.doesNotMatch(result.stderr, /not found|Error:/);
  return result;
}

for (const [source, ruleset] of [["PHB", "2014"], ["XPHB", "2024"]]) {
  test(`item Markdown renders weapon properties from ${source} without a deferred crash`, corpus, () => {
    // Wait for process exit: 5etools reports missing property references on a
    // timer, so checking the returned Markdown alone would miss the failure.
    const result = runCli(
      "--entity-type", "item", "--name", "Longsword", "--source", source, "--kind", "weapon",
      "--prefer-ruleset", ruleset, "--output", "markdown", "--limit", "1",
    );
    assert.match(result.stdout, /#### Longsword/);
    assert.match(result.stdout, /versatile/i);
    assert.match(result.stdout, /1d8/);
    if (ruleset === "2024") assert.match(result.stdout, /Mastery:.*Sap/);
  });
}

test("truncated CLI JSON remains machine-readable", corpus, () => {
  const { stdout, stderr } = runCli("--name", "Goblin", "--source", "MM", "--limit", "1", "--output", "json");
  assert.equal(JSON.parse(stdout).name, "Goblin");
  assert.match(stderr, /truncated/);
});

test("creatures support every listed size and alternative type", corpus, async () => {
  const byType = await query5etools({ type: ["fey"] });
  assert.ok(byType.totalMatches > 0);
  const familiar = await query5etools({ name: "Battle Familiar", source: ["AU"], type: ["fey"] });
  assert.equal(familiar.returnedCount, 1);
  const archmage = await query5etools({ name: "Archmage", source: ["XMM"], size: ["medium"] });
  assert.match(archmage.text, /Small or Medium/);
  const goblin = await query5etools({ name: "Goblin", source: ["MM"], size: ["S"], limit: 1, output: "markdown" });
  assert.match(goblin.text, /## Goblin/);
});

test("spell filters read native durations, classes and source eras", corpus, async () => {
  const haste = await query5etools({
    entityType: "spell", name: "Haste", source: ["XPHB"], class: ["wizard"], concentration: true,
  });
  assert.match(haste.text, /Haste.*concentration/);
  const spell = { entityType: "spell", name: "Cacophonic Shield", source: ["FRHoF"], school: ["evo"] };
  assert.equal((await query5etools({ ...spell, preferRuleset: "2014" })).totalMatches, 0);
  assert.match((await query5etools({ ...spell, preferRuleset: "2024", output: "markdown" })).text,
    /#### Cacophonic Shield/);
});

test("source-qualified item types distinguish ammunition, armor, and rings", corpus, async () => {
  const items = (name, kind, source = "XPHB") => query5etools({ entityType: "item", name, kind: [kind], source: [source] });
  assert.equal((await items("Arrow", "armor")).totalMatches, 0);
  assert.match((await items("Arrow", "ammunition")).text, /Arrow/);
  assert.match((await items("Plate Armor", "armor")).text, /Plate Armor/);
  assert.match((await items("Ring of Spell Storing", "ring", "XDMG")).text, /Ring of Spell Storing/);
});

test("the native skill selects Paladin features by class source and level", corpus, async () => {
  const { repoRoot, DataUtil } = await initialize5etools();
  const data = await DataUtil.loadJSON(path.join(repoRoot, "data/class/class-paladin.json"));
  const level5 = source => data.classFeature
    .filter(f => f.className === "Paladin" && f.classSource === source && f.level === 5)
    .map(f => f.name);
  assert.deepEqual(level5("PHB"), ["Extra Attack"]);
  assert.deepEqual(level5("XPHB").sort(), ["Extra Attack", "Faithful Steed"]);
});
