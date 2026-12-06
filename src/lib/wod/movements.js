import { hasGear } from "./locations.js";

export const MOVEMENTS = [
  { id: "run", name: "Run", cat: "mono", pattern: "engine", grip: 0, gear: ["run"], focus: ["full", "lower", "engine", "hyrox"], measure: "meters", reps: 400 },
  { id: "row", name: "Row", cat: "mono", pattern: "engine", grip: 1, gear: ["rower"], focus: ["full", "engine", "hyrox"], measure: "cals", reps: 15, lift: null },
  { id: "ski", name: "Ski erg", cat: "mono", pattern: "engine", grip: 1, gear: ["ski"], focus: ["full", "engine", "upper", "hyrox"], measure: "cals", reps: 12 },
  { id: "bike", name: "Assault or Echo bike", cat: "mono", pattern: "engine", grip: 0, gear: ["bike"], focus: ["full", "engine", "hyrox"], measure: "cals", reps: 12 },
  { id: "double-under", name: "Double-unders", cat: "gym", pattern: "engine", grip: 0, gear: ["jumprope"], focus: ["full", "engine", "gymnastics"], measure: "reps", reps: 40, scale: { easy: "Single-unders", moderate: "Single-unders", hard: "Double-unders" } },
  { id: "burpee", name: "Burpees", cat: "gym", pattern: "engine", grip: 0, gear: [], needsFloor: true, focus: ["full", "engine", "gymnastics", "hyrox"], measure: "reps", reps: 10 },
  { id: "jumping-jack", name: "Jumping jacks", cat: "mono", pattern: "engine", grip: 0, gear: [], needsFloor: true, focus: ["full", "engine"], measure: "reps", reps: 30 },
  { id: "high-knees", name: "High knees", cat: "mono", pattern: "engine", grip: 0, gear: [], needsFloor: true, focus: ["full", "engine"], measure: "reps", reps: 30 },
  { id: "air-squat", name: "Air squats", cat: "gym", pattern: "squat", grip: 0, gear: [], needsFloor: true, focus: ["full", "lower", "gymnastics"], measure: "reps", reps: 20 },
  { id: "push-up", name: "Push-ups", cat: "gym", pattern: "press", grip: 0, gear: [], needsFloor: true, focus: ["full", "upper", "gymnastics"], measure: "reps", reps: 12 },
  { id: "lunge", name: "Walking lunges", cat: "gym", pattern: "squat", grip: 0, gear: [], needsFloor: true, focus: ["full", "lower", "hyrox"], measure: "reps", reps: 16 },
  { id: "sit-up", name: "Sit-ups", cat: "gym", pattern: "core", grip: 0, gear: [], needsFloor: true, focus: ["full", "gymnastics"], measure: "reps", reps: 15 },
  { id: "mountain-climber", name: "Mountain climbers", cat: "gym", pattern: "engine", grip: 0, gear: [], needsFloor: true, focus: ["full", "engine", "gymnastics"], measure: "reps", reps: 20 },
  { id: "wall-sit", name: "Wall sits", cat: "gym", pattern: "squat", grip: 0, gear: [], needsWall: true, focus: ["lower", "gymnastics"], measure: "reps", reps: 1 },
  { id: "pull-up", name: "Pull-ups", cat: "gym", pattern: "pull", grip: 2, gear: ["pullup"], focus: ["full", "upper", "gymnastics"], measure: "reps", reps: 8, scale: { easy: "Ring rows", moderate: "Jumping pull-ups", hard: "Pull-ups" } },
  { id: "t2b", name: "Toes-to-bar", cat: "gym", pattern: "core", grip: 2, gear: ["pullup"], focus: ["full", "gymnastics", "upper"], measure: "reps", reps: 8, scale: { easy: "Knee raises", moderate: "Knees-to-elbows", hard: "Toes-to-bar" } },
  { id: "c2b", name: "Chest-to-bar pull-ups", cat: "gym", pattern: "pull", grip: 2, gear: ["pullup"], focus: ["upper", "gymnastics"], measure: "reps", reps: 6, scale: { easy: "Jumping pull-ups", moderate: "Pull-ups", hard: "Chest-to-bar" } },
  { id: "hspu", name: "Handstand push-ups", cat: "gym", pattern: "press", grip: 0, gear: [], focus: ["upper", "gymnastics"], measure: "reps", reps: 6, scale: { easy: "Pike push-ups", moderate: "Pike push-ups", hard: "Handstand push-ups" }, needsWall: true },
  { id: "wall-walk", name: "Wall walks", cat: "gym", pattern: "press", grip: 0, gear: [], focus: ["upper", "gymnastics"], measure: "reps", reps: 4, needsWall: true },
  { id: "box-jump", name: "Box jumps", cat: "gym", pattern: "jump", grip: 0, gear: ["box"], focus: ["full", "lower", "gymnastics"], measure: "reps", reps: 12, scale: { easy: "Box step-ups", moderate: "Box jumps, step down", hard: "Box jumps" } },
  { id: "box-step", name: "Box step-overs", cat: "gym", pattern: "jump", grip: 0, gear: ["box"], focus: ["lower", "hyrox"], measure: "reps", reps: 12 },
  { id: "rope-climb", name: "Rope climbs", cat: "gym", pattern: "pull", grip: 2, gear: ["climb"], focus: ["upper", "gymnastics"], measure: "reps", reps: 2, scale: { easy: "Rope pull-ups", moderate: "Rope pull-ups", hard: "Rope climbs" } },
  { id: "ring-row", name: "Ring rows", cat: "gym", pattern: "pull", grip: 2, gear: ["rings"], focus: ["upper", "gymnastics"], measure: "reps", reps: 10 },
  { id: "ring-dip", name: "Ring dips", cat: "gym", pattern: "press", grip: 0, gear: ["rings"], focus: ["upper", "gymnastics"], measure: "reps", reps: 8, scale: { easy: "Ring dips, feet on the floor", moderate: "Ring dips", hard: "Ring dips" } },
  { id: "muscle-up", name: "Muscle-ups", cat: "gym", pattern: "pull", grip: 2, gear: ["pullup"], focus: ["gymnastics", "upper"], measure: "reps", reps: 3, scale: { easy: "Jumping pull-ups", moderate: "Pull-ups", hard: "Muscle-ups" } },
  { id: "ghd", name: "GHD sit-ups", cat: "gym", pattern: "core", grip: 0, gear: ["ghd"], focus: ["gymnastics", "full"], measure: "reps", reps: 12, scale: { easy: "Sit-ups", moderate: "Sit-ups", hard: "GHD sit-ups" } },
  { id: "wall-ball", name: "Wall balls", cat: "wl", pattern: "squat", grip: 0, gear: ["wallball"], focus: ["full", "lower", "hyrox"], measure: "reps", reps: 15, implement: "wallball" },
  { id: "deadlift", name: "Deadlifts", cat: "wl", pattern: "hinge", grip: 2, gear: ["barbell"], focus: ["full", "lower", "engine"], measure: "reps", reps: 8, lift: "deadlift", rx: { m: 225, f: 155 }, scaled: { m: 135, f: 95 } },
  { id: "sumo-deadlift", name: "Sumo deadlifts", cat: "wl", pattern: "hinge", grip: 2, gear: ["barbell"], focus: ["lower"], measure: "reps", reps: 8, lift: "sumoDeadlift", rx: { m: 185, f: 125 }, scaled: { m: 135, f: 95 } },
  { id: "back-squat", name: "Back squats", cat: "wl", pattern: "squat", grip: 1, gear: ["barbell"], focus: ["full", "lower"], measure: "reps", reps: 8, lift: "backSquat", rx: { m: 185, f: 125 }, scaled: { m: 135, f: 95 } },
  { id: "front-squat", name: "Front squats", cat: "wl", pattern: "squat", grip: 2, gear: ["barbell"], focus: ["full", "lower"], measure: "reps", reps: 6, lift: "frontSquat", rx: { m: 155, f: 105 }, scaled: { m: 115, f: 75 } },
  { id: "thruster", name: "Thrusters", cat: "wl", pattern: "squat", grip: 2, gear: ["barbell"], focus: ["full", "lower", "engine"], measure: "reps", reps: 9, lift: "thruster", rx: { m: 95, f: 65 }, scaled: { m: 65, f: 45 } },
  { id: "power-clean", name: "Power cleans", cat: "wl", pattern: "olympic", grip: 2, gear: ["barbell"], focus: ["full", "engine"], measure: "reps", reps: 6, lift: "powerClean", rx: { m: 155, f: 105 }, scaled: { m: 115, f: 75 } },
  { id: "hang-power-clean", name: "Hang power cleans", cat: "wl", pattern: "olympic", grip: 2, gear: ["barbell"], focus: ["full", "engine"], measure: "reps", reps: 6, lift: "hangPowerClean", rx: { m: 135, f: 95 }, scaled: { m: 95, f: 65 } },
  { id: "snatch", name: "Snatches", cat: "wl", pattern: "olympic", grip: 2, gear: ["barbell"], focus: ["full", "engine"], measure: "reps", reps: 6, lift: "snatch", rx: { m: 95, f: 65 }, scaled: { m: 75, f: 55 } },
  { id: "clean-and-jerk", name: "Clean and jerks", cat: "wl", pattern: "olympic", grip: 2, gear: ["barbell"], focus: ["full", "engine"], measure: "reps", reps: 5, lift: "cleanAndJerk", rx: { m: 135, f: 95 }, scaled: { m: 95, f: 65 } },
  { id: "push-press", name: "Push presses", cat: "wl", pattern: "press", grip: 2, gear: ["barbell"], focus: ["upper", "full"], measure: "reps", reps: 8, lift: "strictPress", rx: { m: 95, f: 65 }, scaled: { m: 75, f: 55 } },
  { id: "strict-press", name: "Strict presses", cat: "wl", pattern: "press", grip: 2, gear: ["barbell"], focus: ["upper"], measure: "reps", reps: 6, lift: "strictPress", rx: { m: 95, f: 65 }, scaled: { m: 65, f: 45 } },
  { id: "overhead-squat", name: "Overhead squats", cat: "wl", pattern: "squat", grip: 2, gear: ["barbell"], focus: ["gymnastics", "full"], measure: "reps", reps: 6, lift: "overheadSquat", rx: { m: 95, f: 65 }, scaled: { m: 65, f: 45 } },
  { id: "sdhp", name: "Sumo deadlift high pulls", cat: "wl", pattern: "hinge", grip: 2, gear: ["barbell"], focus: ["full", "engine"], measure: "reps", reps: 12, lift: "deadlift", rx: { m: 75, f: 55 }, scaled: { m: 65, f: 45 } },
  { id: "bench", name: "Bench presses", cat: "wl", pattern: "press", grip: 2, gear: ["barbell", "bench"], focus: ["upper"], measure: "reps", reps: 8, lift: "bench", rx: { m: 135, f: 85 }, scaled: { m: 95, f: 65 } },
  { id: "kb-swing", name: "Kettlebell swings", cat: "wl", pattern: "hinge", grip: 1, gear: ["kettlebell"], focus: ["full", "lower", "engine", "hyrox"], measure: "reps", reps: 15, implement: "kb" },
  { id: "kb-snatch", name: "Kettlebell snatches", cat: "wl", pattern: "olympic", grip: 1, gear: ["kettlebell"], focus: ["full", "engine"], measure: "reps", reps: 10, implement: "kb" },
  { id: "db-snatch", name: "Dumbbell snatches", cat: "wl", pattern: "olympic", grip: 1, gear: ["dumbbell"], focus: ["full", "engine", "upper"], measure: "reps", reps: 8, implement: "db" },
  { id: "db-thruster", name: "Dumbbell thrusters", cat: "wl", pattern: "squat", grip: 1, gear: ["dumbbell"], focus: ["full", "lower"], measure: "reps", reps: 10, implement: "db" },
  { id: "devil-press", name: "Devil presses", cat: "wl", pattern: "engine", grip: 1, gear: ["dumbbell"], focus: ["full", "engine"], measure: "reps", reps: 8, implement: "db" },
  { id: "goblet-squat", name: "Goblet squats", cat: "wl", pattern: "squat", grip: 1, gear: ["kettlebell"], focus: ["lower", "full"], measure: "reps", reps: 12, implement: "kb", altGear: ["dumbbell"] },
  { id: "farmer", name: "Farmers carries", cat: "wl", pattern: "carry", grip: 2, gear: ["dumbbell"], focus: ["full", "hyrox", "engine"], measure: "meters", reps: 40, implement: "db", altGear: ["kettlebell"], needsPair: true },
  { id: "db-lunge", name: "Front-rack dumbbell lunges", cat: "wl", pattern: "squat", grip: 1, gear: ["dumbbell"], focus: ["lower", "hyrox"], measure: "reps", reps: 12, implement: "db" },
  { id: "sandbag", name: "Sandbag cleans", cat: "wl", pattern: "hinge", grip: 2, gear: ["sandbag"], focus: ["full", "hyrox", "lower"], measure: "reps", reps: 8 },
  { id: "sled-push", name: "Sled pushes", cat: "wl", pattern: "engine", grip: 0, gear: ["sled"], focus: ["lower", "hyrox", "engine"], measure: "meters", reps: 20 },
  { id: "plank", name: "Plank hold", cat: "gym", pattern: "core", grip: 0, gear: [], focus: ["gymnastics"], measure: "reps", reps: 1, warmupOnly: true },
  { id: "inchworm", name: "Inchworms", cat: "gym", pattern: "core", grip: 0, gear: [], focus: ["full"], measure: "reps", reps: 6, warmupOnly: true },
  { id: "bear-crawl", name: "Bear crawl", cat: "gym", pattern: "engine", grip: 0, gear: [], focus: ["full", "gymnastics"], measure: "meters", reps: 15, warmupOnly: true },
];

export function movementById(id) {
  return MOVEMENTS.find((movement) => movement.id === id) || null;
}

export function gearAllows(movement, equipment) {
  if (!movement || !equipment) return false;
  if (movement.needsWall && !equipment.wall) return false;
  if (movement.needsFloor && !equipment.floor) return false;
  if (movement.needsPair) {
    const dbPair = equipment.dumbbells?.some((item) => item.pair);
    const kbPair = equipment.kettlebells?.some((item) => item.pair);
    const wantsDb = movement.implement !== "kb";
    if (wantsDb && !dbPair && !(movement.altGear && kbPair)) return false;
    if (!wantsDb && !kbPair && !(movement.altGear && dbPair)) return false;
  }
  const needs = movement.gear || [];
  if (needs.length === 0) return true;
  if (needs.every((key) => hasGear(equipment, key))) return true;
  return needs.length === 1 && Boolean(movement.altGear?.some((key) => hasGear(equipment, key)));
}
