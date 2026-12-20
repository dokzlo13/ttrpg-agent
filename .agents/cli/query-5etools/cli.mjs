#!/usr/bin/env node
// CLI surface for query_5etools. Argv parsing is derived from spec.params, the
// same object pi's extension turns into a typebox schema.
import { runCli } from "../_lib/spec-args.mjs";
import { spec } from "./spec.mjs";
import { query5etools } from "./query-5etools.js";

await runCli(spec, process.argv.slice(2), async (values) => {
  const result = await query5etools(values);
  if (!result.truncated) return result.text;
  const notice = `NOTE: truncated — showing ${result.returnedCount} of ${result.totalMatches} matches.`;
  if (result.query.output === "json") {
    process.stderr.write(`${notice}\n`);
    return result.text;
  }
  return `${result.text}\n\n${notice}`;
});
