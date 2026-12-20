# craig-stt — pinned upstream transcription CLI

Run `.agents/bin/craig-stt` from the repository root. The launcher uses this
dependency-only uv project to run [dokzlo13/craig-stt](https://github.com/dokzlo13/craig-stt).
It sets `CRAIG_STT_WORK_DIR`, `CRAIG_STT_CACHE_DIR` and `HF_HOME` and injects
`.agents/state/craig-stt.toml` when that file exists.

`[tool.uv] package = false` makes this a *virtual* project, so uv builds an
environment without trying to build a distribution from a directory that has no
package in it. The committed `uv.lock` is what makes another machine
reproducible — uv resolves the workspace member `craig-stt-dataset` (same
commit, `packages/craig-stt-dataset`) transitively, so `session-ingest` and this
project agree on the SDK by construction as long as both pins match.

## Updating the producer and reader

Edit `rev` in both projects' `pyproject.toml` files to the same reviewed
upstream commit. From the repository root, refresh both locks together.

```bash
source .agents/env.sh
uv lock --project .agents/cli/craig-stt
uv lock --project .agents/cli/session-ingest
.agents/bin/craig-stt --version
.agents/bin/session-ingest --help
```

Run the [session-ingest quality gates](../session-ingest/README.md#quality-gates),
including the producer roundtrip on a short synthetic dataset. The CLI and SDK
have separate version numbers. The shared Git revision is the compatibility
check across projects.

## Deferred installation

The CUDA extras
(`nvidia-cublas-cu12`, `nvidia-cudnn-cu12`) plus `ctranslate2`/`faster-whisper`
are roughly 2 GB of wheels, and the whisper checkpoint another ~3 GB. A fresh
clone must be usable without that download, so bootstrap skips this project and
uv builds `.venv` on the first `.agents/bin/craig-stt` run.
