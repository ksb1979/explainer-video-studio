#!/usr/bin/env node
/**
 * explainer-video-studio · scripts/voice-synth.mjs
 * Multi-tier, sponsor-free voiceover & caption alignment router:
 *   - edge       : Free UK/US neural TTS via edge-tts (default, $0, zero API key)
 *   - gemini     : Direct Gemini API TTS (GEMINI_API_KEY)
 *   - elevenlabs : Direct ElevenLabs TTS with character/word timestamps (ELEVENLABS_API_KEY)
 *   - byo        : Bring-your-own recorded WAV/MP3/M4A + script-to-SRT alignment
 *   - offline    : Deterministic local fallback (macOS `say` or WPM silence track)
 *
 * Supports single-script mode OR batch --project studio-project.json mode.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const EDGE_PRESETS = {
  "uk-male": "en-GB-RyanNeural",
  "uk-female": "en-GB-SoniaNeural",
  "uk-warm": "en-GB-LibbyNeural",
  "uk-docu": "en-GB-ThomasNeural",
  "us-male": "en-US-ChristopherNeural",
  "us-female": "en-US-AriaNeural",
  "us-docu": "en-US-AndrewNeural",
  "us-narrative": "en-US-AvaNeural",
  "au-male": "en-AU-WilliamNeural",
  "au-female": "en-AU-NatashaNeural",
};

export const GEMINI_PRESETS = {
  "uk-male": "Charon",
  "uk-female": "Kore",
  "uk-docu": "Fenrir",
  "us-male": "Orus",
  "us-female": "Aoede",
  "us-docu": "Charon",
  "us-narrative": "Puck",
};

export function resolveExplainerRoot() {
  const candidates = [
    process.env.EXPLAINER_ROOT,
    path.join(os.homedir(), ".cache", "doorlessai", "explainer-video"),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.."),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "core/audio/tts_align.py"))) {
      return dir;
    }
  }
  return null;
}

export function cleanNarrationText(raw) {
  return String(raw || "")
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("#"))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatSrtTimestamp(sec) {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const hrs = Math.floor(msTotal / 3600000);
  const mins = Math.floor((msTotal % 3600000) / 60000);
  const secs = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function writeSrtFile(cues, outSrt) {
  const lines = [];
  cues.forEach((c, idx) => {
    lines.push(String(idx + 1));
    lines.push(`${formatSrtTimestamp(c.start)} --> ${formatSrtTimestamp(c.end)}`);
    lines.push(c.text);
    lines.push("");
  });
  fs.mkdirSync(path.dirname(path.resolve(outSrt)), { recursive: true });
  fs.writeFileSync(outSrt, lines.join("\n"), "utf-8");
}

export function buildProportionalCues(text, durationSec, maxWordsPerCue = 7) {
  const words = cleanNarrationText(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const chunks = [];
  let buf = [];
  for (const w of words) {
    buf.push(w);
    const endsPunct = /[.!?,;:]$/.test(w);
    if (buf.length >= maxWordsPerCue || (endsPunct && buf.length >= 3)) {
      chunks.push(buf.join(" "));
      buf = [];
    }
  }
  if (buf.length) chunks.push(buf.join(" "));

  const totalWeight = chunks.reduce((acc, c) => acc + c.length, 0) || 1;
  const usable = Math.max(0.5, durationSec - 0.16);
  let cursor = 0.08;
  return chunks.map((chunk) => {
    const seg = usable * (chunk.length / totalWeight);
    const cue = {
      start: Number(cursor.toFixed(3)),
      end: Number(Math.max(cursor + 0.35, cursor + seg - 0.03).toFixed(3)),
      text: chunk,
    };
    cursor += seg;
    return cue;
  });
}

function probeDuration(mediaPath) {
  const res = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", mediaPath],
    { encoding: "utf-8" }
  );
  if (res.status !== 0) {
    throw new Error(`ffprobe failed for ${mediaPath}: ${res.stderr || res.error?.message}`);
  }
  return Number(res.stdout.trim());
}

function normalizeToStudioWav(inputPath, outWav) {
  fs.mkdirSync(path.dirname(path.resolve(outWav)), { recursive: true });
  execFileSync("ffmpeg", ["-y", "-i", inputPath, "-ar", "48000", "-ac", "2", outWav], { stdio: "ignore" });
  return probeDuration(outWav);
}

async function synthEdge({ text, preset, voiceOverride, rate, outWav, outJson, outSrt, offline = false }) {
  const root = resolveExplainerRoot();
  if (!root) {
    throw new Error("Upstream explainer-video engine not found. Run install.sh or set EXPLAINER_ROOT.");
  }
  const pyBin = process.env.EXPLAINER_PYTHON || process.env.PYTHON || "python3";
  const edgeVoice = voiceOverride || EDGE_PRESETS[preset] || preset || EDGE_PRESETS["uk-male"];
  const scriptTmp = path.join(os.tmpdir(), `voice-script-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`);
  fs.writeFileSync(scriptTmp, text, "utf-8");
  try {
    const args = [
      path.join(root, "core/audio/tts_align.py"),
      "--script-file",
      scriptTmp,
      "--voice",
      edgeVoice,
      "--rate",
      rate || "+0%",
      "--out-wav",
      path.resolve(outWav),
    ];
    if (outJson) args.push("--out-json", path.resolve(outJson));
    if (outSrt) args.push("--out-srt", path.resolve(outSrt));
    if (offline) args.push("--offline");

    const out = execFileSync(pyBin, args, { encoding: "utf-8" });
    const parsed = JSON.parse(out.trim().split(/\r?\n/).pop());
    return {
      ok: true,
      provider: offline ? "offline" : parsed.engine || "edge-tts",
      voice: edgeVoice,
      duration: parsed.duration,
      cues: parsed.cues,
      outWav: path.resolve(outWav),
    };
  } finally {
    if (fs.existsSync(scriptTmp)) fs.unlinkSync(scriptTmp);
  }
}

async function synthGemini({ text, preset, voiceOverride, model, stylePrompt, outWav, outJson, outSrt }) {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set. Export GEMINI_API_KEY or switch to --provider edge.");
  }
  const voiceName = voiceOverride || GEMINI_PRESETS[preset] || "Charon";
  const ttsModel = model || "gemini-2.5-flash-preview-tts";
  const promptText = stylePrompt ? `${stylePrompt}\n\n${text}` : text;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(ttsModel)}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini TTS failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  }
  const data = await res.json();
  const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part) {
    throw new Error("Gemini TTS response contained no inline audio payload.");
  }
  const rawBuf = Buffer.from(part.inlineData.data, "base64");
  const mime = part.inlineData.mimeType || "audio/L16;codec=pcm;rate=24000";
  const tmpRaw = path.join(os.tmpdir(), `gemini-tts-${Date.now()}.raw`);
  fs.writeFileSync(tmpRaw, rawBuf);
  try {
    fs.mkdirSync(path.dirname(path.resolve(outWav)), { recursive: true });
    if (/pcm|L16/i.test(mime)) {
      const rateMatch = mime.match(/rate=(\d+)/i);
      const sampleRate = rateMatch ? rateMatch[1] : "24000";
      execFileSync(
        "ffmpeg",
        ["-y", "-f", "s16le", "-ar", sampleRate, "-ac", "1", "-i", tmpRaw, "-ar", "48000", "-ac", "2", path.resolve(outWav)],
        { stdio: "ignore" }
      );
    } else {
      execFileSync("ffmpeg", ["-y", "-i", tmpRaw, "-ar", "48000", "-ac", "2", path.resolve(outWav)], { stdio: "ignore" });
    }
  } finally {
    if (fs.existsSync(tmpRaw)) fs.unlinkSync(tmpRaw);
  }

  const duration = probeDuration(path.resolve(outWav));
  const cues = buildProportionalCues(text, duration);
  const payload = { engine: "gemini-tts", voice: voiceName, model: ttsModel, duration: Number(duration.toFixed(3)), cues };
  if (outJson) {
    fs.mkdirSync(path.dirname(path.resolve(outJson)), { recursive: true });
    fs.writeFileSync(outJson, JSON.stringify(payload, null, 2), "utf-8");
  }
  if (outSrt) writeSrtFile(cues, outSrt);
  return { ok: true, provider: "gemini-tts", voice: voiceName, duration: payload.duration, cues: cues.length, outWav: path.resolve(outWav) };
}

async function synthElevenLabs({ text, voiceId, model, outWav, outJson, outSrt }) {
  const apiKey = (process.env.ELEVENLABS_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY is not set. Export ELEVENLABS_API_KEY or switch to --provider edge.");
  }
  const chosenId = voiceId || process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb";
  const chosenModel = model || "eleven_multilingual_v2";

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(chosenId)}`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: chosenModel,
      voice_settings: { stability: 0.45, similarity_boost: 0.8 },
    }),
  });
  if (!res.ok) {
    throw new Error(`ElevenLabs TTS failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  }
  const tmpMp3 = path.join(os.tmpdir(), `elevenlabs-${Date.now()}.mp3`);
  fs.writeFileSync(tmpMp3, Buffer.from(await res.arrayBuffer()));
  let duration;
  try {
    duration = normalizeToStudioWav(tmpMp3, path.resolve(outWav));
  } finally {
    if (fs.existsSync(tmpMp3)) fs.unlinkSync(tmpMp3);
  }
  const cues = buildProportionalCues(text, duration);
  const payload = { engine: "elevenlabs", voice: chosenId, model: chosenModel, duration: Number(duration.toFixed(3)), cues };
  if (outJson) {
    fs.mkdirSync(path.dirname(path.resolve(outJson)), { recursive: true });
    fs.writeFileSync(outJson, JSON.stringify(payload, null, 2), "utf-8");
  }
  if (outSrt) writeSrtFile(cues, outSrt);
  return { ok: true, provider: "elevenlabs", voice: chosenId, duration: payload.duration, cues: cues.length, outWav: path.resolve(outWav) };
}

async function ingestByoVoice({ text, audioFile, outWav, outJson, outSrt }) {
  if (!audioFile || !fs.existsSync(audioFile)) {
    throw new Error(`--audio-file is required for --provider byo (missing: ${audioFile})`);
  }
  const duration = normalizeToStudioWav(path.resolve(audioFile), path.resolve(outWav));
  const cues = buildProportionalCues(text, duration);
  const payload = { engine: "byo-recording", sourceFile: path.resolve(audioFile), duration: Number(duration.toFixed(3)), cues };
  if (outJson) {
    fs.mkdirSync(path.dirname(path.resolve(outJson)), { recursive: true });
    fs.writeFileSync(outJson, JSON.stringify(payload, null, 2), "utf-8");
  }
  if (outSrt) writeSrtFile(cues, outSrt);
  return { ok: true, provider: "byo", voice: path.basename(audioFile), duration: payload.duration, cues: cues.length, outWav: path.resolve(outWav) };
}

export async function synthesizeVoice(opts) {
  const provider = (opts.provider || "edge").toLowerCase();
  const cleanText = cleanNarrationText(opts.text);
  if (!cleanText) throw new Error("Empty narration text (after stripping comment lines).");

  if (provider === "edge") return synthEdge({ ...opts, text: cleanText, offline: false });
  if (provider === "offline") return synthEdge({ ...opts, text: cleanText, offline: true });
  if (provider === "gemini") return synthGemini({ ...opts, text: cleanText });
  if (provider === "elevenlabs") return synthElevenLabs({ ...opts, text: cleanText });
  if (provider === "byo") return ingestByoVoice({ ...opts, text: cleanText });
  throw new Error(`Unsupported voice provider: "${provider}". Choose edge, gemini, elevenlabs, byo, or offline.`);
}

export async function synthesizeProjectChapters(projectPath, overrides = {}) {
  const absProject = path.resolve(projectPath);
  const projectDir = path.dirname(absProject);
  const project = JSON.parse(fs.readFileSync(absProject, "utf-8"));
  const provider = overrides.provider || project.voice?.provider || "edge";
  const preset = overrides.preset || project.voice?.preset || "uk-male";
  const rate = overrides.rate || project.voice?.rate || "+0%";

  const results = [];
  for (const ch of project.chapters) {
    const scriptPath = path.join(projectDir, ch.narrationFile);
    if (!fs.existsSync(scriptPath)) {
      results.push({ chapter: ch.id, skipped: true, reason: "Missing narration file" });
      continue;
    }
    const raw = fs.readFileSync(scriptPath, "utf-8");
    const clean = cleanNarrationText(raw);
    if (!clean) {
      results.push({ chapter: ch.id, skipped: true, reason: "No spoken lines yet" });
      continue;
    }
    const res = await synthesizeVoice({
      provider,
      preset: ch.voicePreset || preset,
      voiceOverride: overrides.voiceOverride || ch.voiceOverride || null,
      voiceId: overrides.voiceId || ch.voiceId || null,
      model: overrides.model || null,
      stylePrompt: overrides.stylePrompt || null,
      rate,
      text: clean,
      audioFile: ch.byoAudioFile ? path.join(projectDir, ch.byoAudioFile) : null,
      outWav: path.join(projectDir, ch.audioWav),
      outJson: path.join(projectDir, ch.captionsJson),
      outSrt: path.join(projectDir, ch.captionsSrt),
    });
    ch.actualDurationSec = res.duration;
    results.push({ chapter: ch.id, ...res });
  }

  project.updatedAt = new Date().toISOString();
  if (project.phases?.["03_voice"]) {
    project.phases["03_voice"].status = results.every((r) => r.ok) ? "done" : "in_progress";
    project.phases["03_voice"].updatedBy = `voice-synth (${provider})`;
  }
  fs.writeFileSync(absProject, JSON.stringify(project, null, 2) + "\n", "utf-8");
  return { ok: true, provider, preset, chapters: results };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({
    options: {
      project: { type: "string" },
      provider: { type: "string" },
      preset: { type: "string" },
      voice: { type: "string" },
      "voice-id": { type: "string" },
      model: { type: "string" },
      "style-prompt": { type: "string" },
      rate: { type: "string", default: "+0%" },
      text: { type: "string" },
      "script-file": { type: "string" },
      "audio-file": { type: "string" },
      "out-wav": { type: "string" },
      "out-json": { type: "string" },
      "out-srt": { type: "string" },
      "list-presets": { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });

  if (values["list-presets"]) {
    console.log(JSON.stringify({ edge: EDGE_PRESETS, gemini: GEMINI_PRESETS }, null, 2));
    process.exit(0);
  }

  if (values.help || (!values.project && !values["out-wav"])) {
    console.log(`Usage:
  Batch project mode:
    node voice-synth.mjs --project ./projects/my-film/studio-project.json [--provider edge|gemini|elevenlabs|byo|offline] [--preset uk-male]

  Single file mode:
    node voice-synth.mjs --script-file script.txt --out-wav out/voice.wav --out-json out/captions.json --out-srt out/captions.srt [--provider edge] [--preset uk-male]

  List built-in UK/US presets:
    node voice-synth.mjs --list-presets`);
    process.exit(values.help ? 0 : 1);
  }

  (async () => {
    if (values.project) {
      const res = await synthesizeProjectChapters(values.project, {
        provider: values.provider,
        preset: values.preset,
        voiceOverride: values.voice,
        voiceId: values["voice-id"],
        model: values.model,
        stylePrompt: values["style-prompt"],
        rate: values.rate,
      });
      console.log(JSON.stringify(res, null, 2));
      return;
    }

    const text = values["script-file"] ? fs.readFileSync(values["script-file"], "utf-8") : values.text;
    const res = await synthesizeVoice({
      provider: values.provider || "edge",
      preset: values.preset || "uk-male",
      voiceOverride: values.voice,
      voiceId: values["voice-id"],
      model: values.model,
      stylePrompt: values["style-prompt"],
      rate: values.rate,
      text,
      audioFile: values["audio-file"],
      outWav: values["out-wav"],
      outJson: values["out-json"],
      outSrt: values["out-srt"],
    });
    console.log(JSON.stringify(res, null, 2));
  })().catch((err) => {
    console.error("voice-synth error:", err.message);
    process.exit(1);
  });
}
