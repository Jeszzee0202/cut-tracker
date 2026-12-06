import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { zipSync, strToU8 } from "fflate";
import { scanXml, scanZipBuffer } from "../src/lib/health-scan.js";
import {
  PRESETS,
  annotateRepeats,
  calorieMatch,
  defaultState,
  getDay,
  kcal,
  mergeHealth,
  mergeSugarwod,
  reducer,
  rollingAverage,
  sanitize,
  sumEntries,
  weeklyLossLbs,
  weeklySummary,
  weeksToGoal,
} from "../src/lib/model.js";
import {
  parseBarbellMaxes,
  parseLogbook,
  parsePersonalRecords,
  parsePrCsv,
  parseWorkoutLog,
  dedupePrs,
} from "../src/lib/sugarwod-parse.js";

const root = path.resolve("data/sugarwod");

test("preset calories use 4/4/9", () => {
  assert.equal(kcal(29, 61, 12), 468);
  assert.equal(kcal(54, 93, 22), 786);
  assert.equal(kcal(58, 49, 23), 635);
  assert.equal(kcal(3, 49, 1), 217);
  assert.equal(kcal(2, 4, 2), 42);
  assert.equal(kcal(60, 32, 5), 413);
  assert.equal(kcal(57, 107, 33), 953);
  assert.equal(kcal(56, 97, 29), 873);
  for (const preset of PRESETS) assert.equal(kcal(preset.p, preset.c, preset.f), kcal(preset.p, preset.c, preset.f));
});

test("rolling average and weekly cut math", () => {
  const days = {
    "2026-12-06": { weight: 239.4 },
    "2026-12-05": { weight: 239.6 },
    "2026-12-04": { weight: 239.8 },
  };
  const roll = rollingAverage(days, "2026-12-06", 7);
  assert.equal(roll.count, 3);
  assert.ok(Math.abs(roll.avg - (239.4 + 239.6 + 239.8) / 3) < 0.001);
  const settings = defaultState().settings;
  assert.ok(Math.abs(weeklyLossLbs(settings) - 2930 / 3500) < 1e-9);
  assert.ok(Math.abs(weeksToGoal(240, 225, 2930 / 3500) - 15 / (2930 / 3500)) < 1e-9);
  assert.ok(calorieMatch(2850, 2850) === 1);
});

test("health steppers add from empty and then accumulate", () => {
  let state = reducer(defaultState(), { type: "step-health", date: "2026-12-06", field: "water", delta: 16 });
  state = reducer(state, { type: "step-health", date: "2026-12-06", field: "water", delta: 8 });
  state = reducer(state, { type: "step-health", date: "2026-12-06", field: "steps", delta: 1000 });
  assert.equal(getDay(state, "2026-12-06").health.water, 24);
  assert.equal(getDay(state, "2026-12-06").health.steps, 1000);
  assert.equal(getDay(state, "2026-12-06").health.manual.water, true);
});

test("logging a workout forces training and the toggle sticks afterward", () => {
  let state = reducer(defaultState(), { type: "set-type", date: "2026-12-06", dayType: "rest" });
  state = reducer(state, {
    type: "add-workout",
    date: "2026-12-06",
    workout: { id: "w1", title: "Noon", origin: "manual", source: "sugarwod", type: "crossfit" },
  });
  assert.equal(getDay(state, "2026-12-06").type, "training");
  state = reducer(state, { type: "set-type", date: "2026-12-06", dayType: "rest" });
  assert.equal(getDay(state, "2026-12-06").type, "rest");
  assert.equal(getDay(state, "2026-12-06").typeLock, true);
});

test("health import fills empty days and does not clobber manual entries", () => {
  let state = reducer(defaultState(), { type: "set-weight", date: "2026-12-06", weight: 239.2 });
  state = reducer(state, { type: "set-health", date: "2026-12-06", field: "steps", value: 1234 });
  const payload = {
    days: { "2026-12-06": { steps: 9000, weight: 250, sleep: 7.5, water: 80 } },
    workouts: [{ date: "2026-12-06", externalId: "hw1", type: "run", title: "Run", durationMin: 30, activeKcal: 280, sourceName: "Watch" }],
    stats: { from: "2026-12-06", to: "2026-12-06" },
  };
  const first = mergeHealth(state, payload);
  assert.equal(first.state.days["2026-12-06"].health.steps, 1234);
  assert.equal(first.state.days["2026-12-06"].weight, 239.2);
  assert.equal(first.state.days["2026-12-06"].health.sleep, 7.5);
  assert.equal(first.state.days["2026-12-06"].workouts.length, 1);
  assert.equal(first.summary.fieldsSkipped, 1);
  assert.equal(first.summary.weightsSkipped, 1);
  const second = mergeHealth(first.state, payload);
  assert.equal(second.summary.workoutsDuplicate, 1);
  assert.equal(second.state.days["2026-12-06"].workouts.length, 1);
});

test("sugarwod logbook parses every class workout", async () => {
  const files = (await readdir(path.join(root, "logbook"))).filter((name) => name.endsWith(".txt")).sort();
  const workouts = [];
  for (const file of files) workouts.push(...parseLogbook(await readFile(path.join(root, "logbook", file), "utf8")));
  assert.equal(workouts.length, 293);
  const fran = workouts.find((workout) => workout.date === "2026-10-26" && workout.title === "Fran");
  assert.equal(fran.score, "4:51");
  assert.equal(fran.scoreType, "time");
  assert.equal(fran.scaling, "scaled");
  assert.match(fran.description, /Thruster/);
  assert.equal(fran.description.includes("Jesse Adams"), false);
  assert.match(fran.notes, /Jumping pull ups/);
  const checkbox = workouts.find((workout) => workout.externalId === "W0amcpZM7d");
  assert.equal(checkbox.score, "");
  assert.equal(checkbox.scoreType, "checkbox");
  const merged = mergeSugarwod(defaultState(), { workouts });
  assert.equal(merged.added, 293);
  assert.equal(mergeSugarwod(merged.state, { workouts }).added, 0);
  assert.equal(merged.state.days["2026-10-13"].workouts.length, 3);
  assert.equal(merged.state.days["2026-10-26"].type, "training");
  const repeats = annotateRepeats(
    [
      { title: "Back Squat 5x5", date: "2026-10-05", score: "275", scoreType: "load" },
      { title: "Back Squat 5x5", date: "2026-04-27", score: "255", scoreType: "load" },
    ].sort((a, b) => b.date.localeCompare(a.date)),
  );
  assert.match(repeats[0].versus.text, /\+20 lb/);
});

test("prs, maxes, and the markdown log are parsed", async () => {
  const prs = dedupePrs([
    ...parsePrCsv(await readFile(path.join(root, "prs_all.csv"), "utf8")),
    ...parsePrCsv(await readFile(path.join(root, "sugarwod_prs_export_raw.csv"), "utf8")),
  ]);
  assert.ok(prs.length >= 60);
  assert.ok(prs.some((pr) => pr.name === "Fran" && pr.result === "4:51"));
  const maxes = parseBarbellMaxes(await readFile(path.join(root, "barbell_maxes.md"), "utf8"));
  assert.equal(maxes.find((lift) => lift.lift === "Deadlift").rm1, 330);
  assert.equal(maxes.find((lift) => lift.lift === "Back Squat").rm1, 310);
  const records = parsePersonalRecords(await readFile(path.join(root, "personal_records.md"), "utf8"));
  assert.ok(records.length >= 60);
  const months = parseWorkoutLog(await readFile(path.join(root, "workout_log.md"), "utf8"));
  assert.equal(months[0].label, "Nov 2026");
  assert.ok(months[0].movements.length > 3);
  assert.equal(months.reduce((sum, month) => sum + month.entries, 0), 292);
});

test("apple health xml aggregates without double counting", async () => {
  const xml = `<?xml version="1.0"?>
<HealthData>
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone" unit="count" value="1000" startDate="2026-12-06 08:00:00 -0700" endDate="2026-12-06 09:00:00 -0700"/>
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Apple Watch" unit="count" value="8000" startDate="2026-12-06 08:00:00 -0700" endDate="2026-12-06 20:00:00 -0700"/>
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Apple Watch" unit="count" value="500" startDate="2026-12-06 09:00:00 -0700" endDate="2026-12-06 10:00:00 -0700"/>
  <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" sourceName="Apple Watch" unit="kcal" value="450" startDate="2026-12-06 08:00:00 -0700" endDate="2026-12-06 20:00:00 -0700"/>
  <Record type="HKQuantityTypeIdentifierRestingHeartRate" sourceName="Apple Watch" unit="count/min" value="58" startDate="2026-12-06 07:00:00 -0700" endDate="2026-12-06 07:00:00 -0700"/>
  <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Scale" unit="lb" value="239.4" startDate="2026-12-06 06:30:00 -0700" endDate="2026-12-06 06:30:00 -0700"/>
  <Record type="HKQuantityTypeIdentifierDietaryWater" sourceName="iPhone" unit="mL" value="500" startDate="2026-12-06 09:00:00 -0700" endDate="2026-12-06 09:00:00 -0700"/>
  <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Apple Watch" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="2026-12-05 23:00:00 -0700" endDate="2026-12-06 02:00:00 -0700"/>
  <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Apple Watch" value="HKCategoryValueSleepAnalysisAsleepDeep" startDate="2026-12-06 02:00:00 -0700" endDate="2026-12-06 03:00:00 -0700"/>
  <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Apple Watch" value="HKCategoryValueSleepAnalysisAsleepREM" startDate="2026-12-06 03:00:00 -0700" endDate="2026-12-06 05:30:00 -0700"/>
  <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Apple Watch" value="HKCategoryValueSleepAnalysisAsleepUnspecified" startDate="2026-12-05 23:00:00 -0700" endDate="2026-12-06 06:30:00 -0700"/>
  <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Apple Watch" value="HKCategoryValueSleepAnalysisInBed" startDate="2026-12-05 22:30:00 -0700" endDate="2026-12-06 06:30:00 -0700"/>
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone" unit="count" value="4000" startDate="2024-01-01 08:00:00 -0700" endDate="2024-01-01 18:00:00 -0700"/>
  <Workout workoutActivityType="HKWorkoutActivityTypeCrossTraining" duration="55" durationUnit="min" totalEnergyBurned="420" totalEnergyBurnedUnit="kcal" startDate="2026-12-06 09:00:00 -0700" endDate="2026-12-06 09:55:00 -0700" sourceName="Apple Watch">
    <MetadataEntry key="HKWorkoutBrandName" value="CrossFit Excel"/>
  </Workout>
</HealthData>`;
  const parsed = scanXml(xml, "2026-09-08");
  assert.equal(parsed.days["2026-12-06"].steps, 8000);
  assert.equal(parsed.days["2026-12-06"].activeCals, 450);
  assert.equal(parsed.days["2026-12-06"].restingHr, 58);
  assert.equal(parsed.days["2026-12-06"].weight, 239.4);
  assert.ok(Math.abs(parsed.days["2026-12-06"].water - 500 / 29.5735295625) < 0.05);
  assert.ok(Math.abs(parsed.days["2026-12-06"].sleep - 6.5) < 0.02);
  assert.equal(parsed.days["2024-01-01"], undefined);
  assert.equal(parsed.workouts.length, 1);
  assert.equal(parsed.workouts[0].title, "CrossFit Excel");
  assert.equal(parsed.workouts[0].type, "crossfit");
  const zipped = zipSync({ "apple_health_export/export.xml": strToU8(xml), "export_cda.xml": strToU8("<nope/>") });
  const fromZip = await scanZipBuffer(zipped, "2026-09-08");
  assert.equal(fromZip.days["2026-12-06"].steps, 8000);
  assert.equal(fromZip.workouts[0].durationMin, 55);
});

test("weekly summary text includes the check-in numbers", () => {
  let state = defaultState();
  state = reducer(state, { type: "set-weight", date: "2026-12-06", weight: 240 });
  state = reducer(state, { type: "set-weight", date: "2026-12-05", weight: 240 });
  state = reducer(state, {
    type: "add-entry",
    date: "2026-12-06",
    entry: { id: "e1", name: "Yogurt bowl", meal: "breakfast", p: 29, c: 61, f: 12 },
  });
  state = reducer(state, { type: "set-health", date: "2026-12-06", field: "steps", value: 9000 });
  state = reducer(state, { type: "set-health", date: "2026-12-06", field: "sleep", value: 7.5 });
  const summary = weeklySummary(state, "2026-12-06");
  assert.equal(summary.avgWeight, 240);
  assert.equal(summary.workouts, 0);
  assert.match(summary.text, /Weight avg: 240\.0 lb/);
  assert.match(summary.text, /Steps avg: 9,000/);
  assert.match(summary.text, /Sleep avg: 7\.5 h/);
  assert.equal(sumEntries(getDay(state, "2026-12-06").entries).kcal, 468);
  const roundTrip = sanitize(state);
  assert.equal(roundTrip.days["2026-12-06"].entries[0].name, "Yogurt bowl");
  assert.equal(sanitize({ nope: true }), null);
});
