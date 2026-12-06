import { parseCsv, parseHumanDate } from "./sugarwod-parse.js";
import { sanitize, uid } from "./model.js";

const SCORE_TYPES = {
  time: "time",
  load: "load",
  reps: "reps",
  rounds: "rounds",
  "rounds + reps": "rounds",
  calories: "calories",
  other: "other",
};

export function parseTable(text) {
  const src = String(text || "").replace(/^\uFEFF/, "");
  const first = src.split(/\r?\n/, 1)[0] || "";
  const delimiter = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? "\t" : ",";
  const rows = parseCsv(src, delimiter);
  if (!rows.length) return { headers: [], records: [] };
  const headers = rows[0].map((cell) => String(cell || "").trim());
  const records = rows.slice(1).filter((cells) => cells.some((cell) => String(cell || "").trim())).map((cells) => {
    const record = {};
    headers.forEach((header, index) => {
      if (header) record[header] = String(cells[index] ?? "").trim();
    });
    return record;
  });
  return { headers: headers.filter(Boolean), records };
}

const FIELDS = {
  date: ["date", "workout date", "performed", "day", "logged"],
  title: ["title", "workout title", "workout name", "wod", "workout", "session"],
  description: ["description", "workout description", "details", "whiteboard"],
  score: ["score", "result", "results", "outcome"],
  scoreType: ["score type", "result type", "type"],
  scaling: ["rx", "rx/scaled", "scaled", "scaling", "as rx"],
  notes: ["notes", "note", "comment", "comments"],
  food: ["food", "food name", "item", "name", "description"],
  meal: ["meal", "meal name"],
  kcal: ["kcal", "calories", "calorie", "energy", "cal"],
  protein: ["protein", "protein (g)", "protein g"],
  carbs: ["carbs", "carb", "carbohydrates", "carbohydrates (g)", "carbs (g)", "carbohydrate"],
  fat: ["fat", "fat (g)", "fats"],
  prName: ["pr / workout", "pr", "lift", "movement", "workout", "name"],
  prResult: ["result", "score", "weight", "pr result"],
};

function norm(value) {
  return String(value || "").toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

export function guessColumn(headers, field) {
  const synonyms = FIELDS[field] || [];
  const normalized = headers.map((header) => ({ header, key: norm(header) }));
  for (const synonym of synonyms) {
    const exact = normalized.find((item) => item.key === synonym);
    if (exact) return exact.header;
  }
  for (const synonym of synonyms) {
    const partial = normalized.find((item) => item.key.includes(synonym));
    if (partial) return partial.header;
  }
  return "";
}

export function guessMapping(headers, fields) {
  const mapping = {};
  for (const field of fields) mapping[field] = guessColumn(headers, field);
  if (fields.includes("title") && !mapping.title) {
    const name = headers.find((header) => norm(header) === "name");
    if (name && !headers.some((header) => /athlete/i.test(header))) mapping.title = name;
  }
  if (fields.includes("title") && fields.includes("food") && mapping.title && mapping.title === mapping.food) {
    mapping.food = "";
  }
  if (fields.includes("prName") && norm(mapping.prName) === "name" && headers.some((header) => /workout|lift|pr/i.test(header))) {
    mapping.prName = guessColumn(headers.filter((header) => header !== mapping.prName), "prName");
  }
  return mapping;
}

export function parseFlexibleDate(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const slash = text.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})/);
  if (slash) {
    let year = Number(slash[3]);
    if (year < 100) year += 2000;
    return `${year}-${String(slash[1]).padStart(2, "0")}-${String(slash[2]).padStart(2, "0")}`;
  }
  return parseHumanDate(text);
}

function cell(record, header) {
  return header ? String(record[header] ?? "").trim() : "";
}

function mealId(value) {
  const text = String(value || "").toLowerCase();
  if (text.includes("breakfast")) return "breakfast";
  if (text.includes("lunch")) return "lunch";
  if (text.includes("dinner") || text.includes("supper")) return "dinner";
  if (text.includes("pre")) return "prewod";
  return "snack";
}

function numberFrom(value) {
  const match = String(value || "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function scoreTypeFrom(value, score) {
  const text = norm(value);
  if (SCORE_TYPES[text]) return SCORE_TYPES[text];
  if (/time|for time/.test(text)) return "time";
  if (/round/.test(text)) return "rounds";
  if (/load|weight/.test(text)) return "load";
  if (/rep/.test(text)) return "reps";
  if (/cal/.test(text)) return "calories";
  if (/^\d+:\d{2}/.test(score)) return "time";
  if (/^\d+\+\d+/.test(score)) return "rounds";
  return "other";
}

function scalingFrom(value) {
  const text = String(value || "").toLowerCase();
  if (!text) return null;
  if (text.includes("scale")) return "scaled";
  if (text.includes("rx") || text === "yes") return "rx";
  return null;
}

export function sugarwodWorkoutsFromTable(table, mapping = guessMapping(table.headers, ["date", "title", "description", "score", "scoreType", "scaling", "notes"])) {
  const workouts = [];
  const skipped = [];
  table.records.forEach((record, index) => {
    const date = parseFlexibleDate(cell(record, mapping.date));
    const title = cell(record, mapping.title);
    if (!date || !title) {
      skipped.push(index + 2);
      return;
    }
    const score = cell(record, mapping.score);
    workouts.push({
      date,
      title: title.slice(0, 140),
      description: cell(record, mapping.description).slice(0, 4000),
      score: score.slice(0, 40),
      scoreType: scoreTypeFrom(cell(record, mapping.scoreType), score),
      scaling: scalingFrom(cell(record, mapping.scaling)),
      notes: cell(record, mapping.notes).slice(0, 2000),
    });
  });
  return { mapping, workouts, skipped };
}

export function sugarwodPrsFromTable(table, mapping = guessMapping(table.headers, ["prName", "date", "notes", "prResult"])) {
  const prs = [];
  const skipped = [];
  table.records.forEach((record, index) => {
    const name = cell(record, mapping.prName);
    const date = parseFlexibleDate(cell(record, mapping.date));
    const result = cell(record, mapping.prResult);
    if (!name || !date || !result) {
      skipped.push(index + 2);
      return;
    }
    prs.push({
      name: name.slice(0, 140),
      date,
      result: result.slice(0, 40),
      notes: cell(record, mapping.notes).slice(0, 400),
    });
  });
  return { mapping, prs, skipped };
}

export function foodsFromTable(table, mapping) {
  const chosen = mapping || guessMapping(table.headers, ["date", "food", "meal", "kcal", "protein", "carbs", "fat"]);
  const foods = [];
  const skipped = [];
  table.records.forEach((record, index) => {
    const date = parseFlexibleDate(cell(record, chosen.date));
    const mealName = cell(record, chosen.meal);
    const foodName = cell(record, chosen.food);
    const name = (foodName || mealName || "Imported meal").slice(0, 80);
    const p = numberFrom(cell(record, chosen.protein)) ?? 0;
    const c = numberFrom(cell(record, chosen.carbs)) ?? 0;
    const f = numberFrom(cell(record, chosen.fat)) ?? 0;
    const kcal = numberFrom(cell(record, chosen.kcal));
    if (!date || (p === 0 && c === 0 && f === 0 && !(kcal > 0))) {
      skipped.push(index + 2);
      return;
    }
    foods.push({
      date,
      name,
      meal: mealId(mealName || foodName),
      p, c, f,
      kcal: kcal ?? Math.round(p * 4 + c * 4 + f * 9),
    });
  });
  return { mapping: chosen, foods, skipped };
}

export function genericWorkoutsFromTable(table, mapping) {
  const chosen = mapping || guessMapping(table.headers, ["date", "title", "score", "notes"]);
  const workouts = [];
  const skipped = [];
  table.records.forEach((record, index) => {
    const date = parseFlexibleDate(cell(record, chosen.date));
    const title = cell(record, chosen.title);
    if (!date || !title) {
      skipped.push(index + 2);
      return;
    }
    const score = cell(record, chosen.score);
    workouts.push({
      date,
      title: title.slice(0, 140),
      description: "",
      score: score.slice(0, 40),
      scoreType: scoreTypeFrom("", score),
      scaling: null,
      notes: cell(record, chosen.notes).slice(0, 2000),
    });
  });
  return { mapping: chosen, workouts, skipped };
}

function workoutKeys(date, workout) {
  const natural = `${date}|${String(workout.title || "").trim().toLowerCase()}|${String(workout.score || "").trim().toLowerCase()}`;
  const keys = [natural];
  const externalId = String(workout.externalId || "");
  if (externalId && !externalId.startsWith("import:")) keys.push(`id:${externalId}`);
  return keys;
}

function entryIdentity(entry) {
  return `${entry.meal}|${String(entry.name || "").trim().toLowerCase()}|${entry.p}|${entry.c}|${entry.f}`;
}

export function mergeWorkouts(state, imported, source) {
  const next = structuredClone(state);
  const seen = new Set();
  for (const [date, day] of Object.entries(next.days || {})) {
    for (const workout of day.workouts || []) workoutKeys(date, workout).forEach((key) => seen.add(key));
  }
  let added = 0;
  let duplicates = 0;
  for (const raw of imported) {
    const keys = workoutKeys(raw.date, raw);
    if (keys.some((key) => seen.has(key))) {
      duplicates += 1;
      continue;
    }
    keys.forEach((key) => seen.add(key));
    if (!next.days[raw.date]) {
      next.days[raw.date] = {
        type: "training",
        typeLock: false,
        weight: null,
        weightSource: null,
        entries: [],
        health: { steps: null, water: null, sleep: null, restingHr: null, activeCals: null, manual: {} },
        workouts: [],
      };
    }
    const day = next.days[raw.date];
    if (!day.typeLock) day.type = "training";
    day.workouts.push({
      id: uid(),
      externalId: `import:${keys[0]}`,
      origin: source === "sugarwod-csv" ? "sugarwod" : "manual",
      source,
      type: source === "sugarwod-csv" ? "crossfit" : "other",
      title: raw.title,
      description: raw.description || "",
      score: raw.score || "",
      scoreType: raw.scoreType || "other",
      scaling: raw.scaling,
      notes: raw.notes || "",
      sets: [],
      durationMin: null,
      activeKcal: null,
      avgHr: null,
      rpe: null,
    });
    added += 1;
  }
  return {
    state: sanitize(next),
    summary: { added, duplicates, parsed: imported.length },
  };
}

export function mergePrs(state, imported) {
  const next = structuredClone(state);
  const seen = new Set((next.prs || []).map((pr) => `${pr.name.toLowerCase()}|${pr.date}|${pr.result}`));
  let added = 0;
  let duplicates = 0;
  for (const pr of imported) {
    const key = `${pr.name.toLowerCase()}|${pr.date}|${pr.result}`;
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);
    next.prs.push(pr);
    added += 1;
  }
  return { state: sanitize(next), summary: { added, duplicates, parsed: imported.length } };
}

export function mergeFoods(state, imported) {
  const next = structuredClone(state);
  let added = 0;
  let duplicates = 0;
  const days = new Set();
  for (const food of imported) {
    if (!next.days[food.date]) {
      next.days[food.date] = {
        type: "rest",
        typeLock: false,
        weight: null,
        weightSource: null,
        entries: [],
        health: { steps: null, water: null, sleep: null, restingHr: null, activeCals: null, manual: {} },
        workouts: [],
      };
    }
    const day = next.days[food.date];
    const entry = { id: uid(), name: food.name, meal: food.meal, p: food.p, c: food.c, f: food.f };
    const key = entryIdentity(entry);
    if (day.entries.some((item) => entryIdentity(item) === key)) {
      duplicates += 1;
      continue;
    }
    day.entries.push(entry);
    days.add(food.date);
    added += 1;
  }
  return { state: sanitize(next), summary: { added, duplicates, days: days.size, parsed: imported.length } };
}

export function mergeBackup(state, raw) {
  const incoming = sanitize(raw);
  if (!incoming) return null;
  const next = structuredClone(state);
  const names = new Set(next.settings.customFoods.map((food) => food.name.toLowerCase()));
  let customAdded = 0;
  for (const food of incoming.settings.customFoods) {
    if (names.has(food.name.toLowerCase())) continue;
    names.add(food.name.toLowerCase());
    next.settings.customFoods.push(food);
    customAdded += 1;
  }
  const foodMerge = mergeFoods(next, incomingDaysToFoods(incoming));
  const withFoods = foodMerge.state;
  const workoutMerge = copyNewWorkouts(withFoods, incoming);
  const prMerge = mergePrs(workoutMerge.state, incoming.prs || []);
  const merged = structuredClone(prMerge.state);
  for (const [iso, day] of Object.entries(incoming.days)) {
    const current = merged.days[iso];
    if (!current) continue;
    if (current.weight == null && day.weight != null) {
      current.weight = day.weight;
      current.weightSource = day.weightSource;
    }
  }
  return {
    state: sanitize(merged),
    summary: {
      foods: foodMerge.summary.added,
      foodDuplicates: foodMerge.summary.duplicates,
      workouts: workoutMerge.added,
      workoutDuplicates: workoutMerge.duplicates,
      prs: prMerge.summary.added,
      customFoods: customAdded,
    },
  };
}

function copyNewWorkouts(state, incoming) {
  const next = structuredClone(state);
  const seen = new Set();
  for (const [date, day] of Object.entries(next.days || {})) {
    for (const workout of day.workouts || []) workoutKeys(date, workout).forEach((key) => seen.add(key));
  }
  let added = 0;
  let duplicates = 0;
  for (const [date, day] of Object.entries(incoming.days || {})) {
    for (const workout of day.workouts || []) {
      const keys = workoutKeys(date, workout);
      if (keys.some((key) => seen.has(key))) {
        duplicates += 1;
        continue;
      }
      keys.forEach((key) => seen.add(key));
      if (!next.days[date]) {
        next.days[date] = {
          type: "training",
          typeLock: false,
          weight: null,
          weightSource: null,
          entries: [],
          health: { steps: null, water: null, sleep: null, restingHr: null, activeCals: null, manual: {} },
          workouts: [],
        };
      }
      next.days[date].workouts.push(workout);
      if (!next.days[date].typeLock) next.days[date].type = "training";
      added += 1;
    }
  }
  return { state: sanitize(next), added, duplicates };
}

function incomingDaysToFoods(state) {
  const foods = [];
  for (const [date, day] of Object.entries(state.days || {})) {
    for (const entry of day.entries || []) foods.push({ ...entry, date });
  }
  return foods;
}

