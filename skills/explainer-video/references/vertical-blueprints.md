# Vertical Blueprints — Curated Studio Playbooks

Select the vertical that matches the user's brief. Each blueprint defines the **winning act progression**, **signature template rotation** (from the 132-template catalog so a long-form film never feels monotonous), and **mandatory visual proof patterns**.

---

## Vertical 1 · YouTube Long-Form Explainers & Documentaries (`documentary`, 3–15+ min)

**Benchmark Feel:** Vox · LEMMiNO · ColdFusion · Johnny Harris · MagnatesMedia · Fern

### Optimal 5-Act Arc (for 6–12 min films)
| Act | Share of Runtime | Narrative Function | Signature Style Rotation | Lighting / Mood |
| :--- | :---: | :--- | :--- | :--- |
| **Act 1 · Cold Open & Paradox** | `0% – 10%` | Drop into a concrete physical event, date, or contradiction. Open a curiosity gap before the title card. | `vox-halftone`, `lemmino-noir-dossier`, `coldfusion-empire` | High contrast dark or tactile editorial relief |
| **Act 2 · Origin & Hidden Machinery** | `10% – 35%` | Establish actors, incentives, and physical terrain. Show *how* the system was wired together. | `magnates-corkboard`, `fern-3d-crime-room`, `kento-bento-blueprint` | Warm dossier lamp or architectural maquette |
| **Act 3 · Geographic / Systemic Escalation** | `35% – 60%` | Zoom out to maps, supply routes, timelines, or competing forces colliding. Plant a mid-film re-hook! | `geopolitics-chokepoint`, `spotlight-map-flyover`, `empire-territory-timelapse` | Lit cartographic relief or spotlight dark map |
| **Act 4 · Forensic Scale & Turning Point** | `60% – 85%` | Translate abstract numbers into unforgettable physical scale (towers, timelines, collapse physics). | `wealth-scale-skyscraper`, `realdata-3d-columns`, `ponzi-pyramid-collapse`, `hoog-3d-monolith` | Bright daylight contrast break (resets viewer fatigue!) |
| **Act 5 · Resolution & Lingering Question** | `85% – 100%` | Strip back visual clutter to stark sculptural type and a single decisive visual callback. | `dayone-docu-essay`, `billion-dark-cinema`, `coldfusion-empire` | Quiet monochrome + single crimson/amber accent |

### Documentary Non-Negotiables
- **Alternate light & dark worlds** between adjacent chapters (`bgDark` → `bgLight` daylight relief → `bgDark`) so 10-minute watch sessions feel cinematic, not tiring.
- **Source stamps:** Display quiet, legible bottom-margin source citations (e.g. `Source: ONS / Financial Times, 2026`) whenever plotting real statistics.
- **No generic intro bumper:** Start narration at `t = 0.2s` over immediate motion.

---

## Vertical 2 · Business, Finance, Economics, Data & Global Maps (`finance-maps`, 2–12 min)

**Benchmark Feel:** PolyMatter · Economics Explained · Wendover · Financial Times · Ray Dalio · How Money Works

### Optimal 5-Act Arc
| Act | Share of Runtime | Narrative Function | Signature Style Rotation | Visual Structure |
| :--- | :---: | :--- | :--- | :--- |
| **Act 1 · The Price / Scale Paradox** | `0% – 12%` | Contrast two numbers that shouldn't coexist (e.g. `£100 in 2015` vs `£100 today`, or a 21-mile strait moving 20% of global supply). | `inflation-basket-shrink`, `wealth-scale-skyscraper`, `geopolitics-chokepoint` | Side-by-side physical objects or immediate map zoom |
| **Act 2 · Geospatial Chokepoints & Flows** | `12% – 35%` | Show *where* capital, ships, cables, or goods physically travel and bottleneck. | `geopolitics-chokepoint`, `3d-globe-network`, `spotlight-map-flyover`, `empire-territory-timelapse` | Animated route arcs, port beacons, territory shading |
| **Act 3 · The Economic Engine** | `35% – 62%` | Reveal the causal mechanism: incentives, credit cycles, cashflow splits, or unit economics. | `macro-cycle-clock`, `wealth-compounding`, `rich-vs-broke-cashflow`, `polymatter-vector-econ` | Interlocking gears, diverging compound curves, Sankey/flow edges |
| **Act 4 · Hard Data Showdown** | `62% – 85%` | Plot ingested real data (`scripts/ingest-data.mjs`) as racing bars, 3D columns, or structural collapse. | `stat-chart-race`, `kinetic-data-poster`, `realdata-3d-columns`, `ponzi-pyramid-collapse`, `finance-diorama-3d` | Live counters, CAGR callouts, threshold breach stamps |
| **Act 5 · Strategic Verdict** | `85% – 100%` | Distill into 1 decisive rule, winner/loser matrix, or forward indicator. | `polymatter-vector-econ`, `billion-dark-cinema`, `wealth-compounding` | Clean editorial card with 1 monumental number |

### Finance & Maps Non-Negotiables
- **Ingest real datasets first:** Always run `scripts/ingest-data.mjs` on CSV/JSON/Sheets data so numbers, CAGRs, and labels are computed deterministically — never hand-estimated.
- **Currency & Locale Consistency:** Match the user's locale (`£`, `$`, `€`) consistently across narration, captions, and axis labels via `brand.json`.
- **Single-Metric Focus:** Never plot 6 competing chart lines on one beat. Highlight 1 primary series at full opacity and dim comparison baselines to `25–35%` alpha.

---

## Vertical 3 · Client Pitches, Investor Decks & Brand Storytelling (`client-pitch`, 60s–4 min)

**Benchmark Feel:** Apple Keynotes · Linear · Stripe Press · Swiss International Typography

### Optimal 5-Act Arc (90s–180s Executive Cut)
| Act | Share of Runtime | Narrative Function | Signature Style Rotation | Visual Structure |
| :--- | :---: | :--- | :--- | :--- |
| **Act 1 · The Status Quo Tax** | `0% – 15%` | Quantify the painful friction your audience lives with today in 1 stark comparison. | `before-after-ux-slider`, `swiss-kinetic`, `old-vs-new-workflow` | Laser wipe or dual-clock split comparison |
| **Act 2 · Why Legacy Breaks** | `15% – 32%` | Expose the structural bottleneck — time lost, margin leak, or fragmented stack. | `api-cost-showdown`, `pareto-80-20-lever`, `tool-stack-blueprint` | Itemized cost unroll or physical 80/20 lever |
| **Act 3 · The Product / Vision Reveal** | `32% – 62%` | Choreograph the solution cleanly in bright daylight spatial glass or 3D hardware. | `bento-keynote`, `saas-spatial-tour`, `macbook-3d-showcase`, `iphone-spatial-reel` | Architectural Bento grid or 3D device reveal |
| **Act 4 · Traction, Economics & Moat** | `62% – 85%` | Prove momentum with real KPIs, payback economics, or compounding flywheel. | `founder-mrr-milestone`, `pricing-tier-magnet`, `domino-chain-3d` | Sapphire ledger, tier spotlight, exponential dominoes |
| **Act 5 · The Call to Conviction** | `85% – 100%` | Clean brand mark, 1 memorable line, and crisp next step (book demo / join round / launch URL). | `liquid-glass-manifesto`, `quantum-fluid-shader`, `product-hunt-teaser` | Calm negative space + sculptural typography |

### Client & Investor Pitch Non-Negotiables
- **Daylight First:** Default to crisp light/porcelain architectural canvases (`#F8F8F6`) for boardroom credibility, saving dark scenes for high-drama contrast beats.
- **Zero Jargon Walls:** Maximum 6–8 words on any headline beat. Let the voiceover carry nuance while the screen carries proof.
- **Live Presentation Compatibility:** Ensure every chapter's key frame works cleanly even if played muted in a boardroom slide deck.
