#!/usr/bin/env node
/**
 * explainer-video-studio · scripts/ingest-data.mjs
 * Live Data & Asset Ingestion Engine:
 * Converts CSV, TSV, JSON, Markdown tables, Google Sheets CSV URLs, or public API JSON
 * into validated, deterministic data/<slug>.json + data/<slug>.mjs ES modules with
 * precomputed statistics (min, max, sum, deltaPct, CAGR) and citation metadata.
 */

import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

function slugify(str) {
  return String(str || "dataset")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "dataset";
}

export function parseCsvLine(line, delim = ",") {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delim && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function coerceValue(raw) {
  if (typeof raw === "number" || typeof raw === "boolean" || raw === null) return raw;
  const s = String(raw ?? "").trim();
  if (!s) return null;
  // Detect currency/percentage/comma numbers like "$1,250.50", "£42.5M", "18.4%"
  const plainNum = s.replace(/^[£$€¥]/, "").replace(/%$/, "").replace(/,/g, "");
  if (/^-?\d+(\.\d+)?$/.test(plainNum)) {
    return Number(plainNum);
  }
  return s;
}

export function parseCsv(text, delim = ",") {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0], delim);
  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line, delim);
    const row = {};
    headers.forEach((h, i) => {
      row[h] = coerceValue(cols[i] ?? "");
    });
    return row;
  });
}

export function parseMarkdownTable(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith("|") && l.endsWith("|"));
  if (lines.length < 3) return [];
  const splitRow = (l) =>
    l
      .slice(1, -1)
      .split("|")
      .map((c) => c.trim());
  const headers = splitRow(lines[0]);
  const dataLines = lines.slice(2);
  return dataLines.map((line) => {
    const cols = splitRow(line);
    const row = {};
    headers.forEach((h, i) => {
      row[h] = coerceValue(cols[i] ?? "");
    });
    return row;
  });
}

export function computeSeriesStats(rows) {
  if (!Array.isArray(rows) || !rows.length) return { rowCount: 0, columns: {}, numericColumns: [] };
  const keys = Object.keys(rows[0]);
  const columns = {};
  const numericColumns = [];

  for (const key of keys) {
    const vals = rows.map((r) => r[key]).filter((v) => typeof v === "number" && Number.isFinite(v));
    if (vals.length >= Math.max(1, Math.floor(rows.length * 0.6))) {
      numericColumns.push(key);
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const sum = vals.reduce((a, b) => a + b, 0);
      const first = vals[0];
      const last = vals[vals.length - 1];
      const delta = last - first;
      const deltaPct = first !== 0 ? Number((((last - first) / Math.abs(first)) * 100).toFixed(2)) : null;
      const periods = vals.length - 1;
      const cagrPct =
        periods >= 1 && first > 0 && last > 0
          ? Number(((Math.pow(last / first, 1 / periods) - 1) * 100).toFixed(2))
          : null;
      columns[key] = {
        type: "number",
        count: vals.length,
        min,
        max,
        sum: Number(sum.toFixed(4)),
        mean: Number((sum / vals.length).toFixed(4)),
        first,
        last,
        delta: Number(delta.toFixed(4)),
        deltaPct,
        cagrPct,
      };
    } else {
      const sample = rows.slice(0, 5).map((r) => r[key]);
      columns[key] = { type: "string", sample };
    }
  }
  return { rowCount: rows.length, columns, numericColumns };
}

function normalizeGoogleSheetsUrl(urlStr) {
  const m = urlStr.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!m) return urlStr;
  if (urlStr.includes("/export?")) return urlStr;
  const gidMatch = urlStr.match(/gid=(\d+)/);
  const gid = gidMatch ? `&gid=${gidMatch[1]}` : "";
  return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid}`;
}

export async function ingestDataset({ input, outDir, name = null, sourceLabel = null, format = null }) {
  let rawText = "";
  let inferredFormat = format;
  let resolvedSource = input;

  if (/^https?:\/\//i.test(input)) {
    const fetchUrl = normalizeGoogleSheetsUrl(input);
    resolvedSource = fetchUrl;
    const res = await fetch(fetchUrl, {
      headers: { "User-Agent": "explainer-video-studio/2.0" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch ${fetchUrl}: HTTP ${res.status}`);
    }
    rawText = await res.text();
    const ct = res.headers.get("content-type") || "";
    if (!inferredFormat) {
      if (ct.includes("json") || fetchUrl.endsWith(".json")) inferredFormat = "json";
      else if (ct.includes("tab-separated") || fetchUrl.endsWith(".tsv")) inferredFormat = "tsv";
      else inferredFormat = "csv";
    }
  } else {
    const absIn = path.resolve(input);
    if (!fs.existsSync(absIn)) throw new Error(`Input file not found: ${absIn}`);
    resolvedSource = absIn;
    rawText = fs.readFileSync(absIn, "utf-8");
    if (!inferredFormat) {
      const ext = path.extname(absIn).toLowerCase();
      if (ext === ".json") inferredFormat = "json";
      else if (ext === ".tsv") inferredFormat = "tsv";
      else if (ext === ".md" || ext === ".markdown") inferredFormat = "md";
      else inferredFormat = "csv";
    }
  }

  let rows;
  if (inferredFormat === "json") {
    const parsed = JSON.parse(rawText);
    rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed.data) ? parsed.data : Array.isArray(parsed.rows) ? parsed.rows : [parsed];
  } else if (inferredFormat === "tsv") {
    rows = parseCsv(rawText, "\t");
  } else if (inferredFormat === "md") {
    rows = parseMarkdownTable(rawText);
  } else {
    rows = parseCsv(rawText, ",");
  }

  const datasetSlug = slugify(name || path.basename(input.split("?")[0], path.extname(input.split("?")[0])));
  const stats = computeSeriesStats(rows);
  const payload = {
    id: datasetSlug,
    source: sourceLabel || resolvedSource,
    format: inferredFormat,
    retrievedAt: new Date().toISOString(),
    stats,
    rows,
  };

  const absOutDir = path.resolve(outDir || "data");
  fs.mkdirSync(absOutDir, { recursive: true });
  const jsonPath = path.join(absOutDir, `${datasetSlug}.json`);
  const mjsPath = path.join(absOutDir, `${datasetSlug}.mjs`);

  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2) + "\n", "utf-8");
  fs.writeFileSync(
    mjsPath,
    `// Auto-generated deterministic dataset module (${payload.retrievedAt})\n// Source: ${payload.source}\nexport const DATASET = ${JSON.stringify(payload, null, 2)};\nexport const ROWS = DATASET.rows;\nexport const STATS = DATASET.stats;\nexport default DATASET;\n`,
    "utf-8"
  );

  return { ok: true, id: datasetSlug, rowCount: stats.rowCount, numericColumns: stats.numericColumns, jsonPath, mjsPath };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({
    options: {
      input: { type: "string" },
      out: { type: "string", default: "data" },
      name: { type: "string" },
      source: { type: "string" },
      format: { type: "string" },
      project: { type: "string" },
      help: { type: "boolean", default: false },
    },
  });

  if (values.help || !values.input) {
    console.log(`Usage: node ingest-data.mjs --input <file.csv|file.json|table.md|url> [--out ./data] [--name slug] [--source "FT / ONS 2026"] [--project studio-project.json]`);
    process.exit(values.help ? 0 : 1);
  }

  ingestDataset({
    input: values.input,
    outDir: values.project ? path.join(path.dirname(path.resolve(values.project)), "data") : values.out,
    name: values.name,
    sourceLabel: values.source,
    format: values.format,
  })
    .then((res) => {
      if (values.project && fs.existsSync(values.project)) {
        const proj = JSON.parse(fs.readFileSync(values.project, "utf-8"));
        const rel = path.relative(path.dirname(path.resolve(values.project)), res.jsonPath);
        proj.dataFiles = Array.from(new Set([...(proj.dataFiles || []), rel]));
        proj.updatedAt = new Date().toISOString();
        fs.writeFileSync(values.project, JSON.stringify(proj, null, 2) + "\n", "utf-8");
      }
      console.log(JSON.stringify(res, null, 2));
    })
    .catch((err) => {
      console.error("ingest-data error:", err.message);
      process.exit(1);
    });
}
