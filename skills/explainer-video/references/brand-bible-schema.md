# Brand Bible Schema (`brand.json`) & Signature Visual DNA

Every project initialized via `scripts/studio-init.mjs` carries a `brand.json` file. All chapters read colors, typography, locale currency, pacing targets, and audio defaults from `brand.json` so a 10-minute multi-style documentary or client pitch feels unmistakably authored by one studio.

---

## 1. Bundled Studio Presets

| Preset | File | Best For | Default Aesthetic |
| :--- | :--- | :--- | :--- |
| **`documentary`** | `brand-documentary.json` | YouTube long-form documentaries & essays | Deep dossier slate (`#0B0F17`) + parchment daylight (`#F4F1EA`) + crimson (`#D93829`) & amber (`#E5B44B`) |
| **`finance-maps`** | `brand-finance-maps.json` | Economics, business, data & geopolitical maps | Institutional charcoal (`#0C1219`) + warm FT cream (`#FAF4EC`) + teal (`#0F766E`) & ochre (`#D97706`) |
| **`client-pitch`** | `brand-executive-pitch.json` | Client pitches, investor decks & brand films | Porcelain daylight (`#F8F8F6`) + crisp ink (`#111318`) + cobalt (`#2563EB`) & electric cyan (`#0EA5E9`) |

To create a custom client or channel brand once and reuse it everywhere, save a JSON file following the schema below and pass `--brand /path/to/my-brand.json` to `studio-init.mjs`.

---

## 2. `brand.json` Schema

```json
{
  "brandId": "my-channel-v1",
  "name": "Channel or Client Name",
  "vertical": "documentary | finance-maps | client-pitch",
  "locale": "en-GB",
  "currency": "£",
  "palette": {
    "bgDark": "#0B0F17",
    "bgLight": "#F4F1EA",
    "surface": "#141B29",
    "inkPrimary": "#F5F3EE",
    "inkDark": "#12151C",
    "accentPrimary": "#D93829",
    "accentSecondary": "#E5B44B",
    "muted": "#8A94A6"
  },
  "typography": {
    "display": "Georgia, 'Playfair Display', serif",
    "headline": "'Inter', system-ui, sans-serif",
    "mono": "'JetBrains Mono', ui-monospace, monospace",
    "typeBudgetPerBeat": {
      "maxPrimaryPhrases": 1,
      "maxSupportingLines": 1,
      "allowEyebrowTags": false
    }
  },
  "pacing": {
    "hookSeconds": 3.5,
    "visualShiftIntervalSec": [3.5, 5.0],
    "chapterRehookIntervalSec": [45, 75],
    "holdAfterPunchlineSec": 1.0,
    "wpmTarget": 152
  },
  "audio": {
    "defaultVoicePreset": "uk-male",
    "defaultBgm": "docu_drone",
    "alternateBgm": "editorial_pulse",
    "duckingDb": -9.0,
    "targetLufs": -14.0,
    "truePeakDb": -1.5
  },
  "stingers": {
    "introDurationSec": 0,
    "coldOpenMandatory": true,
    "chapterCardDurationSec": 2.4,
    "outroDurationSec": 4.5,
    "watermarkText": ""
  }
}
```

---

## 3. Injecting `brand.json` Into Deterministic Scenes

When authoring `scenes/chXX-*.html`, mirror the `brand.json` palette tokens at the top of the scene module:

```js
const BRAND = {
  bgDark: "#0B0F17",
  bgLight: "#F4F1EA",
  accent: "#D93829",
  accent2: "#E5B44B",
  ink: "#F5F3EE",
  currency: "£",
};
```

**Rule:** Never mix arbitrary neon colors when `brand.json` specifies an editorial or executive palette. Use `accentPrimary` for the hero insight/conflict and `accentSecondary` for supporting callouts only.
