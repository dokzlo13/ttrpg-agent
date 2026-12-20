import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { vendorSync, vendorStatus } from "./vendor.mjs";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ttrpg-vendor-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const remote = path.join(root, "remote");
  fs.mkdirSync(remote);
  const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git(remote, "init", "--quiet");
  git(remote, "config", "user.name", "Test");
  git(remote, "config", "user.email", "test@example.invalid");
  fs.writeFileSync(path.join(remote, "source.txt"), "old\n");
  git(remote, "add", ".");
  git(remote, "commit", "--quiet", "-m", "initial");
  git(remote, "tag", "v1");
  const vendor = { name: "test", repo: remote, ref: "v1", dest: "vendor" };
  const rows = [];
  const report = { section() {}, row(...args) { rows.push(args); } };
  return { root, remote, dir: path.join(root, "vendor"), vendor, manifest: { vendor: [vendor] }, report, rows, git };
}

test("sync fetches a newly published tag even when automatic tag fetching is disabled", t => {
  const f = fixture(t);
  vendorStatus(f.root, f.manifest, f.report);
  assert.equal(f.rows.at(-1)[0], "DEFERRED");
  vendorSync(f.root, f.manifest, "test", f.report);
  f.git(f.dir, "config", "remote.origin.tagOpt", "--no-tags");
  fs.writeFileSync(path.join(f.remote, "source.txt"), "new\n");
  f.git(f.remote, "commit", "--quiet", "-am", "new version");
  f.git(f.remote, "tag", "v2");
  f.vendor.ref = "v2";
  vendorStatus(f.root, f.manifest, f.report);
  const [status, , detail, hint] = f.rows.at(-1);
  assert.equal(status, "FAIL");
  assert.match(detail, /v2 not fetched/);
  assert.equal(hint, ".agents/harness vendor sync test");
  vendorSync(f.root, f.manifest, "test", f.report);
  assert.equal(f.git(f.dir, "rev-parse", "HEAD"), f.git(f.remote, "rev-parse", "v2"));
  assert.equal(fs.readFileSync(path.join(f.dir, "source.txt"), "utf8"), "new\n");
  vendorStatus(f.root, f.manifest, f.report);
  assert.equal(f.rows.at(-1)[0], "PASS");
});

test("sync preserves non-repository files at the destination", t => {
  const f = fixture(t);
  fs.mkdirSync(f.dir);
  const file = path.join(f.dir, "keep.txt");
  fs.writeFileSync(file, "irreplaceable");
  assert.throws(() => vendorSync(f.root, f.manifest, "test", f.report), /non-empty vendor/);
  assert.equal(fs.readFileSync(file, "utf8"), "irreplaceable");
});

test("sync preserves local modifications instead of carrying them into a new pin", t => {
  const f = fixture(t);
  vendorSync(f.root, f.manifest, "test", f.report);
  const file = path.join(f.dir, "source.txt");
  fs.writeFileSync(file, "local edit");
  assert.throws(() => vendorSync(f.root, f.manifest, "test", f.report), /modified vendor/);
  assert.equal(fs.readFileSync(file, "utf8"), "local edit");
});

test("failed builds fail sync and never report build complete", t => {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.root, ".agents"));
  fs.writeFileSync(path.join(f.root, ".agents/env.sh"), "return 0\n");
  f.vendor.build = "exit 19";
  assert.throws(() => vendorSync(f.root, f.manifest, "test", f.report));
  assert.ok(!f.rows.some(row => row[2] === "build complete"));
});

test("builders receive the selected pin and destination", t => {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.root, ".agents"));
  fs.writeFileSync(path.join(f.root, ".agents/env.sh"), "return 0\n");
  f.vendor.build = 'test "$VENDOR_REF" = v1 && test "$PWD" = "$VENDOR_DIR"';
  vendorSync(f.root, f.manifest, "test", f.report);
  assert.equal(f.rows.at(-1)[2], "build complete");
});

test("sync rejects builders which silently restore an obsolete pin", t => {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.root, ".agents"));
  fs.writeFileSync(path.join(f.root, ".agents/env.sh"), "return 0\n");
  fs.writeFileSync(path.join(f.remote, "source.txt"), "new\n");
  f.git(f.remote, "commit", "--quiet", "-am", "new version");
  f.git(f.remote, "tag", "v2");
  f.vendor.ref = "v2";
  f.vendor.build = "git checkout --quiet --detach v1";
  assert.throws(() => vendorSync(f.root, f.manifest, "test", f.report), /build changed/);
  assert.ok(!f.rows.some(row => row[2] === "build complete"));
});
