import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const hasCorpus = fs.existsSync(path.join(root, ".cache/vendor/5etools/data/items-base.json"));

for (const [source, ruleset] of [["PHB", "2014"], ["XPHB", "2024"]]) {
  test(`item Markdown renders weapon properties from ${source} without a deferred crash`, {
    skip: hasCorpus ? false : "Run .agents/harness vendor sync 5etools for this integration test",
  }, () => {
    // Wait for process exit: 5etools reports missing property references on a
    // timer, so checking the returned Markdown alone would miss the failure.
    const result = spawnSync(path.join(root, ".agents/bin/query-5etools"), [
      "--entity-type", "item", "--name", "Longsword", "--source", source,
      "--prefer-ruleset", ruleset, "--output", "markdown", "--limit", "1",
    ], { cwd: root, encoding: "utf8", timeout: 30_000 });

    assert.equal(result.status, 0, result.stderr || String(result.error));
    assert.match(result.stdout, /#### Longsword/);
    assert.match(result.stdout, /versatile/i);
    assert.match(result.stdout, /1d8/);
    if (ruleset === "2024") assert.match(result.stdout, /Mastery:.*Sap/);
    assert.doesNotMatch(result.stderr, /not found|Error:/);
  });
}
