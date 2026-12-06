import assert from "node:assert/strict";
import test from "node:test";
import { compileProgram, cueSchedule, presetFromWod } from "../src/lib/gym-timer.js";
import { defaultState, reducer } from "../src/lib/model.js";
import { planDaily } from "../src/lib/wod/daily.js";
import { generateWod } from "../src/lib/wod/generate.js";
import { buildRoster, chooseFormat, limitedStations, teamNote } from "../src/lib/wod/partner.js";

const GEAR = {
  wall: true, floor: true, run: true, runCourse: "400", barbell: true, barbellMax: 300,
  dumbbells: [{ lb: 35, pair: true }], kettlebells: [], wallballs: [], sandbags: [],
  pullup: true, rower: true, box: true, bench: true,
};

test("empty rosters use Partner A and Partner B", () => {
  const roster = buildRoster({ user: { tier: "rx", sex: "male", lifts: { bench: 200 }, jesse: true }, crew: 2 });
  assert.deepEqual(roster.map((person) => person.name), ["Partner A", "Partner B"]);
  assert.equal(roster[1].tier, "intermediate");
  assert.equal(roster[0].lifts.bench, 200);
  assert.equal(roster[1].lifts.bench, undefined);
  const named = buildRoster({ user: { sex: "male" }, people: [{ name: "Alex" }, { name: "Sam", tier: "beginner", sex: "female" }], crew: 2 });
  assert.equal(named[0].name, "Alex");
  assert.equal(named[1].name, "Sam");
  assert.equal(named[1].tier, "beginner");
});

test("one station does not default to synchro", () => {
  assert.equal(limitedStations(GEAR), true);
  assert.equal(chooseFormat({ requested: "auto", equipment: GEAR, type: "amrap", focus: "full" }).id, "ygig");
  assert.equal(chooseFormat({ requested: "auto", equipment: GEAR, type: "amrap", focus: "engine" }).id, "relay");
  assert.equal(chooseFormat({ requested: "auto", equipment: GEAR, type: "hyrox", focus: "hyrox" }).id, "doubles");
  const bodyweight = { floor: true, wall: true, run: true };
  assert.equal(chooseFormat({ requested: "auto", equipment: bodyweight, type: "amrap", focus: "full" }).id, "synchro");
  const forced = chooseFormat({ requested: "synchro", equipment: GEAR, type: "amrap", focus: "full" });
  assert.equal(forced.id, "synchro");
  assert.equal(forced.alternateLimited, true);
});

test("partner volume is shared and the cap grows less than double", () => {
  const solo = generateWod({ equipment: GEAR, minutes: 20, type: "amrap", focus: "full", seed: 4, athlete: { sex: "male" } });
  const paired = generateWod({
    equipment: GEAR, minutes: 20, type: "amrap", focus: "full", seed: 4, crew: 2, partnerFormat: "split",
    people: [{ name: "Alex", tier: "rx", sex: "male" }, { name: "Sam", tier: "beginner", sex: "female", lifts: { bench: 100 } }],
    athlete: { sex: "male", jesse: true, lifts: { bench: 245 } },
  });
  assert.ok(paired.caps.intermediate > solo.caps.intermediate);
  assert.ok(paired.caps.intermediate < solo.caps.intermediate * 2);
  assert.match(paired.text, /Alex/);
  assert.match(paired.text, /Sam/);
  assert.match(teamNote(paired.roster), /Sam/);
  const move = paired.movements.find((item) => item.slots?.length > 1) || paired.movements[0];
  assert.equal(move.slots[0].name, "Alex");
  assert.equal(move.slots[1].name, "Sam");
  assert.notEqual(move.slots[0].tier, move.slots[1].tier);
});

test("weekend partner day can be turned off", () => {
  const on = planDaily({ days: {} }, "2026-12-06");
  const off = planDaily({ days: {} }, "2026-12-06", { partnerWeekends: false });
  assert.equal(on.partner, true);
  assert.equal(off.partner, false);
  const fresh = reducer(defaultState(), { type: "patch-settings", patch: {} });
  assert.equal(fresh.settings.partners.length, 0);
  const offSettings = reducer(defaultState(), { type: "patch-settings", patch: { partnerWeekends: false } });
  assert.equal(offSettings.settings.partnerWeekends, false);
});

test("interval timers call switch for the next partner", () => {
  const preset = presetFromWod({
    title: "Relay",
    partnerFormat: "relay",
    caps: { intermediate: 12 },
    roster: [{ name: "Partner A" }, { name: "Partner B" }],
    timer: "fortime",
  }, "intermediate");
  assert.equal(preset.switchCue, true);
  const program = compileProgram({ ...preset, leadIn: 0 });
  const work = program.segments.filter((segment) => segment.phase === "work");
  assert.equal(work[0].who, "Partner A");
  assert.equal(work[1].who, "Partner B");
  const said = cueSchedule(program).map((cue) => cue.say).filter(Boolean);
  assert.ok(said.some((line) => line.startsWith("switch")));
});
