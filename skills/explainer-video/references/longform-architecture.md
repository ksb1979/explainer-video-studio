# Long-Form Multi-Chapter Architecture (3–15+ Minute Films)

Single-HTML timelines break down past ~60 seconds: scene files become huge, rendering is single-threaded, a 1-second edit forces re-rendering the entire film, and visual fatigue sets in. This studio solves long-form production by decomposing films into **independent, cacheable chapter scenes** orchestrated by `studio-project.json` and `scripts/build-longform.mjs`.

---

## 1. Chapter Decomposition Rules

| Target Runtime | Recommended Chapters | Avg Chapter Length | Style Shifts |
| :---: | :---: | :---: | :---: |
| **2 – 4 min** | `4 – 5 chapters` | `30 – 50s` | `3 – 4` distinct templates |
| **5 – 8 min** | `6 – 8 chapters` | `45 – 75s` | `4 – 5` distinct templates |
| **8 – 15 min** | `8 – 14 chapters` | `60 – 90s` | `5 – 6` distinct templates (alternate light/dark!) |

### Rules for Every Chapter
1. **Self-Contained Scene File:** Each chapter lives at `scenes/chXX-<slug>.html` with its own `window.DUR`, `window.seekTo(t)`, `window.__EXPLAINER_READCHECK__(t)`, and `window.EXPLAINER_META`.
2. **Voice-Driven Duration:** Never guess chapter duration. Run `voice-synth.mjs --project studio-project.json` first; read `audio/chXX.captions.json` so `window.DUR = Math.ceil(voiceDuration + 0.6)`.
3. **Internal Multi-Act Beats:** Even inside a 60-second chapter, structure 4–8 visual beats using `resolveScene(t, SCENES)` so framing shifts every 3.5–5.0s.
4. **Chapter Re-Hooks:** End every chapter (except the finale) on a forward-pulling transition line (*"Which raised an even bigger problem..."*, *"Until one map changed everything..."*) paired with a subtle `riser` or `sub_drop` Foley cue.

---

## 2. Seamless Transition & Audio Continuity

`scripts/build-longform.mjs` handles assembly automatically:

1. **Per-Chapter Incremental Cache:** Computes a SHA-256 hash of `scenes/chXX.html` + `audio/chXX.wav` + `aspect` + `fps` in `out/.cache/chXX.sig`. Editing Chapter 4 only re-renders Chapter 4, then re-stitches the master in seconds.
2. **Parallel Chapter Rendering:** Runs `--concurrency 2` (or `3–4` on multi-core workstations) to render multiple chapters simultaneously.
3. **Transition Choreography:**
   - `"transitionOut": "cut"` — Hard editorial cut (best after a cold open or high-impact punchline).
   - `"transitionOut": "fade"` (`"transitionDurationSec": 0.5`) — Smooth `xfade` + `acrossfade` dissolve between distinct narrative acts.
4. **Unified Broadcast Master (`-14 LUFS`):** Applies a final FFmpeg `loudnorm=I=-14:TP=-1.5:LRA=11` pass across the stitched timeline so BGM beds and voice levels stay rock-steady from minute 0 to minute 15.
5. **Exact Cumulative Subtitles & YouTube Chapters:** Shifts every chapter's `.srt` timestamps by its exact timeline offset (subtracting `xfade` overlap durations) to generate `out/master.srt`, `out/master.vtt`, and `masterTimestamp` (`00:00`, `00:35`, `01:50`, ...) inside `studio-project.json`.

---

## 3. Turning Long-Form Into 9:16 Vertical Shorts

Because every chapter scene uses `st.isPortrait` and `st.safe`, any high-tension chapter (especially `ch01-hook` or a standout data reveal) can be exported immediately as a native `1080×1920` vertical Short:

```bash
node "$STUDIO_SCRIPTS/build-longform.mjs" \
  --project "./projects/<slug>/studio-project.json" \
  --chapter ch01-hook \
  --aspect 9:16
```

Declare 1–3 high-retention chapters inside `studio-project.json -> shortsCandidates` so `package-release.mjs` automatically outputs their render commands and vertical hooks.
