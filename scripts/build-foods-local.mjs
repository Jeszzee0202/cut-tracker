import { createReadStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { parseCsv } from "../src/lib/sugarwod-parse.js";
import { CATALOG } from "./usda-catalog.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = "/tmp/sr/FoodData_Central_sr_legacy_food_csv_2018-04";

function parseLine(line) {
  return parseCsv(line)[0] || [];
}

async function eachRow(file, onRow) {
  const stream = readline.createInterface({ input: createReadStream(path.join(dir, file)), crlfDelay: Infinity });
  let headers = null;
  for await (const line of stream) {
    if (!headers) {
      headers = parseLine(line);
      continue;
    }
    const cells = parseLine(line);
    const row = {};
    headers.forEach((header, index) => { row[header] = cells[index] ?? ""; });
    onRow(row);
  }
}

function score(description, query) {
  const text = description.toLowerCase();
  const wanted = query.toLowerCase();
  if (text === wanted) return 100;
  const tokens = wanted.split(/[^a-z0-9%]+/).filter((token) => token.length > 2);
  if (!tokens.length) return 0;
  const hits = tokens.filter((token) => text.includes(token)).length;
  return (hits / tokens.length) * 80;
}

function kindFor(label) {
  const text = label.toLowerCase();
  if (/\b(tbsp|tablespoon)\b/.test(text)) return "tbsp";
  if (/\b(tsp|teaspoon)\b/.test(text)) return "tsp";
  if (/\bcups?\b/.test(text)) return "cup";
  if (/\bslices?\b/.test(text)) return "slice";
  if (/\beggs?\b/.test(text)) return "egg";
  if (/\b(piece|item|link|patty|breast|cake|muffin|tortilla|fruit|medium)\b/.test(text)) return "piece";
  return null;
}

const foodsByDescription = [];
await eachRow("food.csv", (row) => {
  foodsByDescription.push({ fdcId: Number(row.fdc_id), description: row.description });
});

const jobs = CATALOG.filter(([id, name]) => !id.includes("skip") && !/not in SR|covered by/i.test(name));
const chosen = [];
const missed = [];
for (const job of jobs) {
  const [id, name, query, aliases, note] = job;
  let best = null;
  let bestScore = 0;
  for (const food of foodsByDescription) {
    const value = score(food.description, query);
    if (value > bestScore) {
      best = food;
      bestScore = value;
    }
  }
  if (!best || bestScore < 45) {
    missed.push(`${id} (${bestScore.toFixed(0)}) ${query}`);
    continue;
  }
  chosen.push({ id, name, query, aliases, note, fdcId: best.fdcId, usda: best.description });
}

const wanted = new Set(chosen.map((food) => food.fdcId));
const nutrients = new Map();
await eachRow("food_nutrient.csv", (row) => {
  const fdcId = Number(row.fdc_id);
  const nutrientId = Number(row.nutrient_id);
  if (!wanted.has(fdcId) || ![1003, 1004, 1005, 1008].includes(nutrientId)) return;
  if (!nutrients.has(fdcId)) nutrients.set(fdcId, {});
  nutrients.get(fdcId)[nutrientId] = Number(row.amount);
});

const portions = new Map();
await eachRow("food_portion.csv", (row) => {
  const fdcId = Number(row.fdc_id);
  if (!wanted.has(fdcId)) return;
  const grams = Number(row.gram_weight);
  const label = String(row.portion_description || row.modifier || "").replace(/\s+/g, " ").trim();
  if (!label || !Number.isFinite(grams) || grams <= 0 || grams > 800) return;
  if (!portions.has(fdcId)) portions.set(fdcId, []);
  const list = portions.get(fdcId);
  if (list.some((item) => item.label.toLowerCase() === label.toLowerCase())) return;
  list.push({ id: `${kindFor(label) || "srv"}-${list.length}`, label, grams: Math.round(grams * 10) / 10, kind: kindFor(label) });
});

const foods = chosen.map((food) => {
  const values = nutrients.get(food.fdcId) || {};
  const p = values[1003];
  const c = values[1005];
  const f = values[1004];
  if (p == null || c == null || f == null) {
    missed.push(`${food.id}: missing macros`);
    return null;
  }
  return {
    id: food.id,
    name: food.name,
    fdcId: food.fdcId,
    usda: food.usda,
    aliases: food.aliases,
    note: food.note === "cooked" ? "Values are for cooked weight." : "",
    per100: {
      p: round(p),
      c: round(c),
      f: round(f),
      kcal: Math.round(values[1008] ?? p * 4 + c * 4 + f * 9),
    },
    servings: (portions.get(food.fdcId) || []).slice(0, 6).map((serving) => (
      food.id.startsWith("egg") && /^large$/i.test(serving.label) ? { ...serving, kind: "egg" } : serving
    )),
  };
}).filter(Boolean);

foods.push({
  id: "tj-chicken-shawarma",
  name: "Trader Joe's chicken shawarma",
  fdcId: null,
  usda: "Open Food Facts: Shawarma Chicken Thighs, Trader Joe's",
  aliases: ["shawarma", "trader joe's chicken shawarma", "tj shawarma"],
  note: "Trader Joe's shawarma chicken thighs.",
  per100: { p: 18.75, c: 2.68, f: 6.25, kcal: 143 },
  servings: [],
});

function round(value) {
  return Math.round(Number(value) * 100) / 100;
}

const out = path.join(root, "src", "data");
await mkdir(out, { recursive: true });
await writeFile(path.join(out, "foods.json"), `${JSON.stringify({ source: "USDA FoodData Central SR Legacy", count: foods.length, foods }, null, 2)}\n`);
console.log(`foods ${foods.length}`);
console.log(missed.join("\n"));
