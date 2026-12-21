# Brand, Website, Article & Previous-Video Discovery Guide

When the user supplies **a website URL**, **uploaded branding assets** (logos, PDFs, brand guidelines, pitch decks, screenshots), **previous articles/blogs**, or **previous videos / YouTube channels**, ALWAYS run Brand Discovery **before** writing a single word of narration or scene code.

---

## 1. Automated Discovery (`scripts/brand-discover.mjs`)

Run `brand-discover.mjs` first to crawl the website, fetch linked stylesheets, ingest uploaded brand files into `brand-assets/`, extract colours/fonts/logos, analyse article tone & sentence cadence, and log every discovered video:

```bash
node "$STUDIO_SCRIPTS/brand-discover.mjs" \
  --website "https://example-brand.com" \
  --assets "./uploads/logo.svg" \
  --assets "./uploads/brand-guidelines.pdf" \
  --articles "https://example-brand.com/blog/flagship-post" \
  --videos "https://youtube.com/@examplebrand" \
  --project "./projects/<slug>/studio-project.json" \
  --vertical <documentary|finance-maps|client-pitch>
```

Outputs generated automatically:
1. **`brand.json`** — Merged with the vertical preset using real extracted hex colours (`bgDark`, `bgLight`, `accentPrimary`, `accentSecondary`, `extractedSwatches`), Google/CSS fonts, detected `locale` (`en-GB` / `en-US`) & `currency` (`£` / `$` / `€`), recommended narration WPM, editorial tone profile, and paths to ingested logos/assets.
2. **`research/brand-dna-dossier.md`** — Structured Creative Director brief detailing visual identity, sample brand headlines, editorial voice metrics, and every discovered previous video link.
3. **`brand-assets/`** — Local copies of uploaded logos (`.svg`/`.png`), brand docs, and media references ready for scene embedding.

---

## 2. Mandatory Multimodal Brand & Previous-Video Audit

Automated HTML/CSS parsing captures structure and tokens; the agent MUST complete the creative picture visually before scripting:

1. **Uploaded Brand PDFs / Images / Logos:** Open every PDF, PNG, or SVG inside `brand-assets/` and note exact logo clearspace, light-vs-dark logo variants, grid rules, and illustration/photography style.
2. **Live Website Visual Check:** If the website uses JS-rendered hero sections or rich visual art direction (and a browser tool is available), inspect the homepage visually to observe motion personality (calm luxury vs brisk editorial vs high-energy tech) and dominant background temperature (daylight vs noir).
3. **Previous Videos Style Audit:** For every video URL in `brand.json -> assets.previousVideos` (or uploaded reference clips in `brand-assets/`):
   - If a local video clip is uploaded, extract a 6-frame contact sheet with `extract-review-frames.mjs --mp4 <clip> --out qa/brand-ref-frames` and inspect it visually!
   - Match: (a) cold-open energy, (b) lower-third / caption restraint, (c) colour temperature & lighting, (d) camera speed, and (e) outro CTA style.
4. **Previous Articles Style Match:** Mirror the brand's actual writing DNA from `research/brand-dna-dossier.md` (`avgSentenceWords`, UK vs US spelling, data density, headline cadence, and recurring vocabulary) when drafting `script/chXX-*.txt`.

---

## 3. Using Brand Logos & Assets Inside Scenes

- Load uploaded `.svg` / `.png` logos from `brand-assets/` cleanly on chapter cards, stingers, and the final conviction/CTA frame — never stretch or clash them against an incompatible background (swap light/dark logo marks based on `bgDark` vs `bgLight`).
- Never invent off-brand neon hues when `brand.json` provides verified swatches.
