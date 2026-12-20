---
name: ttrpg-import-raw-pdf
description: |
  Direct invocation of marker for PDF→markdown conversion. Only use when
  ttrpg-import-book-pdf is the wrong tool — e.g. user wants a one-off conversion
  of a non-book PDF (a single handout, a fan supplement page) without indexing.
---

# ttrpg-import-raw-pdf

## When to use

This is a **fallback** skill. The default path for any TTRPG book is
`ttrpg-import-book-pdf`, which calls marker internally and does post-processing.

Reach for `ttrpg-import-raw-pdf` only when:

- The user wants a quick text dump of a single PDF that is **not** going into
  the searchable library.
- An ingest failed mid-pipeline and you want to inspect raw marker output.
- The user is debugging marker's behavior on a specific page range.

## Direct invocation

Marker (`marker-pdf`) is **not** a global install: it is a declared dependency
of `book-ingest` and lives in that tool's own venv. Always invoke it through
`.agents/bin/marker-single`, which applies the environment contract and runs it
from there. A bare `marker_single` — even if one happens to be on your `PATH`
from an old global install — runs outside the contract and re-downloads ~3.3 GB
of surya models into `~/.cache/datalab`.

Write one-off outputs outside the read-only `imports/books/` tree. Use a
fresh scratch directory under the repository's ignored `.trash/` folder.

```bash
mkdir -p .trash
out=$(mktemp -d .trash/marker.XXXXXXXX)
.agents/bin/marker-single imports/books/handout.pdf --output_dir "$out"

# With page range, preserving original images
.agents/bin/marker-single imports/books/handout.pdf --output_dir "$out" \
  --page_range 12-18 \
  --extract_images true

# Force CUDA if marker auto-detection is not enough
TORCH_DEVICE=cuda .agents/bin/marker-single imports/books/handout.pdf \
  --output_dir "$out" \
  --output_format markdown \
  --layout_batch_size 8 \
  --detection_batch_size 8 \
  --recognition_batch_size 128
```

Raw output lands in `$out/handout/`. Keep scratch outputs out of Git.
For books with image captions, switch to `ttrpg-import-book-pdf` and use
`.agents/bin/book-ingest --llm images-only <pdf>` with a configured API key.
That mode is metered and handles credentials in memory.

## GPU note

Marker auto-selects CUDA when available. For direct calls, request CUDA with
`TORCH_DEVICE=cuda`. For normal book ingestion, use
`.agents/bin/book-ingest --device cuda` so provenance captures the setting.
Both launchers use the lockfile, set project-local caches by default, and
select matching WSL CUDA libraries when present. Preserve the model stores
across index rebuilds.

## Limitations to flag

Marker is good but not perfect on:

- Multi-column layouts with sidebars (occasional column reorder).
- Decorative drop caps (sometimes rendered as headings).
- Statblocks and heavily-formatted rules widgets (these are left as markdown;
  later conversion is judgment-based, not pre-parsed during ingest).

When the user complains about quality, the answer is usually "let book-ingest
handle the post-processing" rather than tweaking marker flags.
