#!/usr/bin/env node
/**
 * explainer-video-studio · scripts/package-release.mjs
 * Generates the complete YouTube / Client Pitch Release Pack from studio-project.json:
 *   - Copy-pasteable YouTube 00:00 Chapter Timestamps
 *   - 5 CTR-tested title archetypes tailored to the project vertical
 *   - SEO description + verified data source citations
 *   - 9:16 Shorts cutdown manifest + render commands
 *   - Thumbnail brief JSON ready for scripts/thumbnail.mjs
 *   - Client / Investor executive summary (for client-pitch projects)
 */

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

function formatClock(sec) {
  const total = Math.max(0, Math.floor(sec || 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function generateTitleVariants(title, vertical) {
  if (vertical === "finance-maps") {
    return [
      { angle: "Cost Paradox", title: `The Hidden Math Behind ${title}` },
      { angle: "Geopolitical Chokepoint", title: `Why ${title} Controls More Than You Think` },
      { angle: "Scale Contrast", title: `${title}: Visualised to Scale` },
      { angle: "Systemic Risk", title: `How ${title} Actually Works (And Where It Breaks)` },
      { angle: "Direct Authority", title: `${title} — Explained in Full` },
    ];
  }
  if (vertical === "client-pitch") {
    return [
      { angle: "Before vs After", title: `${title}: The Faster Way Forward` },
      { angle: "ROI / Proof", title: `Why Leading Teams Are Switching to ${title}` },
      { angle: "Category Thesis", title: `Introducing ${title}` },
      { angle: "Problem Cost", title: `The Hidden Cost of Ignoring ${title}` },
      { angle: "Executive Brief", title: `${title} — Executive Overview` },
    ];
  }
  return [
    { angle: "Curiosity Gap", title: `The Untold Story of ${title}` },
    { angle: "Counterintuitive Thesis", title: `Why Everything You Know About ${title} Is Backwards` },
    { angle: "Forensic Investigation", title: `Inside ${title}: Following the Evidence` },
    { angle: "Scale & Consequence", title: `How ${title} Quietly Changed Everything` },
    { angle: "Clean Documentary", title: `${title} — A Visual Investigation` },
  ];
}

export function buildReleasePack(projectPath) {
  const absProject = path.resolve(projectPath);
  const projectDir = path.dirname(absProject);
  const project = JSON.parse(fs.readFileSync(absProject, "utf-8"));
  const packagingDir = path.join(projectDir, "packaging");
  fs.mkdirSync(packagingDir, { recursive: true });

  // Build chapter list (uses actual masterStartSec if rendered, else cumulative targetSec)
  let fallbackCursor = 0;
  const chapters = (project.chapters || []).map((ch, idx) => {
    const startSec = typeof ch.masterStartSec === "number" ? ch.masterStartSec : fallbackCursor;
    const dur = ch.renderedDurationSec || ch.actualDurationSec || ch.targetSec || 30;
    fallbackCursor += dur;
    return {
      index: idx + 1,
      id: ch.id,
      timestamp: ch.masterTimestamp || formatClock(startSec),
      startSec,
      durationSec: Number(dur.toFixed(1)),
      title: ch.title,
      style: ch.style,
    };
  });

  // Collect verified sources from data/*.json
  const citations = [];
  for (const relData of project.dataFiles || []) {
    const p = path.join(projectDir, relData);
    if (fs.existsSync(p)) {
      try {
        const d = JSON.parse(fs.readFileSync(p, "utf-8"));
        citations.push({ id: d.id, source: d.source, retrievedAt: d.retrievedAt, rows: d.stats?.rowCount || 0 });
      } catch {}
    }
  }

  const titleVariants = generateTitleVariants(project.title, project.vertical);
  const chapterLines = chapters.map((c) => `${c.timestamp} ${c.title}`).join("\n");

  const shortsPlan = (project.shortsCandidates || []).map((sc, i) => {
    const sourceCh = chapters.find((c) => c.id === sc.sourceChapter) || chapters[0];
    return {
      id: sc.id || `short-0${i + 1}`,
      hookTitle: sc.hookTitle || sourceCh?.title || project.title,
      sourceChapter: sourceCh?.id || "ch01-hook",
      targetDurationSec: sc.durationSec || 40,
      renderCommand: `node "$STUDIO_SCRIPTS/build-longform.mjs" --project "${absProject}" --chapter "${sourceCh?.id || "ch01-hook"}" --aspect 9:16`,
    };
  });

  const thumbBrief = {
    topic: project.title,
    title: titleVariants[0].title,
    evidence: citations[0]?.source || project.topic || project.title,
    layouts: project.vertical === "finance-maps" ? [2, 8, 3] : project.vertical === "client-pitch" ? [3, 7, 10] : [1, 4, 3],
    hooks: titleVariants.map((t) => t.title.split(":")[0].slice(0, 32)),
  };

  const thumbBriefPath = path.join(packagingDir, "thumbnail-brief.json");
  fs.writeFileSync(thumbBriefPath, JSON.stringify(thumbBrief, null, 2) + "\n", "utf-8");

  const packJson = {
    projectId: project.projectId,
    title: project.title,
    vertical: project.vertical,
    totalDurationSec: project.masterDurationSec || Number(fallbackCursor.toFixed(1)),
    generatedAt: new Date().toISOString(),
    titleVariants,
    chapters,
    citations,
    shortsPlan,
    thumbnailBriefFile: "packaging/thumbnail-brief.json",
  };

  const md = [
    `# Release Pack — ${project.title}`,
    "",
    `- **Vertical:** \`${project.vertical}\``,
    `- **Master Runtime:** ${formatClock(packJson.totalDurationSec)} (${packJson.totalDurationSec}s)`,
    `- **Master File:** \`${project.deliverables?.master16x9 || "out/master-16x9.mp4"}\``,
    `- **Subtitles:** \`${project.deliverables?.subtitlesSrt || "out/master.srt"}\` / \`${project.deliverables?.subtitlesVtt || "out/master.vtt"}\``,
    "",
    "## 1. Title Variants (CTR Matrix)",
    "",
    "| # | Angle | Title |",
    "| :---: | :--- | :--- |",
    ...titleVariants.map((v, i) => `| ${i + 1} | ${v.angle} | ${v.title} |`),
    "",
    "## 2. YouTube Chapters (Copy-Paste)",
    "",
    "```text",
    chapterLines,
    "```",
    "",
    "## 3. Description & Verified Citations",
    "",
    project.topic || project.title,
    "",
    ...(citations.length
      ? ["**Sources & Data:**", ...citations.map((c) => `- ${c.id}: ${c.source} (${c.rows} rows, retrieved ${c.retrievedAt.slice(0, 10)})`)]
      : ["- Add verified primary sources from `research/brief.md` before publishing."]),
    "",
    "## 4. 9:16 Vertical Shorts Cutdown Plan",
    "",
    ...shortsPlan.map(
      (s) =>
        `- **${s.id}** (\`${s.sourceChapter}\`, ~${s.targetDurationSec}s) — *${s.hookTitle}*\n  \`${s.renderCommand}\``
    ),
    "",
    "## 5. Thumbnail Generation Brief",
    "",
    `Saved to \`packaging/thumbnail-brief.json\`. Run:`,
    "```bash",
    `node "$STUDIO_SCRIPTS/thumbnail.mjs" --brief "${thumbBriefPath}" --video "${path.join(projectDir, project.deliverables?.master16x9 || "out/master-16x9.mp4")}" --out "${path.join(packagingDir, "thumbnails/v1")}"`,
    "```",
    "",
    ...(project.vertical === "client-pitch"
      ? [
          "## 6. Executive / Client Delivery Notes",
          "",
          "- **Recommended Playback:** 1080p H.264 MP4 (`-14 LUFS`, web-ready `+faststart`) — embeds cleanly in Keynote, Google Slides, Notion, and Pitch.",
          "- **Slide-Sync Cue Points:** Use the chapter timestamps above if presenting live with narration muted.",
          "",
        ]
      : []),
  ].join("\n");

  const packMdPath = path.join(packagingDir, "release-pack.md");
  const packJsonPath = path.join(packagingDir, "release-pack.json");
  fs.writeFileSync(packMdPath, md, "utf-8");
  fs.writeFileSync(packJsonPath, JSON.stringify(packJson, null, 2) + "\n", "utf-8");

  if (project.phases?.["07_packaging"]) {
    project.phases["07_packaging"].status = "done";
    project.phases["07_packaging"].updatedBy = "package-release";
    project.updatedAt = new Date().toISOString();
    fs.writeFileSync(absProject, JSON.stringify(project, null, 2) + "\n", "utf-8");
  }

  return { ok: true, releasePackMd: packMdPath, releasePackJson: packJsonPath, thumbnailBrief: thumbBriefPath, chapters: chapters.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({
    options: {
      project: { type: "string" },
      help: { type: "boolean", default: false },
    },
  });
  if (values.help || !values.project) {
    console.log("Usage: node package-release.mjs --project ./projects/my-film/studio-project.json");
    process.exit(values.help ? 0 : 1);
  }
  console.log(JSON.stringify(buildReleasePack(values.project), null, 2));
}
