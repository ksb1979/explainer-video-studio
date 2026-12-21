---
name: explainer-video
description: >-
  Autonomous broadcast-grade video studio for YouTube long-form documentaries (3–15+ min), business/finance/economics/map stories, and client/investor pitches in deterministic Three.js & Canvas code ($0 AI video API cost).
  Orchestrates live research, real data ingestion (CSV/JSON/Sheets/URLs), multi-tier UK/US neural TTS (Edge, Gemini TTS, ElevenLabs, BYO voice), multi-chapter parallel rendering, xfade stitching, -14 LUFS mastering, automated readcheck + multimodal Visual Critic QA, 9:16 Shorts cutdowns, A/B/C thumbnails, and full YouTube/client release packs across Antigravity, Claude Code, Codex, and Cursor.
---

# Explainer Video Studio — Autonomous Broadcast Director (`explainer-video`)

Turn any research topic, dataset, spreadsheet, codebase, or pitch brief into a **broadcast-grade 1080p H.264 MP4** (single-clip or 3–15+ minute multi-chapter film) built 100% in deterministic code (`HTML5 + HiDPI Canvas + SVG + Three.js`), paired with **UK/US multi-tier narration**, **-14 LUFS audio mastering**, **multimodal visual QA**, **9:16 Shorts cutdowns**, **A/B/C thumbnails**, and a **complete release pack**.

> **Clean Studio Guarantee:** This skill is 100% sponsor-free. Never inject promotional links, affiliate upsells, or unsolicited third-party tool pitches into user outputs.

---

## Mode Selection (Pick First)

| Mode | When to Use | Entry Point |
| :--- | :--- | :--- |
| **Mode A · Full Studio Film (Default for 2–15+ min)** | Long-form YouTube documentaries, finance/economics/map deep-dives, multi-act client/investor pitches | 7-Phase Resumable Pipeline (`studio-project.json`) |
| **Mode B · Rapid Single-Clip (15–60s)** | Standalone explainer beat, quick pitch teaser, single-scene Short/Reel, repo launch | Bootstrap `$EXPLAINER_ROOT` → Author HTML → `readcheck` → Visual Critic → `build-film.mjs` |
| **Mode C · Standalone Thumbnails** | Cover art, CTR hook testing, editable SVG/JPG packaging without building a video | Read [references/thumbnails.md](references/thumbnails.md) → run `scripts/thumbnail.mjs` |

---

## Environment Bootstrap (Run Once Per Machine)

Resolve both **`$STUDIO_SCRIPTS`** (the `scripts/` folder next to this `SKILL.md`) and **`$EXPLAINER_ROOT`** (the upstream rendering engine containing `core/runtime/stage.js`, `styles/`, `docs/thumbnails/`, and `node_modules/three`):

```bash
export EXPLAINER_ROOT="${EXPLAINER_ROOT:-$HOME/.cache/doorlessai/explainer-video}"
if [ ! -f "$EXPLAINER_ROOT/core/runtime/stage.js" ] || [ ! -d "$EXPLAINER_ROOT/node_modules/three" ]; then
  mkdir -p "$(dirname "$EXPLAINER_ROOT")"
  [ -d "$EXPLAINER_ROOT/.git" ] || git clone --depth 1 https://github.com/doorlessai/explainer-video.git "$EXPLAINER_ROOT"
  npm --prefix "$EXPLAINER_ROOT" install --no-audit --no-fund
fi
```

---

## Mode A · The 7-Phase Autonomous Studio Pipeline

Every multi-chapter film uses a shared, resumable **`studio-project.json`** manifest so **Antigravity, Claude Code, Codex, and Cursor** can collaborate or resume at any phase with zero context drift. See [references/cross-model-protocol.md](references/cross-model-protocol.md).

### Phase 1 · Project Init, Brand Bible & Live Research (`01_research`)
1. Initialize the project workspace and lock in a vertical Brand Bible (`documentary`, `finance-maps`, or `client-pitch`, or pass `--brand <custom.json>`):
   ```bash
   node "$STUDIO_SCRIPTS/studio-init.mjs" \
     --title "<Film Title>" \
     --topic "<Core thesis or brief>" \
     --vertical <documentary|finance-maps|client-pitch> \
     --dir "./projects/<slug>" \
     --voice uk-male \
     --provider edge
   ```
2. Read [references/vertical-blueprints.md](references/vertical-blueprints.md) and [references/brand-bible-schema.md](references/brand-bible-schema.md) to select the exact act-level style rotation from the 132 templates ([references/style-catalog.md](references/style-catalog.md)) so long-form videos shift visual texture across chapters without losing brand coherence.
3. **Live Research & Fact Verification:** When making factual documentaries, finance/macro stories, or market pitches, verify every key number, date, and source via live web search or user-supplied files. Record verified claims + source URLs in `research/brief.md`. Never fabricate statistics or mock real-world charts.
4. **Live Data Ingestion:** Convert any CSV, TSV, JSON, Markdown table, Google Sheets export URL, or public API JSON into a deterministic ES module with precomputed min/max/delta/CAGR stats:
   ```bash
   node "$STUDIO_SCRIPTS/ingest-data.mjs" \
     --input <file-or-url> \
     --name <dataset-slug> \
     --source "<Citation Label>" \
     --project "./projects/<slug>/studio-project.json"
   ```
   Scenes import this directly (`import { DATASET, ROWS, STATS } from "../data/<slug>.mjs"`).

### Phase 2 · Retention-Engineered Script & Shot Plan (`02_script`)
Read [references/retention-hooks.md](references/retention-hooks.md), [references/director-playbook.md](references/director-playbook.md), and [references/longform-architecture.md](references/longform-architecture.md):
- **0–3.5s Cold Open:** Drop directly into a physical paradox, scale shock, cost contrast, or map chokepoint — never *"Welcome to..."* or a logo bumper on YouTube.
- **Beat Cadence:** Shift visual state, data view, or camera framing every **3.5–5.0 seconds**.
- **Long-Form Re-Hooks:** Plant a fresh curiosity loop or paradigm shift every **45–75 seconds** at chapter boundaries so retention holds across 3–15+ minutes.
- Write clean spoken narration into each `script/chXX-*.txt` file (`#` lines are ignored by TTS) and update chapter metadata (`title`, `style`, `bgm`, `transitionOut`) in `studio-project.json`.

### Phase 3 · Voice-First Multi-Tier Synthesis (`03_voice`)
Always synthesize voiceover **before** authoring final scene timestamps so exact spoken durations and word cues drive `sceneWindow(t, start, end)`. See [references/voice-audio-pipeline.md](references/voice-audio-pipeline.md):

```bash
# Default $0 UK/US neural TTS (edge-tts) across all chapters:
node "$STUDIO_SCRIPTS/voice-synth.mjs" \
  --project "./projects/<slug>/studio-project.json" \
  --provider edge \
  --preset uk-male

# Alternatives (plug-and-play):
#   --provider gemini     (uses GEMINI_API_KEY)
#   --provider elevenlabs (uses ELEVENLABS_API_KEY + --voice-id)
#   --provider byo        (aligns recorded chapter WAV/MP3 files)
#   --provider offline    (deterministic offline fallback)
```

`voice-synth.mjs` writes `audio/chXX.wav`, `audio/chXX.captions.json`, `audio/chXX.srt`, and updates `actualDurationSec` in `studio-project.json`.

### Phase 4 · Deterministic Physical-World Scene Authoring (`04_scenes`)
Author each `scenes/chXX-*.html` using the upstream runtime (`/core/runtime/stage.js`, `motion.js`, `physical-world.js`, `cinema.js`, `cinema-fx.js`, `primitives.js`, `sketch-fx.js`, `shaders.js`, `three-helpers.js`) while applying `brand.json` colours/fonts and inspecting `$EXPLAINER_ROOT/styles/<style-id>/STYLE.md` + `demo/index.html` as the visual bar:
1. **Physical Consequence Over Dashboard Boxes:** Pass the 2-second no-text test — real lit 3D worlds, scale monoliths, draining vessels, relief maps, physical dossiers, architectural chambers — not generic dark rounded cards.
2. **Pure Function of `t`:** Never use `Math.random()` or `Date.now()`. Use `createRng(seed)` and `noise2D(x, y, seed)`.
3. **Brand & Type Budget:** Maximum 1 monumental phrase/number + 1 short supporting line per beat. Register all primary text with `st.drawText`, `st.drawParagraph`, and `st.drawChip`.
4. **Native Dual-Aspect (`16:9` & `9:16`):** Branch layouts cleanly via `st.isPortrait` and `st.safe` so chapters can render both the `16:9` master and `9:16` Shorts cutdowns without cropping.
5. **Frame-Accurate Foley:** Populate `window.EXPLAINER_META.events = [{ t, sfx, gain }]` (and mirror in `studio-project.json` if needed) using the 14 procedural cues (`paper_flip`, `marker`, `whoosh`, `pop`, `click`, `keystroke`, `riser`, `sub_drop`, `chime`, `radar_ping`, `data_tick`, `glitch`, `shutter`, `stamp`).

### Phase 5 · Automated Readcheck + Multimodal Visual Critic Loop (`05_qa_critic`)
Never render a full multi-minute MP4 blind. Run **both** gates before final mastering:

1. **Structural Gate (`readcheck.mjs`):**
   ```bash
   node "$EXPLAINER_ROOT/core/render/readcheck.mjs" "./projects/<slug>/scenes/ch01-hook.html" --aspect both
   ```
   Must return `"passed": true` (zero JS errors, zero clipped edges, `<32%` label overlap, non-static motion).

2. **Creative Director Visual Critic Gate (`extract-review-frames.mjs`):**
   Extract a 6-frame contact sheet **directly from the HTML scene** (fast, no MP4 encode needed):
   ```bash
   node "$STUDIO_SCRIPTS/extract-review-frames.mjs" \
     --scene "./projects/<slug>/scenes/ch01-hook.html" \
     --aspect 16:9 \
     --out "./projects/<slug>/qa/frames/ch01" \
     --count 6
   ```
   Open `contact-sheet.png` visually and score it against the **100-Point Broadcast Rubric** in [references/visual-critic-rubric.md](references/visual-critic-rubric.md).
   - **Score ≥ 88/100:** Approve chapter and record `criticScore` in `studio-project.json`.
   - **Score < 88/100:** Fix the lowest-scoring issues (composition, lighting, contrast, text hierarchy, dead space, brand drift) and re-run up to **3 polish passes**.

### Phase 6 · Parallel Multi-Chapter Render, Stitch & `-14 LUFS` Master (`06_master`)
Render all chapters in parallel (with content-hash caching so unchanged chapters skip re-rendering), stitch with `xfade`/cuts, apply a unified `-14 LUFS / -1.5 dBTP` loudness pass, and merge cumulative `.srt` + `.vtt` subtitles:

```bash
node "$STUDIO_SCRIPTS/build-longform.mjs" \
  --project "./projects/<slug>/studio-project.json" \
  --aspect 16:9 \
  --fps 30 \
  --concurrency 2
```

For fast single-chapter iteration, pass `--chapter ch02-setup`. For 9:16 Shorts cutdowns of the highest-tension chapter, pass `--chapter ch01-hook --aspect 9:16`.

Finally, run `extract-review-frames.mjs --mp4 ./projects/<slug>/out/master-16x9.mp4 --out ./projects/<slug>/qa/final-sheet --count 9` and visually inspect the final contact sheet to confirm end-to-end polish.

### Phase 7 · Full Release Pack & Thumbnails (`07_packaging`)
Generate exact YouTube `00:00` chapter timestamps, 5 CTR-tested title variants, verified source citations, 9:16 Shorts cutdown commands, executive pitch notes, and `packaging/thumbnail-brief.json`:

```bash
node "$STUDIO_SCRIPTS/package-release.mjs" \
  --project "./projects/<slug>/studio-project.json"
```

Then generate A/B/C editable thumbnails from the finished master cut:

```bash
node "$STUDIO_SCRIPTS/thumbnail.mjs" \
  --brief "./projects/<slug>/packaging/thumbnail-brief.json" \
  --video "./projects/<slug>/out/master-16x9.mp4" \
  --out "./projects/<slug>/packaging/thumbnails/v1"
```

---

## Mode B · Rapid Single-Clip Workflow (15–60s)

For quick single-scene videos without multi-chapter stitching:
1. Synthesize voiceover via `node "$STUDIO_SCRIPTS/voice-synth.mjs" --script-file narration.txt --preset uk-male --out-wav out/voice.wav --out-json out/captions.json --out-srt out/captions.srt`.
2. Author deterministic `index.html` using `brand.json` tokens + target style from `references/style-catalog.md`.
3. Run `readcheck.mjs index.html --aspect both` AND `extract-review-frames.mjs --scene index.html --out qa/frames` and visually audit `contact-sheet.png` (≥ 88/100).
4. Render MP4 via `node "$EXPLAINER_ROOT/core/build-film.mjs" index.html --aspect 16:9 --fps 30 --out out/film-16x9.mp4 --poster out/poster.webp`.

---

## Reference Library (Load On Demand)

- [references/vertical-blueprints.md](references/vertical-blueprints.md) — Curated style matrices, pacing curves, and visual recipes for Documentaries, Finance/Maps, and Client Pitches.
- [references/longform-architecture.md](references/longform-architecture.md) — 3–15+ min chapter architecture, act-level style rotation, and stitching mechanics.
- [references/visual-critic-rubric.md](references/visual-critic-rubric.md) — 100-Point Creative Director visual rubric and self-healing QA protocol.
- [references/brand-bible-schema.md](references/brand-bible-schema.md) — `brand.json` schema, 3 bundled presets, and scene token injection.
- [references/voice-audio-pipeline.md](references/voice-audio-pipeline.md) — UK/US neural TTS presets, Gemini/ElevenLabs/BYO voice routing, Foley SFX, and `-14 LUFS` mastering.
- [references/cross-model-protocol.md](references/cross-model-protocol.md) — Shared `studio-project.json` state machine and handoff rules for Antigravity, Claude Code, Codex, and Cursor.
- [references/director-playbook.md](references/director-playbook.md) — Physical-World Art Direction Manifesto and 5 Golden Rules.
- [references/retention-hooks.md](references/retention-hooks.md) — Opening 3-second hook formulas and abstract-to-motion translation matrix.
- [references/dual-aspect-qa.md](references/dual-aspect-qa.md) — Safe-zone coordinates and `readcheck.mjs` acceptance thresholds.
- [references/thumbnails.md](references/thumbnails.md) — Standalone cover art and A/B/C thumbnail workflow.
- [references/style-catalog.md](references/style-catalog.md) — Full 132-style deterministic template index.
