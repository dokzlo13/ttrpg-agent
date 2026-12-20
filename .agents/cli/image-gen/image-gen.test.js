import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAssetNote,
  ensureUnderImagesDir,
  formatImageResult,
  generateImage,
  ImageGenError,
  makeRequestConfig,
  parseDotenv,
  planAsset,
  slugify,
  titleFromPrompt,
} from "./image-gen.js";

async function makeProject() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "image-gen-test-"));
  await fs.mkdir(path.join(root, ".agents", "cli", "image-gen"), { recursive: true });
  await fs.mkdir(path.join(root, "vault", "notes", "images"), { recursive: true });
  return root;
}

test("parseDotenv parses simple KEY=value lines, exports, and quotes", () => {
  const text = [
    "    # comment",
    "    OPENAI_API_KEY=secret",
    "    export TTRPG_IMAGE_MODEL='gpt-image-1'",
    "    BAD LINE",
    '    TTRPG_IMAGE_SIZE="1024x1024"',
  ].join("\n");
  assert.deepEqual(parseDotenv(text), {
    OPENAI_API_KEY: "secret",
    TTRPG_IMAGE_MODEL: "gpt-image-1",
    TTRPG_IMAGE_SIZE: "1024x1024",
  });
});

for (const [raw, expected] of [
  ["Old Wizard", "old-wizard"],
  ["  !!Ancient Elven Ruin??  ", "ancient-elven-ruin"],
  ["", "generated-image"],
]) {
  test(`slugify(${JSON.stringify(raw)}) === ${JSON.stringify(expected)}`, () => {
    assert.equal(slugify(raw), expected);
  });
}

test("titleFromPrompt strips action verbs and title-cases the head", () => {
  assert.equal(
    titleFromPrompt("Draw an ancient elven ruin at dawn, watercolor."),
    "Ancient Elven Ruin At Dawn, Watercolor",
  );
  assert.equal(titleFromPrompt(""), "Generated Image");
});

test("ensureUnderImagesDir rejects paths outside vault/notes/images", async () => {
  const root = await makeProject();
  try {
    assert.throws(
      () => ensureUnderImagesDir("vault/notes/other", root),
      err => err instanceof ImageGenError && /destination must be under vault\/notes\/images/.test(err.message),
    );
    const ok = ensureUnderImagesDir("vault/notes/images", root);
    assert.equal(ok, path.resolve(root, "vault/notes/images"));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("planAsset is deterministic with injected time and uuid", () => {
  const config = makeRequestConfig({
    prompt: "Draw an original fantasy ruin, no text, no watermark.",
    title: "Fantasy Ruin",
    slug: "fantasy-ruin",
    model: "gpt-image-1",
    size: "1024x1024",
    quality: "auto",
    outputFormat: "png",
    dest: "vault/notes/images",
  });
  const fixedNow = () => new Date("2026-01-02T03:04:05.000Z");
  const fixedUuid = () => "00000000-0000-4000-8000-000000000000";
  const a = planAsset(config, "/tmp/out", { now: fixedNow, uuid: fixedUuid });
  const b = planAsset(config, "/tmp/out", { now: fixedNow, uuid: fixedUuid });
  assert.equal(a.imagePath, b.imagePath);
  assert.equal(a.notePath, b.notePath);
  assert.match(a.imagePath, /\/fantasy-ruin-[0-9a-f]{8}\.png$/);
  assert.match(a.notePath, /\/fantasy-ruin-[0-9a-f]{8}\.md$/);
  assert.equal(a.created, "2026-01-02T03:04:05Z");
  assert.equal(a.markdownEmbed, `![Fantasy Ruin](${path.basename(a.imagePath)})`);
});

test("buildAssetNote emits expected frontmatter, prompt, and api_request JSON", () => {
  const config = makeRequestConfig({
    prompt: "Draw an original fantasy ruin, no text, no watermark.",
    title: "Fantasy Ruin",
    slug: "fantasy-ruin",
    model: "gpt-image-1",
    size: "1024x1024",
    quality: "auto",
    outputFormat: "png",
    dest: "vault/notes/images",
  });
  const planned = planAsset(config, "/tmp/out", {
    now: () => new Date("2026-05-01T12:00:00.000Z"),
    uuid: () => "11111111-1111-4111-8111-111111111111",
  });
  const note = buildAssetNote({
    planned,
    responseMetadata: { usage: { input_tokens: 10 } },
    promptSource: "test",
  });
  assert.ok(note.startsWith("---\ntype: handout\nsource: agent"), "frontmatter prefix");
  assert.ok(note.includes("asset_kind: image"));
  assert.ok(note.includes("## Prompt"));
  assert.ok(note.includes("Draw an original fantasy ruin"));
  assert.ok(note.includes('"api_request"'));
  assert.ok(note.includes('"output"'));
  assert.ok(note.includes(path.basename(planned.imagePath)));
});

test("generateImage dry-run produces indexable paths under vault/notes/images", async () => {
  const root = await makeProject();
  const prevRoot = process.env.TTRPG_ROOT;
  process.env.TTRPG_ROOT = root;
  try {
    const result = await generateImage({
      subject: "Draw an ancient elven ruin at dawn, watercolor, no text, no watermark.",
      dryRun: true,
    });
    assert.equal(result.dryRun, true);
    assert.ok(result.imagePath.endsWith(".png"));
    assert.ok(result.notePath.endsWith(".md"));
    assert.ok(result.imagePath.includes(`${path.sep}vault${path.sep}notes${path.sep}images${path.sep}`));
    assert.equal(result.request.provider, "openai");
    const imageStat = await fs.stat(result.imagePath).catch(() => null);
    assert.equal(imageStat, null, "dry-run must not write files");
  } finally {
    if (prevRoot === undefined) delete process.env.TTRPG_ROOT;
    else process.env.TTRPG_ROOT = prevRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("generateImage rejects dest outside vault/notes/images", async () => {
  const root = await makeProject();
  const prevRoot = process.env.TTRPG_ROOT;
  process.env.TTRPG_ROOT = root;
  try {
    await assert.rejects(
      generateImage({ subject: "old wizard", dest: "vault/notes/other", dryRun: true }),
      err => err instanceof ImageGenError && /destination must be under vault\/notes\/images/.test(err.message),
    );
  } finally {
    if (prevRoot === undefined) delete process.env.TTRPG_ROOT;
    else process.env.TTRPG_ROOT = prevRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("generateImage rejects empty subject", async () => {
  const root = await makeProject();
  const prevRoot = process.env.TTRPG_ROOT;
  process.env.TTRPG_ROOT = root;
  try {
    await assert.rejects(
      generateImage({ subject: "   ", dryRun: true }),
      err => err instanceof ImageGenError && /subject must not be empty/.test(err.message),
    );
  } finally {
    if (prevRoot === undefined) delete process.env.TTRPG_ROOT;
    else process.env.TTRPG_ROOT = prevRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});

async function nativeFixture(t) {
  const root = await makeProject();
  const previous = process.env;
  process.env = {
    TTRPG_ROOT: root,
    TTRPG_IMAGE_MODEL: "api-only",
    TTRPG_IMAGE_QUALITY: "high",
    TTRPG_IMAGE_SIZE: "1024x1024",
    TTRPG_IMAGE_OUTPUT_FORMAT: "webp",
  };
  t.after(async () => {
    process.env = previous;
    await fs.rm(root, { recursive: true, force: true });
  });
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("unexpected network request"));
  t.after(() => assert.equal(fetch.mock.callCount(), 0));
  const nativeFile = path.join(root, "returned-image");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  await fs.writeFile(nativeFile, png);
  const params = {
    nativeFile, nativeTool: "image_gen.imagegen",
    subject: "Draw the bell.\n  Keep these details.", title: "The Drowned Bell",
  };
  return { root, params, png };
}

test("API plans default to Sunburst at max quality, with explicit controls taking priority", async t => {
  await nativeFixture(t);
  delete process.env.TTRPG_IMAGE_MODEL;
  delete process.env.TTRPG_IMAGE_QUALITY;
  const plan = { subject: "A brass handbell", dryRun: true };
  const result = await generateImage(plan);
  assert.equal(result.request.model, "gpt-image-2.6-sunburst");
  assert.equal(result.request.quality, "max");
  const custom = await generateImage({ ...plan, model: "test-model", quality: "low" });
  assert.equal(custom.request.model, "test-model");
  assert.equal(custom.request.quality, "low");
});

test("the image CLI rejects swallowed options and stray arguments before dispatch", async t => {
  const { root } = await nativeFixture(t);
  const cli = fileURLToPath(new URL("./cli.mjs", import.meta.url));
  // Keep the child in the fixture, with no inherited API key or project .env.
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], {
    cwd: root, env: { TTRPG_ROOT: root }, encoding: "utf8", timeout: 5000,
  });
  for (const args of [
    ["--subject", "--dry-run"],
    ["--subject", "test", "--title", "--dry-run"],
    ["--subject", "test", "--slug", "--native-file", "out.png", "--title", "--native-tool", "imagegen"],
    ["--subject", "test", "--", "--dry-run"],
  ]) {
    const result = run(...args);
    assert.ok(result.status > 0);
    assert.match(result.stderr, /expects a value|Unexpected positional/);
  }
  const plan = run("--subject=--literal", "--dry-run");
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /dry-run: route: metered OpenAI Images API.*model=gpt-image-2.6-sunburst.*quality=max/);
});

test("misspelled native or dry-run parameters cannot select the API", async t => {
  await nativeFixture(t);
  process.env.OPENAI_API_KEY = "test-key";
  for (const input of [{ native_file: "a.png", native_tool: "imagegen" }, { dry_run: true }, { dryRun: "true" }]) {
    await assert.rejects(generateImage({ subject: "bell", ...input }), /Unknown image argument|dryRun must be a boolean/);
  }
});

test("legacy GPT Image 2 uses compatible quality and validates overrides before billing", async t => {
  await nativeFixture(t);
  delete process.env.TTRPG_IMAGE_QUALITY;
  const plan = { subject: "bell", dryRun: true, model: "gpt-image-2" };
  assert.equal((await generateImage(plan)).request.quality, "high");
  process.env.TTRPG_IMAGE_QUALITY = "max";
  process.env.OPENAI_API_KEY = "test-key";
  await assert.rejects(generateImage({ ...plan, dryRun: false }), /requires quality/);
  assert.equal((await generateImage({ ...plan, quality: "medium" })).request.quality, "medium");
});

test("a paid result survives note failure and the error identifies the saved file", async t => {
  const root = await makeProject();
  const previous = process.env;
  process.env = { TTRPG_ROOT: root, OPENAI_API_KEY: "test-key" };
  t.after(async () => {
    process.env = previous;
    await fs.rm(root, { recursive: true, force: true });
  });
  const fetch = t.mock.method(globalThis, "fetch", async () => ({
    ok: true, json: async () => ({ data: [{ b64_json: Buffer.from("paid fixture").toString("base64") }] }),
  }));
  const write = fs.writeFile;
  t.mock.method(fs, "writeFile", async (file, ...args) => {
    if (file.endsWith(".md")) throw new Error("mock note write failure");
    return write(file, ...args);
  });
  const dir = path.join(root, "vault/notes/images");
  await assert.rejects(generateImage({ subject: "bell" }), error => {
    assert.match(error.message, /Paid image saved at .*\.png.*Do not regenerate/);
    return true;
  });
  const [filename] = await fs.readdir(dir);
  assert.equal(await fs.readFile(path.join(dir, filename), "utf8"), "paid fixture");
  assert.equal(fetch.mock.callCount(), 1);
});

test("native placement preserves bytes and prompt, omits private paths and API defaults", async t => {
  const { root, params, png } = await nativeFixture(t);
  const dry = await generateImage({ ...params, dryRun: true });
  assert.equal(dry.dryRun, true);
  assert.match(formatImageResult(dry), /offline placement via image_gen.imagegen.*size=1x1.*quality=unknown/);
  assert.deepEqual(await fs.readdir(path.dirname(dry.notePath)), []);
  const result = await generateImage(params);
  assert.match(result.imagePath, /the-drowned-bell-[0-9a-f]{8}\.png$/);
  assert.equal(result.notePath, result.imagePath.replace(/\.png$/, ".md"));
  assert.deepEqual(await fs.readFile(params.nativeFile), png);
  assert.deepEqual(await fs.readFile(result.imagePath), png);
  const note = await fs.readFile(result.notePath, "utf8");
  for (const field of ["provider: native", "native_tool: image_gen.imagegen", "model: unknown",
    "size: 1x1", "quality: unknown", "output_format: png", result.markdownEmbed, params.subject,
    '"native_generation"', "## Adoption Notes", "## Connections", "## Sources"]) {
    assert.ok(note.includes(field), field);
  }
  assert.ok(!note.includes(root));
  assert.doesNotMatch(note, /api_request|OpenAI Images API|api-only|base64/);
});

test("invalid native placement cannot fall back to paid generation even with an API key", async t => {
  const { root, params, png } = await nativeFixture(t);
  process.env.OPENAI_API_KEY = "test-key";
  await assert.rejects(generateImage({ subject: "bell", nativeFile: params.nativeFile }), /requires/);
  await assert.rejects(generateImage({ subject: "bell", nativeTool: params.nativeTool }), /requires/);
  await assert.rejects(generateImage({ ...params, nativeFile: "" }), /requires/);
  await assert.rejects(generateImage({ ...params, outputFormat: "jpeg" }), /differs/);
  await assert.rejects(generateImage({ ...params, dest: "vault/notes/people" }), /destination/);
  for (const badFile of ["this is not an image", png.subarray(0, 24),
    Buffer.from("ffd8ff", "hex"), Buffer.from("RIFF0000WEBP")]) {
    await fs.writeFile(params.nativeFile, badFile);
    await assert.rejects(generateImage(params), /PNG, JPEG or WebP/);
  }
  assert.deepEqual(await fs.readdir(path.join(root, "vault/notes/images")), []);
});

test("the documented symlinked vault root supports offline native assets", async t => {
  const { root, params, png } = await nativeFixture(t);
  const vault = path.join(root, "vault");
  const target = path.join(root, "windows-vault");
  await fs.rename(vault, target);
  await fs.symlink(target, vault, "dir");
  const result = await generateImage(params);
  assert.deepEqual(await fs.readFile(result.imagePath), png);
  assert.equal(await fs.realpath(result.notePath), path.join(target, "notes/images", path.basename(result.notePath)));
});

test("native placement rejects a destination that escapes through a symlink", async t => {
  const { root, params } = await nativeFixture(t);
  const images = path.join(root, "vault/notes/images");
  await fs.symlink(root, path.join(images, "elsewhere"), "dir");
  await assert.rejects(generateImage({
    ...params, dest: "vault/notes/images/elsewhere/new-output"
  }), /symlinks/);
  await assert.rejects(fs.stat(path.join(root, "new-output")), { code: "ENOENT" });
});
