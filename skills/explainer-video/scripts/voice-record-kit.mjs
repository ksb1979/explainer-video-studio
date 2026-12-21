#!/usr/bin/env node
/**
 * explainer-video-studio · scripts/voice-record-kit.mjs
 * Generates a studio-ready Own-Voice Recording Kit from studio-project.json:
 *   1. audio/recording-guide.md  — Printable cue sheet with target durations, WPM & raw drop paths
 *   2. audio/teleprompter.html   — Self-contained browser teleprompter + built-in mic recorder
 *      (adjustable WPM, mirror mode, chapter jump, keyboard shortcuts, and per-chapter download)
 */

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { cleanNarrationText } from "./voice-synth.mjs";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function generateVoiceRecordKit(projectPath) {
  const absProject = path.resolve(projectPath);
  const projectDir = path.dirname(absProject);
  const project = JSON.parse(fs.readFileSync(absProject, "utf-8"));
  const brandPath = path.join(projectDir, project.brandFile || "brand.json");
  const brand = fs.existsSync(brandPath) ? JSON.parse(fs.readFileSync(brandPath, "utf-8")) : {};
  const wpm = brand?.pacing?.wpmTarget || 152;

  const audioDir = path.join(projectDir, "audio");
  const rawDir = path.join(audioDir, "raw");
  fs.mkdirSync(rawDir, { recursive: true });

  const chapters = (project.chapters || []).map((ch, idx) => {
    const scriptPath = path.join(projectDir, ch.narrationFile);
    const rawText = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, "utf-8") : "";
    const spoken = cleanNarrationText(rawText);
    const words = spoken ? spoken.split(/\s+/).length : 0;
    const estSec = words ? Math.max(3, Math.round((words / wpm) * 60)) : ch.targetSec || 30;
    return {
      index: idx + 1,
      id: ch.id,
      title: ch.title,
      style: ch.style,
      spoken,
      words,
      estSec,
      rawTarget: `audio/raw/${ch.id}.wav`,
    };
  });

  const totalWords = chapters.reduce((acc, c) => acc + c.words, 0);
  const totalEstSec = chapters.reduce((acc, c) => acc + c.estSec, 0);

  const guideMd = [
    `# Own-Voice Recording Guide — ${project.title}`,
    "",
    `- **Target Pacing:** ${wpm} WPM (~${Math.floor(totalEstSec / 60)}m ${totalEstSec % 60}s across ${totalWords} words)`,
    `- **Interactive Teleprompter:** Open \`audio/teleprompter.html\` in any browser for auto-scroll + one-click chapter mic recording.`,
    `- **Option A (Per-Chapter Takes — Recommended):** Drop recordings into \`audio/raw/<chapter-id>.wav\` (or \`.mp3\`, \`.m4a\`, \`.webm\`, \`.flac\`).`,
    `- **Option B (Single Continuous Take):** Record the full script in one file (leave a **2-second silent pause** between chapters), then run \`voice-synth.mjs --provider my-voice --full-recording ./my-take.wav\`.`,
    "",
    "## Recording Checklist",
    "- Speak 15–20 cm from the mic in a quiet room (soft furnishings reduce echo).",
    "- Leave 0.5s of silence before the first word and after the last word — `voice-synth.mjs` automatically cleans rumble, trims dead air, compresses dynamics, and normalizes to broadcast loudness.",
    "",
    "## Chapter Scripts & Cue Sheet",
    "",
    ...chapters.flatMap((c) => [
      `### ${String(c.index).padStart(2, "0")} · ${c.title} (\`${c.id}\`)`,
      `- **Drop file:** \`${c.rawTarget}\` · **Words:** ${c.words} · **Target:** ~${c.estSec}s · **Visual Style:** \`${c.style}\``,
      "",
      `> ${c.spoken || "(Script not yet written — populate " + c.id + ".txt first)"}`,
      "",
    ]),
    "## After Recording — Master & Sync Command",
    "",
    "```bash",
    `# Per-chapter recordings placed in audio/raw/:`,
    `node "$STUDIO_SCRIPTS/voice-synth.mjs" --project "${absProject}" --provider my-voice`,
    "",
    `# Or one continuous full-film recording with 2s pauses between chapters:`,
    `node "$STUDIO_SCRIPTS/voice-synth.mjs" --project "${absProject}" --provider my-voice --full-recording "./my-full-take.wav"`,
    "```",
    "",
  ].join("\n");

  const guidePath = path.join(audioDir, "recording-guide.md");
  fs.writeFileSync(guidePath, guideMd, "utf-8");

  const chaptersJsonSafe = JSON.stringify(chapters).replace(/</g, "\\u003c");
  const teleprompterHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Studio Teleprompter — ${escapeHtml(project.title)}</title>
<style>
  :root { --bg: #0b0f17; --panel: #141b29; --ink: #f5f3ee; --muted: #8a94a6; --accent: ${escapeHtml(brand?.palette?.accentPrimary || "#d93829")}; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; height: 100vh; }
  header { background: var(--panel); border-bottom: 1px solid #263147; padding: 12px 18px; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; }
  .controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
  select, button, input[type=range] { background: #1c2638; color: var(--ink); border: 1px solid #30405c; border-radius: 8px; padding: 7px 12px; font-size: 14px; cursor: pointer; }
  button.primary { background: var(--accent); border-color: var(--accent); font-weight: 600; }
  button.rec { background: #dc2626; border-color: #dc2626; font-weight: 700; }
  button.rec.active { animation: pulse 1.1s infinite; }
  @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.45; } }
  .stage { position: relative; flex: 1; overflow-y: auto; padding: 18vh 10vw 60vh; scroll-behavior: auto; }
  .stage.mirrored .script { transform: scaleX(-1); }
  .guide-line { position: fixed; top: 34vh; left: 0; right: 0; height: 2px; background: color-mix(in srgb, var(--accent) 55%, transparent); pointer-events: none; z-index: 5; }
  .script { max-width: 960px; margin: 0 auto; font-size: 46px; line-height: 1.48; font-weight: 500; letter-spacing: -0.01em; }
  .chapter-tag { font-size: 15px; text-transform: uppercase; letter-spacing: 0.12em; color: var(--muted); margin-bottom: 18px; }
  footer { background: var(--panel); border-top: 1px solid #263147; padding: 10px 18px; font-size: 13px; color: var(--muted); display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  a.dl { color: #60a5fa; text-decoration: none; font-weight: 600; }
</style>
</head>
<body>
<header>
  <div>
    <strong>${escapeHtml(project.title)}</strong>
    <span style="color:var(--muted);margin-left:8px" id="meta"></span>
  </div>
  <div class="controls">
    <select id="chapterSelect"></select>
    <button id="playBtn" class="primary">Play (Space)</button>
    <button id="resetBtn">Top</button>
    <label style="font-size:13px">WPM <input id="wpm" type="range" min="100" max="210" value="${wpm}" style="width:90px"> <span id="wpmVal">${wpm}</span></label>
    <label style="font-size:13px">Size <input id="fontSize" type="range" min="28" max="72" value="46" style="width:80px"></label>
    <button id="mirrorBtn">Mirror</button>
    <button id="recBtn" class="rec">● Record Mic (R)</button>
  </div>
</header>
<div class="guide-line"></div>
<div class="stage" id="stage">
  <div class="script" id="script"></div>
</div>
<footer>
  <div id="status">Ready · Space = Scroll · R = Record Mic · Save downloads into <code>audio/raw/</code></div>
  <div id="downloads"></div>
</footer>
<script>
const CHAPTERS = ${chaptersJsonSafe};
const sel = document.getElementById("chapterSelect");
const stage = document.getElementById("stage");
const scriptEl = document.getElementById("script");
const metaEl = document.getElementById("meta");
const statusEl = document.getElementById("status");
const dlEl = document.getElementById("downloads");
const wpmInput = document.getElementById("wpm");
const wpmVal = document.getElementById("wpmVal");
const sizeInput = document.getElementById("fontSize");
const playBtn = document.getElementById("playBtn");
const recBtn = document.getElementById("recBtn");

let scrolling = false;
let lastTs = 0;
let mediaRecorder = null;
let recChunks = [];

const allOpt = document.createElement("option");
allOpt.value = "ALL";
allOpt.textContent = "All Chapters (Single Continuous Take)";
sel.appendChild(allOpt);
CHAPTERS.forEach((c) => {
  const opt = document.createElement("option");
  opt.value = c.id;
  opt.textContent = String(c.index).padStart(2, "0") + " · " + c.title + " (~" + c.estSec + "s)";
  sel.appendChild(opt);
});
sel.value = CHAPTERS[0]?.id || "ALL";

function renderScript() {
  stage.scrollTop = 0;
  if (sel.value === "ALL") {
    metaEl.textContent = CHAPTERS.length + " chapters · leave 2s pause between chapters";
    scriptEl.innerHTML = CHAPTERS.map((c) =>
      '<div class="chapter-tag">' + c.index + '. ' + c.title + ' — [2s PAUSE BEFORE STARTING]</div><p>' +
      (c.spoken || "(empty script)").replace(/</g, "&lt;") + "</p>"
    ).join("<hr style='border:none;border-top:1px solid #263147;margin:48px 0'>");
  } else {
    const ch = CHAPTERS.find((c) => c.id === sel.value) || CHAPTERS[0];
    metaEl.textContent = ch.words + " words · ~" + ch.estSec + "s · save as " + ch.id + ".webm";
    scriptEl.innerHTML = '<div class="chapter-tag">' + ch.index + '. ' + ch.title + ' (' + ch.id + ')</div><p>' +
      (ch.spoken || "(empty script)").replace(/</g, "&lt;") + "</p>";
  }
}

function tick(ts) {
  if (scrolling) {
    const dt = lastTs ? (ts - lastTs) / 1000 : 0;
    const pxPerSec = (Number(wpmInput.value) / 150) * (Number(sizeInput.value) * 1.45);
    stage.scrollTop += pxPerSec * dt;
  }
  lastTs = ts;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

function togglePlay() {
  scrolling = !scrolling;
  playBtn.textContent = scrolling ? "Pause (Space)" : "Play (Space)";
}

async function toggleRecord() {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    recBtn.classList.remove("active");
    recBtn.textContent = "● Record Mic (R)";
    scrolling = false;
    playBtn.textContent = "Play (Space)";
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    recChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(recChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      const url = URL.createObjectURL(blob);
      const fname = (sel.value === "ALL" ? "full-take" : sel.value) + ".webm";
      dlEl.innerHTML = '<a class="dl" href="' + url + '" download="' + fname + '">Download ' + fname + '</a> (place in audio/raw/)';
      statusEl.textContent = "Saved recording buffer — click Download to save " + fname;
    };
    mediaRecorder.start();
    recBtn.classList.add("active");
    recBtn.textContent = "■ Stop Recording (R)";
    statusEl.textContent = "Recording live from microphone...";
    if (!scrolling) togglePlay();
  } catch (err) {
    statusEl.textContent = "Microphone error: " + err.message;
  }
}

sel.addEventListener("change", renderScript);
playBtn.addEventListener("click", togglePlay);
recBtn.addEventListener("click", toggleRecord);
document.getElementById("resetBtn").addEventListener("click", () => { stage.scrollTop = 0; });
document.getElementById("mirrorBtn").addEventListener("click", () => stage.classList.toggle("mirrored"));
wpmInput.addEventListener("input", () => { wpmVal.textContent = wpmInput.value; });
sizeInput.addEventListener("input", () => { scriptEl.style.fontSize = sizeInput.value + "px"; });
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && e.target.tagName !== "SELECT") { e.preventDefault(); togglePlay(); }
  if (e.key.toLowerCase() === "r" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); toggleRecord(); }
});
renderScript();
</script>
</body>
</html>
`;

  const teleprompterPath = path.join(audioDir, "teleprompter.html");
  fs.writeFileSync(teleprompterPath, teleprompterHtml, "utf-8");

  return {
    ok: true,
    recordingGuide: guidePath,
    teleprompterHtml: teleprompterPath,
    rawDropDir: rawDir,
    chapters: chapters.length,
    totalWords,
    estimatedDurationSec: totalEstSec,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({
    options: {
      project: { type: "string" },
      help: { type: "boolean", default: false },
    },
  });
  if (values.help || !values.project) {
    console.log("Usage: node voice-record-kit.mjs --project ./projects/my-film/studio-project.json");
    process.exit(values.help ? 0 : 1);
  }
  console.log(JSON.stringify(generateVoiceRecordKit(values.project), null, 2));
}
