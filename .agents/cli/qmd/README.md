# Project qmd runtime

`package.json` pins [`@tobilu/qmd` 2.9.0](https://github.com/tobi/qmd/releases/tag/v2.9.0)
and `package-lock.json` fixes the resolved dependency graph. Install or restore
from the repository root with the project's Node.js and npm:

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

Before an upgrade, make a consistent SQLite backup of the index and copy the
collection configuration. Do this before the first live invocation because
opening a store can migrate its schema. Run the isolated tests below first,
then follow `ttrpg-system-qmd-maintenance` for the live refresh. Keep the
existing model store. Updating the runtime does not require new weights.

Symlink containment rules exclude files outside a collection. Review upstream
trust prompts for external collections or custom models instead of setting
broad trust environment variables. Consult the changelog for the pinned qmd
version before upgrading.

The release supports optional remote models and external document processors.
This project uses local models and indexes its own Markdown directly. Keep
processor commands and remote service configuration out of the default setup.

Run the isolated regression suite without opening the live index:

```bash
node --test .agents/tests/qmd-runtime.test.mjs
```

The suite checks missing-runtime failures, wrapper recursion, host index
isolation, shells, and synthetic collection updates, metadata and retrieval.
Install the runtime before validation so the real-runtime tests run. The
shell checks cover bash, zsh and fish when available.
