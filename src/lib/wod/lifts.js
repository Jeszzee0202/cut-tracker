export const LIFT_FIELDS = [
  { id: "backSquat", label: "Back squat", aliases: ["back squat"] },
  { id: "frontSquat", label: "Front squat", aliases: ["front squat"] },
  { id: "deadlift", label: "Deadlift", aliases: ["deadlift", "conventional deadlift"] },
  { id: "sumoDeadlift", label: "Sumo deadlift", aliases: ["sumo deadlift"] },
  { id: "bench", label: "Bench press", aliases: ["bench press", "bench"] },
  { id: "strictPress", label: "Strict press", aliases: ["strict press", "shoulder press", "press"] },
  { id: "powerClean", label: "Power clean", aliases: ["power clean"] },
  { id: "hangPowerClean", label: "Hang power clean", aliases: ["hang power clean"] },
  { id: "snatch", label: "Snatch", aliases: ["snatch", "squat snatch"] },
  { id: "thruster", label: "Thruster", aliases: ["thruster"] },
  { id: "cleanAndJerk", label: "Clean and jerk", aliases: ["clean and jerk", "clean & jerk", "clean and jerk"] },
  { id: "overheadSquat", label: "Overhead squat", aliases: ["overhead squat"] },
  { id: "squatClean", label: "Squat clean", aliases: ["squat clean"] },
  { id: "pushJerk", label: "Push jerk", aliases: ["push jerk"] },
];

export function liftIdFromName(name) {
  const raw = String(name || "").toLowerCase();
  if (/\d+\s*x\s*\d+/.test(raw)) return null;
  const text = raw.replace(/\b1\s*rm\b/g, "").replace(/[^a-z& ]/g, " ").replace(/\s+/g, " ").trim();
  const found = LIFT_FIELDS.find((field) => field.aliases.includes(text) || field.label.toLowerCase() === text);
  return found?.id || null;
}

export function round5(value) {
  return Math.round(Number(value) / 5) * 5;
}

export function resolveLifts(settings, athlete, seed) {
  const lifts = {};
  for (const row of seed?.barbellMaxes || []) {
    const id = liftIdFromName(row.lift);
    if (id && Number(row.rm1) > 0) lifts[id] = Number(row.rm1);
  }
  Object.assign(lifts, athlete?.lifts || {});
  for (const [id, value] of Object.entries(settings?.lifts || {})) {
    if (Number(value) > 0) lifts[id] = Number(value);
  }
  for (const pr of settings?.parsedPrs || []) {
    if (pr.id && Number(pr.value) > (lifts[pr.id] || 0)) lifts[pr.id] = Number(pr.value);
  }
  return lifts;
}

const STRENGTH = {
  easy: { sets: 5, reps: 5, pct: 0.7 },
  moderate: { sets: 5, reps: 3, pct: 0.8 },
  hard: { sets: 5, reps: 2, pct: 0.85 },
};

export function buildStrength(lift, intensity, oneRm) {
  const scheme = STRENGTH[intensity] || STRENGTH.moderate;
  if (!oneRm) {
    return {
      name: lift.name,
      line: `${lift.name} — ${scheme.sets} x ${scheme.reps}, leave 2 reps in reserve`,
      build: "",
      load: null,
      percent: null,
    };
  }
  const load = round5(oneRm * scheme.pct);
  const warmup = [0.5, 0.65, 0.75].map((pct) => `${round5(oneRm * pct)} x ${pct < 0.6 ? 5 : 3}`);
  return {
    name: lift.name,
    line: `${lift.name} — ${scheme.sets} x ${scheme.reps} @ ${load} lb (${Math.round(scheme.pct * 100)}% of ${oneRm})`,
    build: `Build up: ${warmup.join(", ")}`,
    load,
    percent: Math.round(scheme.pct * 100),
  };
}
