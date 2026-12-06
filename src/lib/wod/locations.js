export const GEAR_KEYS = [
  "barbell", "dumbbell", "kettlebell", "pullup", "rings", "rower", "ski", "bike",
  "jumprope", "box", "wallball", "sandbag", "sled", "run", "ghd", "climb", "bands",
  "bench", "abmat", "vest",
];

export const GEAR_LABELS = [
  ["barbell", "Barbell + plates"],
  ["dumbbell", "Dumbbells"],
  ["kettlebell", "Kettlebells"],
  ["pullup", "Pull-up bar"],
  ["rings", "Rings"],
  ["rower", "Rower"],
  ["ski", "Ski erg"],
  ["bike", "Assault / Echo bike"],
  ["jumprope", "Jump rope"],
  ["box", "Box"],
  ["wallball", "Wall ball"],
  ["sandbag", "Sandbag"],
  ["sled", "Sled"],
  ["run", "Rig or space to run"],
  ["ghd", "GHD"],
  ["climb", "Rope climb"],
  ["bands", "Bands"],
  ["bench", "Bench"],
  ["abmat", "AbMat"],
  ["vest", "Weight vest"],
];

export const DB_WEIGHTS = [10, 15, 20, 25, 35, 40, 50];
export const KB_WEIGHTS = [18, 26, 35, 44, 53];

export function emptyGear() {
  return {
    barbell: false,
    dumbbell: false,
    dumbbellWeights: [],
    kettlebell: false,
    kettlebellWeights: [],
    pullup: false,
    rings: false,
    rower: false,
    ski: false,
    bike: false,
    jumprope: false,
    box: false,
    wallball: false,
    sandbag: false,
    sled: false,
    run: false,
    ghd: false,
    climb: false,
    bands: false,
    bench: false,
    abmat: false,
    vest: false,
  };
}

function gear(patch) {
  return { ...emptyGear(), ...patch };
}

export const LOCATION_PRESETS = [
  {
    id: "home",
    name: "Home / Garage",
    equipment: gear({
      barbell: true, dumbbell: true, dumbbellWeights: [20, 35, 50], kettlebell: true, kettlebellWeights: [35, 53],
      pullup: true, rower: true, jumprope: true, box: true, run: true, bands: true, bench: true, abmat: true,
    }),
  },
  {
    id: "crossfit",
    name: "CrossFit gym",
    equipment: gear({
      barbell: true, dumbbell: true, dumbbellWeights: [15, 20, 25, 35, 50], kettlebell: true, kettlebellWeights: [18, 26, 35, 53],
      pullup: true, rings: true, rower: true, ski: true, bike: true, jumprope: true, box: true, wallball: true,
      sandbag: true, sled: true, run: true, ghd: true, climb: true, bands: true, bench: true, abmat: true, vest: true,
    }),
  },
  {
    id: "commercial",
    name: "Commercial gym",
    equipment: gear({
      barbell: true, dumbbell: true, dumbbellWeights: [10, 15, 20, 25, 35, 40, 50], kettlebell: true, kettlebellWeights: [26, 35],
      pullup: true, rower: true, bike: true, run: true, bands: true, bench: true, abmat: true,
    }),
  },
  {
    id: "hotel",
    name: "Hotel",
    equipment: gear({
      dumbbell: true, dumbbellWeights: [15, 25, 35], bench: true, bike: true, run: true,
    }),
  },
  {
    id: "outdoors",
    name: "Outdoors / park",
    equipment: gear({ run: true, pullup: true, jumprope: true, bands: true }),
  },
  {
    id: "travel",
    name: "Travel",
    equipment: gear({}),
  },
];

export function cloneGear(equipment) {
  return {
    ...emptyGear(),
    ...equipment,
    dumbbellWeights: [...(equipment?.dumbbellWeights || [])],
    kettlebellWeights: [...(equipment?.kettlebellWeights || [])],
  };
}
