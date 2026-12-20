import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runBootstrap } from "./bootstrap.mjs";

test("doctor defers a missing optional qmd runtime and shows how to install it", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ttrpg-doctor-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, ".agents/node_modules"), { recursive: true });
  fs.writeFileSync(path.join(root, ".env"), "");
  fs.writeFileSync(path.join(root, ".env.example"), "");
  fs.writeFileSync(path.join(root, ".agents/env.sh"), [
    'QMD_CONFIG_DIR="$TTRPG_ROOT/index"',
    'XDG_CACHE_HOME="$TTRPG_ROOT/xdg"',
    'TTRPG_5ETOOLS_DIR="$TTRPG_ROOT/rules"',
    'TTRPG_QMD_BIN=""',
  ].join("\n"));

  const rows = [];
  const report = { header() {}, section() {}, row(...args) { rows.push(args); } };
  const manifest = { tool: [{ name: "qmd", install: false }] };
  runBootstrap(root, manifest, { apply: false }, report);
  const [status, , , hint] = rows.find(([, name]) => name === "qmd binary");
  assert.equal(status, "DEFERRED");
  assert.equal(hint, ".agents/cli/qmd/install.sh");
  assert.ok(!rows.some(([result]) => result === "FAIL"));
});
