export const GEAR_KEYS = [
  "wall", "floor", "run", "barbell", "pullup", "rings", "rower", "ski", "bike",
  "jumprope", "box", "sled", "ghd", "climb", "bands", "bench", "abmat", "vest",
];

export const ENV_LABELS = [
  ["wall", "Wall"],
  ["floor", "Floor space"],
  ["run", "Space to run"],
];

export const GEAR_LABELS = [
  ["barbell", "Barbell + plates"],
  ["pullup", "Pull-up bar"],
  ["rings", "Rings"],
  ["box", "Box"],
  ["bench", "Bench"],
  ["rower", "Rower"],
  ["ski", "Ski erg"],
  ["bike", "Assault / Echo bike"],
  ["jumprope", "Jump rope"],
  ["sled", "Sled"],
  ["ghd", "GHD"],
  ["climb", "Rope climb"],
  ["bands", "Bands"],
  ["abmat", "AbMat"],
  ["vest", "Weight vest"],
];

export const DB_WEIGHTS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70];
export const KB_WEIGHTS = [18, 26, 35, 44, 53, 62, 70];
export const BALL_WEIGHTS = [8, 10, 14, 20, 30];
export const BAG_WEIGHTS = [40, 50, 60, 80, 100, 150];
export const RUN_COURSES = [
  ["200", "200 m loop"],
  ["400", "400 m loop"],
  ["out", "Out and back"],
];

export function emptyGear() {
  return {
    wall: false,
    floor: false,
    run: false,
    runCourse: "400",
    barbell: false,
    barbellMax: null,
    pullup: false,
    rings: false,
    rower: false,
    ski: false,
    bike: false,
    jumprope: false,
    box: false,
    sled: false,
    ghd: false,
    climb: false,
    bands: false,
    bench: false,
    abmat: false,
    vest: false,
    dumbbells: [],
    kettlebells: [],
    wallballs: [],
    sandbags: [],
  };
}

function pairs(weights) {
  return weights.map((lb) => ({ lb, pair: true }));
}

function gear(patch) {
  return cloneGear({ ...emptyGear(), ...patch });
}

export const LOCATION_PRESETS = [
  {
    id: "home",
    name: "Home / Garage",
    equipment: gear({
      wall: true, floor: true, run: true, runCourse: "out",
      barbell: true, barbellMax: 400,
      dumbbells: pairs([20, 35, 50]), kettlebells: pairs([35, 53]),
      pullup: true, rower: true, jumprope: true, box: true, bench: true, abmat: true, bands: true,
    }),
  },
  {
    id: "crossfit",
    name: "CrossFit gym",
    equipment: gear({
      wall: true, floor: true, run: true, runCourse: "400",
      barbell: true, barbellMax: 500,
      dumbbells: pairs([15, 20, 25, 35, 40, 50]),
      kettlebells: pairs([18, 26, 35, 44, 53]),
      wallballs: [10, 14, 20], sandbags: [50, 80, 100, 150],
      pullup: true, rings: true, rower: true, ski: true, bike: true, jumprope: true, box: true,
      sled: true, ghd: true, climb: true, bands: true, bench: true, abmat: true, vest: true,
    }),
  },
  {
    id: "commercial",
    name: "Commercial gym",
    equipment: gear({
      wall: true, floor: true, run: true, runCourse: "200",
      barbell: true, barbellMax: 400,
      dumbbells: pairs([10, 15, 20, 25, 30, 35, 40, 45, 50]),
      kettlebells: pairs([26, 35]),
      pullup: true, rower: true, bike: true, bench: true, abmat: true, bands: true,
    }),
  },
  {
    id: "hotel",
    name: "Hotel",
    equipment: gear({
      wall: true, floor: true, run: true, runCourse: "out",
      bench: true, bike: true,
      dumbbells: pairs([15, 25, 35]),
    }),
  },
  {
    id: "outdoors",
    name: "Outdoors / park",
    equipment: gear({
      floor: true, run: true, runCourse: "400", pullup: true, jumprope: true, bands: true,
    }),
  },
  {
    id: "travel",
    name: "Travel",
    equipment: gear({ floor: true }),
  },
];

export function cloneGear(equipment) {
  const src = equipment || {};
  const next = { ...emptyGear(), ...src };
  next.dumbbells = normalizeOwned(src.dumbbells, src.dumbbellWeights);
  next.kettlebells = normalizeOwned(src.kettlebells, src.kettlebellWeights);
  next.wallballs = normalizeNumbers(src.wallballs);
  next.sandbags = normalizeNumbers(src.sandbags);
  next.barbellMax = Number(src.barbellMax) > 0 ? Math.round(Number(src.barbellMax)) : null;
  next.runCourse = ["200", "400", "out"].includes(src.runCourse) ? src.runCourse : "400";
  for (const key of GEAR_KEYS) next[key] = Boolean(src[key]);
  delete next.dumbbellWeights;
  delete next.kettlebellWeights;
  return next;
}

export function normalizeOwned(entries, legacy) {
  const source = Array.isArray(entries) && entries.length ? entries : (legacy || []).map((lb) => ({ lb, pair: true }));
  const seen = new Set();
  return source.map((item) => {
    const lb = Math.round(Number(item?.lb ?? item));
    return { lb, pair: item?.pair !== false };
  }).filter((item) => item.lb >= 1 && item.lb <= 300 && !seen.has(item.lb) && seen.add(item.lb))
    .sort((a, b) => a.lb - b.lb)
    .slice(0, 16);
}

export function normalizeNumbers(values) {
  const seen = new Set();
  return (values || []).map((value) => Math.round(Number(value))).filter((value) => value >= 1 && value <= 400 && !seen.has(value) && seen.add(value)).sort((a, b) => a - b).slice(0, 12);
}

export function closestOwned(entries, target, pairOnly = false) {
  let list = normalizeOwned(entries);
  if (pairOnly) {
    const pairsOnly = list.filter((item) => item.pair);
    if (pairsOnly.length) list = pairsOnly;
  }
  if (!list.length) return null;
  return list.slice().sort((a, b) => Math.abs(a.lb - target) - Math.abs(b.lb - target) || a.lb - b.lb)[0];
}

export function hasGear(equipment, key) {
  if (!equipment) return false;
  if (key === "dumbbell") return equipment.dumbbells?.length > 0;
  if (key === "kettlebell") return equipment.kettlebells?.length > 0;
  if (key === "wallball") return Boolean(equipment.wall) && equipment.wallballs?.length > 0;
  if (key === "sandbag") return equipment.sandbags?.length > 0;
  if (key === "barbell") return Boolean(equipment.barbell) && (equipment.barbellMax == null || equipment.barbellMax >= 45);
  return Boolean(equipment[key]);
}
