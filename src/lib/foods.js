import database from "../data/foods.json" with { type: "json" };

export const LOCAL_FOODS = database.foods;
export const OZ_IN_GRAMS = 28.349523125;

const UNIT_WORDS = {
  g: "g",
  gram: "g",
  grams: "g",
  oz: "oz",
  ounce: "oz",
  ounces: "oz",
  cup: "cup",
  cups: "cup",
  tbsp: "tbsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  tsp: "tsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  piece: "piece",
  pieces: "piece",
  slice: "slice",
  slices: "slice",
  egg: "egg",
  eggs: "egg",
};

export function searchLocal(query, foods = LOCAL_FOODS, limit = 8) {
  const needle = String(query || "").trim().toLowerCase();
  if (needle.length < 2) return [];
  const words = needle.split(/\s+/).filter(Boolean);
  return foods
    .map((food) => ({ food, score: scoreFood(food, needle, words) }))
    .filter((item) => item.score > 8)
    .sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name))
    .slice(0, limit)
    .map((item) => item.food);
}

function scoreFood(food, needle, words) {
  const name = food.name.toLowerCase();
  const aliases = (food.aliases || []).map((alias) => alias.toLowerCase());
  const hay = [name, ...aliases, String(food.usda || "").toLowerCase()].join(" ");
  let score = 0;
  if (aliases.includes(needle) || name === needle) score += 120;
  if (name.startsWith(needle)) score += 40;
  if (hay.includes(needle)) score += 24;
  const hits = words.filter((word) => hay.includes(word)).length;
  score += hits * 14;
  if (hits < words.length) score -= 30;
  return score;
}

export function parseQuick(text, foods = LOCAL_FOODS) {
  const raw = String(text || "").trim().toLowerCase().replace(/,/g, "");
  if (!raw) return null;
  let amount;
  let unit;
  let name;
  const stuck = raw.match(/^(\d+(?:\.\d+)?)(g|oz)\s+(.+)$/);
  const withUnit = raw.match(/^(\d+(?:\.\d+)?)\s+([a-z]+)\s+(.+)$/);
  const countOnly = raw.match(/^(\d+(?:\.\d+)?)\s+(.+)$/);
  if (stuck) {
    amount = Number(stuck[1]);
    unit = UNIT_WORDS[stuck[2]];
    name = stuck[3];
  } else if (withUnit && UNIT_WORDS[withUnit[2]]) {
    amount = Number(withUnit[1]);
    unit = UNIT_WORDS[withUnit[2]];
    name = withUnit[3];
  } else if (countOnly) {
    const words = countOnly[2].split(/\s+/);
    if (words.length === 1 && UNIT_WORDS[words[0]] && !/egg/.test(words[0])) return null;
    amount = Number(countOnly[1]);
    name = countOnly[2];
    unit = /\beggs?\b/.test(name) ? "egg" : "piece";
  } else return null;
  const hits = searchLocal(name, foods, 1);
  if (!hits.length || !Number.isFinite(amount)) return null;
  return { food: hits[0], amount, unit, name };
}

export function servingFor(food, unit) {
  return (food?.servings || []).find((serving) => serving.kind === unit) || null;
}

export function gramsFor(amount, unit, food) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) return 0;
  if (unit === "g") return value;
  if (unit === "oz") return value * OZ_IN_GRAMS;
  const serving = servingFor(food, unit);
  return serving ? value * serving.grams : null;
}

export function scaleMacros(per100, grams) {
  const factor = (Number(grams) || 0) / 100;
  const p = round1((per100?.p || 0) * factor);
  const c = round1((per100?.c || 0) * factor);
  const f = round1((per100?.f || 0) * factor);
  return { p, c, f, kcal: Math.round(p * 4 + c * 4 + f * 9) };
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

export function fitGrams(per100, remaining) {
  const pairs = [
    ["protein", per100?.p || 0, remaining?.p],
    ["carbs", per100?.c || 0, remaining?.c],
    ["fat", per100?.f || 0, remaining?.f],
    ["calories", (per100?.p || 0) * 4 + (per100?.c || 0) * 4 + (per100?.f || 0) * 9, remaining?.kcal],
  ].filter(([, density, left]) => density > 0.2 && left != null);
  if (!pairs.length) return null;
  let best = null;
  for (const [name, density, left] of pairs) {
    const grams = left <= 0 ? 0 : (left / density) * 100;
    if (!best || grams < best.grams) best = { grams, limit: name, left };
  }
  return best;
}

export function formatFit(fit) {
  if (!fit) return "";
  if (fit.grams <= 0) return `Nothing left for ${fit.limit}.`;
  const oz = fit.grams / OZ_IN_GRAMS;
  const amount = fit.grams >= 10 ? `${Math.round(fit.grams)} g` : `${round1(fit.grams)} g`;
  const ounces = oz >= 0.25 ? ` · ${round1(oz)} oz` : "";
  return `About ${amount}${ounces} fits what's left (${fit.limit}).`;
}

export function usdaFood(hit) {
  const nutrients = {};
  for (const nutrient of hit.foodNutrients || []) {
    if (nutrient.value == null) continue;
    nutrients[nutrient.nutrientId] = nutrient.value;
  }
  if (nutrients[1003] == null || nutrients[1005] == null || nutrients[1004] == null) return null;
  return {
    key: `usda-${hit.fdcId}`,
    name: hit.description,
    source: "usda",
    per100: {
      p: round1(nutrients[1003]),
      c: round1(nutrients[1005]),
      f: round1(nutrients[1004]),
      kcal: Math.round(nutrients[1008] ?? nutrients[1003] * 4 + nutrients[1005] * 4 + nutrients[1004] * 9),
    },
    servings: [],
    note: "",
  };
}

export function offFood(product) {
  const nutriments = product?.nutriments || {};
  const p = numberOrNull(nutriments.proteins_100g);
  const c = numberOrNull(nutriments.carbohydrates_100g);
  const f = numberOrNull(nutriments.fat_100g);
  if (p == null || c == null || f == null) return null;
  const name = [product.product_name, product.brands].filter(Boolean).join(" · ") || "Packaged food";
  const servings = [];
  const grams = Number(product.serving_quantity);
  if (Number.isFinite(grams) && grams > 0 && grams < 800) {
    servings.push({
      id: "piece-0",
      label: product.serving_size || "1 serving",
      grams,
      kind: "piece",
    });
  }
  return {
    key: `off-${product.code || name}`,
    name,
    source: "off",
    per100: { p: round1(p), c: round1(c), f: round1(f), kcal: Math.round(p * 4 + c * 4 + f * 9) },
    servings,
    note: "",
  };
}

function numberOrNull(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function asLookupFood(food, source = "local") {
  return {
    key: food.key || `local-${food.id}`,
    name: food.name,
    source,
    per100: food.per100,
    servings: food.servings || [],
    note: food.note || "",
    aliases: food.aliases || [],
  };
}
