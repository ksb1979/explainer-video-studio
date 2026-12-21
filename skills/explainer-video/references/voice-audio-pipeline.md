# Multi-Tier Voiceover, Own-Voice Studio & `-14 LUFS` Audio Pipeline

Zero sponsor lock-in. Narrate in **your own real voice**, **your own cloned voice**, or **free UK/US neural TTS** — every path outputs identical `48kHz` stereo WAV + aligned `.captions.json` + `.srt` files so 3D scenes choreograph seamlessly to spoken timing.

---

## 1. Narrating With Your Own Voice (`my-voice` & `my-voice-clone`)

### Path A · Record Your Own Voice (`--provider my-voice`) — Studio Teleprompter + Auto-Master
Best for maximum authenticity, personal YouTube channels, founder pitches, and client presentations.

1. **Generate the Interactive Teleprompter & Cue Sheet** once scripts are approved:
   ```bash
   node "$STUDIO_SCRIPTS/voice-record-kit.mjs" \
     --project "./projects/<slug>/studio-project.json"
   ```
   This creates:
   - `audio/teleprompter.html` — Open in any browser for smooth WPM auto-scroll, mirror mode, keyboard shortcuts (`Space` = scroll, `R` = record mic), and one-click per-chapter or full-take download.
   - `audio/recording-guide.md` — Printable cue sheet with target durations and file paths.
2. **Drop in your recording(s):**
   - **Per-chapter takes:** Place `.wav`, `.mp3`, `.m4a`, `.flac`, or `.webm` files in `audio/raw/<chapter-id>.*`.
   - **Single continuous take:** Record the whole video in one file (leave a ~2s pause between chapters) and pass `--full-recording ./my-take.wav` — `voice-synth.mjs` detects silence gaps via FFmpeg `silencedetect` and slices each chapter automatically.
3. **Run Broadcast Vocal Cleanup + Caption Alignment:**
   ```bash
   # Per-chapter recordings in audio/raw/:
   node "$STUDIO_SCRIPTS/voice-synth.mjs" \
     --project "./projects/<slug>/studio-project.json" \
     --provider my-voice

   # Or single continuous recording auto-split:
   node "$STUDIO_SCRIPTS/voice-synth.mjs" \
     --project "./projects/<slug>/studio-project.json" \
     --provider my-voice \
     --full-recording "./my-full-take.wav"
   ```
   - Automatically applies a **broadcast vocal chain** (`highpass=80Hz`, `lowpass=14.5kHz`, 3:1 gentle compressor, leading dead-air trim, `-16 LUFS` vocal leveling).
   - Uses local **`whisper`** word timestamps automatically when installed, falling back smoothly to proportional script alignment.

### Path B · Narrate Using Your Own Cloned Voice (`--provider my-voice-clone`)
Best when you want your own voice on rapid drafts, revisions, or long-form documentaries without re-recording every edit.

- **Option 1 — ElevenLabs Personal Clone:**
  ```bash
  # Save your existing ElevenLabs voice ID once across all future projects:
  node "$STUDIO_SCRIPTS/voice-synth.mjs" \
    --save-profile --provider my-voice-clone --clone-engine elevenlabs \
    --voice-id "<your_voice_id>" --voice-name "My Voice"

  # Or register a new clone from a clean 30–120s sample (requires ELEVENLABS_API_KEY):
  node "$STUDIO_SCRIPTS/voice-synth.mjs" \
    --project "./projects/<slug>/studio-project.json" \
    --provider my-voice-clone --create-clone \
    --voice-sample "./my-voice-sample.wav" --voice-name "My Voice"
  ```
- **Option 2 — Local Zero-Cost Open-Source Clone (`f5-tts`):**
  ```bash
  node "$STUDIO_SCRIPTS/voice-synth.mjs" \
    --save-profile --provider my-voice-clone --clone-engine f5-tts \
    --voice-sample "$HOME/voice-samples/my-voice-15s.wav"

  node "$STUDIO_SCRIPTS/voice-synth.mjs" \
    --project "./projects/<slug>/studio-project.json" \
    --provider my-voice-clone
  ```

---

## 2. Neural TTS Providers (When Not Using Your Own Voice)

| Tier | Provider Flag | Cost & Auth | Best For |
| :--- | :--- | :--- | :--- |
| **Own Voice (Direct)** | `--provider my-voice` | `$0` · Local mic / recording | Highest authenticity; broadcast vocal cleanup + auto-split + alignment. |
| **Own Voice (Clone)** | `--provider my-voice-clone` | `ELEVENLABS_API_KEY` or local `f5-tts` | Rapid iterations in your own cloned voice; remembers saved profile. |
| **Free Neural Default** | `--provider edge` | `$0` · No API key (`edge-tts`) | Fast UK/US/AU neural narration with exact word-boundary timestamps. |
| **Gemini TTS** | `--provider gemini` | `GEMINI_API_KEY` | Expressive style-directed narration (`--style-prompt "..."`). |
| **ElevenLabs Stock** | `--provider elevenlabs` | `ELEVENLABS_API_KEY` | High-polish studio voices (`--voice-id <id>`). |
| **Offline Fallback** | `--provider offline` | `$0` · No network | Local macOS `say` or deterministic WPM timing track. |

### Built-In UK / US / AU Neural Presets (`--preset`)
- **British English (`en-GB`):** `uk-male` (`en-GB-RyanNeural`), `uk-female` (`en-GB-SoniaNeural`), `uk-warm` (`en-GB-LibbyNeural`), `uk-docu` (`en-GB-ThomasNeural`)
- **US English (`en-US`):** `us-male` (`en-US-ChristopherNeural`), `us-female` (`en-US-AriaNeural`), `us-docu` (`en-US-AndrewNeural`), `us-narrative` (`en-US-AvaNeural`)
- **Australian English (`en-AU`):** `au-male` (`en-AU-WilliamNeural`), `au-female` (`en-AU-NatashaNeural`)

---

## 3. Procedural Foley SFX, BGM Beds & `-14 LUFS` Mastering

- **14 Procedural Foley Cues (`core/audio/synth_audio.py`):** `whoosh`, `pop`, `click`, `keystroke`, `marker`, `riser`, `sub_drop`, `chime`, `radar_ping`, `paper_flip`, `data_tick`, `glitch`, `shutter`, `stamp`.
- **6 Speech-Safe Ambient BGM Beds:** `docu_drone`, `finance_drive`, `editorial_pulse`, `bento_warm`, `minimal_pad`, `cyber_grid`.
- **Broadcast Mastering:** `mix_master.py` ducks BGM by `-9 dB` under your voice, and `build-longform.mjs` applies a unified **`-14 LUFS` / `-1.5 dBTP`** loudness pass across the entire stitched master.
