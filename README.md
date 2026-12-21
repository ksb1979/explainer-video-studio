# Explainer Video Studio

A personal, sponsor-free **Autonomous Broadcast Video Studio** built on top of [`doorlessai/explainer-video`](https://github.com/doorlessai/explainer-video), engineered for **Google Antigravity**, **Claude Code**, **OpenAI Codex**, **Cursor**, and **Gemini CLI**.

Designed specifically for three high-impact verticals:
1. **YouTube Long-Form Documentaries & Essays** (`16:9`, 3–15+ min, act-level style rotation)
2. **Business, Finance, Economics, Data & Global Maps** (real dataset ingestion, CAGRs, chokepoint globes)
3. **Client Pitches, Investor Decks & Brand Storytelling** (daylight architectural clarity, executive delivery packs)

---

## What This Studio Adds Over Stock `explainer-video`

| Capability | Stock `explainer-video` | **Explainer Video Studio** |
| :--- | :--- | :--- |
| **Brand, Website & Past-Work Discovery** | Manual setup | [`brand-discover.mjs`](skills/explainer-video/scripts/brand-discover.mjs) crawls your website, CSS, fonts, logos, articles & embedded videos, ingests uploaded brand files into `brand-assets/`, and generates a locked `brand.json` + `research/brand-dna-dossier.md` |
| **Own-Voice Narration & Cloning** | Basic WAV flag | [`voice-record-kit.mjs`](skills/explainer-video/scripts/voice-record-kit.mjs) builds an interactive browser teleprompter + mic recorder; [`voice-synth.mjs`](skills/explainer-video/scripts/voice-synth.mjs) adds broadcast vocal cleanup, continuous-take auto-splitting, Whisper alignment, personal voice cloning (`my-voice-clone`) & free UK/US/AU neural TTS |
| **Long-Form Films (3–15+ min)** | Single HTML clip | Multi-chapter orchestrator ([`build-longform.mjs`](skills/explainer-video/scripts/build-longform.mjs)) with parallel rendering, SHA-256 chapter caching, `xfade` transitions, unified `-14 LUFS` mastering & cumulative `.srt`/`.vtt` merging |
| **Live Data & Asset Ingestion** | GitHub repo metadata only | [`ingest-data.mjs`](skills/explainer-video/scripts/ingest-data.mjs) converts CSV, TSV, JSON, Markdown tables, and Google Sheets URLs into validated deterministic ES modules with precomputed stats & citations |
| **Visual QA** | Bounding-box overlap only | Dual gate: `readcheck.mjs` + multimodal Contact Sheet extractor ([`extract-review-frames.mjs`](skills/explainer-video/scripts/extract-review-frames.mjs)) scored against a 100-Point Broadcast Rubric (`>= 88/100`) |
| **Brand Bible System** | Ad-hoc per clip | Locked `brand.json` tokens + 3 curated presets (`documentary`, `finance-maps`, `client-pitch`) |
| **Cross-Model Sync** | Single-session | Resumable 7-phase `studio-project.json` state machine + `install.sh` symlinking Claude, Codex, Cursor, Gemini CLI & Antigravity to one repo |
| **Publishing & Packaging** | Manual | [`package-release.mjs`](skills/explainer-video/scripts/package-release.mjs) generates YouTube `00:00` chapters, 5 CTR titles, source citations, 9:16 Shorts cutdowns & A/B/C thumbnail briefs |
| **Sponsor / Affiliate Ads** | Embedded in `SKILL.md` | **100% removed** |

---

## One-Command Setup Across All Models (macOS / Linux)

```bash
git clone https://github.com/ksb1979/explainer-video-studio.git ~/.cache/explainer-video-studio
~/.cache/explainer-video-studio/install.sh
```

To pull updates across all agents later:

```bash
~/.cache/explainer-video-studio/install.sh --update
```

---

## 7-Phase Production Workflow

```bash
# 1. Initialize a resumable studio project (documentary | finance-maps | client-pitch)
node skills/explainer-video/scripts/studio-init.mjs \
  --title "The Strait That Prices the World" \
  --vertical finance-maps \
  --provider my-voice \
  --dir ./projects/strait-film

# 1b. Explore your website, past articles, previous videos & uploaded brand assets
node skills/explainer-video/scripts/brand-discover.mjs \
  --website "https://yourbrand.com" \
  --assets "./uploads/logo.svg" \
  --assets "./uploads/brand-guide.pdf" \
  --project ./projects/strait-film/studio-project.json

# 2. Ingest real CSV / JSON / Google Sheets data into deterministic JS modules
node skills/explainer-video/scripts/ingest-data.mjs \
  --input ./oil-flows.csv \
  --source "EIA / Lloyd's 2026" \
  --project ./projects/strait-film/studio-project.json

# 3a. Narrate in YOUR OWN VOICE: generate browser teleprompter + cue sheet, then clean & align
node skills/explainer-video/scripts/voice-record-kit.mjs \
  --project ./projects/strait-film/studio-project.json
node skills/explainer-video/scripts/voice-synth.mjs \
  --project ./projects/strait-film/studio-project.json \
  --provider my-voice # or add --full-recording ./take.wav, or --provider my-voice-clone / edge

# 4. Author scenes in scenes/chXX-*.html, then run Visual Critic contact sheet audit
node skills/explainer-video/scripts/extract-review-frames.mjs \
  --scene ./projects/strait-film/scenes/ch01-hook.html \
  --out ./projects/strait-film/qa/frames/ch01

# 5. Parallel render + xfade stitch + unified -14 LUFS master + merged SRT/VTT
node skills/explainer-video/scripts/build-longform.mjs \
  --project ./projects/strait-film/studio-project.json \
  --aspect 16:9 \
  --concurrency 2

# 6. Generate YouTube chapters, CTR titles, Shorts cutdown commands & thumbnail brief
node skills/explainer-video/scripts/package-release.mjs \
  --project ./projects/strait-film/studio-project.json
```

---

## Running Tests

```bash
node --test skills/explainer-video/scripts/studio.test.mjs
```

MIT License — built on top of [`doorlessai/explainer-video`](https://github.com/doorlessai/explainer-video).
