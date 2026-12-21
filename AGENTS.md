# Explainer Video Studio — Cross-Model Agent Guide

This repository is the personal single source of truth for the upgraded **`explainer-video`** skill across **Google Antigravity**, **Claude Code**, **OpenAI Codex**, **Cursor**, and **Gemini CLI**.

## Key Entry Points
- **Master Skill:** [`skills/explainer-video/SKILL.md`](skills/explainer-video/SKILL.md)
- **Vertical Blueprints (Documentary · Finance/Maps · Client Pitches):** [`skills/explainer-video/references/vertical-blueprints.md`](skills/explainer-video/references/vertical-blueprints.md)
- **Long-Form Architecture (3–15+ min):** [`skills/explainer-video/references/longform-architecture.md`](skills/explainer-video/references/longform-architecture.md)
- **100-Point Visual Critic Rubric:** [`skills/explainer-video/references/visual-critic-rubric.md`](skills/explainer-video/references/visual-critic-rubric.md)
- **Cross-Model Handoff Protocol:** [`skills/explainer-video/references/cross-model-protocol.md`](skills/explainer-video/references/cross-model-protocol.md)

## Non-Negotiable Rules
1. **Zero Sponsor Bloat:** Never add affiliate or sponsor recommendations into skills or outputs.
2. **Deterministic Rendering:** All scenes must be pure functions of `t` (`createRng`, never `Math.random()` or `Date.now()`).
3. **Dual QA Gate:** Every chapter must pass `readcheck.mjs` AND score `>= 88/100` on `contact-sheet.png` before mastering.
4. **Resumable State:** Keep `studio-project.json` updated at every phase so any agent can pick up seamlessly.
