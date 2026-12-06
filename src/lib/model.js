import { PRESETS } from "../data/presets.js";
import { SOURCES, WORKOUT_TYPES } from "../data/sources.js";
import { APP_ID, APP_NAME, FRESH, STORAGE_KEY } from "./brand.js";
import { productDefaults } from "./product-defaults.js";
import { fromLb, weightSuffix } from "./units.js";
import { LIFT_FIELDS } from "./wod/lifts.js";
import { cloneGear } from "./wod/locations.js";

export { APP_NAME, FRESH, PRESETS, SOURCES, STORAGE_KEY, WORKOUT_TYPES };

export const MEALS = [
  { id: "breakfast", label: "Breakfast", color: "#ff7a1a" },
  { id: "lunch", label: "Lunch", color: "#22d3ee" },
  { id: "prewod", label: "Pre-WOD", color: "#c6f531" },
  { id: "snack", label: "Snack/Smoothie", color: "#f472b6" },
  { id: "dinner", label: "Dinner", color: "#ffd23f" },
];

export const PLAN_GROUPS = [
  { id: "breakfast", label: "Breakfast", color: "#ff7a1a" },
  { id: "lunch", label: "Lunch", color: "#22d3ee" },
  { id: "prewod", label: "Pre-WOD", color: "#c6f531" },
  { id: "cappuccino", label: "Cappuccino", color: "#a78bfa" },
  { id: "smoothie", label: "Smoothie", color: "#f472b6" },
  { id: "dinner", label: "Dinner", color: "#ffd23f" },
];

export const SCORE_TYPES = [
  { id: "time", label: "Time" },
  { id: "rounds", label: "Rounds + reps" },
  { id: "load", label: "Load" },
  { id: "reps", label: "Reps" },
  { id: "calories", label: "Calories" },
  { id: "other", label: "Other" },
];

const MEAL_IDS = new Set(MEALS.map((meal) => meal.id));
const SOURCE_IDS = new Set(SOURCES.map((source) => source.id));
const TYPE_IDS = new Set(WORKOUT_TYPES.map((type) => type.id));

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function kcal(p, c, f) {
  return Math.round((Number(p) || 0) * 4 + (Number(c) || 0) * 4 + (Number(f) || 0) * 9);
}

export function fmt(value, digits = 0) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return Number(value).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtFlex(value, digits = 1) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return Number(value).toLocaleString("en-US", { maximumFractionDigits: digits });
}

export function todayISO(now = new Date()) {
  return toISO(now);
}

export function toISO(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseISO(iso) {
  const [year, month, day] = String(iso).split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function addDays(iso, amount) {
  const date = parseISO(iso);
  date.setDate(date.getDate() + amount);
  return toISO(date);
}

export function lastNDates(endISO, count) {
  const dates = [];
  for (let i = count - 1; i >= 0; i -= 1) dates.push(addDays(endISO, -i));
  return dates;
}

export function formatPretty(iso) {
  return parseISO(iso)
    .toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
    .toUpperCase();
}

export function formatShort(iso) {
  return parseISO(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase();
}

export function formatMonth(iso) {
  return parseISO(iso).toLocaleDateString("en-US", { month: "long", year: "numeric" }).toUpperCase();
}

export function defaultDayType(iso, trainingDays) {
  const day = parseISO(iso).getDay();
  if (trainingDays == null || trainingDays === "") return day === 0 || day === 6 ? "rest" : "training";
  const count = Math.min(7, Math.max(0, Math.round(Number(trainingDays))));
  const order = [1, 2, 3, 4, 5, 6, 0];
  return order.indexOf(day) < count ? "training" : "rest";
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function cleanNumber(value, min, max, fallback = null) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return clamp(parsed, min, max);
}

export function defaultSettings() {
  return productDefaults();
}

export function emptyHealth() {
  return { steps: null, water: null, sleep: null, restingHr: null, activeCals: null, manual: {} };
}

export function emptyDay(iso, trainingDays) {
  return {
    type: defaultDayType(iso, trainingDays),
    typeLock: false,
    weight: null,
    weightSource: null,
    entries: [],
    health: emptyHealth(),
    workouts: [],
  };
}

export function defaultState() {
  return {
    app: APP_ID,
    version: 2,
    settings: defaultSettings(),
    days: {},
    foodMemory: [],
    prs: [],
    onboarded: false,
    sugarwodImported: false,
  };
}

function cleanMacros(source, fallback) {
  return {
    kcal: Math.round(cleanNumber(source?.kcal, 800, 8000, fallback.kcal)),
    p: Math.round(cleanNumber(source?.p, 0, 800, fallback.p)),
    c: Math.round(cleanNumber(source?.c, 0, 800, fallback.c)),
    f: Math.round(cleanNumber(source?.f, 0, 800, fallback.f)),
  };
}

function sanitizeSettings(input) {
  const base = defaultSettings();
  const settings = input && typeof input === "object" ? input : {};
  const next = {
    goalWeight: cleanNumber(settings.goalWeight, 50, 700, base.goalWeight),
    startWeight: cleanNumber(settings.startWeight, 50, 700, base.startWeight),
    maintenance: Math.round(cleanNumber(settings.maintenance, 800, 8000, base.maintenance)),
    training: cleanMacros(settings.training, base.training),
    rest: cleanMacros(settings.rest, base.rest),
    stepsLow: Math.round(cleanNumber(settings.stepsLow, 0, 100000, base.stepsLow)),
    stepsHigh: Math.round(cleanNumber(settings.stepsHigh, 1, 100000, base.stepsHigh)),
    waterLow: Math.round(cleanNumber(settings.waterLow, 0, 400, base.waterLow)),
    waterHigh: Math.round(cleanNumber(settings.waterHigh, 1, 400, base.waterHigh)),
    sleepGoal: cleanNumber(settings.sleepGoal, 4, 12, base.sleepGoal),
    usdaApiKey: String(settings.usdaApiKey || "").trim().slice(0, 80),
    customFoods: Array.isArray(settings.customFoods)
      ? settings.customFoods.slice(0, 80).map(sanitizeFood).filter(Boolean)
      : [],
    lifts: sanitizeLifts(settings.lifts),
    wodLocations: sanitizeLocations(settings.wodLocations),
    wodSex: settings.wodSex === "female" || settings.wodSex === "male"
      ? settings.wodSex
      : settings.profile?.sex === "female" ? "female" : "male",
    wodTier: ["beginner", "intermediate", "rx"].includes(settings.wodTier) ? settings.wodTier : "intermediate",
    timerPresets: sanitizeTimerPresets(settings.timerPresets),
    dailyLocation: String(settings.dailyLocation || "").slice(0, 40),
    dailyReminder: Boolean(settings.dailyReminder),
    dailyReminded: /^\d{4}-\d{2}-\d{2}$/.test(settings.dailyReminded || "") ? settings.dailyReminded : "",
    dailyRolls: sanitizeRolls(settings.dailyRolls),
    dailyCrews: sanitizeCrews(settings.dailyCrews),
    dailyFormats: sanitizeFormats(settings.dailyFormats),
    partners: sanitizePartners(settings.partners),
    partnerWeekends: settings.partnerWeekends !== false,
  };
  if (FRESH) next.profile = sanitizeProfile(settings.profile, base.profile);
  return next;
}

function sanitizeProfile(input, fallback) {
  const source = input && typeof input === "object" ? input : {};
  const base = fallback || {};
  const units = source.units === "metric" ? "metric" : "us";
  const goal = ["cut", "maintain", "gain"].includes(source.goal) ? source.goal : (base.goal || "cut");
  return {
    name: String(source.name || "").trim().slice(0, 40),
    sex: source.sex === "female" ? "female" : "male",
    age: Math.round(cleanNumber(source.age, 15, 90, base.age || 30)),
    units,
    heightCm: cleanNumber(source.heightCm, 120, 230, base.heightCm || 178),
    weightLb: cleanNumber(source.weightLb, 80, 500, base.weightLb || 170),
    activity: ["sedentary", "light", "moderate", "active", "extra"].includes(source.activity) ? source.activity : (base.activity || "moderate"),
    trainingDays: Math.round(cleanNumber(source.trainingDays, 0, 7, base.trainingDays ?? 4)),
    goal,
    goalWeightLb: cleanNumber(source.goalWeightLb, 80, 500, base.goalWeightLb || 160),
    rateLb: goal === "maintain" ? 0 : cleanNumber(source.rateLb, 0.1, 2, base.rateLb || 0.5),
  };
}

function sanitizePartners(input) {
  const source = Array.isArray(input) ? input : [];
  return source.slice(0, 8).map((partner) => {
    const name = String(partner?.name || "").trim().slice(0, 24);
    if (!name) return null;
    return {
      id: String(partner.id || uid()).slice(0, 40),
      name,
      tier: ["beginner", "intermediate", "rx"].includes(partner.tier) ? partner.tier : "intermediate",
      sex: partner.sex === "female" ? "female" : "male",
      lifts: sanitizeLifts(partner.lifts),
    };
  }).filter(Boolean);
}

function sanitizeCrews(input) {
  if (!input || typeof input !== "object") return {};
  const crews = {};
  for (const [date, value] of Object.entries(input)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const crew = Math.round(cleanNumber(value, 1, 4, 1));
    crews[date] = crew;
  }
  return crews;
}

function sanitizeFormats(input) {
  if (!input || typeof input !== "object") return {};
  const formats = {};
  const allowed = new Set(["auto", "ygig", "split", "synchro", "hold", "relay", "chipper", "doubles", "emom"]);
  for (const [date, value] of Object.entries(input)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !allowed.has(value)) continue;
    formats[date] = value;
  }
  return formats;
}

function sanitizeRolls(input) {
  if (!input || typeof input !== "object") return {};
  const rolls = {};
  for (const [date, value] of Object.entries(input)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    rolls[date] = Math.round(cleanNumber(value, 0, 30, 0));
  }
  return rolls;
}

function sanitizeTimerPresets(input) {
  if (!Array.isArray(input)) return [];
  const modes = new Set(["fortime", "amrap", "emom", "tabata", "intervals", "countdown", "stopwatch", "rest"]);
  return input.slice(0, 20).map((item) => {
    if (!item || !modes.has(item.mode)) return null;
    const name = String(item.name || "Timer").trim().slice(0, 40);
    if (!name) return null;
    return {
      id: String(item.id || uid()),
      name,
      mode: item.mode,
      leadIn: Math.round(cleanNumber(item.leadIn, 0, 60, 10)),
      voice: item.voice !== false,
      cap: Math.round(cleanNumber(item.cap, 0, 86400, 60)),
      every: Math.round(cleanNumber(item.every, 5, 1800, 60)),
      rounds: Math.round(cleanNumber(item.rounds, 1, 200, 8)),
      work: Math.round(cleanNumber(item.work, 1, 3600, 20)),
      rest: Math.round(cleanNumber(item.rest, 0, 3600, 10)),
      blocks: Array.isArray(item.blocks) ? item.blocks.slice(0, 8).map((block) => ({
        work: Math.round(cleanNumber(block?.work, 1, 3600, 60)),
        rest: Math.round(cleanNumber(block?.rest, 0, 3600, 0)),
        rounds: Math.round(cleanNumber(block?.rounds, 1, 100, 1)),
      })) : [],
    };
  }).filter(Boolean);
}

function sanitizeLifts(input) {
  const lifts = {};
  const ids = new Set(LIFT_FIELDS.map((field) => field.id));
  if (!input || typeof input !== "object") return lifts;
  for (const [id, value] of Object.entries(input)) {
    if (!ids.has(id)) continue;
    const number = cleanNumber(value, 45, 800, null);
    if (number) lifts[id] = Math.round(number);
  }
  return lifts;
}

function sanitizeLocations(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 12).map((place) => {
    const name = String(place?.name || "").trim();
    if (!name) return null;
    return { id: String(place.id || uid()), name: name.slice(0, 40), equipment: cloneGear(place.equipment) };
  }).filter(Boolean);
}

function sanitizeFood(food) {
  if (!food || typeof food !== "object") return null;
  const name = String(food.name || "").trim().slice(0, 80);
  if (!name) return null;
  return {
    id: String(food.id || uid()),
    name,
    detail: String(food.detail || "").slice(0, 160),
    p: cleanNumber(food.p, 0, 500, 0),
    c: cleanNumber(food.c, 0, 500, 0),
    f: cleanNumber(food.f, 0, 500, 0),
    meal: MEAL_IDS.has(food.meal) ? food.meal : "snack",
  };
}

function sanitizeEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const name = String(entry.name || "").trim().slice(0, 80);
  if (!name) return null;
  return {
    id: String(entry.id || uid()),
    name,
    meal: MEAL_IDS.has(entry.meal) ? entry.meal : "snack",
    p: cleanNumber(entry.p, 0, 500, 0),
    c: cleanNumber(entry.c, 0, 500, 0),
    f: cleanNumber(entry.f, 0, 500, 0),
  };
}

function sanitizeWorkout(workout) {
  if (!workout || typeof workout !== "object") return null;
  const title = String(workout.title || "").trim().slice(0, 140);
  const description = String(workout.description || "").slice(0, 8000);
  if (!title && !description) return null;
  const scaling = ["rx", "intermediate", "beginner", "scaled"].includes(workout.scaling) ? workout.scaling : null;
  const rpe = workout.rpe == null || workout.rpe === "" ? null : Math.round(cleanNumber(workout.rpe, 1, 10, 1));
  return {
    id: String(workout.id || uid()),
    externalId: workout.externalId ? String(workout.externalId) : null,
    origin: ["sugarwod", "manual", "apple-health"].includes(workout.origin) ? workout.origin : "manual",
    source: SOURCE_IDS.has(workout.source) ? workout.source : "other",
    type: TYPE_IDS.has(workout.type) ? workout.type : "other",
    title: title || "Workout",
    description,
    score: String(workout.score || "").trim().slice(0, 40),
    scoreType: SCORE_TYPES.some((item) => item.id === workout.scoreType) ||
      ["inches", "meters", "checkbox"].includes(workout.scoreType)
      ? workout.scoreType
      : "other",
    scaling,
    notes: String(workout.notes || "").slice(0, 2000),
    sets: Array.isArray(workout.sets) ? workout.sets.slice(0, 30).map((set) => String(set).slice(0, 40)) : [],
    durationMin: workout.durationMin == null || workout.durationMin === ""
      ? null
      : Math.round(cleanNumber(workout.durationMin, 1, 600, 1) * 10) / 10,
    activeKcal: workout.activeKcal == null || workout.activeKcal === ""
      ? null
      : Math.round(cleanNumber(workout.activeKcal, 0, 5000, 0)),
    avgHr: workout.avgHr == null || workout.avgHr === ""
      ? null
      : Math.round(cleanNumber(workout.avgHr, 30, 230, 60)),
    rpe,
  };
}

function sanitizeHealth(health) {
  const source = health && typeof health === "object" ? health : {};
  const manual = source.manual && typeof source.manual === "object" ? source.manual : {};
  const field = (key, min, max) => {
    if (source[key] == null || source[key] === "") return null;
    return cleanNumber(source[key], min, max, null);
  };
  return {
    steps: field("steps", 0, 150000) == null ? null : Math.round(field("steps", 0, 150000)),
    water: field("water", 0, 400),
    sleep: field("sleep", 0, 24),
    restingHr: field("restingHr", 25, 230) == null ? null : Math.round(field("restingHr", 25, 230)),
    activeCals: field("activeCals", 0, 8000) == null ? null : Math.round(field("activeCals", 0, 8000)),
    manual: {
      steps: Boolean(manual.steps),
      water: Boolean(manual.water),
      sleep: Boolean(manual.sleep),
      restingHr: Boolean(manual.restingHr),
      activeCals: Boolean(manual.activeCals),
    },
  };
}

function sanitizeDay(iso, day) {
  if (!day || typeof day !== "object") return null;
  const type = day.type === "rest" ? "rest" : day.type === "training" ? "training" : defaultDayType(iso);
  return {
    type,
    typeLock: Boolean(day.typeLock),
    weight: day.weight == null || day.weight === "" ? null : cleanNumber(day.weight, 50, 700, null),
    weightSource: day.weightSource === "manual" || day.weightSource === "apple-health" ? day.weightSource : null,
    entries: Array.isArray(day.entries) ? day.entries.map(sanitizeEntry).filter(Boolean).slice(0, 80) : [],
    health: sanitizeHealth(day.health),
    workouts: Array.isArray(day.workouts) ? day.workouts.map(sanitizeWorkout).filter(Boolean).slice(0, 12) : [],
  };
}

export function sanitize(input) {
  if (!input || typeof input !== "object" || input.app !== APP_ID) return null;
  const days = {};
  const sourceDays = input.days && typeof input.days === "object" ? input.days : {};
  for (const [iso, day] of Object.entries(sourceDays)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
    const clean = sanitizeDay(iso, day);
    if (clean) days[iso] = clean;
  }
  return {
    app: APP_ID,
    version: 2,
    settings: sanitizeSettings(input.settings),
    days,
    sugarwodImported: Boolean(input.sugarwodImported),
    onboarded: Boolean(input.onboarded),
    foodMemory: Array.isArray(input.foodMemory) ? input.foodMemory.slice(0, 60).map(sanitizeMemory).filter(Boolean) : [],
    prs: Array.isArray(input.prs) ? input.prs.slice(0, 500).map(sanitizePr).filter(Boolean) : [],
  };
}

function sanitizePr(pr) {
  if (!pr || typeof pr !== "object") return null;
  const name = String(pr.name || "").trim().slice(0, 140);
  const result = String(pr.result || "").trim().slice(0, 40);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(pr.date) ? pr.date : null;
  if (!name || !date || !result) return null;
  return { name, date, result, notes: String(pr.notes || "").slice(0, 400) };
}

function sanitizeMemory(item) {
  if (!item || typeof item !== "object") return null;
  const name = String(item.name || "").trim().slice(0, 120);
  if (!name || !item.per100) return null;
  return {
    key: String(item.key || name).slice(0, 80),
    name,
    source: ["local", "usda", "off"].includes(item.source) ? item.source : "local",
    per100: {
      p: cleanNumber(item.per100.p, 0, 100, 0),
      c: cleanNumber(item.per100.c, 0, 100, 0),
      f: cleanNumber(item.per100.f, 0, 100, 0),
      kcal: cleanNumber(item.per100.kcal, 0, 900, 0),
    },
    servings: Array.isArray(item.servings) ? item.servings.slice(0, 6).map((serving) => ({
      id: String(serving.id || serving.kind || "srv").slice(0, 40),
      label: String(serving.label || "").slice(0, 48),
      grams: cleanNumber(serving.grams, 0.1, 800, 100),
      kind: serving.kind ? String(serving.kind).slice(0, 16) : null,
    })) : [],
    note: String(item.note || "").slice(0, 80),
    count: Math.round(cleanNumber(item.count, 1, 9999, 1)),
    last: cleanNumber(item.last, 0, 9e15, 0),
  };
}

function rememberFood(state, memory) {
  if (!memory?.key) return state;
  const clean = sanitizeMemory({ ...memory, count: 1, last: Date.now() });
  if (!clean) return state;
  const list = [...(state.foodMemory || [])];
  const index = list.findIndex((item) => item.key === clean.key);
  if (index >= 0) {
    list[index] = { ...list[index], ...clean, count: list[index].count + 1, last: Date.now() };
  } else list.unshift(clean);
  list.sort((a, b) => b.last - a.last);
  return { ...state, foodMemory: list.slice(0, 60) };
}

export function loadInitial(seed) {
  try {
    if (typeof localStorage === "undefined") return defaultState();
    const raw = localStorage.getItem(STORAGE_KEY);
    const blank = () => (FRESH ? defaultState() : mergeSugarwod(defaultState(), seed).state);
    if (!raw) return blank();
    return sanitize(JSON.parse(raw)) || blank();
  } catch {
    return defaultState();
  }
}

export function getDay(state, iso) {
  return state.days[iso] || emptyDay(iso, state.settings?.profile?.trainingDays);
}

export function sumEntries(entries) {
  return (entries || []).reduce(
    (total, entry) => ({
      p: total.p + entry.p,
      c: total.c + entry.c,
      f: total.f + entry.f,
      kcal: total.kcal + kcal(entry.p, entry.c, entry.f),
    }),
    { p: 0, c: 0, f: 0, kcal: 0 },
  );
}

export function macroPercents(p, c, f) {
  const parts = [p * 4, c * 4, f * 9];
  const total = parts.reduce((sum, part) => sum + part, 0);
  if (total <= 0) return [0, 0, 0];
  const raw = parts.map((part) => (part / total) * 100);
  const floors = raw.map((part) => Math.floor(part));
  let left = 100 - floors.reduce((sum, part) => sum + part, 0);
  const order = raw
    .map((part, index) => ({ index, rest: part - floors[index] }))
    .sort((a, b) => b.rest - a.rest);
  for (let i = 0; i < left; i += 1) floors[order[i].index] += 1;
  return floors;
}

export function targetsFor(type, settings) {
  return type === "rest" ? settings.rest : settings.training;
}

export function presetsFor(dayType, customFoods, mode = "day") {
  const base = PRESETS.filter((preset) => mode === "all" || preset.days === "both" || preset.days === dayType);
  const custom = (customFoods || []).map((food) => ({ ...food, detail: food.detail || "Custom", days: "both" }));
  return [...base, ...custom];
}

export function planDay(kind) {
  return PLAN_GROUPS.map((group) => {
    const preset = PRESETS.find(
      (item) => item.planGroup === group.id && (item.days === kind || item.days === "both"),
    );
    return preset ? { ...preset, color: group.color, group: group.label } : null;
  }).filter(Boolean);
}

export function rollingAverage(days, endISO, window = 7) {
  const weights = [];
  for (let i = 0; i < window; i += 1) {
    const weight = days[addDays(endISO, -i)]?.weight;
    if (typeof weight === "number" && Number.isFinite(weight)) weights.push(weight);
  }
  if (!weights.length) return { avg: null, count: 0 };
  return { avg: weights.reduce((sum, weight) => sum + weight, 0) / weights.length, count: weights.length };
}

export function metricAverage(days, endISO, field, window = 7) {
  const values = [];
  for (let i = 0; i < window; i += 1) {
    const value = days[addDays(endISO, -i)]?.health?.[field];
    if (typeof value === "number" && Number.isFinite(value)) values.push(value);
  }
  if (!values.length) return { avg: null, count: 0 };
  return { avg: values.reduce((sum, value) => sum + value, 0) / values.length, count: values.length };
}

export function weeklyLossLbs(settings) {
  const trainDays = settings.profile?.trainingDays ?? 5;
  const restDays = 7 - trainDays;
  const deficit =
    trainDays * (settings.maintenance - settings.training.kcal) + restDays * (settings.maintenance - settings.rest.kcal);
  return deficit / 3500;
}

export function weeksToGoal(weight, goal, lossPerWeek) {
  if (weight == null) return null;
  const delta = weight - goal;
  if (lossPerWeek > 0.05) {
    if (delta <= 0) return 0;
    return delta / lossPerWeek;
  }
  if (lossPerWeek < -0.05) {
    if (delta >= 0) return 0;
    return (goal - weight) / Math.abs(lossPerWeek);
  }
  return null;
}

export function formatRate(lossPerWeek) {
  const abs = Math.abs(lossPerWeek);
  const text = abs.toFixed(abs >= 10 ? 1 : 2);
  if (lossPerWeek > 0.005) return `−${text}`;
  if (lossPerWeek < -0.005) return `+${text}`;
  return "0.00";
}

export function calorieMatch(eaten, target) {
  if (!target) return 0;
  return Math.max(0, 1 - Math.abs(eaten - target) / target);
}

export function rangeStatus(value, low, high) {
  if (value == null) return { pct: 0, met: false, state: "empty" };
  const pct = Math.max(0, Math.min(100, (value / high) * 100));
  if (value < low) return { pct, met: false, state: "under" };
  if (value > high) return { pct: 100, met: true, state: "over" };
  return { pct, met: true, state: "met" };
}

function updateDay(state, iso, fn) {
  const current = state.days[iso]
    ? {
        ...state.days[iso],
        entries: [...state.days[iso].entries],
        workouts: [...state.days[iso].workouts],
        health: { ...state.days[iso].health, manual: { ...state.days[iso].health.manual } },
      }
    : emptyDay(iso, state.settings?.profile?.trainingDays);
  return { ...state, days: { ...state.days, [iso]: fn(current) } };
}

function sugarWorkout(raw) {
  return sanitizeWorkout({
    id: `sw-${raw.externalId}`,
    externalId: raw.externalId,
    origin: "sugarwod",
    source: "sugarwod",
    type: "crossfit",
    title: raw.title,
    description: raw.description,
    score: raw.score,
    scoreType: raw.scoreType,
    scaling: raw.scaling,
    notes: raw.notes,
    sets: raw.sets,
    durationMin: null,
    activeKcal: null,
    avgHr: null,
    rpe: null,
  });
}

export function mergeSugarwod(state, seed) {
  const days = { ...state.days };
  const seen = new Set();
  for (const day of Object.values(days)) {
    for (const workout of day.workouts || []) {
      if (workout.externalId) seen.add(String(workout.externalId));
    }
  }
  let added = 0;
  for (const raw of seed?.workouts || []) {
    const key = String(raw.externalId || "");
    if (!key || seen.has(key)) continue;
    const workout = sugarWorkout(raw);
    if (!workout) continue;
    seen.add(key);
    const existing = days[raw.date];
    const day = existing
      ? {
          ...existing,
          entries: existing.entries || [],
          workouts: [...(existing.workouts || [])],
          health: existing.health || emptyHealth(),
        }
      : emptyDay(raw.date, state.settings?.profile?.trainingDays);
    day.workouts.push(workout);
    if (!day.typeLock) day.type = "training";
    days[raw.date] = day;
    added += 1;
  }
  return { state: { ...state, days, sugarwodImported: true }, added };
}

function healthWorkout(raw) {
  return sanitizeWorkout({
    id: `health-${raw.externalId}`,
    externalId: raw.externalId,
    origin: "apple-health",
    source: "apple",
    type: raw.type,
    title: raw.title,
    description: raw.sourceName ? `Imported from Apple Health · ${raw.sourceName}` : "Imported from Apple Health",
    score: "",
    scoreType: "other",
    scaling: null,
    notes: "",
    sets: [],
    durationMin: raw.durationMin,
    activeKcal: raw.activeKcal,
    avgHr: null,
    rpe: null,
  });
}

export function mergeHealth(state, payload) {
  const days = { ...state.days };
  const summary = {
    days: 0,
    steps: 0,
    water: 0,
    sleep: 0,
    restingHr: 0,
    activeCals: 0,
    weights: 0,
    weightsSkipped: 0,
    fieldsSkipped: 0,
    workoutsAdded: 0,
    workoutsDuplicate: 0,
    from: payload?.stats?.from || null,
    to: payload?.stats?.to || null,
  };
  const seen = new Set();
  for (const day of Object.values(days)) {
    for (const workout of day.workouts || []) {
      if (workout.externalId) seen.add(String(workout.externalId));
    }
  }

  const ensure = (iso) => {
    if (!days[iso]) days[iso] = emptyDay(iso, state.settings?.profile?.trainingDays);
    else {
      days[iso] = {
        ...days[iso],
        entries: days[iso].entries || [],
        workouts: [...(days[iso].workouts || [])],
        health: {
          ...(days[iso].health || emptyHealth()),
          manual: { ...(days[iso].health?.manual || {}) },
        },
      };
    }
    return days[iso];
  };

  for (const [iso, record] of Object.entries(payload?.days || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
    const day = ensure(iso);
    let used = false;
    for (const field of ["steps", "water", "sleep", "restingHr", "activeCals"]) {
      if (record[field] == null) continue;
      if (day.health.manual?.[field]) {
        summary.fieldsSkipped += 1;
        continue;
      }
      day.health[field] = record[field];
      summary[field] += 1;
      used = true;
    }
    if (record.weight != null) {
      if (day.weightSource === "manual" && day.weight != null) summary.weightsSkipped += 1;
      else {
        day.weight = record.weight;
        day.weightSource = "apple-health";
        summary.weights += 1;
        used = true;
      }
    }
    if (used) summary.days += 1;
  }

  for (const raw of payload?.workouts || []) {
    const key = String(raw.externalId || "");
    if (!key || !raw.date) continue;
    if (seen.has(key)) {
      summary.workoutsDuplicate += 1;
      continue;
    }
    const workout = healthWorkout(raw);
    if (!workout) continue;
    seen.add(key);
    const day = ensure(raw.date);
    day.workouts.push(workout);
    if (!day.typeLock) day.type = "training";
    summary.workoutsAdded += 1;
  }

  return { state: { ...state, days }, summary };
}

export function knownExternalIds(state) {
  const ids = new Set();
  for (const day of Object.values(state.days)) {
    for (const workout of day.workouts || []) {
      if (workout.externalId) ids.add(String(workout.externalId));
    }
  }
  return ids;
}

function applyHealthValue(health, field, value, manual) {
  const next = { ...health, manual: { ...health.manual } };
  next[field] = value;
  next.manual[field] = manual;
  return next;
}

export function reducer(state, action) {
  switch (action.type) {
    case "set-type":
      return updateDay(state, action.date, (day) => ({ ...day, type: action.dayType === "rest" ? "rest" : "training", typeLock: true }));
    case "suggest-type":
      return updateDay(state, action.date, (day) => (
        day.typeLock || day.type === (action.dayType === "rest" ? "rest" : "training")
          ? day
          : { ...day, type: action.dayType === "rest" ? "rest" : "training", typeLock: false }
      ));
    case "set-weight": {
      const weight = action.weight == null ? null : cleanNumber(action.weight, 50, 700, null);
      return updateDay(state, action.date, (day) => ({
        ...day,
        weight,
        weightSource: weight == null ? null : "manual",
      }));
    }
    case "step-health": {
      const limits = {
        steps: [0, 150000],
        water: [0, 400],
        sleep: [0, 24],
        restingHr: [25, 230],
        activeCals: [0, 8000],
      }[action.field];
      if (!limits) return state;
      return updateDay(state, action.date, (day) => {
        const current = day.health[action.field];
        if (current == null && action.delta <= 0) return day;
        const raw = current == null ? (action.fromNull ?? action.delta) : current + action.delta;
        const clamped = cleanNumber(raw, limits[0], limits[1], current);
        if (clamped == null) return day;
        const value = action.field === "sleep" || action.field === "water"
          ? Math.round(clamped * 10) / 10
          : Math.round(clamped);
        return { ...day, health: applyHealthValue(day.health, action.field, value, true) };
      });
    }
    case "set-health": {
      const blank = action.value == null || action.value === "";
      const limits = {
        steps: [0, 150000],
        water: [0, 400],
        sleep: [0, 24],
        restingHr: [25, 230],
        activeCals: [0, 8000],
      }[action.field];
      if (!limits) return state;
      const value = blank ? null : cleanNumber(action.value, limits[0], limits[1], null);
      if (!blank && value == null) return state;
      return updateDay(state, action.date, (day) => ({
        ...day,
        health: applyHealthValue(day.health, action.field, value, !blank),
      }));
    }
    case "add-entry":
      return updateDay(state, action.date, (day) => ({ ...day, entries: [...day.entries, action.entry] }));
    case "log-food": {
      let next = updateDay(state, action.date, (day) => ({ ...day, entries: [...day.entries, action.entry] }));
      if (action.quick) {
        next = {
          ...next,
          settings: { ...next.settings, customFoods: [...next.settings.customFoods, action.quick] },
        };
      }
      return rememberFood(next, action.memory);
    }
    case "update-entry":
      return updateDay(state, action.date, (day) => ({
        ...day,
        entries: day.entries.map((entry) => (entry.id === action.entry.id ? action.entry : entry)),
      }));
    case "delete-entry":
      return updateDay(state, action.date, (day) => ({
        ...day,
        entries: day.entries.filter((entry) => entry.id !== action.id),
      }));
    case "add-workout":
      return updateDay(state, action.date, (day) => ({
        ...day,
        type: "training",
        typeLock: false,
        workouts: [...day.workouts, action.workout],
      }));
    case "save-workout": {
      let next = state;
      if (action.previousDate && action.previousDate !== action.date) {
        next = updateDay(next, action.previousDate, (day) => ({
          ...day,
          workouts: day.workouts.filter((workout) => workout.id !== action.workout.id),
        }));
      }
      const exists = (next.days[action.date]?.workouts || []).some((workout) => workout.id === action.workout.id);
      if (exists) {
        return updateDay(next, action.date, (day) => ({
          ...day,
          workouts: day.workouts.map((workout) => (workout.id === action.workout.id ? action.workout : workout)),
        }));
      }
      return updateDay(next, action.date, (day) => ({
        ...day,
        type: "training",
        typeLock: false,
        workouts: [...day.workouts, action.workout],
      }));
    }
    case "update-workout":
      return updateDay(state, action.date, (day) => ({
        ...day,
        workouts: day.workouts.map((workout) => (workout.id === action.workout.id ? action.workout : workout)),
      }));
    case "delete-workout":
      return updateDay(state, action.date, (day) => ({
        ...day,
        workouts: day.workouts.filter((workout) => workout.id !== action.id),
      }));
    case "add-custom-food":
      return {
        ...state,
        settings: { ...state.settings, customFoods: [...state.settings.customFoods, action.food] },
      };
    case "delete-custom-food":
      return {
        ...state,
        settings: {
          ...state.settings,
          customFoods: state.settings.customFoods.filter((food) => food.id !== action.id),
        },
      };
    case "add-pr": {
      const pr = action.pr;
      if (!pr?.name || !pr?.result || !/^\d{4}-\d{2}-\d{2}$/.test(pr.date || "")) return state;
      return {
        ...state,
        prs: [...(state.prs || []), {
          name: String(pr.name).trim().slice(0, 140),
          date: pr.date,
          result: String(pr.result).trim().slice(0, 40),
          notes: String(pr.notes || "").slice(0, 400),
        }].slice(-500),
      };
    }
    case "patch-settings":
      return { ...state, settings: sanitizeSettings({ ...state.settings, ...action.patch }) };
    case "merge-health":
      return mergeHealth(state, action.payload).state;
    case "merge-sugarwod":
      return mergeSugarwod(state, action.seed).state;
    case "replace":
      return sanitize(action.state) || state;
    case "set-onboarded":
      return { ...state, onboarded: true };
    case "finish-onboarding": {
      const settings = sanitizeSettings({ ...state.settings, ...action.settings });
      const days = { ...state.days };
      if (action.weighIn?.date && action.weighIn.weight != null) {
        const iso = action.weighIn.date;
        const day = days[iso]
          ? { ...days[iso], health: days[iso].health, entries: days[iso].entries, workouts: days[iso].workouts }
          : emptyDay(iso, settings.profile?.trainingDays);
        day.weight = cleanNumber(action.weighIn.weight, 50, 700, null);
        day.weightSource = "manual";
        if (day.weight != null) days[iso] = day;
      }
      return { ...state, onboarded: true, settings, days };
    }
    case "reset":
      return defaultState();
    default:
      return state;
  }
}

export function windowRows(state, endISO, count) {
  return lastNDates(endISO, count).map((iso) => {
    const day = getDay(state, iso);
    const targets = targetsFor(day.type, state.settings);
    const totals = sumEntries(day.entries);
    const logged = day.entries.length > 0;
    return {
      iso,
      type: day.type,
      weight: day.weight,
      eaten: logged ? totals.kcal : null,
      target: targets.kcal,
      protein: logged ? totals.p : null,
      proteinTarget: targets.p,
      steps: day.health?.steps ?? null,
      sleep: day.health?.sleep ?? null,
      restingHr: day.health?.restingHr ?? null,
      water: day.health?.water ?? null,
      activeCals: day.health?.activeCals ?? null,
      workouts: day.workouts || [],
      logged,
    };
  });
}

export function adherence(rows) {
  const logged = rows.filter((row) => row.logged);
  if (!logged.length) return { pct: null, days: 0, onTarget: 0, proteinHit: 0 };
  const match = logged.reduce((sum, row) => sum + calorieMatch(row.eaten, row.target), 0) / logged.length;
  return {
    pct: Math.round(match * 100),
    days: logged.length,
    onTarget: logged.filter((row) => Math.abs(row.eaten - row.target) <= 100).length,
    proteinHit: logged.filter((row) => row.protein >= row.proteinTarget * 0.9).length,
  };
}

function summaryWeight(lb, settings) {
  if (lb == null) return null;
  return fromLb(lb, settings);
}

export function weeklySummary(state, endISO) {
  const dates = lastNDates(endISO, 7);
  const rows = windowRows(state, endISO, 7);
  const weight = rollingAverage(state.days, endISO, 7);
  const logged = rows.filter((row) => row.logged);
  const avgCalories = logged.length
    ? logged.reduce((sum, row) => sum + row.eaten, 0) / logged.length
    : null;
  const avgTarget = logged.length
    ? logged.reduce((sum, row) => sum + row.target, 0) / logged.length
    : null;
  const steps = rows.map((row) => row.steps).filter((value) => value != null);
  const sleep = rows.map((row) => row.sleep).filter((value) => value != null);
  const workouts = rows.reduce((sum, row) => sum + row.workouts.length, 0);
  const summary = {
    start: dates[0],
    end: dates[dates.length - 1],
    goal: state.settings.goalWeight,
    avgWeight: weight.avg,
    weightCount: weight.count,
    avgCalories,
    avgTarget,
    calorieDays: logged.length,
    workouts,
    avgSteps: steps.length ? steps.reduce((sum, value) => sum + value, 0) / steps.length : null,
    stepsDays: steps.length,
    avgSleep: sleep.length ? sleep.reduce((sum, value) => sum + value, 0) / sleep.length : null,
    sleepDays: sleep.length,
    unit: weightSuffix(state.settings),
    displayWeight: summaryWeight(weight.avg, state.settings),
    displayGoal: summaryWeight(state.settings.goalWeight, state.settings),
    displayGap: summaryWeight(weight.avg == null ? null : Math.abs(weight.avg - state.settings.goalWeight), state.settings),
  };
  summary.text = summaryText(summary);
  return summary;
}

function summaryText(summary) {
  const unit = summary.unit || "lb";
  const lines = [
    `${APP_NAME} check-in · ${formatPretty(summary.start)} – ${formatPretty(summary.end)}`,
  ];
  if (summary.avgWeight == null) lines.push("Weight avg: no weigh-ins");
  else if (!FRESH) {
    const toGo = Math.max(0, summary.avgWeight - summary.goal);
    lines.push(
      `Weight avg: ${fmt(summary.avgWeight, 1)} lb (goal ${fmt(summary.goal, summary.goal % 1 ? 1 : 0)}, ${fmt(toGo, 1)} lb to go)`,
    );
  } else {
    const goal = summary.displayGoal;
    const direction = summary.avgWeight - summary.goal < 0 ? "to gain" : "to go";
    lines.push(
      `Weight avg: ${fmt(summary.displayWeight, 1)} ${unit} (goal ${fmt(goal, goal % 1 ? 1 : 0)}, ${fmt(summary.displayGap, 1)} ${unit} ${direction})`,
    );
  }
  if (!summary.calorieDays) lines.push("Calories: no days logged");
  else {
    lines.push(
      `Calories: avg ${fmt(summary.avgCalories, 0)} vs target ${fmt(summary.avgTarget, 0)} (${summary.calorieDays} days logged)`,
    );
  }
  lines.push(`Workouts: ${summary.workouts}`);
  lines.push(summary.stepsDays ? `Steps avg: ${fmt(summary.avgSteps, 0)} (${summary.stepsDays} days)` : "Steps avg: —");
  lines.push(summary.sleepDays ? `Sleep avg: ${fmt(summary.avgSleep, 1)} h (${summary.sleepDays} days)` : "Sleep avg: —");
  return lines.join("\n");
}

export function allWorkouts(state) {
  const list = [];
  for (const [date, day] of Object.entries(state.days)) {
    for (const workout of day.workouts || []) list.push({ ...workout, date });
  }
  list.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  return list;
}

export function formatScore(workout) {
  const score = String(workout.score || "").trim();
  if (!score && workout.scoreType === "checkbox") return "Done";
  if (!score) return "";
  if (workout.scoreType === "load" && /^\d+(\.\d+)?$/.test(score)) return `${score} lb`;
  if (workout.scoreType === "inches" && /^\d+(\.\d+)?$/.test(score)) return `${score} in`;
  if (workout.scoreType === "meters" && /^\d+(\.\d+)?$/.test(score)) return `${score} m`;
  if (workout.scoreType === "calories" && /^\d+(\.\d+)?$/.test(score)) return `${score} cal`;
  return score;
}

export function parseClock(value) {
  const match = String(value || "").trim().match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  if (match[3] != null) return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatDeltaClock(seconds) {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function comparePair(current, older) {
  if (current.scoreType === "time" && older.scoreType === "time") {
    const a = parseClock(current.score);
    const b = parseClock(older.score);
    if (a == null || b == null) return null;
    const delta = a - b;
    if (delta === 0) return { text: `Same as ${formatShort(older.date)}`, tone: "flat" };
    const faster = delta < 0;
    return {
      text: `${formatDeltaClock(Math.abs(delta))} ${faster ? "faster" : "slower"} than ${formatShort(older.date)}`,
      tone: faster ? "good" : "bad",
    };
  }
  const numeric = new Set(["load", "reps", "calories", "inches", "meters"]);
  if (numeric.has(current.scoreType) && current.scoreType === older.scoreType) {
    const a = Number(current.score);
    const b = Number(older.score);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    const delta = a - b;
    if (Math.abs(delta) < 0.05) return { text: `Same as ${formatShort(older.date)}`, tone: "flat" };
    const better = delta > 0;
    const unit = { load: "lb", calories: "cal", inches: "in", meters: "m", reps: "" }[current.scoreType];
    const amount = Number.isInteger(delta) ? Math.abs(delta) : Math.abs(delta).toFixed(1);
    return {
      text: `${better ? "+" : "−"}${amount}${unit ? ` ${unit}` : ""} vs ${formatShort(older.date)}`,
      tone: better ? "good" : "bad",
    };
  }
  return null;
}

export function annotateRepeats(list) {
  return list.map((workout, index) => {
    const key = workout.title.trim().toLowerCase();
    const previous = list.slice(index + 1).find((item) => item.title.trim().toLowerCase() === key);
    return { ...workout, versus: previous ? comparePair(workout, previous) : null };
  });
}

export function sourceMeta(id) {
  return SOURCES.find((source) => source.id === id) || SOURCES[SOURCES.length - 1];
}

export function mealMeta(id) {
  return MEALS.find((meal) => meal.id === id) || MEALS[0];
}
