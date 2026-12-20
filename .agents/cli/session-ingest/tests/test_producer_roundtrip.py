"""Exercise the real consumer CLI with generated or explicitly supplied producer data.

TTRPG_SESSION_TEST_DATASET opts into a short external synthetic recording. Read it
through the SDK only; all consumer writes use the existing temporary workspace.
No qmd indexing, metered stages, or campaign chronicles belong in this test.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import pytest
from click.testing import CliRunner
from craig_stt_dataset import open_dataset

from session_ingest.__main__ import cli

from .conftest import Workspace


def _file_state(directory: Path) -> dict[Path, tuple[int, int]]:
    return {
        path.relative_to(directory): (path.stat().st_size, path.stat().st_mtime_ns)
        for path in directory.rglob("*")
        if path.is_file()
    }


@pytest.mark.parametrize("source", ["fixture", "external"])
def test_producer_to_transcript_roundtrip(workspace: Workspace, source: str) -> None:
    dataset_dir = workspace.dataset_dir
    if source == "external":
        supplied = os.environ.get("TTRPG_SESSION_TEST_DATASET")
        if not supplied:
            pytest.skip("set TTRPG_SESSION_TEST_DATASET to a short synthetic producer dataset")
        dataset_dir = Path(supplied).resolve()

    before = _file_state(dataset_dir)
    dataset = open_dataset(dataset_dir, verify=True)
    segments = list(dataset.iter_segments())
    turns = list(dataset.turns(merge_gap_s=1.5))
    assert dataset.status == "complete"
    assert segments and turns
    assert len(segments) == dataset.meta.counts.segments
    digest = f"sha256:{dataset.digest}"
    runner = CliRunner()

    def invoke(*args: str) -> dict:
        result = runner.invoke(
            cli,
            ["--json", *args],
            env=workspace.cli_env(),
            catch_exceptions=False,
        )
        # Do not dump the output: external datasets can carry private identifiers.
        assert result.exit_code == 0, f"{args[0]} failed"
        return json.loads(result.stdout)

    adopted = invoke("adopt", str(dataset_dir))
    session = adopted["session"]
    assert adopted["status"] == "ok"
    assert adopted["dataset_digest"] == digest
    assert adopted["duration_s"] == dataset.meta.recording.duration_s
    skipped = [track for track in dataset.meta.tracks if track.skipped]
    ignored = dataset.meta.provenance.ignored_tracks or []
    assert [
        (row["track"], row["skip_category"], row["deliberately_ignored"])
        for row in adopted["skipped_tracks"]
    ] == [(track.track, track.skip_category, track.track in ignored) for track in skipped]
    assert [step["id"] for step in adopted["next_steps"]] == ["qa"]

    qa = invoke("qa", "--session", session)
    assert qa["status"] == "ok"
    assert qa["dataset_digest"] == digest

    rendered = invoke("render", "--session", session, "--merge-gap-s", "1.5")
    assert rendered["status"] == "ok"
    assert rendered["dataset_digest"] == digest
    assert rendered["segments"] == rendered["anchored_segments"] == len(segments)
    assert rendered["turns"] == len(turns)
    assert Path(rendered["transcript_dir"]).is_relative_to(workspace.roots.transcripts)
    assert Path(rendered["overview"]).is_file()

    indexed = invoke("grep", "--session", session, "--from", "0")
    assert indexed["matches"] == len(segments)
    by_index = {row["i"]: row for row in indexed["rows"]}
    turn_ids = {turn.id for turn in turns}
    for segment in segments:
        row = by_index[segment.i]
        assert row["text"] == segment.text.strip()
        assert (row["t0"], row["t1"], row["user_id"]) == (
            segment.t0,
            segment.t1,
            segment.user_id,
        )
        assert row["turn_id"] in turn_ids
        assert row["evidence"]["link"].endswith(f"#^{row['turn_id']}]]")

    record = invoke("record", "--session", session)
    assert record["status"] == "ok"
    assert record["needs_owner"] == 0
    assert record["evidence_items"] == 0  # no LLM extraction was requested
    view = invoke("view", "--session", session)
    assert view["status"] == "ok"
    assert all(count == 0 for count in view["counts"].values())

    again = invoke("render", "--session", session, "--merge-gap-s", "1.5")
    assert again["status"] == "skipped"
    assert open_dataset(dataset_dir, verify=True).digest == dataset.digest
    assert _file_state(dataset_dir) == before
    assert not list(workspace.roots.notes.rglob("*"))
