// TOML parsing for .agents/manifest.toml.
//
// The lifecycle CLI can install its locked smol-toml dependency on first use.
// Direct callers also get installation instructions if it is missing.
//
// The import is lazy so that merely loading this module cannot crash the CLI —
// the entrypoint needs to be able to print that message.

let parseFn = null;

async function load() {
  if (parseFn) return parseFn;
  try {
    ({ parse: parseFn } = await import("smol-toml"));
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error;
    throw new Error(
      "harness dependencies are not installed.\n" +
        "  Run: source .agents/env.sh && npm ci --prefix .agents\n" +
        "  (or: .agents/harness bootstrap --apply, which does it for you)",
    );
  }
  return parseFn;
}

export async function parseToml(text) {
  return (await load())(text);
}
