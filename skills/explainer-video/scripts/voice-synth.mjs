#!/usr/bin/env node
/**
 * explainer-video-studio · scripts/voice-synth.mjs
 * Multi-tier, sponsor-free voiceover & caption alignment router:
 *   - my-voice       : Your own recorded voiceover (per-chapter OR single continuous take auto-split),
 *                      broadcast vocal cleanup (highpass, compressor, trim, normalize) + Whisper/Gemini/script alignment
 *   - my-voice-clone : AI narration in your own cloned voice (saved ElevenLabs clone ID or local open-source clone)
 *   - edge           : Free UK/US/AU neural TTS via edge-tts (default, $0, zero API key)
 *   - gemini         : Direct Gemini API TTS (GEMINI_API_KEY)
 *   - elevenlabs     : Direct ElevenLabs TTS (ELEVENLABS_API_KEY)
 *   - byo            : Alias for my-voice
 *   - offline        : Deterministic local fallback (macOS `say` or WPM silence track)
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

const AUDIO_EXTENSIONS = [".wav", ".mp3", ".m4a", ".flac", ".webm", ".ogg", ".aac", ".mp4"];
const GLOBAL_VOICE_PROFILE_PATH = path.join(os.homedir(), ".config", "explainer-video-studio", "voice-profile.json");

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

export function loadSavedVoiceProfile(projectDir = null) {
  const candidates = [
    projectDir ? path.join(projectDir, "brand.json") : null,
    GLOBAL_VOICE_PROFILE_PATH,
  ].filter(Boolean);

  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(p, "utf-8"));
      if (data.voiceProfile) return data.voiceProfile;
      if (data.provider || data.elevenlabsVoiceId || data.localSamplePath) return data;
    } catch {}
  }
  return {};
}

export function saveGlobalVoiceProfile(profile) {
  fs.mkdirSync(path.dirname(GLOBAL_VOICE_PROFILE_PATH), { recursive: true });
  const existing = fs.existsSync(GLOBAL_VOICE_PROFILE_PATH)
    ? JSON.parse(fs.readFileSync(GLOBAL_VOICE_PROFILE_PATH, "utf-8"))
    : {};
  const merged = { ...existing, ...profile, updatedAt: new Date().toISOString() };
  fs.writeFileSync(GLOBAL_VOICE_PROFILE_PATH, JSON.stringify(merged, null, 2) + "\n", "utf-8");
  return { path: GLOBAL_VOICE_PROFILE_PATH, profile: merged };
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

export function buildBroadcastVocalFilter({ trimSilence = true } = {}) {
  const chain = [
    "highpass=f=80",
    "lowpass=f=14500",
    "acompressor=threshold=-18dB:ratio=3:attack=5:release=60:makeup=2",
  ];
  if (trimSilence) {
    chain.push("silenceremove=start_periods=1:start_silence=0.12:start_threshold=-42dB");
  }
  chain.push("loudnorm=I=-16:TP=-1.5:LRA=9");
  return chain.join(",");
}

export function parseSilenceDetectOutput(stderrText, minGapSec = 1.2) {
  const cuts = [];
  for (const m of String(stderrText || "").matchAll(/silence_start:\s*([\d.]+)[\s\S]*?silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/g)) {
    const start = Number(m[1]);
    const end = Number(m[2]);
    const dur = Number(m[3]);
    if (dur >= minGapSec) {
      cuts.push({ start, end, midpoint: Number(((start + end) / 2).toFixed(3)), duration: dur });
    }
  }
  return cuts;
}

export function findRawChapterRecording(projectDir, chapterId) {
  const dirs = [path.join(projectDir, "audio", "raw"), path.join(projectDir, "audio")];
  for (const dir of dirs) {
    for (const ext of AUDIO_EXTENSIONS) {
      const candidate = path.join(dir, `${chapterId}${ext}`);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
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

function normalizeToStudioWav(inputPath, outWav, { broadcastClean = false } = {}) {
  fs.mkdirSync(path.dirname(path.resolve(outWav)), { recursive: true });
  if (broadcastClean) {
    try {
      execFileSync(
        "ffmpeg",
        ["-y", "-i", inputPath, "-af", buildBroadcastVocalFilter({ trimSilence: true }), "-ar", "48000", "-ac", "2", outWav],
        { stdio: "ignore" }
      );
      const dur = probeDuration(outWav);
      if (dur > 0.3) return dur;
    } catch {}
  }
  execFileSync("ffmpeg", ["-y", "-i", inputPath, "-ar", "48000", "-ac", "2", outWav], { stdio: "ignore" });
  return probeDuration(outWav);
}

function tryWhisperAlign(wavPath) {
  const which = spawnSync("which", ["whisper"], { encoding: "utf-8" });
  if (which.status !== 0) return null;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "whisper-align-"));
  try {
    const res = spawnSync(
      "whisper",
      [wavPath, "--model", "base", "--output_format", "json", "--output_dir", tmpDir, "--word_timestamps", "True"],
      { encoding: "utf-8", timeout: 120000 }
    );
    if (res.status !== 0) return null;
    const jsonFile = path.join(tmpDir, `${path.basename(wavPath, path.extname(wavPath))}.json`);
    if (!fs.existsSync(jsonFile)) return null;
    const parsed = JSON.parse(fs.readFileSync(jsonFile, "utf-8"));
    const cues = (parsed.segments || [])
      .map((s) => ({
        start: Number((s.start || 0).toFixed(3)),
        end: Number((s.end || 0).toFixed(3)),
        text: String(s.text || "").trim(),
      }))
      .filter((c) => c.text);
    return cues.length ? cues : null;
  } catch {
    return null;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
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
    throw new Error("GEMINI_API_KEY is not set. Export GEMINI_API_KEY or switch to --provider edge or my-voice.");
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
  if (!part) throw new Error("Gemini TTS response contained no inline audio payload.");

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

async function createElevenLabsClone({ samplePath, voiceName }) {
  const apiKey = (process.env.ELEVENLABS_API_KEY || "").trim();
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is required to register an ElevenLabs voice clone.");
  if (!samplePath || !fs.existsSync(samplePath)) throw new Error(`Voice sample not found: ${samplePath}`);

  const form = new FormData();
  form.append("name", voiceName || "My Studio Voice");
  form.append("description", "Personal narration voice registered via explainer-video-studio");
  form.append("files", new Blob([fs.readFileSync(samplePath)]), path.basename(samplePath));

  const res = await fetch("https://api.elevenlabs.io/v1/voices/add", {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    body: form,
  });
  if (!res.ok) throw new Error(`ElevenLabs voice clone failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  if (!data.voice_id) throw new Error("ElevenLabs returned no voice_id.");
  saveGlobalVoiceProfile({ provider: "my-voice-clone", cloneEngine: "elevenlabs", elevenlabsVoiceId: data.voice_id, voiceName: voiceName || "My Studio Voice" });
  return data.voice_id;
}

async function synthElevenLabs({ text, voiceId, model, outWav, outJson, outSrt }) {
  const apiKey = (process.env.ELEVENLABS_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY is not set. Export ELEVENLABS_API_KEY or switch to --provider my-voice or edge.");
  }
  const saved = loadSavedVoiceProfile();
  const chosenId = voiceId || process.env.ELEVENLABS_VOICE_ID || saved.elevenlabsVoiceId || "JBFqnCBsd6RMkjVDRZzb";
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

async function synthOwnVoiceClone(opts) {
  const saved = loadSavedVoiceProfile(opts.projectDir || null);
  const engine = (opts.cloneEngine || saved.cloneEngine || "elevenlabs").toLowerCase();

  if (engine === "elevenlabs") {
    let voiceId = opts.voiceId || saved.elevenlabsVoiceId;
    if (!voiceId && opts.createClone && opts.voiceSample) {
      voiceId = await createElevenLabsClone({ samplePath: opts.voiceSample, voiceName: opts.voiceName });
    }
    if (!voiceId) {
      throw new Error(
        "No personal cloned voice ID configured yet. Pass --voice-id <id> OR --create-clone --voice-sample ./my-voice.wav (requires ELEVENLABS_API_KEY), or use --provider my-voice with your own recording."
      );
    }
    return synthElevenLabs({ ...opts, voiceId });
  }

  // Local open-source zero-cost voice cloning hook (f5-tts_infer-cli)
  if (engine === "f5-tts") {
    const sample = opts.voiceSample || saved.localSamplePath;
    if (!sample || !fs.existsSync(sample)) {
      throw new Error("Local f5-tts voice cloning requires --voice-sample <clean-10s-wav>.");
    }
    const tmpOutDir = fs.mkdtempSync(path.join(os.tmpdir(), "f5tts-"));
    try {
      execFileSync(
        "f5-tts_infer-cli",
        ["--ref_audio", path.resolve(sample), "--gen_text", opts.text, "--output_dir", tmpOutDir, "--output_file", "out.wav"],
        { stdio: "pipe" }
      );
      const rawWav = path.join(tmpOutDir, "out.wav");
      const duration = normalizeToStudioWav(rawWav, path.resolve(opts.outWav), { broadcastClean: true });
      const cues = buildProportionalCues(opts.text, duration);
      const payload = { engine: "local-f5-tts-clone", voice: path.basename(sample), duration: Number(duration.toFixed(3)), cues };
      if (opts.outJson) {
        fs.mkdirSync(path.dirname(path.resolve(opts.outJson)), { recursive: true });
        fs.writeFileSync(opts.outJson, JSON.stringify(payload, null, 2), "utf-8");
      }
      if (opts.outSrt) writeSrtFile(cues, opts.outSrt);
      return { ok: true, provider: "my-voice-clone (f5-tts)", voice: path.basename(sample), duration: payload.duration, cues: cues.length, outWav: path.resolve(opts.outWav) };
    } finally {
      fs.rmSync(tmpOutDir, { recursive: true, force: true });
    }
  }

  throw new Error(`Unsupported --clone-engine "${engine}". Supported: elevenlabs, f5-tts.`);
}

async function ingestOwnRecording({ text, audioFile, outWav, outJson, outSrt, cleanVocal = true, useWhisper = true }) {
  if (!audioFile || !fs.existsSync(audioFile)) {
    throw new Error(`Recorded audio file not found: ${audioFile}`);
  }
  const absOutWav = path.resolve(outWav);
  const duration = normalizeToStudioWav(path.resolve(audioFile), absOutWav, { broadcastClean: cleanVocal });

  let alignmentMethod = "proportional-script";
  let cues = null;
  if (useWhisper) {
    cues = tryWhisperAlign(absOutWav);
    if (cues) alignmentMethod = "whisper-word-timestamps";
  }
  if (!cues) {
    cues = buildProportionalCues(text, duration);
  }

  const payload = {
    engine: "my-voice-recording",
    alignment: alignmentMethod,
    broadcastClean: cleanVocal,
    sourceFile: path.resolve(audioFile),
    duration: Number(duration.toFixed(3)),
    cues,
  };
  if (outJson) {
    fs.mkdirSync(path.dirname(path.resolve(outJson)), { recursive: true });
    fs.writeFileSync(outJson, JSON.stringify(payload, null, 2), "utf-8");
  }
  if (outSrt) writeSrtFile(cues, outSrt);
  return {
    ok: true,
    provider: "my-voice",
    alignment: alignmentMethod,
    voice: path.basename(audioFile),
    duration: payload.duration,
    cues: cues.length,
    outWav: absOutWav,
  };
}

function splitFullRecordingIntoChapters(fullRecordingPath, chapters, rawDir) {
  fs.mkdirSync(rawDir, { recursive: true });
  const totalDur = probeDuration(fullRecordingPath);
  const probe = spawnSync(
    "ffmpeg",
    ["-i", fullRecordingPath, "-af", "silencedetect=noise=-38dB:d=1.2", "-f", "null", "-"],
    { encoding: "utf-8" }
  );
  const gaps = parseSilenceDetectOutput(probe.stderr || "", 1.2);
  let splitPoints = [];

  if (gaps.length >= chapters.length - 1) {
    // Pick the (N-1) longest silent pauses as chapter boundaries, sorted chronologically
    splitPoints = gaps
      .slice()
      .sort((a, b) => b.duration - a.duration)
      .slice(0, chapters.length - 1)
      .map((g) => g.midpoint)
      .sort((a, b) => a - b);
  } else {
    // Proportional split by chapter word count fallback
    const weights = chapters.map((c) => Math.max(10, c.wordCount || c.targetSec || 30));
    const sum = weights.reduce((a, b) => a + b, 0);
    let acc = 0;
    for (let i = 0; i < chapters.length - 1; i++) {
      acc += weights[i];
      splitPoints.push(Number(((acc / sum) * totalDur).toFixed(3)));
    }
  }

  const bounds = [0, ...splitPoints, totalDur];
  const outputs = [];
  for (let i = 0; i < chapters.length; i++) {
    const start = bounds[i];
    const dur = Math.max(0.5, bounds[i + 1] - start);
    const outPath = path.join(rawDir, `${chapters[i].id}.wav`);
    execFileSync(
      "ffmpeg",
      ["-y", "-ss", String(start), "-t", String(dur), "-i", fullRecordingPath, "-ar", "48000", "-ac", "2", outPath],
      { stdio: "ignore" }
    );
    outputs.push({ id: chapters[i].id, file: outPath, start, dur });
  }
  return outputs;
}

export async function synthesizeVoice(opts) {
  const provider = (opts.provider || "edge").toLowerCase();
  const cleanText = cleanNarrationText(opts.text);
  if (!cleanText && provider !== "my-voice" && provider !== "byo") {
    throw new Error("Empty narration text (after stripping comment lines).");
  }

  if (provider === "edge") return synthEdge({ ...opts, text: cleanText, offline: false });
  if (provider === "offline") return synthEdge({ ...opts, text: cleanText, offline: true });
  if (provider === "gemini") return synthGemini({ ...opts, text: cleanText });
  if (provider === "elevenlabs") return synthElevenLabs({ ...opts, text: cleanText });
  if (provider === "my-voice" || provider === "byo") return ingestOwnRecording({ ...opts, text: cleanText });
  if (provider === "my-voice-clone") return synthOwnVoiceClone({ ...opts, text: cleanText });
  throw new Error(`Unsupported voice provider: "${provider}". Choose my-voice, my-voice-clone, edge, gemini, elevenlabs, or offline.`);
}

export async function synthesizeProjectChapters(projectPath, overrides = {}) {
  const absProject = path.resolve(projectPath);
  const projectDir = path.dirname(absProject);
  const project = JSON.parse(fs.readFileSync(absProject, "utf-8"));
  const provider = (overrides.provider || project.voice?.provider || "edge").toLowerCase();
  const preset = overrides.preset || project.voice?.preset || "uk-male";
  const rate = overrides.rate || project.voice?.rate || "+0%";

  // If user supplied a single continuous recording for the full video, split it into audio/raw/<chapter>.wav first!
  if ((provider === "my-voice" || provider === "byo") && overrides.fullRecording) {
    const chMeta = project.chapters.map((ch) => {
      const sp = path.join(projectDir, ch.narrationFile);
      const text = fs.existsSync(sp) ? cleanNarrationText(fs.readFileSync(sp, "utf-8")) : "";
      return { id: ch.id, wordCount: text.split(/\s+/).filter(Boolean).length, targetSec: ch.targetSec };
    });
    splitFullRecordingIntoChapters(path.resolve(overrides.fullRecording), chMeta, path.join(projectDir, "audio", "raw"));
  }

  const results = [];
  for (const ch of project.chapters) {
    const scriptPath = path.join(projectDir, ch.narrationFile);
    const raw = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, "utf-8") : "";
    const clean = cleanNarrationText(raw);

    let recordedFile = ch.byoAudioFile ? path.join(projectDir, ch.byoAudioFile) : null;
    if ((provider === "my-voice" || provider === "byo") && !recordedFile) {
      recordedFile = findRawChapterRecording(projectDir, ch.id);
    }

    if ((provider === "my-voice" || provider === "byo") && !recordedFile) {
      results.push({ chapter: ch.id, skipped: true, reason: `Waiting for recording at audio/raw/${ch.id}.wav (run voice-record-kit.mjs)` });
      continue;
    }
    if (!clean && provider !== "my-voice" && provider !== "byo") {
      results.push({ chapter: ch.id, skipped: true, reason: "No spoken lines yet" });
      continue;
    }

    const res = await synthesizeVoice({
      provider,
      projectDir,
      preset: ch.voicePreset || preset,
      voiceOverride: overrides.voiceOverride || ch.voiceOverride || null,
      voiceId: overrides.voiceId || ch.voiceId || null,
      cloneEngine: overrides.cloneEngine || null,
      voiceSample: overrides.voiceSample || null,
      voiceName: overrides.voiceName || null,
      createClone: overrides.createClone || false,
      model: overrides.model || null,
      stylePrompt: overrides.stylePrompt || null,
      rate,
      text: clean,
      audioFile: recordedFile,
      cleanVocal: overrides.noClean ? false : true,
      useWhisper: overrides.noWhisper ? false : true,
      outWav: path.join(projectDir, ch.audioWav),
      outJson: path.join(projectDir, ch.captionsJson),
      outSrt: path.join(projectDir, ch.captionsSrt),
    });
    ch.actualDurationSec = res.duration;
    results.push({ chapter: ch.id, ...res });
  }

  project.voice = { ...(project.voice || {}), provider, preset };
  project.updatedAt = new Date().toISOString();
  if (project.phases?.["03_voice"]) {
    project.phases["03_voice"].status = results.length && results.every((r) => r.ok) ? "done" : "in_progress";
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
      "clone-engine": { type: "string" },
      "voice-sample": { type: "string" },
      "voice-name": { type: "string" },
      "create-clone": { type: "boolean", default: false },
      "save-profile": { type: "boolean", default: false },
      "full-recording": { type: "string" },
      "no-clean": { type: "boolean", default: false },
      "no-whisper": { type: "boolean", default: false },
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
    console.log(JSON.stringify({ edge: EDGE_PRESETS, gemini: GEMINI_PRESETS, savedProfile: loadSavedVoiceProfile() }, null, 2));
    process.exit(0);
  }

  if (values["save-profile"]) {
    const saved = saveGlobalVoiceProfile({
      provider: values.provider || "my-voice",
      preset: values.preset || "uk-male",
      cloneEngine: values["clone-engine"] || undefined,
      elevenlabsVoiceId: values["voice-id"] || undefined,
      localSamplePath: values["voice-sample"] ? path.resolve(values["voice-sample"]) : undefined,
      voiceName: values["voice-name"] || undefined,
    });
    console.log(JSON.stringify({ ok: true, ...saved }, null, 2));
    process.exit(0);
  }

  if (values.help || (!values.project && !values["out-wav"])) {
    console.log(`Usage:
  Own-voice batch (per-chapter audio/raw/*.wav or --full-recording):
    node voice-synth.mjs --project ./projects/my-film/studio-project.json --provider my-voice [--full-recording ./take.wav]

  Own-voice clone batch (ElevenLabs or local f5-tts):
    node voice-synth.mjs --project ./projects/my-film/studio-project.json --provider my-voice-clone [--voice-id <id> | --clone-engine f5-tts --voice-sample ./me.wav]

  Free UK/US neural TTS batch:
    node voice-synth.mjs --project ./projects/my-film/studio-project.json --provider edge --preset uk-male

  Save default personal voice profile once:
    node voice-synth.mjs --save-profile --provider my-voice-clone --voice-id <id> --voice-name "My Voice"

  List built-in presets & saved profile:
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
        cloneEngine: values["clone-engine"],
        voiceSample: values["voice-sample"],
        voiceName: values["voice-name"],
        createClone: values["create-clone"],
        fullRecording: values["full-recording"],
        noClean: values["no-clean"],
        noWhisper: values["no-whisper"],
        model: values.model,
        stylePrompt: values["style-prompt"],
        rate: values.rate,
      });
      console.log(JSON.stringify(res, null, 2));
      return;
    }

    const text = values["script-file"] ? fs.readFileSync(values["script-file"], "utf-8") : values.text || "";
    const res = await synthesizeVoice({
      provider: values.provider || "edge",
      preset: values.preset || "uk-male",
      voiceOverride: values.voice,
      voiceId: values["voice-id"],
      cloneEngine: values["clone-engine"],
      voiceSample: values["voice-sample"],
      voiceName: values["voice-name"],
      createClone: values["create-clone"],
      model: values.model,
      stylePrompt: values["style-prompt"],
      rate: values.rate,
      text,
      audioFile: values["audio-file"],
      cleanVocal: !values["no-clean"],
      useWhisper: !values["no-whisper"],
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
