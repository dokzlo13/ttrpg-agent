# Project qmd runtime

`package.json` and `package-lock.json` pin `@tobilu/qmd` 2.8.3 and its complete
dependency graph. Install or restore from the repository root:

```bash
.agents/cli/qmd/install.sh
.agents/bin/qmd --version
```

The installer sources the environment contract before `npm ci`, keeping npm's
cache inside the project. It installs only the runtime. Native CPU/GPU backends
are substantial, so ordinary harness bootstrap does not download them. No model,
collection, source document, or search-index command runs during installation.
`env.sh` prefers this runtime and falls back to an existing external qmd binary
when it is absent, with an actionable install hint. It never installs globally.

For an upgrade, back up the SQLite index and collection configuration before
the first new qmd command: opening a store can migrate its schema. Refresh with
the qmd-maintenance workflow after installation. Keep the existing model store;
the runtime and model weights have separate lifecycles.

The [2.8.3 release](https://github.com/tobi/qmd/releases/tag/v2.8.3) improves exact
document-path handling, concurrent indexing, and collection filtering. Its
symlink containment rules stop indexing files that escape a collection. Review
upstream trust prompts for external collections or custom models instead of
setting broad trust environment variables. See the
[versioned changelog](https://github.com/tobi/qmd/blob/v2.8.3/CHANGELOG.md) for
migration details.

Run the isolated regression suite without opening the live index:

```bash
node --test .agents/tests/qmd-runtime.test.mjs
```

It tests missing-runtime failures, wrapper recursion prevention, bash/zsh/fish,
and indexing/retrieval of synthetic notes, books, archives, and transcripts.
