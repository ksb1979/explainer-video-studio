import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { initStudioProject } from "./studio-init.mjs";
import { parseCsv, parseMarkdownTable, computeSeriesStats, ingestDataset } from "./ingest-data.mjs";
import {
  EDGE_PRESETS,
  GEMINI_PRESETS,
  cleanNarrationText,
  buildProportionalCues,
  buildBroadcastVocalFilter,
  parseSilenceDetectOutput,
  findRawChapterRecording,
} from "./voice-synth.mjs";
import { buildLongformProject, mergeChapterSubtitles, buildStitchFfmpegArgs, formatChapterClock } from "./build-longform.mjs";
import { computeSampleTimestamps } from "./extract-review-frames.mjs";
import { buildReleasePack } from "./package-release.mjs";
import {
  extractColorsFromText,
  extractFontsFromText,
  extractVideoLinks,
  analyzeEditorialStyle,
  discoverBrand,
} from "./brand-discover.mjs";
import { generateVoiceRecordKit } from "./voice-record-kit.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_ROOT = path.resolve(__dirname, "..");

test("skill contains zero sponsor or affiliate promo links", () => {
  const filesToScan = [
    path.join(SKILL_ROOT, "SKILL.md"),
    ...fs
      .readdirSync(path.join(SKILL_ROOT, "references"))
      .filter((f) => f.endsWith(".md"))
      .map((f) => path.join(SKILL_ROOT, "references", f)),
  ];
  for (const f of filesToScan) {
    const content = fs.readFileSync(f, "utf-8").toLowerCase();
    assert.ok(!content.includes("renoise.ai"), `Found sponsor link in ${f}`);
    assert.ok(!content.includes("openspeaker.ai"), `Found sponsor link in ${f}`);
  }
});

test("studio-init scaffolds valid projects for all 3 verticals", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-init-test-"));
  try {
    for (const vertical of ["documentary", "finance-maps", "client-pitch"]) {
      const dir = path.join(tmp, vertical);
      const res = initStudioProject({ outDir: dir, title: `Test ${vertical}`, vertical });
      assert.equal(res.ok, true);
      const proj = JSON.parse(fs.readFileSync(res.projectFile, "utf-8"));
      const brand = JSON.parse(fs.readFileSync(path.join(dir, "brand.json"), "utf-8"));
      assert.equal(proj.vertical, vertical);
      assert.equal(brand.vertical, vertical);
      assert.equal(proj.chapters.length, 5);
      assert.ok(fs.existsSync(path.join(dir, "research/brief.md")));
      assert.ok(fs.existsSync(path.join(dir, proj.chapters[0].narrationFile)));
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("ingest-data parses CSV, Markdown tables, currency values, and computes CAGR", async () => {
  const csv = "Year,Revenue,Margin\n2022,£100,12.5%\n2023,£150,15.0%\n2024,£225,18.2%\n";
  const rows = parseCsv(csv);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].Revenue, 100);
  assert.equal(rows[2].Margin, 18.2);

  const stats = computeSeriesStats(rows);
  assert.equal(stats.columns.Revenue.deltaPct, 125);
  assert.equal(stats.columns.Revenue.cagrPct, 50);

  const md = "| Country | Share |\n| --- | --- |\n| UK | 24% |\n| US | 41% |\n";
  const mdRows = parseMarkdownTable(md);
  assert.equal(mdRows.length, 2);
  assert.equal(mdRows[0].Share, 24);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-ingest-test-"));
  try {
    const csvPath = path.join(tmp, "growth.csv");
    fs.writeFileSync(csvPath, csv, "utf-8");
    const out = await ingestDataset({ input: csvPath, outDir: path.join(tmp, "data"), sourceLabel: "ONS Test 2026" });
    assert.equal(out.ok, true);
    assert.equal(out.rowCount, 3);
    assert.ok(fs.existsSync(out.jsonPath));
    assert.ok(fs.existsSync(out.mjsPath));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("voice-synth presets include UK & US voices and clean cue alignment", () => {
  assert.equal(EDGE_PRESETS["uk-male"], "en-GB-RyanNeural");
  assert.equal(EDGE_PRESETS["uk-female"], "en-GB-SoniaNeural");
  assert.equal(EDGE_PRESETS["us-male"], "en-US-ChristopherNeural");
  assert.ok(GEMINI_PRESETS["uk-docu"]);

  const cleaned = cleanNarrationText("# Comment line\nHello world. This is a test.\n# Another note");
  assert.equal(cleaned, "Hello world. This is a test.");

  const cues = buildProportionalCues(cleaned, 4.0);
  assert.ok(cues.length >= 1);
  assert.ok(cues[cues.length - 1].end <= 4.0);
});

test("build-longform merges chapter subtitles with cumulative offsets and builds xfade args", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-longform-test-"));
  try {
    const srt1 = path.join(tmp, "ch1.srt");
    const srt2 = path.join(tmp, "ch2.srt");
    fs.writeFileSync(srt1, "1\n00:00:00,500 --> 00:00:02,000\nFirst line.\n", "utf-8");
    fs.writeFileSync(srt2, "1\n00:00:01,000 --> 00:00:03,000\nSecond line.\n", "utf-8");

    const merged = mergeChapterSubtitles([
      { srtPath: srt1, offsetSec: 0 },
      { srtPath: srt2, offsetSec: 10.5 },
    ]);
    assert.equal(merged.count, 2);
    assert.ok(merged.srt.includes("00:00:11,500 --> 00:00:13,500"));
    assert.ok(merged.vtt.startsWith("WEBVTT"));

    const args = buildStitchFfmpegArgs(
      [
        { mp4Path: "a.mp4", durationSec: 10, transitionOut: "fade", transitionDurationSec: 0.5 },
        { mp4Path: "b.mp4", durationSec: 12, transitionOut: "cut", transitionDurationSec: 0 },
      ],
      "master.mp4"
    );
    assert.ok(args.includes("-filter_complex"));
    assert.ok(args.some((a) => a.includes("xfade=transition=fade:duration=0.5:offset=9.5")));
    assert.ok(args.some((a) => a.includes("loudnorm=I=-14")));
    assert.equal(formatChapterClock(75), "01:15");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("extract-review-frames samples hook-anchored timestamps cleanly", () => {
  const times = computeSampleTimestamps(60, 6);
  assert.equal(times.length, 6);
  assert.ok(times[0] <= 1.0);
  assert.ok(times[1] <= 3.0);
  assert.ok(times[times.length - 1] < 60);
});

test("package-release generates YouTube chapters, citations, Shorts plan, and thumbnail brief", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-pack-test-"));
  try {
    const projRes = initStudioProject({ outDir: tmp, title: "The £400B Grid Bottleneck", vertical: "finance-maps" });
    const csvPath = path.join(tmp, "grid.csv");
    fs.writeFileSync(csvPath, "Year,GW\n2020,12\n2025,48\n", "utf-8");
    const dataRes = await ingestDataset({ input: csvPath, outDir: path.join(tmp, "data"), sourceLabel: "National Grid ESO 2026" });

    const proj = JSON.parse(fs.readFileSync(projRes.projectFile, "utf-8"));
    proj.dataFiles = [path.relative(tmp, dataRes.jsonPath)];
    fs.writeFileSync(projRes.projectFile, JSON.stringify(proj, null, 2));

    const pack = buildReleasePack(projRes.projectFile);
    assert.equal(pack.ok, true);
    assert.equal(pack.chapters, 5);
    const md = fs.readFileSync(pack.releasePackMd, "utf-8");
    assert.ok(md.includes("00:00 The Cost Paradox"));
    assert.ok(md.includes("National Grid ESO 2026"));
    assert.ok(fs.existsSync(pack.thumbnailBrief));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("brand-discover extracts CSS colors, fonts, video links, and UK editorial tone", () => {
  const css = `
    :root { --brand-primary: #0f766e; --bg-dark: #0c1219; --bg-light: #faf4ec; }
    body { font-family: 'Fraunces', Georgia, serif; color: #141a21; }
    h1 { font-family: "Inter", sans-serif; }
  `;
  const colors = extractColorsFromText(css);
  assert.equal(colors.palette.accentPrimary, "#0f766e");
  assert.equal(colors.palette.bgDark, "#0c1219");

  const fonts = extractFontsFromText(css + '<link href="https://fonts.googleapis.com/css2?family=Newsreader:wght@600&display=swap">');
  assert.ok(fonts.includes("Newsreader"));
  assert.ok(fonts.includes("Fraunces"));

  const vids = extractVideoLinks('<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe> <a href="https://vimeo.com/123456789">demo</a>');
  assert.equal(vids.length, 2);

  const editorial = analyzeEditorialStyle([
    "We analyse £420M of UK infrastructure capital across 14 regions. Our colour palette and programme optimise clarity for institutional readers.",
  ]);
  assert.equal(editorial.detectedLocale, "en-GB");
  assert.equal(editorial.detectedCurrency, "£");
});

test("brand-discover crawls a live local brand website and ingests uploaded brand assets", async () => {
  const http = await import("node:http");
  const server = http.createServer((req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (req.url === "/styles.css") {
      res.setHeader("Content-Type", "text/css");
      res.end(":root { --brand-primary: #e11d48; --bg-dark: #0b1020; } body { font-family: 'Space Grotesk', sans-serif; }");
      return;
    }
    if (req.url === "/blog") {
      res.end("<html><head><title>Insights</title></head><body><h1>Why £2.4B Vanished in 2025</h1><p>We analyse global supply chains and optimise capital allocation across European ports. Every programme tracks real output.</p></body></html>");
      return;
    }
    res.end(`<html><head><title>Meridian Macro | Research</title><meta name="description" content="Macroeconomic visual journalism"><link rel="stylesheet" href="/styles.css"></head><body><h1>Follow the Capital</h1><a href="/blog">Articles</a><iframe src="https://www.youtube.com/embed/abc123XYZ"></iframe><p>Independent research on £100B trade routes and energy markets.</p></body></html>`);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-brand-test-"));

  try {
    const projRes = initStudioProject({ outDir: tmp, title: "Meridian Pilot", vertical: "finance-maps" });
    const logoSrc = path.join(tmp, "upload-logo.svg");
    fs.writeFileSync(logoSrc, '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#e11d48" width="10" height="10"/></svg>', "utf-8");

    const res = await discoverBrand({
      website: `http://127.0.0.1:${port}`,
      assets: [logoSrc],
      projectDir: tmp,
      vertical: "finance-maps",
      maxPages: 4,
    });
    assert.equal(res.ok, true);
    assert.equal(res.brandName, "Meridian Macro");
    assert.ok(res.pagesInspected >= 2);
    assert.equal(res.videosFound, 1);
    assert.equal(res.palette.accentPrimary, "#e11d48");
    assert.ok(res.fonts.includes("Space Grotesk"));
    assert.ok(fs.existsSync(res.dossier));
    assert.ok(fs.existsSync(path.join(tmp, "brand-assets/upload-logo.svg")));

    const updatedProj = JSON.parse(fs.readFileSync(projRes.projectFile, "utf-8"));
    assert.equal(updatedProj.brandDiscovery.previousVideosFound, 1);
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("voice-record-kit generates teleprompter HTML, cue sheet, and voice-synth own-voice helpers work", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-voice-kit-test-"));
  try {
    const projRes = initStudioProject({ outDir: tmp, title: "Founder Pitch", vertical: "client-pitch", voiceProvider: "my-voice" });
    fs.writeFileSync(path.join(tmp, "script/ch01-hook.txt"), "# Chapter 1\nEvery team loses four hours a week to broken handoffs.\n", "utf-8");

    const kit = generateVoiceRecordKit(projRes.projectFile);
    assert.equal(kit.ok, true);
    assert.ok(fs.existsSync(kit.recordingGuide));
    assert.ok(fs.existsSync(kit.teleprompterHtml));
    const html = fs.readFileSync(kit.teleprompterHtml, "utf-8");
    assert.ok(html.includes("MediaRecorder"));
    assert.ok(html.includes("Every team loses four hours a week"));

    // Verify raw chapter recording auto-discovery
    const rawWav = path.join(kit.rawDropDir, "ch01-hook.m4a");
    fs.writeFileSync(rawWav, "dummy", "utf-8");
    assert.equal(findRawChapterRecording(tmp, "ch01-hook"), rawWav);

    // Verify broadcast cleanup filter & silence detection parser
    const filter = buildBroadcastVocalFilter();
    assert.ok(filter.includes("highpass=f=80"));
    assert.ok(filter.includes("loudnorm=I=-16"));

    const cuts = parseSilenceDetectOutput(
      "[silencedetect] silence_start: 12.1\n[silencedetect] silence_end: 14.3 | silence_duration: 2.2\n[silencedetect] silence_start: 30.0\n[silencedetect] silence_end: 30.4 | silence_duration: 0.4",
      1.2
    );
    assert.equal(cuts.length, 1);
    assert.equal(cuts[0].midpoint, 13.2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

