# Multi-Tier Voiceover, Foley & `-14 LUFS` Audio Pipeline

Zero sponsor lock-in. Route any chapter or project through free UK/US neural voices by default, or plug in Gemini TTS, ElevenLabs, or your own recorded voiceover with identical `.wav` + `.captions.json` + `.srt` outputs.

---

## 1. Multi-Tier Voiceover Providers (`scripts/voice-synth.mjs`)

| Tier | Provider Flag | Cost & Auth | Best For |
| :--- | :--- | :--- | :--- |
| **Tier 1 (Default)** | `--provider edge` | `$0` · No API key (`edge-tts`) | Fast UK/US neural narration with exact word-boundary timestamps (`en-GB-*`, `en-US-*`, `en-AU-*`). |
| **Tier 2** | `--provider gemini` | `GEMINI_API_KEY` | Expressive, style-directed narration via Gemini TTS (`--style-prompt "Speak like a calm British documentary narrator"`). |
| **Tier 3** | `--provider elevenlabs` | `ELEVENLABS_API_KEY` | Custom cloned channel voices or flagship studio narration (`--voice-id <id>`). |
| **Tier 4 (BYO)** | `--provider byo` | `$0` · Local `.wav`/`.mp3`/`.m4a` | Your own studio mic recording — automatically normalized to `48kHz` stereo WAV and aligned to `.srt`. |
| **Offline Fallback** | `--provider offline` | `$0` · No network | Local macOS `say` or deterministic WPM timing track for offline builds/CI tests. |

### Built-In UK & US Neural Presets (`--preset`)
- **British English (`en-GB`):** `uk-male` (`en-GB-RyanNeural`), `uk-female` (`en-GB-SoniaNeural`), `uk-warm` (`en-GB-LibbyNeural`), `uk-docu` (`en-GB-ThomasNeural`)
- **US English (`en-US`):** `us-male` (`en-US-ChristopherNeural`), `us-female` (`en-US-AriaNeural`), `us-docu` (`en-US-AndrewNeural`), `us-narrative` (`en-US-AvaNeural`)
- **Australian English (`en-AU`):** `au-male` (`en-AU-WilliamNeural`), `au-female` (`en-AU-NatashaNeural`)

Run `node "$STUDIO_SCRIPTS/voice-synth.mjs" --list-presets` to inspect all presets.

### Commands

```bash
# Synthesize every chapter in a studio project (default UK male neural voice):
node "$STUDIO_SCRIPTS/voice-synth.mjs" \
  --project "./projects/<slug>/studio-project.json" \
  --provider edge \
  --preset uk-male

# Use Gemini TTS with director notes:
node "$STUDIO_SCRIPTS/voice-synth.mjs" \
  --project "./projects/<slug>/studio-project.json" \
  --provider gemini \
  --preset uk-docu \
  --style-prompt "Measured, authoritative British documentary narrator with crisp pacing."

# Use ElevenLabs with your custom voice ID:
node "$STUDIO_SCRIPTS/voice-synth.mjs" \
  --project "./projects/<slug>/studio-project.json" \
  --provider elevenlabs \
  --voice-id "<your_voice_id>"

# Single-file BYO recorded voice alignment:
node "$STUDIO_SCRIPTS/voice-synth.mjs" \
  --provider byo \
  --audio-file ./recordings/take1.wav \
  --script-file ./script/ch01-hook.txt \
  --out-wav ./audio/ch01-hook.wav \
  --out-json ./audio/ch01-hook.captions.json \
  --out-srt ./audio/ch01-hook.srt
```

---

## 2. Procedural Foley SFX (`core/audio/synth_audio.py`)

14 zero-royalty 48kHz stereo Foley cues synthesized mathematically:
`whoosh`, `pop`, `click`, `keystroke`, `marker`, `riser`, `sub_drop`, `chime`, `radar_ping`, `paper_flip`, `data_tick`, `glitch`, `shutter`, `stamp`.

- **Documentary & Evidence:** `paper_flip`, `shutter`, `marker`, `sub_drop`, `riser`
- **Finance & Global Maps:** `data_tick`, `radar_ping`, `stamp`, `whoosh`, `chime`
- **Client & Investor Pitches:** `pop`, `click`, `whoosh`, `chime`, `keystroke`

---

## 3. Procedural Ambient BGM Beds & `-14 LUFS` Mastering

6 speech-safe low-pass-filtered underscore beds:
- `docu_drone` — Investigative tension (Documentaries, Dossiers, Geopolitics)
- `finance_drive` — Propulsive minor-seventh pulse (Finance, Macro, Rankings)
- `editorial_pulse` — Warm rhythmic pluck (Vox / PolyMatter / Swiss styles)
- `bento_warm` — Bright architectural chords (Client Pitches, Product Reveals)
- `minimal_pad` — Contemplative ambient fifths (Finales, Verdicts, Philosophy)
- `cyber_grid` — Crisp synth pulse (Tech, AI, Infrastructure)

`mix_master.py` ducks BGM by `-9 dB` under active narration, and `build-longform.mjs` applies a unified **`-14 LUFS` / `-1.5 dBTP`** broadcast loudness pass across the entire stitched master so chapter boundaries never shift volume.
