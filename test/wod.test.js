import assert from "node:assert/strict";
import test from "node:test";
import { JESSE_ATHLETE } from "../src/data/jesse-athlete.js";
import { generateWod } from "../src/lib/wod/generate.js";
import { buildStrength } from "../src/lib/wod/lifts.js";
import { LOCATION_PRESETS, cloneGear } from "../src/lib/wod/locations.js";

const travel = LOCATION_PRESETS.find((preset) => preset.id === "travel").equipment;
const home = LOCATION_PRESETS.find((preset) => preset.id === "home").equipment;

test("a 5x3 at 80% of Jesse's back squat is 250", () => {
  const strength = buildStrength({ id: "backSquat", name: "Back squat" }, "moderate", 310);
  assert.equal(strength.load, 250);
  assert.equal(strength.percent, 80);
  assert.match(strength.line, /5 x 3 @ 250 lb/);
});

test("home equipment never programs a ski or a sled", () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const wod = generateWod({
      equipment: home,
      minutes: 20,
      type: "amrap",
      focus: "full",
      intensity: "moderate",
      seed,
      athlete: JESSE_ATHLETE,
    });
    assert.equal(wod.error, undefined);
    assert.ok(wod.movements.every((movement) => movement.id !== "ski" && movement.id !== "sled-push"));
    assert.ok(wod.movements.every((movement) => movement.name && movement.name.length > 2));
    assert.ok(wod.movements.every((movement) => movement.tiers.beginner.text && movement.tiers.rx.text));
  }
});

test("travel stays bodyweight and a lock survives shuffle", () => {
  const first = generateWod({
    equipment: travel,
    minutes: 20,
    type: "amrap",
    focus: "full",
    intensity: "moderate",
    seed: 3,
    locks: { 0: "burpee" },
    athlete: { lifts: {}, sex: "male" },
  });
  const second = generateWod({
    equipment: travel,
    minutes: 20,
    type: "amrap",
    focus: "full",
    intensity: "moderate",
    seed: 9,
    locks: { 0: "burpee" },
    athlete: { lifts: {}, sex: "male" },
  });
  assert.equal(first.movements[0].id, "burpee");
  assert.equal(second.movements[0].id, "burpee");
  assert.ok(first.movements.every((movement) => !movement.tiers.rx.load));
});

test("three grip-heavy movements are not programmed in a row", () => {
  const gym = cloneGear(LOCATION_PRESETS.find((preset) => preset.id === "crossfit").equipment);
  for (let seed = 1; seed <= 20; seed += 1) {
    const wod = generateWod({
      equipment: gym,
      minutes: 30,
      type: "chipper",
      focus: "full",
      intensity: "hard",
      seed,
      athlete: JESSE_ATHLETE,
    });
    let run = 0;
    for (const movement of wod.movements) {
      run = (movement.grip || 0) >= 2 ? run + 1 : 0;
      assert.ok(run < 3, wod.movements.map((item) => item.id).join(","));
    }
  }
});

test("without a 1RM, thrusters use the standard RX load", () => {
  const wod = generateWod({
    equipment: { ...cloneGear(home), rower: false, bike: false, run: true, barbell: true, pullup: true, box: true },
    minutes: 20,
    type: "amrap",
    focus: "full",
    intensity: "moderate",
    seed: 4,
    locks: { 1: "thruster" },
    athlete: { lifts: {}, sex: "male", gymnastics: {} },
  });
  const thruster = wod.movements.find((movement) => movement.id === "thruster");
  assert.ok(thruster);
  assert.equal(thruster.tiers.rx.load, "95 lb");
  assert.equal(thruster.tiers.intermediate.load, "65 lb");
  assert.equal(thruster.jesse, "");
});

test("a single owned dumbbell is reused and the reps change", () => {
  const equipment = cloneGear({
    ...home,
    dumbbells: [{ lb: 35, pair: true }],
    kettlebells: [],
    barbell: false,
  });
  const wod = generateWod({
    equipment,
    minutes: 20,
    type: "amrap",
    focus: "full",
    intensity: "moderate",
    seed: 2,
    locks: { 0: "db-snatch" },
    athlete: { lifts: {}, sex: "male" },
  });
  const snatch = wod.movements[0];
  assert.match(snatch.tiers.rx.load, /35 lb/);
  assert.match(snatch.tiers.beginner.load, /35 lb/);
  assert.match(snatch.tiers.beginner.text, /3-second lower/);
});

test("barbell loads stay under the plates on hand, and Jesse gets a percent line", () => {
  const equipment = cloneGear({ ...home, barbell: true, barbellMax: 95 });
  const wod = generateWod({
    equipment,
    minutes: 20,
    type: "amrap",
    focus: "full",
    intensity: "moderate",
    seed: 4,
    locks: { 1: "thruster" },
    athlete: { ...JESSE_ATHLETE, jesse: true },
  });
  const thruster = wod.movements.find((movement) => movement.id === "thruster");
  for (const tier of ["beginner", "intermediate", "rx"]) {
    const load = Number.parseInt(thruster.tiers[tier].load, 10);
    assert.ok(load <= 95);
  }
  assert.match(thruster.jesse, /% of 135/);
});

test("a recent movement is less likely than a fresh one", () => {
  let recentHits = 0;
  for (let seed = 1; seed <= 15; seed += 1) {
    const wod = generateWod({
      equipment: home,
      minutes: 20,
      type: "amrap",
      focus: "engine",
      intensity: "moderate",
      seed,
      recentText: "row calories yesterday",
      athlete: JESSE_ATHLETE,
    });
    if (wod.movements.some((movement) => movement.id === "row")) recentHits += 1;
  }
  assert.ok(recentHits < 12);
});
