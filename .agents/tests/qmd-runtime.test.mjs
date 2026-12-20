import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const qmdDir = path.join(root, ".agents/cli/qmd");
const runtime = path.join(qmdDir, "node_modules");
const pinnedVersion = JSON.parse(fs.readFileSync(path.join(qmdDir, "package.json"), "utf8"))
  .dependencies["@tobilu/qmd"];

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ttrpg qmd test "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const rel of [".agents/env.sh", ".agents/env.fish", ".agents/bin/qmd"]) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.copyFileSync(path.join(root, rel), path.join(dir, rel));
  }
  return dir;
}

function run(dir, executable, args, overrides = {}) {
  return spawnSync(executable, args, {
    cwd: dir,
    encoding: "utf8",
    timeout: 60_000,
    env: { PATH: process.env.PATH, HOME: dir, TTRPG_ROOT: dir, TTRPG_ALLOW_HOST_CACHES: "0", ...overrides },
  });
}

function success(result) {
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}\n${result.error ?? ""}`);
  return result.stdout;
}

function localRuntime(dir) {
  fs.mkdirSync(path.join(dir, ".agents/cli/qmd"), { recursive: true });
  fs.symlinkSync(runtime, path.join(dir, ".agents/cli/qmd/node_modules"));
}

test("missing qmd preserves exit 127, gives one install hint, and sources under errexit", (t) => {
  const dir = fixture(t);
  const env = { PATH: "/usr/bin:/bin" };
  const output = success(run(dir, "bash", ["-c", "set -euo pipefail; source .agents/env.sh; echo OK"], env));
  assert.equal(output.trim(), "OK");
  for (const cmd of ["status", "search", "embed"]) {
    const result = run(dir, "bash", [".agents/bin/qmd", cmd], env);
    assert.equal(result.status, 127);
    assert.match(result.stderr, /\.agents\/cli\/qmd\/install\.sh/);
    assert.equal(result.stderr.trim().split("\n").length, 1);
    assert.doesNotMatch(result.stderr, /retrying/);
  }
});

test("external fallback skips wrapper symlinks and emits its install hint", (t) => {
  const dir = fixture(t);
  const external = path.join(dir, "external");
  const loop = path.join(dir, "loop");
  fs.mkdirSync(external);
  fs.mkdirSync(loop);
  fs.symlinkSync(path.join(dir, ".agents/bin/qmd"), path.join(loop, "qmd"));
  fs.writeFileSync(path.join(external, "qmd"), '#!/bin/sh\nprintf "external-runtime\\n"\n', { mode: 0o755 });
  fs.mkdirSync(path.join(dir, ".cache/index"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".cache/index/index.yml"), "collections: {}\n");
  const result = run(dir, "bash", [".agents/bin/qmd", "--version"], {
    PATH: `${dir}/.agents/bin/:${loop}:${external}:/usr/bin:/bin`,
  });
  assert.equal(success(result).trim(), "external-runtime");
  assert.match(result.stderr, /using external fallback/);
  assert.match(result.stderr, /install\.sh/);
});

test("the launcher isolates a host INDEX_PATH unless host caches are explicitly requested", (t) => {
  const dir = fixture(t);
  const bin = path.join(dir, ".agents/cli/qmd/node_modules/.bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, "qmd"), '#!/bin/sh\nprintf "%s\\n" "$INDEX_PATH"\n', { mode: 0o755 });
  fs.mkdirSync(path.join(dir, ".cache/index"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".cache/index/index.yml"), "collections: {}\n");
  const env = { INDEX_PATH: path.join(dir, "host.sqlite") };
  const args = [".agents/bin/qmd", "--version"];
  assert.equal(success(run(dir, "bash", args, env)).trim(), "");
  assert.equal(success(run(dir, "bash", args, { ...env, TTRPG_ALLOW_HOST_CACHES: "1" })).trim(), env.INDEX_PATH);
});

test("project runtime wins over PATH and works under bash, zsh and fish", {
  skip: !fs.existsSync(path.join(runtime, ".bin/qmd")),
}, (t) => {
  const dir = fixture(t);
  localRuntime(dir);
  for (const shell of ["bash", "zsh", "fish"]) {
    const probe = spawnSync(shell, ["--version"], { encoding: "utf8" });
    if (probe.error?.code === "ENOENT") { t.diagnostic(`${shell}: not installed`); continue; }
    const script = shell === "fish"
      ? "source .agents/env.fish; echo $TTRPG_QMD_BIN; qmd --version"
      : 'source .agents/env.sh; printf "%s\\n" "$TTRPG_QMD_BIN"; qmd --version';
    const output = success(run(dir, shell, ["-c", script]));
    assert.match(output, /\.agents\/cli\/qmd\/node_modules\/\.bin\/qmd/);
    assert.equal(output.trim().split("\n").at(-1).split(" ")[1], pinnedVersion);
  }
});

test("isolated index retains exact paths and excludes archive/transcripts by default", {
  skip: !fs.existsSync(path.join(runtime, ".bin/qmd")),
}, (t) => {
  const dir = fixture(t);
  localRuntime(dir);
  const files = {
    "vault/notes/Letter_a.md": "---\nqmd:\n  metadata:\n    status: canon\n---\n# Letter A\n\nSilverbeacon underscore\n",
    "vault/notes/Letter-a.md": "---\nstatus: canon\n---\n# Letter B\n\nSilverbeacon hyphen\n",
    "vault/notes/Карта & 20%.md": "# Карта\n\nSilverbeacon unicode path\n",
    "vault/library/books/book/01-chapter.md": "# Chapter\n\nSilverbeacon book\n",
    "imports/source-vault/legacy.md": "# Legacy\n\nSilverbeacon archive\n",
    "vault/transcripts/session/01.md": "# Transcript\n\nSilverbeacon speech\n",
    "vault/transcripts/_lexicon.yaml": "names: preserved\n",
  };
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  }
  const qmd = (...args) => success(run(dir, "bash", [".agents/bin/qmd", ...args]));
  qmd("update");
  const results = JSON.parse(qmd("search", "Silverbeacon", "--json", "-n", "20"));
  assert.equal(results.length, 4);
  assert(results.every((r) => /^qmd:\/\/(notes|books)\//.test(r.file)));
  const speech = JSON.parse(qmd("search", "Silverbeacon", "-c", "transcripts", "--json"));
  assert.equal(speech.length, 1);
  assert.match(qmd("get", speech[0].docid), /Silverbeacon speech/);
  const filtered = JSON.parse(qmd("search", "Silverbeacon", "-c", "notes", "--json",
    "--filter", JSON.stringify({ field: "status", operator: "eq", value: "canon" })));
  assert.deepEqual(filtered.map((r) => r.file), ["qmd://notes/Letter_a.md"]);
  assert.match(qmd("get", "qmd://notes/Карта & 20%.md"), /unicode path/);
  assert.match(qmd("get", "qmd://notes/Letter_a.md"), /underscore/);
  assert.match(qmd("get", "qmd://notes/Letter-a.md"), /hyphen/);
  const combined = JSON.parse(qmd("search", "Silverbeacon", "-c", "notes", "-c", "books", "--json", "-n", "20"));
  assert.equal(combined.length, 4);
  const collectionPath = success(run(dir, "bash", ["-c", 'source .agents/env.sh; _ttrpg_qmd_collection_path notes']));
  assert.equal(collectionPath.trim(), path.join(dir, "vault/notes"));
  for (const [rel, content] of Object.entries(files)) {
    assert.equal(fs.readFileSync(path.join(dir, rel), "utf8"), content);
  }
  fs.unlinkSync(path.join(dir, "vault/notes/Letter_a.md"));
  qmd("update");
  const remaining = JSON.parse(qmd("search", "Silverbeacon", "-c", "notes", "--json"));
  assert.deepEqual(remaining.map((r) => r.file).sort(), ["qmd://notes/Letter-a.md", "qmd://notes/Карта & 20%.md"]);
});
