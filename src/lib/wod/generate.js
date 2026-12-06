import { addDays } from "../model.js";
import { buildStrength, round5 } from "./lifts.js";
import { MOVEMENTS, gearAllows, movementById } from "./movements.js";

const STRENGTH_LIFTS = [
  { id: "backSquat", name: "Back squat", needs: ["barbell"], focus: ["full", "lower"] },
  { id: "deadlift", name: "Deadlift", needs: ["barbell"], focus: ["full", "lower", "engine"] },
  { id: "sumoDeadlift", name: "Sumo deadlift", needs: ["barbell"], focus: ["lower"] },
  { id: "frontSquat", name: "Front squat", needs: ["barbell"], focus: ["lower", "full"] },
  { id: "bench", name: "Bench press", needs: ["barbell", "bench"], focus: ["upper"] },
  { id: "strictPress", name: "Strict press", needs: ["barbell"], focus: ["upper", "full"] },
  { id: "powerClean", name: "Power clean", needs: ["barbell"], focus: ["full", "engine"] },
  { id: "snatch", name: "Snatch", needs: ["barbell"], focus: ["full"] },
];

const HYROX_STATIONS = [
  { id: "ski", subs: ["row", "burpee"] },
  { id: "sled-push", subs: ["farmer", "lunge"] },
  { id: "burpee", subs: ["mountain-climber"] },
  { id: "row", subs: ["bike", "run"] },
  { id: "farmer", subs: ["lunge", "air-squat"] },
  { id: "sandbag", subs: ["db-lunge", "lunge"] },
  { id: "wall-ball", subs: ["db-thruster", "air-squat"] },
  { id: "lunge", subs: ["air-squat"] },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function recentTextFromState(state, today, days = 21) {
  const chunks = [];
  for (let i = 0; i < days; i += 1) {
    const day = state?.days?.[addDays(today, -i)];
    for (const workout of day?.workouts || []) {
      chunks.push(`${workout.title || ""} ${workout.description || ""} ${workout.notes || ""}`);
    }
  }
  return chunks.join(" \n ").toLowerCase();
}

export function generateWod(options) {
  const minutes = Number(options.minutes) || 20;
  const type = options.focus === "hyrox" ? "hyrox" : (options.type || "amrap");
  const focus = options.focus || "full";
  const intensity = options.intensity || "moderate";
  const athlete = options.athlete || {};
  const equipment = options.equipment || {};
  const rng = mulberry32(Number(options.seed) || 1);
  const recent = String(options.recentText || "");
  const locks = options.locks || {};
  const includeStrength = wantsStrength(type, minutes, focus, equipment);
  const metconMinutes = includeStrength ? Math.max(8, minutes - (minutes >= 45 ? 20 : 12)) : (type === "emom" ? emomLength(minutes) : minutes);
  const roles = type === "hyrox" ? [] : rolesFor(type, metconMinutes, focus);
  const used = new Set();
  const movements = [];
  if (type === "hyrox") {
    const count = minutes <= 10 ? 3 : minutes <= 20 ? 4 : minutes <= 30 ? 6 : 8;
    const run = pickStation({ id: "run", subs: ["row", "bike", "burpee"] }, equipment, used);
    for (let i = 0; i < count; i += 1) {
      const locked = lockedMovement(locks[movements.length], equipment, used);
      const station = locked || pickStation(HYROX_STATIONS[i % HYROX_STATIONS.length], equipment, used);
      if (run && i % 2 === 0) movements.push(describe(run, "hyrox", intensity, metconMinutes, athlete, equipment, false));
      if (station) movements.push(describe(station, "hyrox", intensity, metconMinutes, athlete, equipment, Boolean(locked)));
    }
  } else {
    roles.forEach((role, index) => {
      const locked = lockedMovement(locks[index], equipment, used);
      const movement = locked || pickMovement(role, equipment, focus, used, movements, recent, athlete, rng);
      if (!movement) return;
      used.add(movement.id);
      movements.push(describe(movement, type, intensity, metconMinutes, athlete, equipment, Boolean(locked)));
    });
  }
  if (movements.length < 2) {
    return { error: "That setup needs another movement. Turn on a bit more equipment, or pick a different focus." };
  }
  const scheme = schemeFor(type, metconMinutes, movements.length);
  if (scheme) {
    movements.forEach((movement) => {
      movement.line = `${scheme}${movement.line.slice(movement.detail.length)}`;
      movement.detail = scheme;
    });
  }
  const strength = includeStrength ? chooseStrength(focus, equipment, athlete, intensity, rng, used) : null;
  const format = formatLine(type, metconMinutes, strength, minutes);
  const title = titleFor(focus, type, rng);
  const wod = {
    title,
    format,
    cap: capLabel(type, metconMinutes),
    minutes,
    metconMinutes,
    type,
    timer: timerKind(type),
    interval: type === "intervals" ? intervalPlan(metconMinutes) : null,
    scheme: scheme || "",
    movements,
    strength,
    partnerNote: options.partner ? partnerNote(type) : "",
    stimulus: stimulusFor(type, focus, intensity),
    loadNote: loadNote(athlete),
    warmup: warmupFor(movements, equipment, strength),
  };
  wod.text = wodToText(wod);
  return wod;
}

export function wodToText(wod) {
  const lines = [wod.title, wod.format];
  if (wod.cap) lines.push(`Cap ${wod.cap}`);
  if (wod.partnerNote) lines.push(wod.partnerNote);
  if (wod.strength) {
    lines.push("", "Strength", wod.strength.line);
    if (wod.strength.build) lines.push(wod.strength.build);
  }
  lines.push("", "Workout");
  if (wod.interval) lines.push(`${wod.interval.rounds} rounds · ${clock(wod.interval.work)} work / ${clock(wod.interval.rest)} rest`);
  for (const movement of wod.movements) lines.push(movement.line);
  lines.push("", wod.stimulus);
  if (wod.loadNote) lines.push(wod.loadNote);
  if (wod.warmup?.length) {
    lines.push("", "Warm-up");
    wod.warmup.forEach((item) => lines.push(`- ${item}`));
  }
  return lines.filter((line) => line != null).join("\n");
}

function wantsStrength(type, minutes, focus, equipment) {
  if (type === "hyrox" || type === "intervals" || focus === "hyrox") return false;
  if (type === "strength") return true;
  if (minutes < 45 || focus === "gymnastics" || focus === "engine") return false;
  return Boolean(equipment.barbell || equipment.dumbbell || equipment.kettlebell);
}

function emomLength(minutes) {
  if (minutes <= 30) return minutes;
  return minutes === 45 ? 20 : 24;
}

function rolesFor(type, minutes, focus) {
  const count = type === "emom" ? (minutes >= 16 ? 4 : 2)
    : type === "intervals" ? 2
    : type === "chipper" ? (minutes >= 30 ? 6 : 5)
    : type === "fortime" && minutes <= 12 ? 2
    : minutes <= 10 ? 2
    : minutes <= 20 ? 3
    : 4;
  const patterns = {
    full: ["mono", "wl", "gym", "wl", "gym", "mono"],
    upper: ["pull", "press", "gym", "mono", "pull", "press"],
    lower: ["squat", "hinge", "mono", "jump", "squat", "mono"],
    engine: ["mono", "gym", "mono", "wl", "mono", "gym"],
    gymnastics: ["gym", "gym", "core", "mono", "gym", "pull"],
    hyrox: ["mono", "engine", "carry", "squat"],
  };
  const source = patterns[focus] || patterns.full;
  return Array.from({ length: count }, (_, index) => source[index % source.length]);
}

function lockedMovement(id, equipment, used) {
  if (!id || used.has(id)) return null;
  const movement = movementById(id);
  if (!movement || movement.warmupOnly || !gearAllows(movement, equipment)) return null;
  return movement;
}

function pickStation(station, equipment, used) {
  const ids = [station.id, ...(station.subs || [])];
  for (const id of ids) {
    const movement = movementById(id);
    if (movement && !used.has(id) && gearAllows(movement, equipment)) {
      used.add(id);
      return movement;
    }
  }
  return null;
}

function pickMovement(role, equipment, focus, used, chosen, recent, athlete, rng) {
  const pool = MOVEMENTS.filter((movement) => {
    if (movement.warmupOnly || used.has(movement.id) || !gearAllows(movement, equipment)) return false;
    if (focus !== "full" && focus !== "hyrox" && !movement.focus.includes(focus) && !roleMatches(movement, role)) return false;
    return roleMatches(movement, role) || movement.focus.includes(focus);
  });
  const wide = pool.length ? pool : MOVEMENTS.filter((movement) => !movement.warmupOnly && !used.has(movement.id) && gearAllows(movement, equipment));
  if (!wide.length) return null;
  const last = chosen[chosen.length - 1];
  const prev = chosen[chosen.length - 2];
  const ranked = wide.map((movement) => ({
    movement,
    score: scoreMovement(movement, role, recent, athlete, rng) - pairPenalty(movement, last, prev),
  })).sort((a, b) => b.score - a.score);
  const gripHeavy = (last?.grip || 0) >= 2 && (prev?.grip || 0) >= 2;
  const choice = gripHeavy ? ranked.find((item) => item.movement.grip < 2) || ranked[0] : ranked[0];
  return choice.movement;
}

function roleMatches(movement, role) {
  if (role === "mono") return movement.cat === "mono";
  if (role === "gym") return movement.cat === "gym";
  if (role === "wl") return movement.cat === "wl";
  if (role === "pull") return movement.pattern === "pull";
  if (role === "press") return movement.pattern === "press";
  if (role === "squat") return movement.pattern === "squat";
  if (role === "hinge") return movement.pattern === "hinge";
  if (role === "core") return movement.pattern === "core";
  if (role === "jump") return movement.pattern === "jump" || movement.pattern === "engine";
  if (role === "carry") return movement.pattern === "carry";
  if (role === "engine") return movement.cat === "mono" || movement.pattern === "engine";
  return true;
}

function scoreMovement(movement, role, recent, athlete, rng) {
  let score = roleMatches(movement, role) ? 20 : 4;
  score += Math.min(12, (athlete?.frequency?.[movement.id] || 0) / 5);
  const haystack = recent;
  if (haystack && (haystack.includes(movement.name.toLowerCase()) || haystack.includes(movement.id.replace(/-/g, " ")))) score -= 28;
  score += rng() * 8;
  return score;
}

function pairPenalty(movement, last, prev) {
  let penalty = 0;
  if (last && movement.pattern === last.pattern) penalty += 14;
  if (last && movement.cat === last.cat && movement.cat !== "gym") penalty += 6;
  if ((movement.grip || 0) >= 2 && (last?.grip || 0) >= 2 && (prev?.grip || 0) >= 2) penalty += 40;
  return penalty;
}

function describe(movement, type, intensity, minutes, athlete, equipment, locked) {
  const names = namesFor(movement, athlete, intensity);
  const amount = amountFor(movement, type, intensity, minutes);
  const percentReps = type === "fortime" || type === "chipper" ? amount.reps * 2 : amount.reps;
  const loads = loadsFor(movement, athlete, intensity, percentReps, equipment);
  const scaledAmount = movement.id === "double-under" && /single/i.test(names.scaled) ? `${amount.reps * 2} singles` : "";
  const loadWord = loads?.personal ? "Yours" : "Scaled";
  const loadText = loads ? `RX ${loads.rxLabel} · ${loadWord} ${loads.scaledLabel}` : "";
  const nameText = names.rx === names.scaled ? "" : `RX ${names.rx} · Scaled ${names.scaled}`;
  const line = `${amount.label} ${names.rx}${loadText ? ` — ${loadText}` : nameText ? ` — ${nameText}` : ""}${scaledAmount ? ` (${scaledAmount})` : ""}`;
  return {
    id: movement.id,
    name: names.rx,
    detail: amount.label,
    line,
    locked,
    rx: names.rx,
    scaled: names.scaled,
    loads,
    grip: movement.grip || 0,
    pattern: movement.pattern,
    cat: movement.cat,
  };
}

function namesFor(movement, athlete, intensity) {
  const custom = athlete?.gymnastics?.[movement.id];
  if (custom) return { rx: movement.name, scaled: custom };
  const table = movement.scale || {};
  const scaled = intensity === "easy" ? (table.easy || movement.name)
    : intensity === "hard" ? (table.hard || movement.name)
    : (table.moderate || table.easy || movement.name);
  return { rx: movement.name, scaled };
}

function amountFor(movement, type, intensity, minutes) {
  const bump = intensity === "easy" ? 0.85 : intensity === "hard" ? 1.15 : 1;
  if (movement.measure === "meters") {
    const base = type === "chipper" ? Math.round(movement.reps * 1.6) : movement.reps;
    const meters = Math.max(20, Math.round((base * bump) / 10) * 10);
    return { label: `${meters} m`, reps: meters };
  }
  if (movement.measure === "cals") {
    const cals = Math.max(8, Math.round(movement.reps * bump));
    return { label: `${cals} cal`, reps: cals };
  }
  let reps = Math.max(4, Math.round(movement.reps * bump));
  if (type === "chipper") reps = Math.round(reps * (minutes >= 30 ? 4 : 3));
  if (type === "emom") reps = Math.max(4, Math.round(reps * 0.7));
  if (type === "intervals") reps = Math.max(6, Math.round(reps * 0.8));
  return { label: String(reps), reps };
}

function loadsFor(movement, athlete, intensity, reps, equipment) {
  if (movement.implement === "db" || movement.implement === "kb") {
    return implementLoad(movement, athlete, equipment);
  }
  if (movement.implement === "wallball") {
    const sex = athlete?.sex === "female" ? "f" : "m";
    return {
      rxLabel: sex === "f" ? "14 lb" : "20 lb",
      scaledLabel: sex === "f" ? "10 lb" : "14 lb",
    };
  }
  if (!movement.rx) return null;
  const sex = athlete?.sex === "female" ? "f" : "m";
  const rx = movement.rx[sex];
  const oneRm = movement.lift ? athlete?.lifts?.[movement.lift] : null;
  let scaled = movement.scaled[sex];
  let personal = false;
  if (oneRm) {
    scaled = round5(oneRm * metconPercent(reps, intensity));
    personal = true;
  }
  return { rxLabel: `${rx} lb`, scaledLabel: `${scaled} lb`, personal };
}

function implementLoad(movement, athlete, equipment) {
  const db = equipment?.dumbbell && equipment.dumbbellWeights?.length ? equipment.dumbbellWeights : [];
  const kb = equipment?.kettlebell && equipment.kettlebellWeights?.length ? equipment.kettlebellWeights : [];
  const useDb = movement.implement === "db" && db.length ? db : kb;
  if (!useDb.length) return null;
  const sex = athlete?.sex === "female" ? "f" : "m";
  const rxTarget = movement.implement === "kb" ? (sex === "f" ? 35 : 53) : (sex === "f" ? 35 : 50);
  const scaledTarget = movement.implement === "kb" ? (athlete?.kbScaled || (sex === "f" ? 26 : 35)) : (athlete?.dbScaled || (sex === "f" ? 20 : 35));
  return {
    rxLabel: `${nearest(useDb, rxTarget)} lb`,
    scaledLabel: `${nearest(useDb, scaledTarget)} lb`,
  };
}

function nearest(weights, target) {
  return [...weights].sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b)[0];
}

function metconPercent(reps, intensity) {
  const base = reps >= 30 ? 0.42 : reps >= 15 ? 0.5 : reps >= 8 ? 0.58 : 0.65;
  if (intensity === "easy") return base - 0.08;
  if (intensity === "hard") return base + 0.06;
  return base;
}

function schemeFor(type, minutes, count) {
  if (type !== "fortime" || count > 3) return "";
  if (minutes <= 12) return "21-15-9";
  if (minutes <= 20 && count === 2) return "21-15-9";
  return "";
}

function chooseStrength(focus, equipment, athlete, intensity, rng, used) {
  const lifts = STRENGTH_LIFTS.filter((lift) => lift.needs.every((key) => equipment?.[key]) && (lift.focus.includes(focus) || focus === "full"));
  const pool = lifts.length ? lifts : STRENGTH_LIFTS.filter((lift) => lift.needs.every((key) => equipment?.[key]));
  if (!pool.length) {
    if (equipment?.kettlebell || equipment?.dumbbell) {
      return { name: "Goblet squat", line: "Goblet squat — 4 x 8, a weight you could do for 12", build: "Two lighter sets first." };
    }
    return null;
  }
  const fresh = pool.filter((lift) => !used.has(liftKeyToMovement(lift.id)));
  const choice = (fresh.length ? fresh : pool)[Math.floor(rng() * (fresh.length ? fresh.length : pool.length))];
  return buildStrength(choice, intensity, athlete?.lifts?.[choice.id]);
}

function liftKeyToMovement(id) {
  if (id === "sumoDeadlift") return "sumo-deadlift";
  if (id === "backSquat") return "back-squat";
  if (id === "frontSquat") return "front-squat";
  if (id === "strictPress") return "strict-press";
  if (id === "powerClean") return "power-clean";
  return id === "bench" ? "bench" : id;
}

function formatLine(type, metconMinutes, strength, minutes) {
  const names = {
    amrap: `AMRAP ${metconMinutes}`,
    fortime: `For time · ${metconMinutes} min cap`,
    emom: `EMOM ${metconMinutes}`,
    intervals: `Intervals · ${metconMinutes} min`,
    chipper: `Chipper · ${metconMinutes} min cap`,
    strength: strength ? `Strength, then ${metconMinutes} min metcon` : `Metcon ${metconMinutes}`,
    hyrox: `HYROX-style · ${minutes} min`,
  };
  return names[type] || `Workout · ${metconMinutes} min`;
}

function capLabel(type, minutes) {
  if (type === "amrap" || type === "emom" || type === "intervals") return `${minutes}:00`;
  return `${minutes}:00`;
}

function timerKind(type) {
  if (type === "fortime" || type === "chipper" || type === "strength") return "fortime";
  if (type === "emom") return "emom";
  if (type === "intervals") return "intervals";
  return "amrap";
}

function intervalPlan(minutes) {
  if (minutes <= 10) return { rounds: 8, work: 40, rest: 20 };
  if (minutes <= 20) return { rounds: 8, work: 60, rest: 60 };
  if (minutes <= 30) return { rounds: 6, work: 180, rest: 60 };
  return { rounds: 8, work: 180, rest: 90 };
}

function titleFor(focus, type, rng) {
  const adjectives = ["Fast", "Heavy", "Steady", "Short", "Long", "Sharp", "Plain", "Quiet"];
  const focusName = { full: "Full", upper: "Upper", lower: "Lower", engine: "Engine", gymnastics: "Gymnastics", hyrox: "HYROX" }[focus] || "Mixed";
  const typeName = { amrap: "AMRAP", fortime: "Clock", emom: "EMOM", intervals: "Intervals", chipper: "Chipper", strength: "Lift", hyrox: "Sim" }[type] || "WOD";
  return `${adjectives[Math.floor(rng() * adjectives.length)]} ${focusName} ${typeName}`;
}

function partnerNote(type) {
  if (type === "emom") return "With a partner: you take the odd minutes.";
  if (type === "chipper") return "With a partner: alternate movements. You go, I go.";
  return "With a partner: split the reps. You go, I go.";
}

function stimulusFor(type, focus, intensity) {
  const pace = intensity === "easy" ? "Leave a conversation pace in the tank."
    : intensity === "hard" ? "This should feel near race pace, with short breaks."
    : "Hard, but every round should look like the one before it.";
  const intent = {
    amrap: "Hold the same round time.",
    fortime: "Break big sets early so the last round is the fast one.",
    emom: "Finish each minute with rest left. Scale the next minute if you miss.",
    intervals: "The work interval is the hard part. Rest is full rest.",
    chipper: "One pass. Do not sprint the first piece.",
    strength: "The lift is the point. The metcon is shorter so the bar stays honest.",
    hyrox: "Run into each station and keep the stations moving.",
  }[type] || "Move smoothly.";
  const area = focus === "engine" ? " Heart and lungs first." : focus === "gymnastics" ? " Skill before speed." : "";
  return `${intent} ${pace}${area}`;
}

function loadNote(athlete) {
  const count = Object.keys(athlete?.lifts || {}).length;
  if (count) return "Your loads are a percent of the 1RM on file. RX is the standard load.";
  return "No 1RM on file, so the loads are standard RX and a lighter scaled barbell.";
}

function warmupFor(movements, equipment, strength) {
  const easy = equipment?.rower ? "3 min easy row" : equipment?.bike ? "3 min easy bike" : equipment?.run ? "3 min easy jog" : "2 min easy step-touch or jump rope";
  const prep = ["10 air squats", "8 inchworms", "10 scap push-ups"];
  if (movements.some((movement) => /pull|toes|knees/i.test(`${movement.name} ${movement.scaled}`))) prep.push("5 dead hangs or scap pulls");
  const items = [easy, `2 rounds: ${prep.slice(0, 3).join(", ")}`];
  if (strength?.load) items.push("Then the build-up sets on the bar.");
  else if (equipment?.barbell && movements.some((movement) => movement.loads)) items.push("2 sets of 5 with the empty bar on the barbell movement.");
  return items;
}

function clock(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (!mins) return `:${String(secs).padStart(2, "0")}`;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
