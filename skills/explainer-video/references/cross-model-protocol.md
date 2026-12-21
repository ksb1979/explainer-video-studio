# Cross-Model Studio Protocol (Antigravity · Claude Code · Codex · Cursor)

Because this skill uses a single deterministic manifest (`studio-project.json`) and zero model-proprietary runtime dependencies, you can start a film in **Antigravity**, author complex Three.js shaders in **Claude Code**, run batch rendering & tests in **Codex**, and finish packaging in **Cursor** with zero context drift.

---

## 1. The Resumable State Machine (`studio-project.json`)

Every project tracks 7 explicit phases:

1. `01_research` — Verified facts in `research/brief.md` + deterministic datasets in `data/*.mjs`
2. `02_script` — Final spoken scripts in `script/chXX-*.txt` + chapter style/BGM assignments
3. `03_voice` — `audio/chXX.wav` + `audio/chXX.captions.json` + `audio/chXX.srt` + `actualDurationSec`
4. `04_scenes` — Deterministic dual-aspect HTML scenes in `scenes/chXX-*.html`
5. `05_qa_critic` — `readcheck.mjs` pass + `contact-sheet.png` visual critic score (`>= 88/100`)
6. `06_master` — Parallel chapter render + stitched `out/master-16x9.mp4` + merged `out/master.srt` / `.vtt`
7. `07_packaging` — `packaging/release-pack.md` + `packaging/thumbnail-brief.json` + A/B/C SVGs

---

## 2. Handoff Rules for Any Agent Picking Up a Project

Whenever an agent opens an existing project folder containing `studio-project.json`:

1. **Read `studio-project.json` and `brand.json` first** — never overwrite completed phases or invent new colors/fonts outside `brand.json`.
2. **Resume at the first phase not marked `"done"`** (or the specific chapter requested by the user).
3. **Honor the Content-Hash Cache:** `build-longform.mjs` automatically skips unchanged chapters (`out/.cache/*.sig`). Never delete `out/chapters/` unless `--force` is explicitly requested.
4. **Append to `handoffLog`:** After completing a phase or fixing a chapter, record `{ "at": "<ISO>", "agent": "<model-name>", "action": "<concise summary>" }` in `studio-project.json -> handoffLog` so the next model knows immediately what changed.

---

## 3. Recommended Multi-Model Strength Split (Optional)

| Phase | Ideal Strength | Notes |
| :--- | :--- | :--- |
| **Research, Data & Visual Critic (`01`, `05`, `07`)** | Antigravity / Gemini (live web search + multimodal contact-sheet inspection) | Excels at verifying live stats, inspecting `contact-sheet.png`, and writing CTR packaging. |
| **Narrative Scripting & Bespoke 3D Scenes (`02`, `04`)** | Claude Code / Antigravity | Excels at multi-act narrative craft, sculptural typography, and intricate Three.js geometry. |
| **Batch Rendering, Data ETL & Automated QA (`03`, `06`)** | Codex / Claude Code / Antigravity | Fast CLI execution of `voice-synth.mjs`, `ingest-data.mjs`, `readcheck.mjs`, and `build-longform.mjs`. |

---

## 4. Single Source of Truth Sync

Keep all models synced to the exact same skill version by running `./install.sh --update` (from your personal `explainer-video-studio` clone). All agent skill directories (`~/.claude/skills/explainer-video`, `~/.codex/skills/explainer-video`, `~/.cursor/skills/explainer-video`, `~/.agents/skills/explainer-video`, `~/.gemini/config/skills/explainer-video`) symlink directly to the same checkout.
