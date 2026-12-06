import { appendFileSync } from "node:fs";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG } from "./usda-catalog.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const key = "DEMO_KEY";

function nutrientsOf(food) {
  const found = {};
  for (const nutrient of food.foodNutrients || []) {
    const id = nutrient.nutrient?.id ?? nutrient.nutrientId;
    const amount = nutrient.amount ?? nutrient.value;
    if (amount == null) continue;
    found[id] = amount;
  }
  const protein = found[1003];
  const carbs = found[1005];
  const fat = found[1004];
  const kcal = found[1008] ?? found[2048] ?? found[2047];
  if (protein == null || carbs == null || fat == null) return null;
  return {
    p: round(protein),
    c: round(carbs),
    f: round(fat),
    kcal: round(kcal ?? protein * 4 + carbs * 4 + fat * 9, 0),
  };
}

function round(value, places = 2) {
  const factor = 10 ** places;
  return Math.round(Number(value) * factor) / factor;
}

function kindFor(label) {
  const text = label.toLowerCase();
  if (/\b(tbsp|tablespoon)\b/.test(text)) return "tbsp";
  if (/\b(tsp|teaspoon)\b/.test(text)) return "tsp";
  if (/\bcups?\b/.test(text)) return "cup";
  if (/\bslices?\b/.test(text)) return "slice";
  if (/\beggs?\b/.test(text) || /\blarge\b/.test(text)) return "egg";
  if (/\b(piece|item|link|patty|breast|bar|cake|muffin|tortilla)\b/.test(text)) return "piece";
  return null;
}

function portionsOf(food) {
  const servings = [];
  for (const portion of food.foodPortions || []) {
    const grams = Number(portion.gramWeight);
    if (!Number.isFinite(grams) || grams <= 0 || grams > 800) continue;
    const label = String(portion.portionDescription || portion.modifier || "").replace(/\s+/g, " ").trim();
    if (!label || label.length > 48) continue;
    const kind = kindFor(label);
    if (servings.some((item) => item.label.toLowerCase() === label.toLowerCase())) continue;
    servings.push({ id: `${kind || "srv"}-${servings.length}`, label, grams: round(grams, 1), kind });
  }
  return servings.slice(0, 6);
}

async function getJson(url) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (response.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
      continue;
    }
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    return response.json();
  }
  throw new Error(`rate limited ${url}`);
}

async function findFood(query) {
  const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  url.searchParams.set("api_key", key);
  url.searchParams.set("query", query);
  url.searchParams.set("pageSize", "5");
  url.searchParams.set("dataType", "SR Legacy,Foundation");
  const data = await getJson(url);
  const foods = data.foods || [];
  const wanted = query.toLowerCase();
  foods.sort((a, b) => score(b.description, wanted) - score(a.description, wanted));
  const best = foods[0];
  if (!best || score(best.description, wanted) < 35) return null;
  return best;
}

function score(description, query) {
  const text = String(description || "").toLowerCase();
  if (text === query) return 100;
  const tokens = query.split(/[^a-z0-9%]+/).filter((token) => token.length > 2);
  const hits = tokens.filter((token) => text.includes(token)).length;
  return tokens.length ? (hits / tokens.length) * 80 : 0;
}

async function detail(fdcId) {
  return getJson(`https://api.nal.usda.gov/fdc/v1/food/${fdcId}?api_key=${key}`);
}

const foods = [];
const missed = [];
const jobs = CATALOG.filter(([id, name]) => !id.includes("skip") && !/not in SR|covered by/i.test(name));

async function one([id, name, query, aliases, note]) {
  const hit = await findFood(query);
  if (!hit) throw new Error(`no hit for ${query}`);
  const per100 = nutrientsOf(hit);
  if (!per100) throw new Error(`no macros on ${hit.description}`);
  return {
    id,
    name,
    fdcId: hit.fdcId,
    usda: hit.description,
    aliases,
    note: note === "cooked" ? "Values are for cooked weight." : "",
    per100,
    servings: [],
  };
}

let cursor = 0;
async function worker() {
  while (cursor < jobs.length) {
    const index = cursor;
    cursor += 1;
    const job = jobs[index];
    try {
      foods.push(await one(job));
      appendFileSync("/tmp/food-fetch.log", `ok ${foods.length} ${job[1]}\n`);
    } catch (error) {
      missed.push(`${job[0]}: ${error.message}`);
    }
  }
}
await Promise.all(Array.from({ length: 6 }, () => worker()));

try {
  const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  url.searchParams.set("api_key", key);
  url.searchParams.set("query", "Trader Joe's chicken shawarma");
  url.searchParams.set("dataType", "Branded");
  url.searchParams.set("pageSize", "5");
  const data = await getJson(url);
  const hit = (data.foods || []).find((food) => /shawarma/i.test(food.description) && /trader/i.test(food.description + (food.brandOwner || "")));
  if (hit) {
    const full = await detail(hit.fdcId);
    const per100 = nutrientsOf(full);
    if (per100) {
      foods.push({
        id: "tj-chicken-shawarma",
        name: "Trader Joe's chicken shawarma",
        fdcId: full.fdcId,
        usda: full.description,
        aliases: ["shawarma", "trader joe's chicken shawarma", "tj shawarma"],
        note: full.brandOwner || "Trader Joe's",
        per100,
        servings: portionsOf(full),
      });
      process.stdout.write("ok shawarma\n");
    }
  } else missed.push("shawarma: no branded hit");
} catch (error) {
  missed.push(`shawarma: ${error.message}`);
}

const seen = new Set();
const unique = foods.filter((food) => (seen.has(food.fdcId) ? false : seen.add(food.fdcId)));
foods.length = 0;
foods.push(...unique);
const outDir = path.join(root, "src", "data");
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "foods.json"), `${JSON.stringify({ source: "USDA FoodData Central", count: foods.length, foods }, null, 2)}\n`);
console.log(`\nWrote ${foods.length} foods`);
if (missed.length) console.log(missed.join("\n"));
