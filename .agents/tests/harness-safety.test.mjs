import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { orphanedArtifacts, syncClaudeSkills, writePlan } from "../harness-lib/sync.mjs";

const agents = fileURLToPath(new URL("../", import.meta.url));

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ttrpg-harness-safety-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, ".agents", "skills"), { recursive: true });
  return root;
}

test("adapter preflight refuses file and parent links before writing the first output", t => {
  const root = fixture(t);
  const original = path.join(root, "user-data");
  fs.writeFileSync(original, "untouched");
  fs.mkdirSync(path.join(root, ".pi/agents"), { recursive: true });
  fs.symlinkSync(original, path.join(root, ".pi/agents/researcher.md"));
  fs.symlinkSync(root, path.join(root, ".pi/workflows"), "dir");
  fs.symlinkSync("absent", path.join(root, "dangling"));
  for (const rel of [".pi/agents/researcher.md", ".pi/workflows/user-data", "dangling", "../outside"]) {
    assert.throws(() => writePlan(root, [
      { rel: "early", contents: "should not exist" }, { rel, contents: "replacement" },
    ]), /symlinked|outside project/);
    assert.equal(fs.existsSync(path.join(root, "early")), false);
    assert.equal(fs.readFileSync(original, "utf8"), "untouched");
  }
  assert.equal(fs.existsSync(path.join(root, "absent")), false);
});

test("orphan discovery never traverses a symlinked parent", t => {
  const root = fixture(t);
  fs.mkdirSync(path.join(root, "external/prompts"), { recursive: true });
  fs.writeFileSync(path.join(root, "external/prompts/keep.md"), "local prompt");
  fs.symlinkSync("external", path.join(root, ".pi"), "dir");
  assert.deepEqual(orphanedArtifacts(root, []), []);
});

test("Claude skill symlinks are maintained inside a real adapters directory only", t => {
  const root = fixture(t);
  fs.mkdirSync(path.join(root, ".agents/skills/example"));
  fs.writeFileSync(path.join(root, ".agents/skills/example/SKILL.md"), "# Example");
  const dir = path.join(root, ".claude/skills");
  fs.mkdirSync(path.dirname(dir));
  fs.symlinkSync(root, dir, "dir");
  assert.throws(() => syncClaudeSkills(root, { apply: true }), /symlinked/);
  assert.throws(() => writePlan(root, [{ rel: "early", contents: "" }]), /symlinked/);
  assert.equal(fs.existsSync(path.join(root, "early")), false);
  assert.equal(fs.existsSync(path.join(root, "example")), false);
  fs.unlinkSync(dir);
  assert.equal(syncClaudeSkills(root, { apply: true })[0].state, "created");
  assert.equal(syncClaudeSkills(root, { apply: true })[0].state, "unchanged");
  assert.equal(fs.realpathSync(path.join(dir, "example")), path.join(root, ".agents/skills/example"));
});

test("the isolated Pi launcher keeps its profile even if dotenv selects another one", t => {
  const root = fixture(t);
  for (const rel of ["bin/pi", "scripts/pi-isolated.sh", "env.sh"]) {
    fs.cpSync(path.join(agents, rel), path.join(root, ".agents", rel));
  }
  fs.writeFileSync(path.join(root, ".env"), "PI_CODING_AGENT_DIR=/unexpected\n");
  fs.writeFileSync(path.join(root, "pi"), '#!/bin/sh\nprintf "%s" "$PI_CODING_AGENT_DIR"\n', { mode: 0o755 });
  const run = (rel, overrides) => execFileSync(path.join(root, ".agents", rel), [], {
    cwd: root, encoding: "utf8", env: { HOME: root, PATH: root + ":/usr/bin:/bin", ...overrides },
  });
  assert.equal(run("scripts/pi-isolated.sh"), path.join(root, ".pi-home"));
  assert.equal(run("bin/pi", { PI_CODING_AGENT_DIR: "/explicit" }), "/explicit");
  assert.equal(run("bin/pi"), "/unexpected");
});

test("vendor update rejects options and malformed refs before editing TOML", t => {
  const root = fixture(t);
  const cli = path.join(root, ".agents/harness");
  fs.copyFileSync(path.join(agents, "harness"), cli);
  fs.cpSync(path.join(agents, "harness-lib"), path.join(root, ".agents/harness-lib"), { recursive: true });
  fs.symlinkSync(path.join(agents, "node_modules"), path.join(root, ".agents/node_modules"), "dir");
  const file = path.join(root, ".agents/manifest.toml");
  const original = '[[vendor]]\nname = "test"\nref = "v1"\n';
  fs.writeFileSync(file, original);
  const update = ref => spawnSync(process.execPath, [cli, "vendor", "update", "test", ref], {
    cwd: root, encoding: "utf8", env: { PATH: process.env.PATH, HOME: root },
  });
  for (const ref of ["", "--dry-run", "foo..bar", 'foo"bar', "a\nb", "a\\b", "+ref", "ref:target"]) {
    const result = update(ref);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(fs.readFileSync(file, "utf8"), original);
  }
  for (const ref of ["v2.42.0", "release/one", "9aa3ef7ccce5bdc332cf05a44139266082522db9"]) {
    const result = update(ref);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(file, "utf8"), original.replace("v1", ref));
  }
});
