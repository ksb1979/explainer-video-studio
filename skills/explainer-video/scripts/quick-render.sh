#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ $# -lt 1 ]; then
  echo "Usage:"
  echo "  Multi-chapter project: $0 <path/to/studio-project.json> [16:9|9:16]"
  echo "  Single scene/style:    $0 <style-or-html> <output.mp4> [16:9|9:16]"
  exit 1
fi

TARGET="$1"

if [[ "$TARGET" == *.json ]] && [ -f "$TARGET" ]; then
  ASPECT="${2:-16:9}"
  exec node "$SCRIPT_DIR/build-longform.mjs" --project "$TARGET" --aspect "$ASPECT"
fi

if [ $# -lt 2 ]; then
  echo "Usage: $0 <style-or-html> <output.mp4> [16:9|9:16]"
  exit 1
fi

OUT_MP4="$2"
ASPECT="${3:-16:9}"
EXPLAINER_ROOT="${EXPLAINER_ROOT:-$HOME/.cache/doorlessai/explainer-video}"

if [ ! -f "$EXPLAINER_ROOT/core/build-film.mjs" ]; then
  echo "Error: EXPLAINER_ROOT ($EXPLAINER_ROOT) missing core/build-film.mjs. Run install.sh first." >&2
  exit 1
fi

exec node "$EXPLAINER_ROOT/core/build-film.mjs" "$TARGET" --aspect "$ASPECT" --out "$OUT_MP4"
