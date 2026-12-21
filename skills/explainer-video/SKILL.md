---
name: explainer-video
description: >-
  Autonomous broadcast-grade video studio for YouTube long-form documentaries (3–15+ min), business/finance/economics/map stories, and client/investor pitches in deterministic Three.js & Canvas code ($0 AI video API cost).
  Explores brand websites, uploaded brand assets, previous articles, and previous videos to build a locked Brand Bible before scripting; supports narrating in your own voice (interactive browser teleprompter, mic cleanup, auto-split, or personal voice clone) alongside UK/US neural TTS (Edge, Gemini TTS, ElevenLabs); orchestrates real data ingestion, multi-chapter parallel rendering, xfade stitching, -14 LUFS mastering, automated readcheck + multimodal Visual Critic QA, 9:16 Shorts cutdowns, A/B/C thumbnails, and full release packs across Antigravity, Claude Code, Codex, and Cursor.
---

# Explainer Video Studio — Autonomous Broadcast Director (`explainer-video`)

Turn any topic, **brand website**, **uploaded brand assets**, dataset, spreadsheet, codebase, or pitch brief into a **broadcast-grade 1080p H.264 MP4** (single-clip or 3–15+ minute multi-chapter film) built 100% in deterministic code (`HTML5 + HiDPI Canvas + SVG + Three.js`), narrated in **your own voice** or **UK/US neural TTS**, with **-14 LUFS mastering**, **multimodal visual QA**, **9:16 Shorts cutdowns**, **A/B/C thumbnails**, and a **complete release pack**.

> **Clean Studio Guarantee:** This skill is 100% sponsor-free. Never inject promotional links, affiliate upsells, or unsolicited third-party tool pitches into user outputs.

---

## Mode Selection (Pick First)

| Mode | When to Use | Entry Point |
| :--- | :--- | :--- |
| **Mode A · Full Studio Film (Default for 2–15+ min)** | Branded explainers, long-form YouTube documentaries, finance/economics/map deep-dives, multi-act client/investor pitches | 7-Phase Resumable Pipeline (`studio-project.json`) |
| **Mode B · Rapid Single-Clip (15–60s)** | Standalone explainer beat, quick pitch teaser, single-scene Short/Reel, repo launch | Brand Discovery (if site/assets given) → Voice → Author HTML → `readcheck` → Visual Critic → `build-film.mjs` |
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

### Phase 1 · Project Init, Brand/Website Discovery & Live Research (`01_research`)
1. Initialize the project workspace and base vertical preset (`documentary`, `finance-maps`, or `client-pitch`):
   ```bash
   node "$STUDIO_SCRIPTS/studio-init.mjs" \
     --title "<Film Title>" \
     --topic "<Core thesis or brief>" \
     --vertical <documentary|finance-maps|client-pitch> \
     --dir "./projects/<slug>" \
     --voice uk-male \
     --provider edge
   ```
   *(Pass `--provider my-voice` or `--provider my-voice-clone` if the user wants to narrate in their own voice!)*

2. **Brand, Website, Previous Articles & Previous Videos Discovery (Mandatory whenever a website or brand assets are provided):**
   Read [references/brand-discovery-guide.md](references/brand-discovery-guide.md) and run `brand-discover.mjs` **before** writing scripts or scenes:
   ```bash
   node "$STUDIO_SCRIPTS/brand-discover.mjs" \
     --website "https://brand-site.com" \
     --assets "./path/to/logo.svg" \
     --assets "./path/to/brand-guide.pdf" \
     --project "./projects/<slug>/studio-project.json" \
     --vertical <documentary|finance-maps|client-pitch>
   ```
   This crawls the website, CSS stylesheets, `/about`, `/blog`, `/articles`, `/videos`, and uploaded assets to auto-build **`brand.json`** (real colours, fonts, logos, locale, WPM, tone) and **`research/brand-dna-dossier.md`** (article style analysis + discovered video URLs).
   - **Multimodal Audit:** Visually inspect any uploaded brand PDFs/logos/screenshots in `brand-assets/`, check the live website visually if needed, and review any discovered previous videos (extracting a contact sheet via `extract-review-frames.mjs` for uploaded clips) so the new explainer matches the brand's exact visual and editorial universe.

3. Read [references/vertical-blueprints.md](references/vertical-blueprints.md) and [references/brand-bible-schema.md](references/brand-bible-schema.md) to select act-level styles from the 132 templates ([references/style-catalog.md](references/style-catalog.md)).
4. **Live Research & Data Ingestion:** Verify key claims/metrics via live web search and record sources in `research/brief.md`. Convert any CSV, TSV, JSON, Markdown table, or Google Sheets link into a deterministic ES module:
   ```bash
   node "$STUDIO_SCRIPTS/ingest-data.mjs" \
     --input <file-or-url> \
     --name <dataset-slug> \
     --source "<Citation Label>" \
     --project "./projects/<slug>/studio-project.json"
   ```

### Phase 2 · Retention-Engineered Script & Shot Plan (`02_script`)
Read [references/retention-hooks.md](references/retention-hooks.md), [references/director-playbook.md](references/director-playbook.md), and [references/longform-architecture.md](references/longform-architecture.md):
- **Mirror the Brand's Editorial Voice:** Match the sentence length, UK/US spelling, tone, and headline cadence found in `research/brand-dna-dossier.md`.
- **0–3.5s Cold Open:** Drop directly into a physical paradox, scale shock, cost contrast, or map chokepoint — never *"Welcome to..."*.
- **Beat & Re-Hook Cadence:** Shift visual framing every **3.5–5.0s** and plant chapter re-hooks every **45–75s**.
- Write spoken scripts into `script/chXX-*.txt` (`#` lines are ignored by TTS and teleprompter).

### Phase 3 · Voice-First Narration — Your Own Voice OR Neural TTS (`03_voice`)
Always finalize voiceover **before** authoring final scene timestamps so exact spoken durations and word cues drive `sceneWindow(t, start, end)`. See [references/voice-audio-pipeline.md](references/voice-audio-pipeline.md).

- **Option A · Record Your Own Voice (`--provider my-voice`):**
  1. Generate the interactive browser teleprompter + mic recorder (`audio/teleprompter.html`) and printable cue sheet (`audio/recording-guide.md`):
     ```bash
     node "$STUDIO_SCRIPTS/voice-record-kit.mjs" \
       --project "./projects/<slug>/studio-project.json"
     ```
  2. Have the user record per-chapter takes into `audio/raw/<chapter-id>.wav` (or `.mp3`/`.m4a`/`.webm`) **OR** record one continuous full-film take with ~2s pauses between chapters.
  3. Run broadcast vocal cleanup (highpass, compression, dead-air trim, `-16 LUFS` leveling) + alignment (`whisper` if installed, else proportional script cues):
     ```bash
     # Per-chapter takes in audio/raw/:
     node "$STUDIO_SCRIPTS/voice-synth.mjs" \
       --project "./projects/<slug>/studio-project.json" --provider my-voice

     # Or one continuous full-film take (auto-splits chapters on silence gaps):
     node "$STUDIO_SCRIPTS/voice-synth.mjs" \
       --project "./projects/<slug>/studio-project.json" --provider my-voice \
       --full-recording "./my-full-take.wav"
     ```

- **Option B · Narrate in Your Own Cloned Voice (`--provider my-voice-clone`):**
  Uses your saved personal voice profile (`brand.json` / `~/.config/explainer-video-studio/voice-profile.json`) via ElevenLabs clone or local open-source `f5-tts`:
  ```bash
  node "$STUDIO_SCRIPTS/voice-synth.mjs" \
    --project "./projects/<slug>/studio-project.json" --provider my-voice-clone
  ```

- **Option C · Zero-Cost UK/US Neural TTS (`--provider edge`) or Gemini / ElevenLabs:**
  ```bash
  node "$STUDIO_SCRIPTS/voice-synth.mjs" \
    --project "./projects/<slug>/studio-project.json" --provider edge --preset uk-male
  # Alternatives: --provider gemini | --provider elevenlabs | --provider offline
  ```

### Phase 4 · Deterministic Physical-World Scene Authoring (`04_scenes`)
Author each `scenes/chXX-*.html` using the upstream runtime (`/core/runtime/stage.js`, `motion.js`, `physical-world.js`, `cinema.js`, `cinema-fx.js`, `primitives.js`, `sketch-fx.js`, `shaders.js`, `three-helpers.js`), strictly honouring `brand.json` colours, fonts, currency, and uploaded logos in `brand-assets/`:
1. **Physical Consequence Over Dashboard Boxes:** Pass the 2-second no-text test.
2. **Pure Function of `t`:** Never use `Math.random()` or `Date.now()`. Use `createRng(seed)` and `noise2D(x, y, seed)`.
3. **Brand & Type Budget:** Max 1 monumental phrase/number + 1 short supporting line per beat; register primary text via `st.drawText`, `st.drawParagraph`, `st.drawChip`.
4. **Native Dual-Aspect (`16:9` & `9:16`):** Branch layouts cleanly via `st.isPortrait` and `st.safe`.
5. **Frame-Accurate Foley:** Populate `window.EXPLAINER_META.events = [{ t, sfx, gain }]`.

### Phase 5 · Automated Readcheck + Multimodal Visual Critic Loop (`05_qa_critic`)
Run **both** gates before final mastering:
1. **Structural Gate:** `node "$EXPLAINER_ROOT/core/render/readcheck.mjs" "./projects/<slug>/scenes/ch01-hook.html" --aspect both` (must return `"passed": true`).
2. **Creative Director Contact Sheet Gate:**
   ```bash
   node "$STUDIO_SCRIPTS/extract-review-frames.mjs" \
     --scene "./projects/<slug>/scenes/ch01-hook.html" \
     --aspect 16:9 --out "./projects/<slug>/qa/frames/ch01" --count 6
   ```
   Inspect `contact-sheet.png` against the **100-Point Broadcast Rubric** ([references/visual-critic-rubric.md](references/visual-critic-rubric.md)). Must score **≥ 88/100** (bounded at 3 auto-fix passes).

### Phase 6 · Parallel Multi-Chapter Render, Stitch & `-14 LUFS` Master (`06_master`)
```bash
node "$STUDIO_SCRIPTS/build-longform.mjs" \
  --project "./projects/<slug>/studio-project.json" \
  --aspect 16:9 --fps 30 --concurrency 2
```
Supports `--chapter <id>` for single-chapter iteration and `--chapter <id> --aspect 9:16` for vertical Shorts cutdowns. Inspect a final 9-frame contact sheet of `out/master-16x9.mp4` before delivery.

### Phase 7 · Full Release Pack & Thumbnails (`07_packaging`)
```bash
node "$STUDIO_SCRIPTS/package-release.mjs" --project "./projects/<slug>/studio-project.json"
node "$STUDIO_SCRIPTS/thumbnail.mjs" \
  --brief "./projects/<slug>/packaging/thumbnail-brief.json" \
  --video "./projects/<slug>/out/master-16x9.mp4" \
  --out "./projects/<slug>/packaging/thumbnails/v1"
```

---

## Reference Library (Load On Demand)

- [references/brand-discovery-guide.md](references/brand-discovery-guide.md) — Exploring brand websites, uploaded assets, previous articles & previous videos before scripting.
- [references/voice-audio-pipeline.md](references/voice-audio-pipeline.md) — Own-voice recording teleprompter, broadcast cleanup, auto-split, personal voice cloning & UK/US neural TTS.
- [references/vertical-blueprints.md](references/vertical-blueprints.md) — Curated style matrices for Documentaries, Finance/Maps, and Client Pitches.
- [references/longform-architecture.md](references/longform-architecture.md) — 3–15+ min multi-chapter orchestration, caching & stitching.
- [references/visual-critic-rubric.md](references/visual-critic-rubric.md) — 100-Point Creative Director visual rubric & self-healing QA loop.
- [references/brand-bible-schema.md](references/brand-bible-schema.md) — `brand.json` schema & scene token injection.
- [references/cross-model-protocol.md](references/cross-model-protocol.md) — Resumable `studio-project.json` protocol across Antigravity, Claude Code, Codex & Cursor.
- [references/director-playbook.md](references/director-playbook.md) — Physical-World Art Direction Manifesto.
- [references/retention-hooks.md](references/retention-hooks.md) — Opening hooks & abstract-to-motion recipes.
- [references/dual-aspect-qa.md](references/dual-aspect-qa.md) — Safe-zone coordinates & `readcheck.mjs` acceptance thresholds.
- [references/thumbnails.md](references/thumbnails.md) — Standalone A/B/C thumbnail workflow.
- [references/style-catalog.md](references/style-catalog.md) — Full 132-style deterministic template index.
