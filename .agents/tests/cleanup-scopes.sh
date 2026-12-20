#!/usr/bin/env bash
# §4.6 dedicated safety test.
#
# Seeds a scratch TTRPG_ROOT with dummy files in every .cache/ class — including
# the session corpus, whose source recordings are irreplaceable. Exercise the
# cleanup patterns with fixture paths and a scratch-local manifest.
set -euo pipefail

# Validate the published examples as text only. Never execute commands
# sourced from documentation in a harness verification run.
skill="$(dirname -- "${BASH_SOURCE[0]}")/../skills/ttrpg-system-data-cleanup/SKILL.md"
awk '
  /^```bash$/ { in_block=1; strict=root=project=private_manifest=written=0; next }
  /^```$/ { in_block=0 }
  !in_block { next }
  /^set -euo pipefail$/ { strict=1 }
  /^cd -- \/path\/to\/ttrpg-agent \|\| exit 2$/ { root=1 }
  /git rev-parse --show-toplevel/ && /-f .agents\/manifest.toml/ && /\|\| exit 2/ { project=1 }
  /^manifest=\$\(mktemp / { private_manifest=1 }
  /> "\$manifest"/ { written=1 }
  /\|\| true/ && /manifest/ { exit 2 }
  /(^rm | -exec rm )/ {
    count++
    if (!(strict && root && project && private_manifest && written)) {
      print "Unsafe cleanup example at line " NR > "/dev/stderr"
      exit 2
    }
  }
  END { if (!count) exit 2 }
' "$skill"

# Every path below this point is RELATIVE and several are `rm -rf`. If mktemp
# failed we would silently run the whole suite — deleting vault/, imports/ and
# .cache/ — in the invoking directory, which is normally the real repo root, and
# still exit 0. `cd ""` returns success in bash, so the cd alone does not save
# us. Refuse to continue unless we are provably inside a fresh scratch dir.
SCRATCH="$(mktemp -d 2>/dev/null)" || SCRATCH=""
case "$SCRATCH" in
  /*/*) ;;
  *) echo "FATAL: mktemp -d did not return an absolute scratch path; refusing to run." >&2; exit 2 ;;
esac
[ -d "$SCRATCH" ] || { echo "FATAL: scratch dir '$SCRATCH' does not exist." >&2; exit 2; }
[ -z "$(ls -A "$SCRATCH" 2>/dev/null)" ] || { echo "FATAL: scratch dir '$SCRATCH' is not empty." >&2; exit 2; }
[ ! -e "$SCRATCH/.git" ] || { echo "FATAL: refusing to operate inside a git repo." >&2; exit 2; }

trap 'rm -rf "$SCRATCH"' EXIT
cd "$SCRATCH" || { echo "FATAL: cannot cd into '$SCRATCH'." >&2; exit 2; }
# Belt and braces: the destructive blocks below are relative to $PWD.
[ "$PWD" = "$SCRATCH" ] || { echo "FATAL: cwd '$PWD' != scratch '$SCRATCH'." >&2; exit 2; }

seed() {
  rm -rf "$SCRATCH"/{vault,imports,.cache,.agents}
  mkdir -p vault/notes/sessions/nested vault/notes/campaign/arcs/test vault/.obsidian vault/images
  mkdir -p vault/library/books/a-book imports/books imports/source-vault imports/fvtt-data
  mkdir -p .cache/index .cache/xdg/qmd/models .cache/xdg/datalab/models
  mkdir -p .cache/huggingface .cache/torch .cache/uv .cache/npm
  mkdir -p .cache/vendor/5etools .cache/vendor/foundry-vtt-mcp
  mkdir -p .agents/state .agents/cli/book-ingest/.venv
  # session corpus: two sessions, so a per-session scope cannot take the other one
  mkdir -p .cache/craig-stt/models .cache/sessions/scratch/{r2,r3}/z/source
  mkdir -p .cache/sessions/datasets/x/source .cache/sessions/datasets/x/pcm
  mkdir -p .cache/sessions/datasets/y/source
  mkdir -p .cache/sessions/2026-08-08/inputs .cache/sessions/2026-07-01/runs/3
  mkdir -p vault/transcripts/{2026-08-08,2026-07-01,2026-08-08-b,unrelated,2026-08-08-extra-copy}
  ln -s unrelated vault/transcripts/2026-08-08-c

  # class 1: rebuildable
  echo idx  > .cache/xdg/qmd/index.sqlite
  echo shm  > .cache/xdg/qmd/index.sqlite-shm
  echo wal  > .cache/xdg/qmd/index.sqlite-wal
  echo copy > .cache/xdg/qmd/index.sqlite.backup
  echo cfg  > .cache/index/index.yml
  # class 2: EXPENSIVE — must survive every scope
  echo gguf > .cache/xdg/qmd/models/embed.gguf
  echo surya> .cache/xdg/datalab/models/layout.bin
  echo hf   > .cache/huggingface/blob
  echo torch> .cache/torch/blob
  echo uv   > .cache/uv/blob
  echo npm  > .cache/npm/blob
  echo ckpt > .cache/craig-stt/models/large-v3.bin
  # class 2b: IRREPLACEABLE — Craig expires recordings, and the two _*.yaml files
  # are hand-maintained user data. No scope below may take any of these.
  echo zip  > .cache/sessions/datasets/x/source/rec.flac.zip
  echo ds   > .cache/sessions/datasets/x/dataset.json
  echo zip  > .cache/sessions/datasets/y/source/rec.flac.zip
  echo lex  > vault/transcripts/_lexicon.yaml
  echo spk  > vault/transcripts/_speakers.yaml
  echo canon > vault/notes/sessions/s001-2026-08-08-played.md
  echo draft > vault/notes/sessions/nested/s002-2026-09-01-played.md
  # A promoted re-transcription stays in scratch. Both active and historical
  # runs are still bound. Retiring a different session may not touch either.
  echo zip > .cache/sessions/scratch/r2/z/source/rec.flac.zip
  echo zip > .cache/sessions/scratch/r3/z/source/rec.flac.zip
  echo ds > .cache/sessions/scratch/r2/z/dataset.json
  echo ds > .cache/sessions/scratch/r3/z/dataset.json
  echo '{"active_run":3,"recordings":[{"run":2,"dataset_path":".cache/sessions/scratch/r2/z"},{"run":3,"dataset_path":".cache/sessions/scratch/r3/z"}]}' > .cache/sessions/2026-07-01/session.json
  echo freeze > .cache/sessions/2026-07-01/chronicle.freeze.json
  echo qa > .cache/sessions/2026-07-01/runs/3/qa.json
  echo binding > .cache/sessions/2026-08-08/session.json
  echo freeze > .cache/sessions/2026-08-08/chronicle.freeze.json
  # GPU-regenerable dataset internals: only `session-ingest prune` may take these,
  # never an rm scope.
  echo pcm  > .cache/sessions/datasets/x/pcm/track1.pcm
  # session-derived + rendered output: deletable, but only by their own scopes
  echo rec  > .cache/sessions/2026-08-08/record.json
  echo anch > .cache/sessions/2026-08-08/anchors.json
  echo snap > .cache/sessions/2026-08-08/inputs/lexicon.yaml
  echo rec2 > .cache/sessions/2026-07-01/record.json
  echo tmp  > .cache/sessions/scratch/run2.log
  echo chunk> vault/transcripts/2026-08-08/01-000-015.md
  echo chnk2> vault/transcripts/2026-07-01/01-000-015.md
  echo chunk > vault/transcripts/2026-08-08-b/01-000-015.md
  echo keep > vault/transcripts/unrelated/notes.md
  echo keep > vault/transcripts/2026-08-08-extra-copy/notes.md
  # class 3: vendored
  echo v1   > .cache/vendor/5etools/data.json
  echo v2   > .cache/vendor/foundry-vtt-mcp/server.js
  # durable state
  echo cred > .agents/state/foundry-credentials.json
  # user data
  echo note > vault/notes/a.md
  echo prep > vault/notes/campaign/arcs/test/prep.md
  echo settings > vault/.obsidian/app.json
  echo image > vault/images/asset.png
  echo book > vault/library/books/a-book/01.md
  echo pdf  > imports/books/x.pdf
  echo arc  > imports/source-vault/old.md
  echo fv   > imports/fvtt-data/e.json
}

EXPENSIVE=(
  .cache/xdg/qmd/models/embed.gguf
  .cache/xdg/datalab/models/layout.bin
  .cache/huggingface/blob
  .cache/torch/blob
  .cache/uv/blob
  .cache/npm/blob
  .cache/craig-stt/models/large-v3.bin
)
# The one class no amount of time or money restores. Every scope below asserts
# these, including the nuclear one — `session-corpus:<id>` may take a session's
# own recording, but never another session's and never the cumulative _*.yaml.
IRREPLACEABLE=(
  .cache/sessions/datasets/x/source/rec.flac.zip
  .cache/sessions/datasets/x/dataset.json
  vault/transcripts/_lexicon.yaml
  vault/transcripts/_speakers.yaml
  vault/notes/sessions/s001-2026-08-08-played.md
  vault/notes/sessions/nested/s002-2026-09-01-played.md
  .cache/sessions/scratch/r2/z/source/rec.flac.zip
  .cache/sessions/scratch/r3/z/source/rec.flac.zip
  .cache/sessions/scratch/r2/z/dataset.json
  .cache/sessions/scratch/r3/z/dataset.json
  .cache/sessions/2026-07-01/session.json
  .cache/sessions/2026-07-01/chronicle.freeze.json
  .cache/sessions/2026-07-01/runs/3/qa.json
)
PROTECTED=(
  .cache/xdg/qmd/index.sqlite.backup
  vault/transcripts/unrelated/notes.md
  vault/transcripts/2026-08-08-extra-copy/notes.md
  .cache/vendor/5etools/data.json
  .cache/vendor/foundry-vtt-mcp/server.js
  .agents/state/foundry-credentials.json
  vault/.obsidian/app.json
)

fails=0
assert_survives() {
  local scope="$1"; shift
  for f in "$@"; do
    if [ ! -f "$f" ]; then
      echo "  ✗ FAIL  scope '$scope' destroyed $f"
      fails=$((fails + 1))
    fi
  done
}
assert_gone() {
  local scope="$1"; shift
  for f in "$@"; do
    if [ -f "$f" ]; then
      echo "  ✗ FAIL  scope '$scope' left $f behind"
      fails=$((fails + 1))
    fi
  done
}

manifest=$(mktemp "$SCRATCH/manifest.XXXXXXXX")

exercise_index_scope() {
  local scope=$1 file
  local -a targets=() files=(.cache/xdg/qmd/index.sqlite{,-shm,-wal})
  case "$scope" in
    search-index) ;;
    all-index-caches) files+=(.cache/index/index.yml) ;;
    *) return 2 ;;
  esac
  for file in "${files[@]}"; do
    [[ ! -L "$file" ]] || return 2
    [[ -e "$file" ]] || continue
    [[ -f "$file" ]] || return 2
    targets+=("$file")
  done
  (( ${#targets[@]} )) || return 0
  printf '%s\n' "${targets[@]}" > "$manifest" || return 2
  rm -- "${targets[@]}"
}

exercise_vault_scope() {
  local scope=$1 dir
  local -a roots
  case "$scope" in
    active-notes) roots=(vault/notes) ;;
    vault-content) roots=(vault/notes vault/library/books vault/images) ;;
    *) exit 2 ;;
  esac
  for dir in "${roots[@]}"; do
    [ -d "$dir" ] || continue
    find "$dir" -mindepth 1 -path vault/notes/sessions -prune -o -print
  done | sort > "$manifest" || exit 2
  if grep -Eq '^vault/notes/sessions(/|$)' "$manifest" || ! grep -Fxq 'vault/notes/a.md' "$manifest"; then
    echo "  ✗ FAIL  scope '$scope' has an incorrect inventory"
    fails=$((fails + 1))
  fi
  for dir in "${roots[@]}"; do
    [ -d "$dir" ] || continue
    find "$dir" -mindepth 1 -maxdepth 1 ! -path vault/notes/sessions -exec rm -rf -- {} +
  done
}

echo "== scope: index manifest failure =="
seed
if (manifest="$SCRATCH/absent/manifest"; exercise_index_scope all-index-caches) 2>/dev/null; then
  echo "FAIL: an unwritable index manifest did not stop cleanup" >&2
  exit 2
fi
assert_survives failed-manifest .cache/xdg/qmd/index.sqlite .cache/index/index.yml

echo "== scope: search-index =="
seed
exercise_index_scope search-index
assert_gone      search-index .cache/xdg/qmd/index.sqlite
assert_survives  search-index "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" "${PROTECTED[@]}" .cache/index/index.yml vault/notes/a.md
echo "  manifest: $(wc -l < "$manifest") entries"

echo "== scope: all-index-caches =="
seed
exercise_index_scope all-index-caches
assert_gone      all-index-caches .cache/xdg/qmd/index.sqlite .cache/index/index.yml
assert_survives  all-index-caches "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" "${PROTECTED[@]}" vault/notes/a.md
echo "  manifest: $(wc -l < "$manifest") entries"

echo "== scope: active-notes =="
seed
exercise_vault_scope active-notes
assert_gone      active-notes vault/notes/a.md vault/notes/campaign/arcs/test/prep.md
assert_survives  active-notes "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" "${PROTECTED[@]}" \
                 vault/library/books/a-book/01.md vault/images/asset.png

echo "== scope: vault-content =="
seed
exercise_vault_scope vault-content
assert_gone      vault-content vault/notes/a.md vault/notes/campaign/arcs/test/prep.md \
                 vault/library/books/a-book/01.md vault/images/asset.png
assert_survives  vault-content "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" "${PROTECTED[@]}" \
                 vault/transcripts/2026-08-08/01-000-015.md

echo "== scope: ingested-books =="
seed
find vault/library/books -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
assert_gone      ingested-books vault/library/books/a-book/01.md
assert_survives  ingested-books "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" "${PROTECTED[@]}" imports/books/x.pdf

echo "== scope: imports-all =="
seed
for d in imports/books imports/source-vault imports/fvtt-data; do
  find "$d" -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
done
mkdir -p imports/books imports/source-vault imports/fvtt-data
assert_gone      imports-all imports/books/x.pdf imports/source-vault/old.md
assert_survives  imports-all "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" "${PROTECTED[@]}"
# 5etools must NOT be part of imports-all any more
assert_survives  imports-all .cache/vendor/5etools/data.json

echo "== scope: transcripts-rendered =="
seed
exercise_transcripts() {
  local id target
  local -a targets=()
  for id in "$@"; do
    [[ "$id" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]+)?$ ]] || return 2
    target="vault/transcripts/$id"
    [[ -d "$target" && ! -L "$target" ]] || return 2
    targets+=("$target")
  done
  (( ${#targets[@]} )) || return 0
  find "${targets[@]}" -print | sort > "$manifest" || return 2
  rm -rf -- "${targets[@]}"
}
for id in unrelated _lexicon.yaml 2026-08-08-c 2026-08-08-extra-copy '../notes/sessions'; do
  if exercise_transcripts 2026-08-08 "$id"; then
    echo "FAIL: accepted invalid transcript directory '$id'" >&2
    exit 2
  fi
done
if (manifest="$SCRATCH/absent/manifest"; exercise_transcripts 2026-08-08) 2>/dev/null; then
  echo "FAIL: an unwritable transcript manifest did not stop cleanup" >&2
  exit 2
fi
assert_survives failed-validation vault/transcripts/2026-08-08/01-000-015.md
exercise_transcripts 2026-08-08 2026-08-08-b
assert_gone      transcripts-rendered vault/transcripts/2026-08-08/01-000-015.md \
                 vault/transcripts/2026-08-08-b/01-000-015.md
assert_survives  transcripts-rendered "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" "${PROTECTED[@]}" \
                 .cache/sessions/2026-08-08/record.json vault/transcripts/2026-07-01/01-000-015.md
echo "  manifest: $(wc -l < "$manifest") entries"

echo "== scope: session-derived (one named session) =="
seed
exercise_derived_scope() {
  local id=$1 root file
  [[ "$id" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]+)?$ ]] || return 2
  root=".cache/sessions/$id"
  [[ -d "$root" && ! -L "$root" ]] || return 2
  local -a targets=()
  for file in qa.json turns.class.jsonl anchors.json extraction.json record.json recap.draft.md index.sqlite; do
    if [[ -f "$root/$file" && ! -L "$root/$file" ]]; then
      targets+=("$root/$file")
    fi
  done
  (( ${#targets[@]} )) || return 0
  printf '%s\n' "${targets[@]}" > "$manifest" || exit 2
  rm -- "${targets[@]}"
}
for id in datasets scratch . '..' '2026-08-08/../scratch'; do
  if exercise_derived_scope "$id"; then
    echo "  ✗ FAIL  accepted invalid session id '$id'"
    fails=$((fails + 1))
  fi
done
exercise_derived_scope 2026-08-08 || exit 2
assert_gone      session-derived .cache/sessions/2026-08-08/record.json \
                 .cache/sessions/2026-08-08/anchors.json
# The datasets root and the other session are out of scope entirely.
assert_survives  session-derived "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" "${PROTECTED[@]}" \
                 .cache/sessions/datasets/x/pcm/track1.pcm .cache/sessions/2026-07-01/record.json \
                 vault/transcripts/2026-08-08/01-000-015.md .cache/sessions/scratch/run2.log \
                 .cache/sessions/2026-08-08/session.json .cache/sessions/2026-08-08/chronicle.freeze.json \
                 .cache/sessions/2026-08-08/inputs/lexicon.yaml
echo "  manifest: $(wc -l < "$manifest") entries"
exercise_derived_scope 2026-07-01 || exit 2
assert_gone      promoted-run .cache/sessions/2026-07-01/record.json
assert_survives  promoted-run "${IRREPLACEABLE[@]}"

echo "== scope: session-corpus:<id> (nuclear, one session only) =="
seed
id="2026-08-08"; rec="x"
[[ "$id" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]+)?$ ]] || exit 2
case "$rec" in ''|.|..|*/*) exit 2 ;; esac
root=".cache/sessions/$id"
dataset=".cache/sessions/datasets/$rec"
transcript="vault/transcripts/$id"
[[ -d "$root" && ! -L "$root" && -d "$dataset" && ! -L "$dataset" ]] || exit 2
{
  find "$root" -mindepth 1 ! -name chronicle.freeze.json -print
  find "$dataset" -print
  if [ -d "$transcript" ]; then find "$transcript" -print; fi
} | sort > "$manifest" || exit 2
find "$root" -mindepth 1 -maxdepth 1 ! -name chronicle.freeze.json -exec rm -rf -- {} +
rm -rf -- "$dataset" "$transcript"
assert_gone      session-corpus .cache/sessions/2026-08-08/record.json \
                 .cache/sessions/datasets/x/source/rec.flac.zip \
                 vault/transcripts/2026-08-08/01-000-015.md
# Even the nuclear scope is per-session: the cumulative _*.yaml files and every
# OTHER session's recording survive it.
assert_survives  session-corpus "${EXPENSIVE[@]}" "${PROTECTED[@]}" \
                 vault/notes/sessions/s001-2026-08-08-played.md \
                 .cache/sessions/2026-08-08/chronicle.freeze.json \
                 .cache/sessions/scratch/r2/z/dataset.json .cache/sessions/scratch/r3/z/dataset.json \
                 .cache/sessions/2026-07-01/session.json .cache/sessions/2026-07-01/chronicle.freeze.json \
                 vault/transcripts/_lexicon.yaml vault/transcripts/_speakers.yaml \
                 .cache/sessions/datasets/y/source/rec.flac.zip \
                 .cache/sessions/2026-07-01/record.json \
                 vault/transcripts/2026-07-01/01-000-015.md

echo "== scope: full-data-reset (vault-content + imports-all + all-index-caches) =="
seed
exercise_vault_scope vault-content
for d in imports/books imports/source-vault imports/fvtt-data; do
  find "$d" -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
done
exercise_index_scope all-index-caches
assert_gone      full-data-reset vault/notes/a.md imports/books/x.pdf .cache/xdg/qmd/index.sqlite
assert_survives  full-data-reset "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" "${PROTECTED[@]}"
# No session scope is part of a data reset: the whole corpus survives it.
assert_survives  full-data-reset .cache/sessions/2026-08-08/record.json \
                 .cache/sessions/datasets/x/pcm/track1.pcm \
                 vault/transcripts/2026-08-08/01-000-015.md

echo "== scope: vendor-checkouts (opt-in, one named vendor) =="
seed
name="5etools"
rm -rf -- ".cache/vendor/$name"
assert_gone      vendor-checkouts .cache/vendor/5etools/data.json
assert_survives  vendor-checkouts "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" \
                 .cache/vendor/foundry-vtt-mcp/server.js .agents/state/foundry-credentials.json

echo "== scope: tool-environments (opt-in) =="
seed
rm -rf .agents/cli/*/.venv .agents/cli/*/node_modules
assert_survives  tool-environments "${EXPENSIVE[@]}" "${IRREPLACEABLE[@]}" "${PROTECTED[@]}" vault/notes/a.md
[ -d .agents/cli/book-ingest/.venv ] && { echo "  ✗ FAIL venv survived"; fails=$((fails+1)); }

echo
if [ "$fails" -eq 0 ]; then
  echo "RESULT: PASS — the expensive and irreplaceable classes survived every named scope."
else
  echo "RESULT: FAIL — $fails assertion(s) failed."
fi
exit "$fails"
