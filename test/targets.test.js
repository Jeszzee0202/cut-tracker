import assert from "node:assert/strict";
import test from "node:test";
import { defaultState, weeklyLossLbs } from "../src/lib/model.js";
import { buildPlan, mifflinStJeor } from "../src/lib/targets.js";

test("Mifflin-St Jeor matches the standard male and female equations", () => {
  const male = mifflinStJeor({ sex: "male", age: 30, heightCm: 180, weightKg: 80 });
  assert.equal(male, 1780);
  const female = mifflinStJeor({ sex: "female", age: 30, heightCm: 180, weightKg: 80 });
  assert.equal(female, 1614);
});

test("a cut splits training and rest around maintenance", () => {
  const plan = buildPlan({
    sex: "male",
    age: 30,
    heightCm: 180,
    weightLb: 80 * 2.2046226218,
    activity: "moderate",
    trainingDays: 4,
    goal: "cut",
    goalWeightLb: 170,
    rateLb: 0.5,
  });
  assert.equal(plan.bmr, 1780);
  assert.ok(plan.training.kcal > plan.rest.kcal);
  assert.equal(plan.training.p, 170);
  assert.equal(plan.rest.p, 170);
  assert.ok(plan.training.f * 9 < plan.training.kcal * 0.35);
  assert.ok(plan.average < plan.maintenance);
});

test("Jesse's default week is unchanged", () => {
  const settings = defaultState().settings;
  assert.equal(settings.goalWeight, 225);
  assert.equal(settings.training.kcal, 2850);
  assert.equal(settings.profile, undefined);
  assert.ok(Math.abs(weeklyLossLbs(settings) - 2930 / 3500) < 1e-9);
});
