# Shared by the two Bash launchers after .agents/env.sh.
book_ingest_environment() {
  local wsl_root="${1:-/usr/lib/wsl}" driver

  # These compiler caches otherwise go to ~/.nv and ~/.triton. TORCH_HOME
  # already follows the workspace cache policy, including the host opt-in.
  if [[ "${TTRPG_ALLOW_HOST_CACHES:-0}" != 1 ]]; then
    export CUDA_CACHE_PATH="$TORCH_HOME/cuda"
    export TRITON_CACHE_DIR="$TORCH_HOME/triton"
  fi
  # Keep Triton 3.9's fusion default explicit to avoid a warning on every PDF.
  export TRITON_DEFAULT_FP_FUSION="${TRITON_DEFAULT_FP_FUSION:-1}"

  # On WSL an older distro PTX compiler can crash torch.cuda.is_available().
  # Only add the driver matching the active WSL loader. Keep explicit paths
  # first, with the WSL loader ahead of the driver directory.
  [[ -f "$wsl_root/lib/libcuda.so.1" ]] || return 0
  for driver in "$wsl_root"/drivers/nv*.inf_*; do
    [[ -f "$driver/libnvidia-ptxjitcompiler.so.1" ]] || continue
    if cmp -s "$wsl_root/lib/libcuda.so.1" "$driver/libcuda_loader.so"; then
      export LD_LIBRARY_PATH="${LD_LIBRARY_PATH:+$LD_LIBRARY_PATH:}$wsl_root/lib:$driver"
      break
    fi
  done
}
