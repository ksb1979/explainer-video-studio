#!/usr/bin/env node
/**
 * explainer-video-studio · scripts/extract-review-frames.mjs
 * Visual Critic Keyframe & Contact-Sheet Generator:
 * Extracts 6–9 key frames from either a rendered MP4 OR an HTML scene (via headless Chromium
 * before full MP4 encoding), and assembles a labelled contact-sheet PNG so a multimodal
 * Creative Director agent can audit composition, typography, contrast, and pacing.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

function resolveExplainerRoot() {
  const candidates = [
    process.env.EXPLAINER_ROOT,
    path.join(os.homedir(), ".cache", "doorlessai", "explainer-video"),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.."),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "core/render/browser.mjs"))) return dir;
  }
  return null;
}

export function computeSampleTimestamps(durationSec, count = 6) {
  const d = Math.max(1.0, Number(durationSec) || 12);
  if (count <= 1) return [Number((d * 0.5).toFixed(2))];
  // Anchor early hook beats (0.6s and 2.5s) then evenly cover the remaining arc
  const anchors = [Math.min(0.6, d * 0.08), Math.min(2.6, d * 0.22)];
  const remaining = Math.max(0, count - anchors.length);
  for (let i = 1; i <= remaining; i++) {
    const frac = 0.28 + (i / (remaining + 1)) * 0.68;
    anchors.push(Number(Math.min(d - 0.15, d * frac).toFixed(2)));
  }
  return Array.from(new Set(anchors.map((t) => Number(Math.max(0, Math.min(d - 0.1, t)).toFixed(2))))).sort((a, b) => a - b);
}

function probeDuration(mp4Path) {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", mp4Path],
    { encoding: "utf-8" }
  ).trim();
  return Number(out);
}

function assembleContactSheet(framePaths, outSheet, cols = 3) {
  const pyBin = process.env.EXPLAINER_PYTHON || process.env.PYTHON || "python3";
  const py = `
import math, os, sys
from PIL import Image, ImageDraw

out_path = sys.argv[1]
cols = int(sys.argv[2])
files = sys.argv[3:]
imgs = []
for f in files:
    im = Image.open(f).convert("RGB")
    tw = 640
    th = round(im.height * (tw / im.width))
    im = im.resize((tw, th), Image.Resampling.LANCZOS)
    draw = ImageDraw.Draw(im)
    label = os.path.basename(f).replace(".png", "")
    draw.rectangle([8, 8, 8 + max(130, len(label) * 9), 34], fill=(12, 16, 24))
    draw.text((16, 14), label, fill=(245, 245, 245))
    imgs.append(im)

rows = math.ceil(len(imgs) / cols)
w, h = imgs[0].size
pad = 12
sheet = Image.new("RGB", (cols * w + (cols + 1) * pad, rows * h + (rows + 1) * pad), (18, 22, 30))
for idx, im in enumerate(imgs):
    r, c = divmod(idx, cols)
    sheet.paste(im, (pad + c * (w + pad), pad + r * (h + pad)))
sheet.save(out_path, format="PNG")
`;
  try {
    execFileSync(pyBin, ["-c", py, outSheet, String(cols), ...framePaths], { stdio: "pipe" });
    return true;
  } catch {
    // Fallback to ffmpeg tile if Pillow isn't installed
    const rows = Math.ceil(framePaths.length / cols);
    const args = ["-y"];
    framePaths.forEach((f) => args.push("-i", f));
    const filter =
      framePaths.map((_, i) => `[${i}:v]scale=640:-1[s${i}]`).join(";") +
      ";" +
      framePaths.map((_, i) => `[s${i}]`).join("") +
      `xstack=inputs=${framePaths.length}:layout=` +
      framePaths
        .map((_, i) => {
          const r = Math.floor(i / cols);
          const c = i % cols;
          return `${c === 0 ? "0" : Array.from({ length: c }, (_, k) => `w${k}`).join("+")}_${r === 0 ? "0" : Array.from({ length: r }, (_, k) => `h${k * cols}`).join("+")}`;
        })
        .join("|") +
      "[v]";
    try {
      execFileSync("ffmpeg", [...args, "-filter_complex", filter, "-map", "[v]", "-frames:v", "1", outSheet], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  }
}

export async function extractFromMp4({ mp4Path, outDir, count = 6, cols = 3 }) {
  const absMp4 = path.resolve(mp4Path);
  const absOut = path.resolve(outDir);
  fs.mkdirSync(absOut, { recursive: true });
  const duration = probeDuration(absMp4);
  const times = computeSampleTimestamps(duration, count);
  const frames = [];

  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const framePath = path.join(absOut, `frame_${String(i + 1).padStart(2, "0")}_${t.toFixed(2)}s.png`);
    execFileSync(
      "ffmpeg",
      ["-y", "-ss", String(t), "-i", absMp4, "-frames:v", "1", "-q:v", "2", framePath],
      { stdio: "ignore" }
    );
    frames.push(framePath);
  }

  const sheetPath = path.join(absOut, "contact-sheet.png");
  const sheetBuilt = assembleContactSheet(frames, sheetPath, cols);
  return { ok: true, mode: "mp4", duration, timestamps: times, frames, contactSheet: sheetBuilt ? sheetPath : null };
}

export async function extractFromScene({ sceneTarget, aspect = "16:9", outDir, count = 6, cols = 3 }) {
  const root = resolveExplainerRoot();
  if (!root) throw new Error("Upstream explainer-video engine not found. Set EXPLAINER_ROOT.");
  const { startStaticServer } = await import(pathToFileURL(path.join(root, "core/render/server.mjs")).href);
  const { launchHeadlessBrowser, resolveTargetUrl } = await import(pathToFileURL(path.join(root, "core/render/browser.mjs")).href);

  const absOut = path.resolve(outDir);
  fs.mkdirSync(absOut, { recursive: true });
  const normAspect = aspect.replace("x", ":") === "9:16" ? "9:16" : "16:9";
  const width = normAspect === "9:16" ? 1080 : 1920;
  const height = normAspect === "9:16" ? 1920 : 1080;

  const resolved = resolveTargetUrl(sceneTarget, "", root);
  const srv = await startStaticServer({ rootDir: root, extraMount: resolved.extraMount });
  const browser = await launchHeadlessBrowser();
  try {
    const ctx = await browser.newContext({ viewport: { width, height } });
    const page = await ctx.newPage();
    const extraQ = resolved.extraQuery ? `&${resolved.extraQuery}` : "";
    await page.goto(`${srv.baseUrl}${resolved.urlPath}?aspect=${encodeURIComponent(normAspect)}&capture=1${extraQ}`, {
      waitUntil: "networkidle",
      timeout: 30000,
    });
    await page.waitForFunction(() => window.READY === true && typeof window.seekTo === "function", null, { timeout: 15000 });
    const duration = await page.evaluate(() => window.DUR || window.EXPLAINER_META?.duration || 12);
    const times = computeSampleTimestamps(duration, count);
    const frames = [];

    for (let i = 0; i < times.length; i++) {
      const t = times[i];
      await page.evaluate((sec) => window.seekTo(sec), t);
      const framePath = path.join(absOut, `frame_${String(i + 1).padStart(2, "0")}_${t.toFixed(2)}s.png`);
      await page.screenshot({ path: framePath, type: "png" });
      frames.push(framePath);
    }
    await ctx.close();
    const sheetPath = path.join(absOut, "contact-sheet.png");
    const sheetBuilt = assembleContactSheet(frames, sheetPath, cols);
    return { ok: true, mode: "scene", aspect: normAspect, duration, timestamps: times, frames, contactSheet: sheetBuilt ? sheetPath : null };
  } finally {
    await browser.close();
    await srv.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({
    options: {
      mp4: { type: "string" },
      scene: { type: "string" },
      aspect: { type: "string", default: "16:9" },
      out: { type: "string", default: "qa/frames" },
      count: { type: "string", default: "6" },
      cols: { type: "string", default: "3" },
      help: { type: "boolean", default: false },
    },
  });

  if (values.help || (!values.mp4 && !values.scene)) {
    console.log(`Usage:
  From MP4:   node extract-review-frames.mjs --mp4 out/master-16x9.mp4 --out qa/frames [--count 6]
  From Scene: node extract-review-frames.mjs --scene scenes/ch01-hook.html --aspect 16:9 --out qa/frames/ch01 [--count 6]`);
    process.exit(values.help ? 0 : 1);
  }

  (values.mp4
    ? extractFromMp4({ mp4Path: values.mp4, outDir: values.out, count: Number(values.count), cols: Number(values.cols) })
    : extractFromScene({ sceneTarget: values.scene, aspect: values.aspect, outDir: values.out, count: Number(values.count), cols: Number(values.cols) })
  )
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error("extract-review-frames error:", err.message);
      process.exit(1);
    });
}
