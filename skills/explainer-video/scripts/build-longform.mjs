#!/usr/bin/env node
/**
 * explainer-video-studio · scripts/build-longform.mjs
 * Multi-Chapter Long-Form Film Orchestrator (3–15+ min documentaries, finance essays, client pitches):
 * 1. Resolves studio-project.json and upstream $EXPLAINER_ROOT.
 * 2. Runs automated readcheck QA per chapter (unless --skip-qa).
 * 3. Mixes chapter Foley + BGM + chapter voiceover and renders chapters with bounded parallelism & cache.
 * 4. Stitches all chapters into a seamless master MP4 with xfade / hard cuts + unified -14 LUFS master pass.
 * 5. Merges all chapter .srt files with exact cumulative offsets -> out/master.srt + out/master.vtt,
 *    and records exact YouTube chapter timestamps back into studio-project.json.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { parseArgs } from "node:util";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

export function resolveExplainerRoot() {
  const candidates = [
    process.env.EXPLAINER_ROOT,
    path.join(os.homedir(), ".cache", "doorlessai", "explainer-video"),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.."),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "core/render/render-video.mjs"))) {
      return dir;
    }
  }
  throw new Error("Upstream explainer-video engine not found. Run install.sh or set EXPLAINER_ROOT.");
}

export function parseSrtTime(ts) {
  const m = String(ts).trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
}

export function formatSrtTime(sec) {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const hrs = Math.floor(msTotal / 3600000);
  const mins = Math.floor((msTotal % 3600000) / 60000);
  const secs = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function formatVttTime(sec) {
  return formatSrtTime(sec).replace(",", ".");
}

export function formatChapterClock(sec) {
  const total = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function mergeChapterSubtitles(chapterEntries) {
  const merged = [];
  for (const entry of chapterEntries) {
    if (!entry.srtPath || !fs.existsSync(entry.srtPath)) continue;
    const raw = fs.readFileSync(entry.srtPath, "utf-8").trim();
    if (!raw) continue;
    const blocks = raw.split(/\r?\n\r?\n/);
    for (const block of blocks) {
      const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const timeIdx = lines.findIndex((l) => l.includes("-->"));
      if (timeIdx < 0) continue;
      const [sRaw, eRaw] = lines[timeIdx].split("-->");
      const text = lines.slice(timeIdx + 1).join("\n");
      const start = parseSrtTime(sRaw) + entry.offsetSec;
      const end = parseSrtTime(eRaw) + entry.offsetSec;
      merged.push({ start, end, text });
    }
  }
  const srt = merged
    .map((c, i) => `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}\n`)
    .join("\n");
  const vtt =
    "WEBVTT\n\n" +
    merged.map((c) => `${formatVttTime(c.start)} --> ${formatVttTime(c.end)}\n${c.text}\n`).join("\n");
  return { count: merged.length, srt, vtt };
}

function hashInputs(files) {
  const h = crypto.createHash("sha256");
  for (const f of files) {
    if (f && fs.existsSync(f)) {
      h.update(path.basename(f));
      h.update(fs.readFileSync(f));
    }
  }
  return h.digest("hex").slice(0, 16);
}

function probeMediaDuration(filePath) {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
    { encoding: "utf-8" }
  ).trim();
  return Number(out);
}

function runNodeScript(scriptPath, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${path.basename(scriptPath)} exited ${code}:\n${stderr || stdout}`));
    });
  });
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

export function buildStitchFfmpegArgs(segments, outMaster, targetLufs = -14.0, truePeak = -1.5) {
  if (segments.length === 1) {
    return [
      "-y",
      "-i",
      segments[0].mp4Path,
      "-c:v",
      "copy",
      "-af",
      `loudnorm=I=${targetLufs}:TP=${truePeak}:LRA=11`,
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      outMaster,
    ];
  }

  const hasTransitions = segments.slice(0, -1).some((s) => s.transitionOut === "fade" && s.transitionDurationSec > 0);
  const args = ["-y"];
  for (const s of segments) {
    args.push("-i", s.mp4Path);
  }

  if (!hasTransitions) {
    const filterInputs = segments.map((_, i) => `[${i}:v][${i}:a]`).join("");
    const filter = `${filterInputs}concat=n=${segments.length}:v=1:a=1[vout][araw];[araw]loudnorm=I=${targetLufs}:TP=${truePeak}:LRA=11[aout]`;
    args.push(
      "-filter_complex",
      filter,
      "-map",
      "[vout]",
      "-map",
      "[aout]",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      outMaster
    );
    return args;
  }

  // Build progressive xfade + acrossfade chain
  const vFilters = [];
  const aFilters = [];
  let prevV = "[0:v]";
  let prevA = "[0:a]";
  let timelineDur = segments[0].durationSec;

  for (let i = 1; i < segments.length; i++) {
    const prevSeg = segments[i - 1];
    const fadeDur = prevSeg.transitionOut === "fade" ? Math.max(0.15, Math.min(1.0, prevSeg.transitionDurationSec || 0.5)) : 0.05;
    const offset = Math.max(0, Number((timelineDur - fadeDur).toFixed(3)));
    const nextV = i === segments.length - 1 ? "[vout]" : `[v${i}]`;
    const nextA = i === segments.length - 1 ? "[araw]" : `[a${i}]`;
    const transitionType = prevSeg.transitionOut === "fade" ? "fade" : "fade";
    vFilters.push(`${prevV}[${i}:v]xfade=transition=${transitionType}:duration=${fadeDur}:offset=${offset}${nextV}`);
    aFilters.push(`${prevA}[${i}:a]acrossfade=d=${fadeDur}:c1=tri:c2=tri${nextA}`);
    timelineDur = offset + segments[i].durationSec;
    prevV = nextV;
    prevA = nextA;
  }

  const filterComplex = [...vFilters, ...aFilters, `[araw]loudnorm=I=${targetLufs}:TP=${truePeak}:LRA=11[aout]`].join(";");
  args.push(
    "-filter_complex",
    filterComplex,
    "-map",
    "[vout]",
    "-map",
    "[aout]",
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    outMaster
  );
  return args;
}

export async function buildLongformProject({
  projectPath,
  aspect = null,
  fps = 30,
  concurrency = 2,
  skipQa = false,
  force = false,
  onlyChapter = null,
} = {}) {
  const explainerRoot = resolveExplainerRoot();
  const absProject = path.resolve(projectPath);
  const projectDir = path.dirname(absProject);
  const project = JSON.parse(fs.readFileSync(absProject, "utf-8"));
  const targetAspect = aspect || project.primaryAspect || "16:9";
  const cacheDir = path.join(projectDir, "out", ".cache");
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(path.join(projectDir, "out", "chapters"), { recursive: true });

  const chaptersToBuild = onlyChapter
    ? project.chapters.filter((c) => c.id === onlyChapter)
    : project.chapters;

  if (!chaptersToBuild.length) {
    throw new Error(`No chapters found${onlyChapter ? ` matching "${onlyChapter}"` : ""}.`);
  }

  const pyBin = process.env.EXPLAINER_PYTHON || process.env.PYTHON || "python3";

  await runPool(chaptersToBuild, Math.max(1, concurrency), async (ch) => {
    const htmlPath = path.join(projectDir, ch.sceneHtml);
    if (!fs.existsSync(htmlPath)) {
      throw new Error(`Chapter ${ch.id} is missing scene HTML: ${htmlPath}`);
    }
    const voicePath = path.join(projectDir, ch.audioWav);
    const outMp4 = path.join(projectDir, ch.renderedMp4);
    const sig = hashInputs([htmlPath, fs.existsSync(voicePath) ? voicePath : null]) + `-${targetAspect}-${fps}`;
    const sigFile = path.join(cacheDir, `${ch.id}.sig`);

    if (!force && fs.existsSync(outMp4) && fs.existsSync(sigFile) && fs.readFileSync(sigFile, "utf-8").trim() === sig) {
      ch.status = "cached";
      ch.renderedDurationSec = probeMediaDuration(outMp4);
      return;
    }

    if (!skipQa) {
      await runNodeScript(path.join(explainerRoot, "core/render/readcheck.mjs"), [htmlPath, "--aspect", targetAspect]);
      ch.qaPassed = true;
    }

    // Mix chapter audio (voice + Foley + BGM) via mix_master.py if voice exists, otherwise use build-film.mjs directly
    if (fs.existsSync(voicePath)) {
      const voiceDur = probeMediaDuration(voicePath);
      const chapterDur = Math.max(ch.actualDurationSec || 0, voiceDur + 0.6, ch.minDurationSec || 0);
      const mixWav = path.join(projectDir, "out", "chapters", `${ch.id}.mix.wav`);
      const eventsPath = path.join(projectDir, "out", "chapters", `${ch.id}.events.json`);
      fs.writeFileSync(eventsPath, JSON.stringify(ch.events || []), "utf-8");

      execFileSync(
        pyBin,
        [
          path.join(explainerRoot, "core/audio/mix_master.py"),
          "--duration",
          String(chapterDur.toFixed(2)),
          "--bgm",
          ch.bgm || "editorial_pulse",
          "--events-json",
          eventsPath,
          "--voice",
          voicePath,
          "--out",
          mixWav,
        ],
        { stdio: "pipe" }
      );

      await runNodeScript(path.join(explainerRoot, "core/render/render-video.mjs"), [
        htmlPath,
        "--aspect",
        targetAspect,
        "--fps",
        String(fps),
        "--duration",
        String(chapterDur.toFixed(2)),
        "--audio",
        mixWav,
        "--out",
        outMp4,
      ]);
    } else {
      await runNodeScript(path.join(explainerRoot, "core/build-film.mjs"), [
        htmlPath,
        "--aspect",
        targetAspect,
        "--fps",
        String(fps),
        "--bgm",
        ch.bgm || "editorial_pulse",
        "--out",
        outMp4,
        ...(skipQa ? ["--skip-qa"] : []),
      ]);
    }

    fs.writeFileSync(sigFile, sig, "utf-8");
    ch.status = "rendered";
    ch.renderedDurationSec = probeMediaDuration(outMp4);
  });

  if (onlyChapter) {
    project.updatedAt = new Date().toISOString();
    fs.writeFileSync(absProject, JSON.stringify(project, null, 2) + "\n", "utf-8");
    return { ok: true, mode: "single-chapter", chapter: onlyChapter };
  }

  // Compute cumulative chapter timeline offsets & stitch master
  const segments = [];
  let cursor = 0;
  for (let i = 0; i < project.chapters.length; i++) {
    const ch = project.chapters[i];
    const mp4Path = path.join(projectDir, ch.renderedMp4);
    const dur = ch.renderedDurationSec || probeMediaDuration(mp4Path);
    ch.masterStartSec = Number(cursor.toFixed(3));
    ch.masterTimestamp = formatChapterClock(cursor);
    segments.push({
      id: ch.id,
      title: ch.title,
      mp4Path,
      srtPath: path.join(projectDir, ch.captionsSrt),
      durationSec: dur,
      offsetSec: cursor,
      transitionOut: ch.transitionOut || "cut",
      transitionDurationSec: ch.transitionDurationSec || 0,
    });
    const overlap = i < project.chapters.length - 1 && ch.transitionOut === "fade" ? (ch.transitionDurationSec || 0.5) : 0;
    cursor += Math.max(0.1, dur - overlap);
  }

  const outMaster = path.join(
    projectDir,
    targetAspect === "9:16" ? "out/master-9x16.mp4" : project.deliverables?.master16x9 || "out/master-16x9.mp4"
  );
  const stitchArgs = buildStitchFfmpegArgs(
    segments,
    outMaster,
    project.audioMaster?.targetLufs ?? -14.0,
    project.audioMaster?.truePeakDb ?? -1.5
  );
  execFileSync("ffmpeg", stitchArgs, { stdio: "pipe" });

  // Merge subtitles
  const mergedSubs = mergeChapterSubtitles(segments);
  const outSrt = path.join(projectDir, project.deliverables?.subtitlesSrt || "out/master.srt");
  const outVtt = path.join(projectDir, project.deliverables?.subtitlesVtt || "out/master.vtt");
  if (mergedSubs.count > 0) {
    fs.writeFileSync(outSrt, mergedSubs.srt, "utf-8");
    fs.writeFileSync(outVtt, mergedSubs.vtt, "utf-8");
  }

  const masterDuration = probeMediaDuration(outMaster);
  project.masterDurationSec = Number(masterDuration.toFixed(2));
  project.updatedAt = new Date().toISOString();
  if (project.phases?.["06_master"]) {
    project.phases["06_master"].status = "done";
    project.phases["06_master"].updatedBy = "build-longform";
  }
  fs.writeFileSync(absProject, JSON.stringify(project, null, 2) + "\n", "utf-8");

  return {
    ok: true,
    masterMp4: outMaster,
    durationSec: project.masterDurationSec,
    chapters: segments.map((s) => ({ id: s.id, title: s.title, start: formatChapterClock(s.offsetSec), durationSec: s.durationSec })),
    subtitlesCues: mergedSubs.count,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({
    options: {
      project: { type: "string" },
      aspect: { type: "string" },
      fps: { type: "string", default: "30" },
      concurrency: { type: "string", default: "2" },
      chapter: { type: "string" },
      "skip-qa": { type: "boolean", default: false },
      force: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });

  if (values.help || !values.project) {
    console.log(`Usage: node build-longform.mjs --project ./projects/my-film/studio-project.json [options]
Options:
  --aspect <16:9|9:16>   Override primary aspect ratio
  --fps <number>         Frame rate (default: 30)
  --concurrency <N>      Parallel chapter render workers (default: 2)
  --chapter <id>         Render only one chapter for fast iteration
  --skip-qa              Skip readcheck gate
  --force                Ignore chapter cache and re-render all chapters`);
    process.exit(values.help ? 0 : 1);
  }

  buildLongformProject({
    projectPath: values.project,
    aspect: values.aspect || null,
    fps: Number(values.fps),
    concurrency: Number(values.concurrency),
    skipQa: values["skip-qa"],
    force: values.force,
    onlyChapter: values.chapter || null,
  })
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error("build-longform error:", err.message);
      process.exit(1);
    });
}
