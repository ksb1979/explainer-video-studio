#!/usr/bin/env node
/**
 * explainer-video-studio · scripts/brand-discover.mjs
 * Brand, Website, Article & Previous-Video Discovery Engine:
 *   1. Explores a brand website (HTML, linked CSS, sitemap/RSS, /about, /blog, /articles, /videos, /work)
 *      to extract colours, CSS custom properties, typography, logos, and tone of voice.
 *   2. Discovers and analyses previous articles/posts (headline style, sentence cadence, UK/US spelling,
 *      vocabulary, recurring themes) and previous videos (YouTube/Vimeo/Wistia embeds & channel links).
 *   3. Ingests uploaded local brand assets (logos SVG/PNG, brand guidelines MD/TXT/JSON/PDF, screenshots)
 *      into <project>/brand-assets/, extracts colours/rules from them, and generates:
 *        - brand.json (merged with vertical baseline preset)
 *        - research/brand-dna-dossier.md (creative director audit dossier)
 */

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDIO_ROOT = path.resolve(__dirname, "../../..");

const DISCOVERY_PATHS = [
  "/about",
  "/about-us",
  "/brand",
  "/blog",
  "/articles",
  "/insights",
  "/news",
  "/videos",
  "/work",
  "/case-studies",
  "/stories",
];

const VIDEO_HOSTS = [
  /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=[\w-]+|embed\/[\w-]+|shorts\/[\w-]+|@[\w.-]+|channel\/[\w-]+)|youtu\.be\/[\w-]+)/gi,
  /(?:https?:\/\/)?(?:player\.)?vimeo\.com\/(?:video\/)?\d+/gi,
  /(?:https?:\/\/)?(?:fast\.)?wistia\.(?:com|net)\/(?:medias|embed\/iframe)\/[\w-]+/gi,
  /(?:https?:\/\/)?(?:www\.)?loom\.com\/(?:share|embed)\/[\w-]+/gi,
];

function decodeEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

export function stripHtmlToText(html) {
  return decodeEntities(
    String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<(?:p|div|li|h[1-6]|br|section|article)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

export function normalizeHex(hex) {
  const clean = String(hex || "").trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(clean)) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  if (/^#[0-9a-f]{6}$/.test(clean)) return clean;
  return null;
}

export function hexLuminance(hex) {
  const n = normalizeHex(hex);
  if (!n) return 0.5;
  const r = parseInt(n.slice(1, 3), 16) / 255;
  const g = parseInt(n.slice(3, 5), 16) / 255;
  const b = parseInt(n.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function hexSaturation(hex) {
  const n = normalizeHex(hex);
  if (!n) return 0;
  const r = parseInt(n.slice(1, 3), 16) / 255;
  const g = parseInt(n.slice(3, 5), 16) / 255;
  const b = parseInt(n.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

export function extractColorsFromText(sourceText) {
  const counts = new Map();
  const add = (hex, weight = 1) => {
    const norm = normalizeHex(hex);
    if (!norm) return;
    counts.set(norm, (counts.get(norm) || 0) + weight);
  };

  // Weighted boost for CSS custom properties referencing brand/primary/accent/bg
  const cssVarRe = /--([a-z0-9_-]*(?:brand|primary|accent|bg|background|surface|ink|text)[a-z0-9_-]*)\s*:\s*(#[0-9a-f]{3,6})\b/gi;
  for (const m of String(sourceText || "").matchAll(cssVarRe)) {
    add(m[2], 6);
  }

  for (const m of String(sourceText || "").matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    add(`#${m[1]}`, 1);
  }

  const rgbRe = /rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/gi;
  for (const m of String(sourceText || "").matchAll(rgbRe)) {
    const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (r <= 255 && g <= 255 && b <= 255) {
      const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
      add(hex, 1);
    }
  }

  const ranked = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([hex, score]) => ({
      hex,
      score,
      lum: Number(hexLuminance(hex).toFixed(3)),
      sat: Number(hexSaturation(hex).toFixed(3)),
    }));

  const bgDark = ranked.find((c) => c.lum < 0.14 && c.hex !== "#000000")?.hex || ranked.find((c) => c.lum < 0.14)?.hex || "#0B0F17";
  const bgLight = ranked.find((c) => c.lum > 0.88 && c.hex !== "#ffffff")?.hex || ranked.find((c) => c.lum > 0.9)?.hex || "#F6F5F1";
  const accents = ranked.filter((c) => c.sat >= 0.35 && c.lum >= 0.12 && c.lum <= 0.82).map((c) => c.hex);

  return {
    ranked: ranked.slice(0, 16),
    palette: {
      bgDark,
      bgLight,
      accentPrimary: accents[0] || "#2563EB",
      accentSecondary: accents[1] || accents[0] || "#D97706",
    },
  };
}

export function extractFontsFromText(sourceText) {
  const fonts = new Set();
  const text = String(sourceText || "");

  // Google Fonts links
  for (const m of text.matchAll(/fonts\.googleapis\.com\/css2?\?[^"'\s>]*family=([^"'&\s>]+)/gi)) {
    const decoded = decodeURIComponent(m[1]).replace(/\+/g, " ");
    for (const part of decoded.split("|")) {
      const clean = part.split(":")[0].trim();
      if (clean) fonts.add(clean);
    }
  }

  // CSS font-family declarations
  for (const m of text.matchAll(/font-family\s*:\s*([^;}{]+)[;}/]/gi)) {
    const first = m[1]
      .split(",")[0]
      .replace(/["']/g, "")
      .trim();
    if (first && !/^(inherit|initial|unset|sans-serif|serif|monospace|system-ui|-apple-system|ui-sans-serif|var\()/i.test(first)) {
      fonts.add(first);
    }
  }

  return Array.from(fonts).slice(0, 8);
}

export function extractVideoLinks(htmlOrText) {
  const found = new Set();
  const text = String(htmlOrText || "");
  for (const re of VIDEO_HOSTS) {
    for (const m of text.matchAll(re)) {
      const raw = m[0].startsWith("http") ? m[0] : `https://${m[0]}`;
      found.add(raw.replace(/[)"'<>]+$/, ""));
    }
  }
  // Native <video> / <source src="...mp4|webm">
  for (const m of text.matchAll(/<(?:video|source)[^>]+src=["']([^"']+\.(?:mp4|webm|mov)(?:\?[^"']*)?)["']/gi)) {
    found.add(m[1]);
  }
  return Array.from(found);
}

export function analyzeEditorialStyle(texts) {
  const joined = texts.filter(Boolean).join("\n");
  const words = joined.match(/\b[a-zA-Z0-9'’-]+\b/g) || [];
  const sentences = joined
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 4);

  const avgSentenceWords = sentences.length
    ? Number((sentences.reduce((acc, s) => acc + s.split(/\s+/).length, 0) / sentences.length).toFixed(1))
    : 15;

  const ukMatches = (joined.match(/\b(colour|colours|optimise|optimised|organisation|analyse|analysing|centre|programme|behaviour|favour|realise|specialise|£\d)/gi) || []).length;
  const usMatches = (joined.match(/\b(color|colors|optimize|optimized|organization|analyze|analyzing|center|program|behavior|favor|realize|specialize|\$\d)/gi) || []).length;
  const locale = ukMatches >= usMatches && ukMatches > 0 ? "en-GB" : usMatches > ukMatches ? "en-US" : "en-GB";
  const currency = joined.includes("£") ? "£" : joined.includes("€") && !joined.includes("$") ? "€" : locale === "en-GB" ? "£" : "$";

  const hasNumbersRatio = sentences.length
    ? Number((sentences.filter((s) => /\d+%|[£$€]\d|\b\d{4}\b/.test(s)).length / sentences.length).toFixed(2))
    : 0;
  const hasQuestionsRatio = joined.includes("?") ? Number(((joined.match(/\?/g) || []).length / Math.max(1, sentences.length)).toFixed(2)) : 0;

  let toneProfile = "Authoritative & Analytical";
  if (avgSentenceWords <= 13 && hasQuestionsRatio >= 0.08) toneProfile = "Punchy, Conversational & Hook-Driven";
  else if (hasNumbersRatio >= 0.25) toneProfile = "Data-Heavy & Evidence-First";
  else if (avgSentenceWords >= 20) toneProfile = "Long-Form Editorial & Essayistic";

  return {
    wordCountAnalyzed: words.length,
    sentenceCount: sentences.length,
    avgSentenceWords,
    detectedLocale: locale,
    detectedCurrency: currency,
    dataDensityRatio: hasNumbersRatio,
    questionRatio: hasQuestionsRatio,
    toneProfile,
    recommendedWpm: avgSentenceWords <= 14 ? 158 : avgSentenceWords >= 20 ? 145 : 152,
  };
}

function extractPageMetadata(html, pageUrl) {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim();
  const description = decodeEntities(
    (html.match(/<meta[^>]+(?:name=["']description["']|property=["']og:description["'])[^>]+content=["']([^"']+)["']/i) || [])[1] || ""
  ).trim();
  const ogImage = (html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || [])[1] || null;
  const themeColor = (html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i) || [])[1] || null;

  const headlines = [];
  for (const m of html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi)) {
    const clean = stripHtmlToText(m[1]).replace(/\s+/g, " ").trim();
    if (clean.length >= 6 && clean.length <= 140) headlines.push(clean);
  }

  const cssLinks = [];
  for (const m of html.matchAll(/<link[^>]+rel=["'][^"']*stylesheet[^"']*["'][^>]+href=["']([^"']+)["']/gi)) {
    try {
      cssLinks.push(new URL(m[1], pageUrl).href);
    } catch {}
  }

  const logos = [];
  for (const m of html.matchAll(/<(?:link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href|img[^>]+(?:alt=["'][^"']*logo[^"']*["']|class=["'][^"']*logo[^"']*["'])[^>]+src)=["']([^"']+)["']/gi)) {
    try {
      logos.push(new URL(m[1], pageUrl).href);
    } catch {}
  }

  const internalLinks = new Set();
  const origin = new URL(pageUrl).origin;
  for (const m of html.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)) {
    try {
      const u = new URL(m[1], pageUrl);
      if (u.origin === origin && /\b(blog|article|insight|news|video|story|stories|case|work|about|brand|press)\b/i.test(u.pathname)) {
        internalLinks.add(u.href);
      }
    } catch {}
  }

  return {
    url: pageUrl,
    title,
    description,
    ogImage: ogImage ? new URL(ogImage, pageUrl).href : null,
    themeColor,
    headlines: Array.from(new Set(headlines)).slice(0, 12),
    cssLinks: Array.from(new Set(cssLinks)).slice(0, 6),
    logos: Array.from(new Set(logos)).slice(0, 6),
    internalLinks: Array.from(internalLinks).slice(0, 12),
    videos: extractVideoLinks(html),
    bodyText: stripHtmlToText(html).slice(0, 16000),
  };
}

async function safeFetchText(url, timeoutMs = 10000) {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (ExplainerVideoStudio/2.0; BrandAudit)" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") || "";
    if (!/(html|css|text|xml|json|svg)/i.test(ct)) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export function ingestLocalBrandAssets(assetInputs, destAssetsDir) {
  const ingested = {
    logos: [],
    brandDocs: [],
    mediaReferences: [],
    extractedText: [],
    extractedColorsRaw: [],
  };
  if (!assetInputs || !assetInputs.length) return ingested;

  fs.mkdirSync(destAssetsDir, { recursive: true });
  const files = [];
  for (const entry of assetInputs) {
    const abs = path.resolve(entry);
    if (!fs.existsSync(abs)) continue;
    if (fs.statSync(abs).isDirectory()) {
      for (const f of fs.readdirSync(abs)) {
        const full = path.join(abs, f);
        if (fs.statSync(full).isFile()) files.push(full);
      }
    } else {
      files.push(abs);
    }
  }

  for (const src of files) {
    const ext = path.extname(src).toLowerCase();
    const base = path.basename(src);
    const dest = path.join(destAssetsDir, base);
    if (path.resolve(src) !== path.resolve(dest)) {
      fs.copyFileSync(src, dest);
    }
    const rel = `brand-assets/${base}`;

    if (ext === ".svg") {
      const svgText = fs.readFileSync(src, "utf-8");
      ingested.logos.push(rel);
      ingested.extractedColorsRaw.push(svgText);
    } else if ([".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
      if (/logo|mark|icon/i.test(base)) ingested.logos.push(rel);
      else ingested.mediaReferences.push(rel);
    } else if ([".mp4", ".mov", ".webm", ".pdf"].includes(ext)) {
      ingested.mediaReferences.push(rel);
    } else if ([".md", ".txt", ".json", ".css", ".html"].includes(ext)) {
      const text = fs.readFileSync(src, "utf-8");
      ingested.brandDocs.push(rel);
      ingested.extractedText.push(text.slice(0, 20000));
      ingested.extractedColorsRaw.push(text);
    }
  }

  return ingested;
}

function loadBasePreset(vertical) {
  const map = {
    documentary: "brand-documentary.json",
    "finance-maps": "brand-finance-maps.json",
    "client-pitch": "brand-executive-pitch.json",
  };
  const file = map[vertical] || map.documentary;
  for (const p of [path.join(STUDIO_ROOT, "presets", file), path.join(__dirname, "../references", file)]) {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf-8"));
  }
  return { brandId: vertical, vertical, palette: {}, typography: {}, pacing: {}, audio: {}, stingers: {} };
}

export async function discoverBrand({
  website = null,
  assets = [],
  extraArticles = [],
  extraVideos = [],
  projectDir = ".",
  vertical = "documentary",
  maxPages = 8,
} = {}) {
  const absProjectDir = path.resolve(projectDir);
  const researchDir = path.join(absProjectDir, "research");
  const assetsDir = path.join(absProjectDir, "brand-assets");
  fs.mkdirSync(researchDir, { recursive: true });

  const localAssets = ingestLocalBrandAssets(assets, assetsDir);
  const visitedPages = [];
  const rawStyleSources = [...localAssets.extractedColorsRaw];
  const rawEditorialTexts = [...localAssets.extractedText];
  const discoveredVideos = new Set(extraVideos.filter(Boolean));
  const discoveredLogos = new Set(localAssets.logos);
  let brandName = "";
  let brandDescription = "";

  if (website) {
    const rootUrl = /^https?:\/\//i.test(website) ? website : `https://${website}`;
    const origin = new URL(rootUrl).origin;
    const homeHtml = await safeFetchText(rootUrl);
    if (homeHtml) {
      const home = extractPageMetadata(homeHtml, rootUrl);
      visitedPages.push(home);
      brandName = home.title.split(/[|\-–—]/)[0].trim() || new URL(rootUrl).hostname.replace(/^www\./, "");
      brandDescription = home.description;
      rawStyleSources.push(homeHtml);
      if (home.themeColor) rawStyleSources.push(`--brand-primary: ${home.themeColor};`);
      rawEditorialTexts.push(home.bodyText);
      home.videos.forEach((v) => discoveredVideos.add(v));
      home.logos.forEach((l) => discoveredLogos.add(l));

      // Fetch linked stylesheets for accurate CSS variables & fonts
      for (const cssUrl of home.cssLinks.slice(0, 4)) {
        const css = await safeFetchText(cssUrl, 8000);
        if (css) rawStyleSources.push(css.slice(0, 120000));
      }

      // Crawl discovered internal article/about/video pages + common slugs
      const queue = Array.from(
        new Set([
          ...extraArticles,
          ...home.internalLinks,
          ...DISCOVERY_PATHS.map((p) => `${origin}${p}`),
        ])
      ).filter((u) => u !== rootUrl);

      for (const candidateUrl of queue) {
        if (visitedPages.length >= maxPages) break;
        const html = await safeFetchText(candidateUrl, 8000);
        if (!html) continue;
        const pageMeta = extractPageMetadata(html, candidateUrl);
        if (pageMeta.bodyText.length < 120) continue;
        visitedPages.push(pageMeta);
        rawStyleSources.push(html.slice(0, 40000));
        rawEditorialTexts.push(pageMeta.bodyText);
        pageMeta.videos.forEach((v) => discoveredVideos.add(v));
      }
    }
  } else {
    for (const artUrl of extraArticles) {
      if (/^https?:\/\//i.test(artUrl)) {
        const html = await safeFetchText(artUrl, 8000);
        if (html) {
          const meta = extractPageMetadata(html, artUrl);
          visitedPages.push(meta);
          rawEditorialTexts.push(meta.bodyText);
          meta.videos.forEach((v) => discoveredVideos.add(v));
        }
      } else if (fs.existsSync(artUrl)) {
        rawEditorialTexts.push(fs.readFileSync(artUrl, "utf-8").slice(0, 20000));
      }
    }
  }

  const colorInfo = extractColorsFromText(rawStyleSources.join("\n"));
  const fonts = extractFontsFromText(rawStyleSources.join("\n"));
  const editorial = analyzeEditorialStyle(rawEditorialTexts);

  // Merge into vertical base preset so every required token stays valid
  const base = loadBasePreset(vertical);
  const slug = (brandName || path.basename(absProjectDir) || "custom-brand")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const mergedBrand = {
    ...base,
    brandId: slug || base.brandId,
    name: brandName || base.name,
    website: website || null,
    description: brandDescription || base.description,
    locale: editorial.detectedLocale || base.locale || "en-GB",
    currency: editorial.detectedCurrency || base.currency || "£",
    discoveredAt: new Date().toISOString(),
    palette: {
      ...(base.palette || {}),
      bgDark: colorInfo.palette.bgDark || base.palette?.bgDark,
      bgLight: colorInfo.palette.bgLight || base.palette?.bgLight,
      accentPrimary: colorInfo.palette.accentPrimary || base.palette?.accentPrimary,
      accentSecondary: colorInfo.palette.accentSecondary || base.palette?.accentSecondary,
      extractedSwatches: colorInfo.ranked.slice(0, 8).map((c) => c.hex),
    },
    typography: {
      ...(base.typography || {}),
      display: fonts[0] ? `'${fonts[0]}', ${base.typography?.display || "Georgia, serif"}` : base.typography?.display,
      headline: fonts[1] || fonts[0] ? `'${fonts[1] || fonts[0]}', ${base.typography?.headline || "system-ui, sans-serif"}` : base.typography?.headline,
      extractedFonts: fonts,
    },
    pacing: {
      ...(base.pacing || {}),
      wpmTarget: editorial.recommendedWpm || base.pacing?.wpmTarget || 152,
    },
    editorialVoice: {
      toneProfile: editorial.toneProfile,
      avgSentenceWords: editorial.avgSentenceWords,
      dataDensityRatio: editorial.dataDensityRatio,
      sampleHeadlines: visitedPages.flatMap((p) => p.headlines).slice(0, 10),
    },
    assets: {
      logos: Array.from(discoveredLogos),
      brandDocs: localAssets.brandDocs,
      mediaReferences: localAssets.mediaReferences,
      previousVideos: Array.from(discoveredVideos),
    },
  };

  const brandJsonPath = path.join(absProjectDir, "brand.json");
  fs.writeFileSync(brandJsonPath, JSON.stringify(mergedBrand, null, 2) + "\n", "utf-8");

  const dossierLines = [
    `# Brand DNA & Style Audit Dossier — ${mergedBrand.name}`,
    "",
    `- **Website:** ${website || "(local assets only)"}`,
    `- **Vertical Preset Base:** \`${vertical}\``,
    `- **Detected Locale / Currency:** \`${mergedBrand.locale}\` / \`${mergedBrand.currency}\``,
    `- **Pages Inspected:** ${visitedPages.length}`,
    `- **Local Assets Ingested:** ${localAssets.logos.length} logos, ${localAssets.brandDocs.length} brand docs, ${localAssets.mediaReferences.length} media references`,
    "",
    "## 1. Visual Identity (Auto-Synced to `brand.json`)",
    `- **Dark Canvas:** \`${mergedBrand.palette.bgDark}\` | **Light Canvas:** \`${mergedBrand.palette.bgLight}\``,
    `- **Primary Accent:** \`${mergedBrand.palette.accentPrimary}\` | **Secondary Accent:** \`${mergedBrand.palette.accentSecondary}\``,
    `- **Top Swatches:** ${(mergedBrand.palette.extractedSwatches || []).map((h) => `\`${h}\``).join(", ") || "(preset defaults)"}`,
    `- **Detected Fonts:** ${fonts.length ? fonts.map((f) => `\`${f}\``).join(", ") : "(preset defaults)"}`,
    `- **Logos Found:** ${mergedBrand.assets.logos.length ? mergedBrand.assets.logos.join(", ") : "(none yet — upload SVG/PNG into brand-assets/)"}`,
    "",
    "## 2. Article & Editorial Style Analysis",
    `- **Tone Profile:** ${editorial.toneProfile}`,
    `- **Average Sentence Length:** ${editorial.avgSentenceWords} words (Recommended narration pace: **${editorial.recommendedWpm} WPM**)`,
    `- **Data / Metric Density:** ${(editorial.dataDensityRatio * 100).toFixed(0)}% of sentences cite figures or dates`,
    `- **Words Analysed:** ${editorial.wordCountAnalyzed}`,
    ...(mergedBrand.editorialVoice.sampleHeadlines.length
      ? ["", "### Observed Brand Headlines (Mirror This Voice)", ...mergedBrand.editorialVoice.sampleHeadlines.map((h) => `- ${h}`)]
      : []),
    "",
    "## 3. Previous Videos Discovered (Inspect Before Authoring Scenes)",
    ...(mergedBrand.assets.previousVideos.length
      ? mergedBrand.assets.previousVideos.map((v) => `- ${v}`)
      : ["- No embedded YouTube/Vimeo/MP4 links detected automatically. Ask the user for any reference video links or drop clips into `brand-assets/`."]),
    "",
    "## 4. Pages Crawled",
    ...(visitedPages.length
      ? visitedPages.map((p) => `- **${p.title || p.url}** — ${p.url}${p.description ? ` (${p.description.slice(0, 100)})` : ""}`)
      : ["- No remote pages fetched."]),
    "",
    "## 5. Creative Director Pre-Production Checklist",
    "- [ ] Inspect uploaded PDF/image brand guidelines in `brand-assets/` visually before writing scenes.",
    "- [ ] If previous videos were found above, review their pacing, lower-thirds, and intro/outro cadence so the new explainer matches the brand universe.",
    "- [ ] Lock `brand.json` colours, fonts, and locale across every chapter scene.",
    "",
  ];

  const dossierPath = path.join(researchDir, "brand-dna-dossier.md");
  fs.writeFileSync(dossierPath, dossierLines.join("\n"), "utf-8");

  // Update studio-project.json if present
  const projPath = path.join(absProjectDir, "studio-project.json");
  if (fs.existsSync(projPath)) {
    const proj = JSON.parse(fs.readFileSync(projPath, "utf-8"));
    proj.brandDiscovery = {
      website: website || null,
      dossierFile: "research/brand-dna-dossier.md",
      pagesInspected: visitedPages.length,
      previousVideosFound: mergedBrand.assets.previousVideos.length,
      localAssetsCount: localAssets.logos.length + localAssets.brandDocs.length + localAssets.mediaReferences.length,
      completedAt: new Date().toISOString(),
    };
    proj.handoffLog = [
      ...(proj.handoffLog || []),
      {
        at: new Date().toISOString(),
        agent: "brand-discover",
        action: `Audited brand DNA (${visitedPages.length} web pages, ${mergedBrand.assets.previousVideos.length} videos, ${localAssets.logos.length + localAssets.brandDocs.length + localAssets.mediaReferences.length} uploaded assets)`,
      },
    ];
    proj.updatedAt = new Date().toISOString();
    fs.writeFileSync(projPath, JSON.stringify(proj, null, 2) + "\n", "utf-8");
  }

  return {
    ok: true,
    brandName: mergedBrand.name,
    brandJson: brandJsonPath,
    dossier: dossierPath,
    pagesInspected: visitedPages.length,
    videosFound: mergedBrand.assets.previousVideos.length,
    fonts,
    palette: mergedBrand.palette,
    editorial,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({
    options: {
      website: { type: "string" },
      assets: { type: "string", multiple: true },
      articles: { type: "string", multiple: true },
      videos: { type: "string", multiple: true },
      project: { type: "string" },
      dir: { type: "string", default: "." },
      vertical: { type: "string", default: "documentary" },
      "max-pages": { type: "string", default: "8" },
      help: { type: "boolean", default: false },
    },
  });

  if (values.help || (!values.website && !values.assets?.length && !values.articles?.length && !values.videos?.length)) {
    console.log(`Usage: node brand-discover.mjs [options]
Options:
  --website <https://brand.com>        Explore website CSS, fonts, logos, articles & embedded videos
  --assets <file-or-dir>               Repeatable: upload logos (SVG/PNG), brand guidelines (MD/PDF/JSON), screenshots
  --articles <url-or-file>             Repeatable: extra article URLs or local text files to match editorial style
  --videos <url>                       Repeatable: previous brand video URLs (YouTube/Vimeo) to log for audit
  --project <studio-project.json>      Target project manifest (updates brand.json & dossier inside project)
  --dir <project-dir>                  Target directory if --project is not passed
  --vertical <documentary|finance-maps|client-pitch>
  --max-pages <N>                      Max website pages to crawl (default: 8)`);
    process.exit(values.help ? 0 : 1);
  }

  const targetDir = values.project ? path.dirname(path.resolve(values.project)) : values.dir;
  discoverBrand({
    website: values.website || null,
    assets: values.assets || [],
    extraArticles: values.articles || [],
    extraVideos: values.videos || [],
    projectDir: targetDir,
    vertical: values.vertical,
    maxPages: Number(values["max-pages"]),
  })
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error("brand-discover error:", err.message);
      process.exit(1);
    });
}
