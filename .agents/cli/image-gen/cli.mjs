#!/usr/bin/env node
// CLI surface for offline placement or explicitly requested API generation.
import { runCli } from "../_lib/spec-args.mjs";
import { spec } from "./spec.mjs";
import { formatImageResult, generateImage } from "./image-gen.js";

await runCli(spec, process.argv.slice(2), async (values, positional) => {
  if (positional.length) throw new Error("Unexpected positional arguments. Use --subject for the complete prompt.");
  return formatImageResult(await generateImage(values));
});
