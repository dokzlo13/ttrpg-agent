"""``prune`` — reclaim the regenerable gigabytes. Deterministic.

Contract (DESIGN §1, §4; CONTRACT rule 2):

* Delete **only** through ``craig_stt_dataset.prune()``. An ``rm`` would leave
  the manifest declaring files and digests that are gone, which the next
  ``verify=True`` would report as corruption rather than the intended state it is.
* Prunable roles are ``pcm``, ``stt_cache`` and ``audio_extracted``
  (``source/extracted``). The source **archive** is never prunable: Craig expires
  recordings, so it is the one irreplaceable artifact in the tree.
* By default, require a matching chronicle before deleting decoded audio.
  Re-transcription after pruning requires decoding the archive again.
* ``--dry-run`` reports the inventory and the bytes that would be freed, and is
  allowed without a chronicle: it deletes nothing, and "how much would this
  reclaim?" is exactly the question asked before the chronicle exists. The
  answer carries a warning saying the real prune is still refused.
* Distinguish Linux filesystem space from space reclaimed on the Windows host.

Two boundaries this verb draws that the SDK does not.

**Keep ``stt_cache``.** A transcription with matching fingerprints can reuse
the per-track results. Regenerating them costs another GPU pass. Inventory
reports them as available and the CLI leaves them alone.

**Scratch datasets are refused outright.** Promoting a run changes the active
reference without moving any files. A scratch directory can therefore hold
the session's active dataset.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

from craig_stt_dataset import DatasetError, prunable_roles
from craig_stt_dataset import prune as sdk_prune

from .adopt import resolve_active_dataset
from .config import SessionConfig
from .errors import SessionIngestError
from .nextsteps import CLI, next_steps_for, step
from .paths import WSL_NOTE, Roots

#: Roles this verb prunes unless told otherwise. The SDK's manifest is the authority
#: on what is *allowed*; this is the subset that is cheap to regenerate.
DEFAULT_ROLES = ("pcm", "audio_extracted")
#: Prunable, but a re-transcription's worth of GPU to rebuild — never automatic.
DEFERRED_ROLES = ("stt_cache",)
#: Kept here as documentation; the SDK's ``prunable`` flag is what actually decides.
PRUNABLE_ROLES = ("pcm", "stt_cache", "audio_extracted")


def human_bytes(value: int) -> str:
    size = float(value)
    for unit in ("B", "KB", "MB", "GB"):
        if size < 1024:
            return f"{size:.1f} {unit}"
        size /= 1024
    return f"{size:.1f} TB"


def measure(target: Path) -> int:
    """Bytes on disk for one role's path, so the report can break the total down."""
    if not target.exists():
        return 0
    if target.is_file():
        return target.stat().st_size
    total = 0
    for child in target.rglob("*"):
        try:
            if child.is_file() and not child.is_symlink():
                total += child.stat().st_size
        except OSError:
            continue
    return total


def is_under(path: Path, root: Path) -> bool:
    try:
        return path.resolve().is_relative_to(root.resolve())
    except OSError:  # pragma: no cover - resolve on a vanished path
        return False


@dataclass(frozen=True, slots=True)
class RoleInventory:
    role: str
    path: str
    bytes: int
    pruned: bool
    reason: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "role": self.role,
            "path": self.path,
            "bytes": self.bytes,
            "pruned": self.pruned,
            "reason": self.reason,
        }


def run(
    *,
    roots: Roots,
    config: SessionConfig,
    session_id: str,
    dry_run: bool = False,
    force: bool = False,
) -> dict[str, Any]:
    """Returns the ``--json`` payload: roles pruned, paths, bytes freed, dry_run flag."""
    tree = roots.session(session_id)
    recording, dataset = resolve_active_dataset(tree, None)
    dataset_dir = Path(recording.dataset_path)

    if is_under(dataset_dir, roots.scratch):
        raise SessionIngestError(
            f"Session {session_id} uses {dataset_dir} as its active dataset. "
            "Prune does not support scratch paths. Keep this directory intact. "
            "Promoting a run leaves its files in place.",
            code="scratch_dataset",
            detail={"dataset_path": str(dataset_dir), "scratch_root": str(roots.scratch)},
        )

    chronicles = tree.chronicle_candidates()
    warnings: list[str] = []
    if not chronicles:
        # The gate stops *deletion*, not inspection: a dry run removes nothing, and
        # "how much would this reclaim?" is precisely the question asked before the
        # chronicle is written. Both escapes still say so in the payload.
        if not force and not dry_run:
            raise SessionIngestError(
                f"no session chronicle mentions {session_id} under vault/notes/sessions/. "
                f"Pruning removes decoded audio. Write and approve the chronicle before "
                f"deletion. Use --dry-run to inspect the inventory.",
                code="chronicle_missing",
                detail={"session": session_id},
                next_steps=[
                    step(
                        "record",
                        "Assemble record.json, then let the agent draft the chronicle from it.",
                        command=f"{CLI} record --session {session_id}",
                    ),
                    step(
                        "prune_forced",
                        "Override the chronicle gate only after inventory and explicit approval.",
                        command=f"{CLI} prune --session {session_id} --force",
                        required=False,
                    ),
                ],
            )
        if force:
            warnings.append(
                f"WARNING: pruning {session_id} without a session chronicle (--force). Nothing "
                f"downstream has been approved against this transcript yet."
            )
        if dry_run:
            warnings.append(
                f"no session chronicle mentions {session_id} yet — this is an inventory only, "
                f"nothing was deleted, and a real prune is still refused."
            )

    try:
        available = prunable_roles(dataset_dir)
    except DatasetError as exc:
        raise SessionIngestError(
            str(exc), code="dataset_unreadable", detail={"dataset_path": str(dataset_dir)}
        ) from exc

    roles = [role for role in DEFAULT_ROLES if role in available]
    inventory: list[RoleInventory] = []
    for role in available:
        entry = dataset.manifest.file(role)
        target = dataset_dir / entry.path if entry is not None else dataset_dir
        will_prune = role in roles
        inventory.append(
            RoleInventory(
                role=role,
                path=str(target),
                bytes=measure(target),
                pruned=will_prune and not dry_run,
                reason=None
                if will_prune
                else (
                    "regenerating it costs another GPU pass; this CLI has no flag to opt in"
                    if role in DEFERRED_ROLES
                    else "not in the default role set"
                ),
            )
        )

    bytes_freed = 0
    pruned_paths: list[str] = []
    if roles:
        try:
            report = sdk_prune(dataset_dir, roles, dry_run=dry_run)
        except DatasetError as exc:
            raise SessionIngestError(
                str(exc), code="prune_refused", detail={"roles": roles}
            ) from exc
        bytes_freed = report.bytes_freed
        pruned_paths = [str(dataset_dir / rel) for rel in report.paths]
        roles = list(report.roles)

    per_role = {row.role: row.bytes for row in inventory if row.role in roles}
    verb = "would free" if dry_run else "freed"
    lines = [
        f"{'dry-run' if dry_run else 'ok'}: {session_id} — {verb} {human_bytes(bytes_freed)} "
        f"from {dataset_dir}",
    ]
    for row in inventory:
        mark = "prune" if row.role in roles else "keep "
        lines.append(f"  {mark} {row.role:<16} {human_bytes(row.bytes):>10}  {row.path}")
        if row.reason:
            lines.append(f"        ↳ {row.reason}")
    lines.append(
        "  keep  source archive    (never prunable — Craig expires recordings; "
        "it is the only irreplaceable artifact here)"
    )
    lines.append(f"  note: {WSL_NOTE}")
    lines.extend(f"  warning: {message}" for message in warnings)

    return {
        "status": "ok",
        "session": session_id,
        "run": recording.run,
        "recording_id": recording.recording_id,
        "dataset_path": str(dataset_dir),
        "dry_run": dry_run,
        "roles": roles,
        "roles_available": list(available),
        "roles_deferred": [row.role for row in inventory if row.role not in roles],
        "inventory": [row.to_dict() for row in inventory],
        "bytes_freed": bytes_freed,
        "bytes_freed_human": human_bytes(bytes_freed),
        "bytes_by_role": per_role,
        "paths": pruned_paths,
        "chronicles": [str(path) for path in chronicles],
        "note": WSL_NOTE,
        "warnings": warnings,
        "lines": lines,
        "next_steps": next_steps_for("prune", session_id=session_id),
    }
