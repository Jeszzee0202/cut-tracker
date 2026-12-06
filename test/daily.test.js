import assert from "node:assert/strict";
import test from "node:test";
import { defaultState, reducer } from "../src/lib/model.js";
import { chooseDailyLocation, dailySeed, loggedClass, planDaily } from "../src/lib/wod/daily.js";

test("the same date and location always build the same seed", () => {
  assert.equal(dailySeed("2026-12-06", "garage", 0), dailySeed("2026-12-06", "garage", 0));
  assert.notEqual(dailySeed("2026-12-06", "garage", 0), dailySeed("2026-12-07", "garage", 0));
  assert.notEqual(dailySeed("2026-12-06", "garage", 0), dailySeed("2026-12-06", "garage", 1));
});

test("a leg day pushes the next suggestion off legs", () => {
  const plan = planDaily({
    days: {
      "2026-12-06": {
        workouts: [{ title: "Back squat 5x3", description: "heavy squats and lunges", rpe: 7, durationMin: 40 }],
      },
    },
  }, "2026-12-07");
  assert.equal(plan.focus, "upper");
  assert.equal(plan.recovery, false);
});

test("three hard days become an easy recovery suggestion", () => {
  const days = {};
  for (const date of ["2026-12-04", "2026-12-05", "2026-12-06"]) {
    days[date] = { workouts: [{ title: "Chipper", description: "chipper", rpe: 9, durationMin: 40 }] };
  }
  const plan = planDaily({ days }, "2026-12-07");
  assert.equal(plan.recovery, true);
  assert.equal(plan.intensity, "easy");
});

test("short sleep suggests recovery", () => {
  const plan = planDaily({
    days: { "2026-12-05": { health: { sleep: 5 }, workouts: [] } },
  }, "2026-12-06");
  assert.equal(plan.recovery, true);
  assert.match(plan.reason, /Sleep/);
});

test("a suggested day type stays unlocked", () => {
  const start = defaultState();
  const next = reducer(start, { type: "suggest-type", date: "2026-12-07", dayType: "rest" });
  assert.equal(next.days["2026-12-07"].type, "rest");
  assert.equal(next.days["2026-12-07"].typeLock, false);
  const locked = reducer(next, { type: "set-type", date: "2026-12-07", dayType: "training" });
  const kept = reducer(locked, { type: "suggest-type", date: "2026-12-07", dayType: "rest" });
  assert.equal(kept.days["2026-12-07"].type, "training");
  assert.equal(kept.days["2026-12-07"].typeLock, true);
});

test("Jesse stays in the garage until a class is logged", () => {
  const ids = ["garage", "home", "crossfit"];
  assert.equal(chooseDailyLocation({ fresh: false, logged: false, chosen: "", ids }), "garage");
  assert.equal(chooseDailyLocation({ fresh: false, logged: true, chosen: "", ids }), "crossfit");
  assert.equal(chooseDailyLocation({ fresh: true, logged: false, chosen: "", ids }), "home");
  assert.equal(chooseDailyLocation({ fresh: false, logged: false, chosen: "hotel", ids: [...ids, "hotel"] }), "hotel");
  assert.equal(loggedClass({ workouts: [{ source: "daily", type: "crossfit" }] }), false);
  assert.equal(loggedClass({ workouts: [{ source: "sugarwod", type: "crossfit" }] }), true);
});
