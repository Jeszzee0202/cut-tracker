import assert from "node:assert/strict";
import test from "node:test";
import { compileProgram, cuesDue, cueSchedule, defaultConfig, formatClock, positionAt, resultScore } from "../src/lib/gym-timer.js";

test("AMRAP counts down after the lead-in and ends on the cap", () => {
  const program = compileProgram({ ...defaultConfig("amrap"), cap: 12 * 60, leadIn: 10 });
  assert.equal(positionAt(program, 0).phase, "lead");
  assert.equal(formatClock(positionAt(program, 0).display), "0:10");
  const work = positionAt(program, 10);
  assert.equal(work.phase, "work");
  assert.equal(formatClock(work.display), "12:00");
  const late = positionAt(program, 10 + 90.4);
  assert.equal(late.phase, "work");
  assert.ok(Math.abs(late.remaining - 629.6) < 0.05);
  assert.equal(positionAt(program, 10 + 12 * 60).done, true);
});

test("Tabata is 8 rounds of work and rest", () => {
  const program = compileProgram({ mode: "tabata", work: 20, rest: 10, rounds: 8, leadIn: 0 });
  const work = program.segments.filter((segment) => segment.phase === "work");
  const rest = program.segments.filter((segment) => segment.phase === "rest");
  assert.equal(work.length, 8);
  assert.equal(rest.length, 8);
  assert.equal(positionAt(program, 20).phase, "rest");
  assert.equal(positionAt(program, 25).phase, "rest");
  assert.equal(positionAt(program, 30).phase, "work");
  assert.equal(positionAt(program, 30).round, 2);
});

test("custom blocks chain and EMOM rounds stay on the timestamp", () => {
  const intervals = compileProgram({
    mode: "intervals",
    leadIn: 0,
    blocks: [{ work: 180, rest: 60, rounds: 3 }, { work: 60, rest: 30, rounds: 2 }],
  });
  assert.equal(intervals.total, 3 * 240 + 2 * 90);
  assert.equal(positionAt(intervals, 3 * 240).round, 4);
  const emom = compileProgram({ mode: "emom", every: 120, rounds: 4, leadIn: 0 });
  assert.equal(positionAt(emom, 130).round, 2);
  assert.equal(Math.round(positionAt(emom, 130).remaining), 110);
});

test("a long background gap does not replay every beep", () => {
  const program = compileProgram({ mode: "tabata", work: 20, rest: 10, rounds: 8, leadIn: 10 });
  const due = cuesDue(cueSchedule(program), 0, 40);
  assert.equal(due.length, 1);
});

test("AMRAP result keeps rounds and reps", () => {
  const score = resultScore({ mode: "amrap", cap: 600, leadIn: 10 }, 130, 7, 4);
  assert.equal(score.score, "7+4");
  assert.equal(score.scoreType, "rounds");
});
