import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  foodsFromTable,
  genericWorkoutsFromTable,
  mergeFoods,
  mergePrs,
  mergeWorkouts,
  parseTable,
  sugarwodPrsFromTable,
  sugarwodWorkoutsFromTable,
} from "../src/lib/importers.js";
import { defaultState, getDay } from "../src/lib/model.js";

test("SugarWOD workout CSV maps score, RX, and does not duplicate", () => {
  const table = parseTable(`Date,Title,Description,Score,Score Type,Rx,Notes
2026-11-01,Fran,21-15-9 thrusters and pull-ups,4:51,Time,Scaled,Jumping pull-ups
2026-11-02,Back Squat 5x5,,255,Load,RX,
`);
  const parsed = sugarwodWorkoutsFromTable(table);
  assert.equal(parsed.workouts.length, 2);
  assert.equal(parsed.workouts[0].scoreType, "time");
  assert.equal(parsed.workouts[0].scaling, "scaled");
  assert.equal(parsed.workouts[1].scaling, "rx");
  const first = mergeWorkouts(defaultState(), parsed.workouts, "sugarwod-csv");
  assert.equal(first.summary.added, 2);
  assert.equal(getDay(first.state, "2026-11-01").workouts[0].source, "sugarwod-csv");
  assert.equal(getDay(first.state, "2026-11-01").type, "training");
  const second = mergeWorkouts(first.state, parsed.workouts, "sugarwod-csv");
  assert.equal(second.summary.added, 0);
  assert.equal(second.summary.duplicates, 2);
});

test("SugarWOD PR CSV accepts the attached export headers", async () => {
  const text = await readFile("data/sugarwod/prs_all.csv", "utf8");
  const parsed = sugarwodPrsFromTable(parseTable(text));
  assert.ok(parsed.prs.length >= 60);
  const fran = parsed.prs.find((pr) => pr.name === "Fran");
  assert.equal(fran.date, "2026-10-26");
  assert.equal(fran.result, "4:51");
  const merged = mergePrs(defaultState(), parsed.prs);
  assert.equal(merged.summary.added + merged.summary.duplicates, parsed.prs.length);
  assert.ok(merged.summary.added >= 60);
  assert.equal(mergePrs(merged.state, parsed.prs).summary.added, 0);
});

test("MyFitnessPal nutrition rows become meal foods", () => {
  const table = parseTable(`Date,Meal,Food Name,Calories,Carbohydrates (g),Fat (g),Protein (g)
12/1/2026,Breakfast,Oats,300,40,8,12
12/1/2026,Lunch,Chicken rice,700,80,18,55
`);
  const parsed = foodsFromTable(table);
  assert.equal(parsed.foods[0].date, "2026-12-01");
  assert.equal(parsed.foods[0].meal, "breakfast");
  assert.equal(parsed.foods[0].p, 12);
  assert.equal(parsed.foods[1].meal, "lunch");
  const merged = mergeFoods(defaultState(), parsed.foods);
  assert.equal(merged.summary.added, 2);
  assert.equal(mergeFoods(merged.state, parsed.foods).summary.duplicates, 2);
});

test("generic workout columns can be remapped", () => {
  const table = parseTable("When\tSession\tOutcome\tComment\n2026-12-05\tEasy row\t8:42\tSmooth");
  const parsed = genericWorkoutsFromTable(table, { date: "When", title: "Session", score: "Outcome", notes: "Comment" });
  assert.equal(parsed.workouts[0].title, "Easy row");
  assert.equal(parsed.workouts[0].scoreType, "time");
  assert.equal(parsed.workouts[0].notes, "Smooth");
});
