import os
import subprocess
from pathlib import Path

RUNTIME = Path(__file__).resolve().parents[1] / "runtime.sh"


def _read_runtime(root: Path, **overrides: str) -> list[str]:
    result = subprocess.run(
        [
            "bash",
            "-uc",
            'source "$1"; book_ingest_environment "$2"; '
            'printf "%s\\n" "${LD_LIBRARY_PATH-unset}" "$CUDA_CACHE_PATH" '
            '"$TRITON_CACHE_DIR" "$TRITON_DEFAULT_FP_FUSION"',
            "test",
            str(RUNTIME),
            str(root),
        ],
        env={"PATH": os.environ["PATH"], "TORCH_HOME": "/project/.cache/torch", **overrides},
        capture_output=True,
        check=True,
        text=True,
    )
    return result.stdout.splitlines()


def test_native_environment_only_sets_compiler_defaults(tmp_path):
    assert _read_runtime(tmp_path) == [
        "unset",
        "/project/.cache/torch/cuda",
        "/project/.cache/torch/triton",
        "1",
    ]


def test_wsl_loader_match_and_explicit_overrides(tmp_path):
    lib = tmp_path / "lib"
    lib.mkdir()
    (lib / "libcuda.so.1").write_bytes(b"current")
    for name in ("previous", "current"):
        driver = tmp_path / "drivers" / f"nv_dispi.inf_{name}"
        driver.mkdir(parents=True)
        (driver / "libcuda_loader.so").write_text(name, encoding="utf-8")
        (driver / "libnvidia-ptxjitcompiler.so.1").touch()
        if name == "previous":
            assert _read_runtime(tmp_path)[0] == "unset"

    assert _read_runtime(
        tmp_path,
        LD_LIBRARY_PATH="/external",
        TTRPG_ALLOW_HOST_CACHES="1",
        CUDA_CACHE_PATH="/cuda",
        TRITON_CACHE_DIR="/triton",
        TRITON_DEFAULT_FP_FUSION="0",
    ) == [f"/external:{lib}:{tmp_path}/drivers/nv_dispi.inf_current", "/cuda", "/triton", "0"]
