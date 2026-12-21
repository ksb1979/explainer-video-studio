# Multimodal Visual Critic Rubric & Self-Healing QA Protocol

Automated `readcheck.mjs` catches crashes, clipped text, and overlapping bounding boxes — **it cannot judge taste, contrast, visual hierarchy, or slideshow boredom.** Before rendering a final MP4, the agent MUST act as an independent Creative Director, extract a contact sheet via `scripts/extract-review-frames.mjs`, inspect the image directly, and score it against this **100-Point Broadcast Rubric**.

---

## 1. Extracting Contact Sheets (Before Full MP4 Render)

```bash
# Fast HTML scene audit (takes seconds, zero MP4 encoding):
node "$STUDIO_SCRIPTS/extract-review-frames.mjs" \
  --scene "./projects/<slug>/scenes/ch01-hook.html" \
  --aspect 16:9 \
  --out "./projects/<slug>/qa/frames/ch01" \
  --count 6

# Final stitched MP4 audit (after build-longform.mjs):
node "$STUDIO_SCRIPTS/extract-review-frames.mjs" \
  --mp4 "./projects/<slug>/out/master-16x9.mp4" \
  --out "./projects/<slug>/qa/final-sheet" \
  --count 9
```

Open `contact-sheet.png` and evaluate all 5 pillars objectively.

---

## 2. The 100-Point Broadcast Rubric

| Pillar | Max | What 18–20/20 Looks Like | Automatic Deductions (-5 to -10 each) |
| :--- | :---: | :--- | :--- |
| **1. Physical-World Storytelling** | `20` | Every frame depicts a lit, tangible metaphor (monolith, map relief, glass vessel, physical ledger, hardware) that passes the 2-second no-text test. | Generic dark-blue rounded SaaS boxes; static bullet lists; flat PowerPoint slides. |
| **2. Typography & Visual Hierarchy** | `20` | Monumental focal phrase/number clearly dominates; ≤ 1 primary + 1 supporting line per beat; generous breathing room. | Tiny unreadable labels (`<20px` at 1080p); cluttered eyebrow tags; cramped walls of text. |
| **3. Lighting, Contrast & Brand Cohesion** | `20` | Crisp contrast (`>= 4.5:1` for text); purposeful directional light/shadows; adheres strictly to `brand.json` palette & locale currency. | Washed-out grey-on-grey text; clashing rainbow accents; wrong currency symbol or off-brand colors. |
| **4. Visual Progression & Anti-Slideshow** | `20` | Across the 6 sampled timestamps, camera framing, geometry, and state evolve unmistakably; no two adjacent tiles look identical. | Frozen/near-identical tiles; everything dumped at `t=0`; unmotivated visual noise. |
| **5. Safe-Zone & Aspect Framing** | `20` | Clean margins inside `st.safe`; balanced rule-of-thirds composition; zero edge crowding; Shorts (`9:16`) leaves bottom 220px clear of UI chrome. | Text near screen edges; overlapping graphics + captions; awkward empty voids. |

---

## 3. Pass Threshold & Self-Healing Loop

- **Score ≥ 88 / 100 (and no single pillar below 16/20):** **PASS.** Log `criticScore` and brief notes in `studio-project.json` and proceed to rendering.
- **Score < 88 / 100 (or any pillar < 16/20):** **FAIL → SELF-HEAL.**
  1. Write down the top 2–3 concrete visual defects observed in `contact-sheet.png` (referencing specific frame timestamps, e.g., `frame_02_2.60s`: headline overlaps map pin; background contrast too dim).
  2. Edit the scene HTML to fix those exact defects.
  3. Re-run `readcheck.mjs` + `extract-review-frames.mjs` and re-inspect `contact-sheet.png`.
  4. **Hard Bound:** Cap auto-repair loops at **3 passes** per chapter. If a chapter still scores below 88 after 3 passes, stop and present the contact sheet + specific trade-offs to the user.
