#!/usr/bin/env bash
# explainer-video-studio · install.sh
# Universal one-command installer & updater across:
#   Google Antigravity · Claude Code · OpenAI Codex · Cursor · Gemini CLI
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILL_SRC="$SCRIPT_DIR/skills/explainer-video"
UPSTREAM_REPO="https://github.com/doorlessai/explainer-video.git"
EXPLAINER_ROOT="${EXPLAINER_ROOT:-$HOME/.cache/doorlessai/explainer-video}"

MODE="install"
DRY_RUN=0

for arg in "$@"; do
  case "$arg" in
    --update) MODE="update" ;;
    --uninstall) MODE="uninstall" ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help)
      echo "Usage: ./install.sh [--update | --uninstall | --dry-run]"
      exit 0
      ;;
  esac
done

AGENT_SKILL_DIRS=(
  "$HOME/.claude/skills"
  "$HOME/.codex/skills"
  "$HOME/.cursor/skills"
  "$HOME/.agents/skills"
  "$HOME/.gemini/config/skills"
)

run_cmd() {
  if [ "$DRY_RUN" -eq 1 ]; then
    echo "[dry-run] $*"
  else
    "$@"
  fi
}

if [ "$MODE" = "uninstall" ]; then
  echo "Removing explainer-video symlinks..."
  for dir in "${AGENT_SKILL_DIRS[@]}"; do
    target="$dir/explainer-video"
    if [ -L "$target" ]; then
      run_cmd rm -f "$target"
      echo "  Removed $target"
    fi
  done
  echo "Done. Upstream cache at $EXPLAINER_ROOT was preserved (remove manually if desired)."
  exit 0
fi

if [ "$MODE" = "update" ] && [ -d "$SCRIPT_DIR/.git" ]; then
  echo "Updating explainer-video-studio..."
  run_cmd git -C "$SCRIPT_DIR" pull --ff-only
fi

echo "1/3 · Ensuring upstream 3D rendering engine at $EXPLAINER_ROOT..."
if [ ! -d "$EXPLAINER_ROOT/.git" ]; then
  run_cmd mkdir -p "$(dirname "$EXPLAINER_ROOT")"
  run_cmd git clone --depth 1 "$UPSTREAM_REPO" "$EXPLAINER_ROOT"
elif [ "$MODE" = "update" ]; then
  run_cmd git -C "$EXPLAINER_ROOT" pull --ff-only || true
fi

if [ ! -d "$EXPLAINER_ROOT/node_modules/three" ] || [ "$MODE" = "update" ]; then
  run_cmd npm --prefix "$EXPLAINER_ROOT" install --no-audit --no-fund
fi

echo "2/3 · Linking explainer-video studio skill across all AI coding agents..."
for dir in "${AGENT_SKILL_DIRS[@]}"; do
  run_cmd mkdir -p "$dir"
  run_cmd ln -sfn "$SKILL_SRC" "$dir/explainer-video"
  echo "  ✓ $dir/explainer-video"
done

echo "3/3 · Checking local studio toolchain..."
check_bin() {
  if command -v "$1" >/dev/null 2>&1; then
    echo "  ✓ $1 ($(command -v "$1"))"
  else
    echo "  ! $1 missing — $2"
  fi
}

check_bin node "Install Node.js 20+"
check_bin python3 "Install Python 3.10+"
check_bin ffmpeg "Install FFmpeg (macOS: brew install ffmpeg | Ubuntu: sudo apt-get install ffmpeg)"
check_bin ffprobe "Bundled with FFmpeg"

if command -v google-chrome >/dev/null 2>&1 || command -v chromium >/dev/null 2>&1 || command -v chromium-browser >/dev/null 2>&1 || [ -d "/Applications/Google Chrome.app" ]; then
  echo "  ✓ Chromium / Google Chrome detected"
else
  echo "  ! Chrome/Chromium not detected — install Chrome or run: npx --prefix \"$EXPLAINER_ROOT\" playwright-core install chromium"
fi

if command -v python3 >/dev/null 2>&1; then
  python3 -c "import numpy, scipy" >/dev/null 2>&1 && echo "  ✓ Python numpy + scipy ready" || echo "  ! Optional Python audio libs missing — run: pip install numpy scipy edge-tts pillow"
  python3 -c "import edge_tts" >/dev/null 2>&1 && echo "  ✓ Python edge-tts ready (\$0 UK/US neural TTS)" || echo "  ! edge-tts not installed — run: pip install edge-tts (for free UK/US neural voices)"
fi

echo ""
echo "Explainer Video Studio is ready across Claude Code, Codex, Cursor, Gemini CLI & Antigravity."
echo "Try: node \"$SKILL_SRC/scripts/studio-init.mjs\" --title \"My First Documentary\" --vertical documentary --dir ./projects/demo"
