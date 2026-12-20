import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { BANNER, orphanedArtifacts } from "../harness-lib/sync.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");
const spec = JSON.parse(read(".agents/chains/creative-brainstorm/spec.json"));
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const workflow = new AsyncFunction("args", "runs", read(".pi/workflows/creative-brainstorm.js"));

test("Pi gives each ideator one lens and the curator only the brief and candidates", async () => {
  const task = "Keep $& and $' literal, including {task}.";
  let curated = false;
  const result = await workflow({ task }, {
    async all(children) {
      assert.deepEqual(children.map(c => c.key), spec.lenses.map(l => l.id));
      return children.map((child, i) => {
        assert.equal(child.agent, spec.personas.ideator.name);
        assert.ok(child.task.includes(task));
        assert.deepEqual(spec.lenses.filter(l => child.task.includes(l.title)), [spec.lenses[i]]);
        const contract = child.outputSchema.properties.candidates;
        assert.deepEqual(contract.items.required, spec.candidateFields);
        assert.equal(contract.minItems, spec.candidatesMin);
        assert.equal(contract.maxItems, spec.candidatesMax);
        return { ok: true, runId: "private-run", structuredOutput: { candidates: [`proposal-${i}`] } };
      });
    },
    async run(key, child) {
      assert.equal(key, "curation");
      assert.equal(child.agent, spec.personas.curator.name);
      assert.ok(child.task.includes(task));
      assert.ok(child.task.includes(spec.curatorTask));
      assert.ok(!child.task.includes("private-run"));
      for (const [i, lens] of spec.lenses.entries()) {
        assert.ok(child.task.includes(`proposal-${i}`));
        assert.ok(!child.task.includes(lens.id));
        assert.ok(!child.task.includes(lens.title));
      }
      curated = true;
      return { ok: true, output: "shortlist" };
    },
  });
  assert.ok(curated);
  assert.equal(result, "shortlist");
});

test("Pi refuses empty briefs, failed or missing batches and failed curation", async () => {
  await assert.rejects(workflow({ task: "  " }, {}), /brief/);
  const args = { task: "Test brief" };
  const batches = spec.lenses.map(() => ({ ok: true, structuredOutput: { candidates: ["one", "two"] } }));
  for (const bad of [[], [{ ok: false }, ...batches.slice(1)], [{ ok: true }, ...batches.slice(1)]]) {
    await assert.rejects(workflow(args, { all: () => bad }), /Missing creative batch/);
  }
  await assert.rejects(workflow(args, { all: () => batches, run: () => ({ ok: false }) }), /curation failed/);
});

test("orphan cleanup retires generated Pi workflows and agents without claiming private files", t => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "pi-orphans-"));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  for (const [dir, name, text] of [
    ["chains", "old.chain.json", JSON.stringify({ _generated: BANNER + "old.json" }, null, 2)],
    ["workflows", "old.js", `// ${BANNER}old\nreturn 1;`],
    ["agents", "old.md", `---\nname: old\n---\n<!-- ${BANNER}old -->`],
  ]) {
    const folder = path.join(fixture, ".pi", dir);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, name), text);
    fs.writeFileSync(path.join(folder, "local-" + name), "User file");
    fs.symlinkSync(name, path.join(folder, "alias-" + name));
  }
  assert.deepEqual(orphanedArtifacts(fixture, []), [
    ".pi/agents/old.md", ".pi/chains/old.chain.json", ".pi/workflows/old.js",
  ]);
});
