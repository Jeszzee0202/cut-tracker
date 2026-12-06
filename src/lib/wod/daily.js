import { addDays, parseISO } from "../model.js";

const WEEK = {
  1: { type: "strength", focus: "full", minutes: 40, partner: false, label: "Strength and a metcon" },
  2: { type: "amrap", focus: "engine", minutes: 20, partner: false, label: "Engine" },
  3: { type: "emom", focus: "gymnastics", minutes: 20, partner: false, label: "Gymnastics" },
  4: { type: "hyrox", focus: "hyrox", minutes: 30, partner: false, label: "HYROX-style" },
  5: { type: "strength", focus: "upper", minutes: 35, partner: false, label: "Upper body" },
  6: { type: "chipper", focus: "full", minutes: 40, partner: true, label: "Long weekend chipper" },
  0: { type: "chipper", focus: "engine", minutes: 35, partner: true, label: "Weekend partner chipper" },
};

const FALLBACK = ["upper", "gymnastics", "engine", "hyrox", "full"];

export function hashSeed(text) {
  let hash = 2166136261;
  const value = String(text);
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function dailySeed(date, locationId, roll = 0) {
  return hashSeed(`${date}|${locationId}|${roll}`);
}

const CLASS_SOURCES = new Set(["sugarwod", "sugarwod-csv", "crossfit.com"]);

export function loggedClass(day) {
  return (day?.workouts || []).some((workout) => {
    if (["daily", "built", "apple", "home"].includes(workout.source)) return false;
    return CLASS_SOURCES.has(workout.source) || workout.type === "crossfit" || workout.type === "class";
  });
}

export function chooseDailyLocation({ fresh, logged, chosen, ids }) {
  if (chosen && ids.includes(chosen)) return chosen;
  if (!fresh && !logged && ids.includes("garage")) return "garage";
  if (!fresh && logged && ids.includes("crossfit")) return "crossfit";
  return ids.includes("home") ? "home" : ids[0];
}

export function planDaily(state, date, options = {}) {
  const weekday = parseISO(date).getDay();
  const base = { ...WEEK[weekday] };
  if (options.partnerWeekends === false) base.partner = false;
  const recent = recentDays(state, date);
  const avoid = new Set(recent.slice(0, 2).flatMap((day) => day.patterns));
  let focus = base.focus;
  if (focus === "full" && avoid.has("lower")) focus = "upper";
  if (avoid.has(focus)) focus = FALLBACK.find((item) => !avoid.has(item)) || "engine";
  const hardStreak = consecutiveHard(state, date);
  const sleep = sleepHours(state, date);
  const highRpe = (recent[0]?.maxRpe || 0) >= 8;
  const lowSleep = sleep != null && sleep < 6;
  const recovery = hardStreak >= 3 || highRpe || lowSleep;
  if (recovery) {
    return {
      type: "emom",
      focus: avoid.has("gymnastics") ? "engine" : "gymnastics",
      minutes: 16,
      intensity: "easy",
      partner: false,
      recovery: true,
      reason: recoveryReason(hardStreak, highRpe, lowSleep),
    };
  }
  const shifted = focus !== base.focus;
  return {
    ...base,
    focus,
    intensity: "moderate",
    recovery: false,
    reason: shifted
      ? `The last session leaned ${[...avoid][0] || "the same way"}, so today moves to ${focusLabel(focus)}.`
      : base.label,
  };
}

function recoveryReason(streak, highRpe, lowSleep) {
  if (streak >= 3) return "Three hard days in a row. This one stays easy.";
  if (lowSleep) return "Sleep was short, so this is an easy session and a rest-day target.";
  if (highRpe) return "Yesterday's effort was high, so today is easy.";
  return "Easy day.";
}

function focusLabel(focus) {
  return { upper: "upper body", gymnastics: "gymnastics", engine: "engine", hyrox: "a HYROX-style piece", full: "a mixed piece", lower: "legs" }[focus] || focus;
}

function recentDays(state, date) {
  const days = [];
  for (let i = 1; i <= 7; i += 1) {
    const iso = addDays(date, -i);
    const day = state?.days?.[iso];
    const workouts = day?.workouts || [];
    if (!workouts.length) continue;
    const text = workouts.map((workout) => `${workout.title || ""} ${workout.description || ""} ${workout.notes || ""}`).join(" ").toLowerCase();
    days.push({
      iso,
      text,
      patterns: patternsIn(text),
      hard: isHard(workouts, text),
      maxRpe: workouts.reduce((max, workout) => Math.max(max, workout.rpe || 0), 0),
    });
  }
  return days;
}

function consecutiveHard(state, date) {
  let streak = 0;
  for (let i = 1; i <= 3; i += 1) {
    const day = state?.days?.[addDays(date, -i)];
    const workouts = day?.workouts || [];
    const text = workouts.map((workout) => `${workout.title || ""} ${workout.description || ""}`).join(" ").toLowerCase();
    if (!isHard(workouts, text)) break;
    streak += 1;
  }
  return streak;
}

function isHard(workouts, text) {
  if (!workouts.length) return false;
  return workouts.some((workout) => (workout.rpe || 0) >= 8 || (workout.durationMin || 0) >= 70 || /murph|chipper|hero/.test(`${workout.title || ""} ${text}`));
}

function patternsIn(text) {
  const found = [];
  if (/squat|lunge|deadlift|thruster|wall ball|kettlebell swing/.test(text)) found.push("lower");
  if (/bench|press|snatch|clean|push-up|handstand/.test(text)) found.push("upper");
  if (/pull-up|toes-to-bar|toes to bar|muscle-up|ring |double-under|wall walk/.test(text)) found.push("gymnastics");
  if (/hyrox|sled|farmer|sandbag/.test(text)) found.push("hyrox");
  if (/\brun\b|row|bike|ski|burpee/.test(text)) found.push("engine");
  return found;
}

function sleepHours(state, date) {
  const today = state?.days?.[date]?.health?.sleep;
  if (typeof today === "number") return today;
  const prior = state?.days?.[addDays(date, -1)]?.health?.sleep;
  return typeof prior === "number" ? prior : null;
}
