#!/usr/bin/env node
/**
 * explainer-video-studio · scripts/studio-init.mjs
 * Scaffolds a cross-model, resumable multi-chapter production project
 * with studio-project.json, brand.json, chapter structure, and phase checkpoints.
 */

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "../../..");

const PRESET_MAP = {
  documentary: "brand-documentary.json",
  "finance-maps": "brand-finance-maps.json",
  "client-pitch": "brand-executive-pitch.json",
};

const DEFAULT_CHAPTERS = {
  documentary: [
    { id: "ch01-hook", title: "Cold Open & Core Paradox", style: "vox-halftone", bgm: "docu_drone", targetSec: 35, transitionOut: "cut" },
    { id: "ch02-setup", title: "The Hidden Mechanism", style: "magnates-corkboard", bgm: "docu_drone", targetSec: 75, transitionOut: "fade" },
    { id: "ch03-escalation", title: "The Turning Point", style: "geopolitics-chokepoint", bgm: "editorial_pulse", targetSec: 90, transitionOut: "cut" },
    { id: "ch04-evidence", title: "By The Numbers", style: "wealth-scale-skyscraper", bgm: "editorial_pulse", targetSec: 80, transitionOut: "fade" },
    { id: "ch05-verdict", title: "What Happens Next", style: "dayone-docu-essay", bgm: "minimal_pad", targetSec: 50, transitionOut: "fade" },
  ],
  "finance-maps": [
    { id: "ch01-hook", title: "The Cost Paradox", style: "inflation-basket-shrink", bgm: "finance_drive", targetSec: 30, transitionOut: "cut" },
    { id: "ch02-map", title: "Follow The Route", style: "geopolitics-chokepoint", bgm: "docu_drone", targetSec: 70, transitionOut: "fade" },
    { id: "ch03-engine", title: "Inside The Balance Sheet", style: "macro-cycle-clock", bgm: "finance_drive", targetSec: 80, transitionOut: "cut" },
    { id: "ch04-scale", title: "The Real Comparison", style: "stat-chart-race", bgm: "editorial_pulse", targetSec: 65, transitionOut: "fade" },
    { id: "ch05-takeaway", title: "Who Wins Next", style: "polymatter-vector-econ", bgm: "minimal_pad", targetSec: 45, transitionOut: "fade" },
  ],
  "client-pitch": [
    { id: "ch01-hook", title: "The Status Quo Tax", style: "before-after-ux-slider", bgm: "bento_warm", targetSec: 20, transitionOut: "cut" },
    { id: "ch02-problem", title: "Why Teams Stall", style: "old-vs-new-workflow", bgm: "editorial_pulse", targetSec: 30, transitionOut: "fade" },
    { id: "ch03-solution", title: "The Product Reveal", style: "bento-keynote", bgm: "bento_warm", targetSec: 40, transitionOut: "cut" },
    { id: "ch04-proof", title: "Traction & Economics", style: "founder-mrr-milestone", bgm: "editorial_pulse", targetSec: 30, transitionOut: "fade" },
    { id: "ch05-cta", title: "The Opportunity", style: "liquid-glass-manifesto", bgm: "minimal_pad", targetSec: 20, transitionOut: "fade" },
  ],
};

function slugify(str) {
  return String(str || "untitled-film")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "untitled-film";
}

function loadBrandPreset(vertical, customBrandPath) {
  if (customBrandPath) {
    return JSON.parse(fs.readFileSync(path.resolve(customBrandPath), "utf-8"));
  }
  const presetFile = PRESET_MAP[vertical] || PRESET_MAP.documentary;
  const candidatePaths = [
    path.join(STUDIO_ROOT, "presets", presetFile),
    path.join(__dirname, "../references", presetFile),
  ];
  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, "utf-8"));
    }
  }
  return {
    brandId: vertical,
    name: `Custom ${vertical} Brand`,
    vertical,
    locale: "en-GB",
    currency: "£",
    audio: { defaultVoicePreset: "uk-male", defaultBgm: "editorial_pulse", targetLufs: -14.0 },
  };
}

export function initStudioProject({
  outDir,
  title,
  topic = "",
  vertical = "documentary",
  aspect = "16:9",
  includeShorts = true,
  voicePreset = null,
  voiceProvider = "edge",
  chaptersCount = null,
  brandPath = null,
  force = false,
} = {}) {
  const absDir = path.resolve(outDir);
  if (fs.existsSync(path.join(absDir, "studio-project.json")) && !force) {
    throw new Error(`Project already exists at ${absDir}. Pass --force to reinitialize.`);
  }

  const normVertical = PRESET_MAP[vertical] ? vertical : "documentary";
  const brand = loadBrandPreset(normVertical, brandPath);
  const baseChapters = (DEFAULT_CHAPTERS[normVertical] || DEFAULT_CHAPTERS.documentary).slice(
    0,
    chaptersCount ? Math.max(1, Number(chaptersCount)) : undefined
  );

  const subdirs = [
    "research",
    "script",
    "data",
    "audio",
    "scenes",
    "qa/frames",
    "out",
    "packaging/thumbnails",
  ];
  for (const d of subdirs) {
    fs.mkdirSync(path.join(absDir, d), { recursive: true });
  }

  const chapters = baseChapters.map((ch, idx) => ({
    index: idx + 1,
    id: ch.id,
    title: ch.title,
    style: ch.style,
    bgm: ch.bgm,
    targetSec: ch.targetSec,
    transitionOut: ch.transitionOut,
    transitionDurationSec: ch.transitionOut === "fade" ? 0.5 : 0,
    narrationFile: `script/${ch.id}.txt`,
    audioWav: `audio/${ch.id}.wav`,
    captionsJson: `audio/${ch.id}.captions.json`,
    captionsSrt: `audio/${ch.id}.srt`,
    sceneHtml: `scenes/${ch.id}.html`,
    renderedMp4: `out/chapters/${ch.id}.mp4`,
    status: "pending",
    qaPassed: false,
    criticScore: null,
  }));

  for (const ch of chapters) {
    const scriptPath = path.join(absDir, ch.narrationFile);
    if (!fs.existsSync(scriptPath)) {
      fs.writeFileSync(
        scriptPath,
        `# ${ch.title}\n# Replace with final spoken narration (~${Math.round((ch.targetSec / 60) * 150)} words).\n`,
        "utf-8"
      );
    }
  }

  const project = {
    schemaVersion: "2.0.0",
    projectId: slugify(title),
    title,
    topic: topic || title,
    vertical: normVertical,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    primaryAspect: aspect,
    deliverables: {
      master16x9: "out/master-16x9.mp4",
      shortsCutdowns: includeShorts ? ["out/short-01-9x16.mp4"] : [],
      subtitlesSrt: "out/master.srt",
      subtitlesVtt: "out/master.vtt",
      thumbnailsDir: "packaging/thumbnails",
      releasePackMd: "packaging/release-pack.md",
    },
    voice: {
      provider: voiceProvider,
      preset: voicePreset || brand?.audio?.defaultVoicePreset || "uk-male",
      rate: "+0%",
    },
    audioMaster: {
      targetLufs: brand?.audio?.targetLufs ?? -14.0,
      truePeakDb: brand?.audio?.truePeakDb ?? -1.5,
      duckingDb: brand?.audio?.duckingDb ?? -9.0,
    },
    brandFile: "brand.json",
    dataFiles: [],
    phases: {
      "01_research": { status: "pending", updatedBy: null, notes: "" },
      "02_script": { status: "pending", updatedBy: null, notes: "" },
      "03_voice": { status: "pending", updatedBy: null, notes: "" },
      "04_scenes": { status: "pending", updatedBy: null, notes: "" },
      "05_qa_critic": { status: "pending", updatedBy: null, notes: "" },
      "06_master": { status: "pending", updatedBy: null, notes: "" },
      "07_packaging": { status: "pending", updatedBy: null, notes: "" },
    },
    chapters,
    shortsCandidates: [
      {
        id: "short-01",
        sourceChapter: chapters[0]?.id || "ch01-hook",
        hookTitle: title,
        startSec: 0,
        durationSec: Math.min(45, chapters[0]?.targetSec || 35),
      },
    ],
    handoffLog: [
      {
        at: new Date().toISOString(),
        agent: "studio-init",
        action: `Initialized ${normVertical} studio project with ${chapters.length} chapters`,
      },
    ],
  };

  fs.writeFileSync(path.join(absDir, "brand.json"), JSON.stringify(brand, null, 2) + "\n", "utf-8");
  fs.writeFileSync(path.join(absDir, "studio-project.json"), JSON.stringify(project, null, 2) + "\n", "utf-8");
  fs.writeFileSync(
    path.join(absDir, "research/brief.md"),
    `# Research & Fact-Check Brief — ${title}\n\n- **Vertical:** ${normVertical}\n- **Core Thesis:** (1 sentence)\n- **Verified Facts & Sources:**\n  1. [Metric / Fact] — Source URL & Date\n- **Visual Physical Metaphors (No Dashboard Clutter):**\n  - Act 1:\n  - Act 2:\n  - Act 3:\n`,
    "utf-8"
  );

  return { ok: true, dir: absDir, projectFile: path.join(absDir, "studio-project.json"), chapters: chapters.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({
    options: {
      dir: { type: "string" },
      title: { type: "string" },
      topic: { type: "string" },
      vertical: { type: "string", default: "documentary" },
      aspect: { type: "string", default: "16:9" },
      voice: { type: "string" },
      provider: { type: "string", default: "edge" },
      chapters: { type: "string" },
      brand: { type: "string" },
      "no-shorts": { type: "boolean", default: false },
      force: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });

  if (values.help || !values.title) {
    console.log(`Usage: node studio-init.mjs --title "Film Title" --dir ./projects/my-film [options]
Options:
  --vertical <documentary|finance-maps|client-pitch>  Default: documentary
  --topic "Core premise or research prompt"
  --aspect <16:9|9:16>                                Default: 16:9
  --voice <uk-male|uk-female|us-male|us-female|...>   Override brand voice preset
  --provider <edge|gemini|elevenlabs|byo|offline>     Default: edge
  --chapters <N>                                      Limit initial chapter count
  --brand <path/to/brand.json>                        Custom brand bible JSON
  --no-shorts                                         Skip 9:16 Shorts deliverables
  --force                                             Overwrite existing manifest`);
    process.exit(values.help ? 0 : 1);
  }

  const targetDir = values.dir || path.join("projects", slugify(values.title));
  const res = initStudioProject({
    outDir: targetDir,
    title: values.title,
    topic: values.topic || values.title,
    vertical: values.vertical,
    aspect: values.aspect,
    includeShorts: !values["no-shorts"],
    voicePreset: values.voice || null,
    voiceProvider: values.provider,
    chaptersCount: values.chapters ? Number(values.chapters) : null,
    brandPath: values.brand || null,
    force: values.force,
  });
  console.log(JSON.stringify(res, null, 2));
}
