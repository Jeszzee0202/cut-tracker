import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  dedupePrs,
  parseBarbellMaxes,
  parseLogbook,
  parsePersonalRecords,
  parsePrCsv,
  parseWorkoutLog,
} from "../src/lib/sugarwod-parse.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "data", "sugarwod");
const logbook = path.join(source, "logbook");

const files = (await readdir(logbook)).filter((name) => name.endsWith(".txt")).sort();
const workouts = [];
for (const file of files) {
  const text = await readFile(path.join(logbook, file), "utf8");
  workouts.push(...parseLogbook(text));
}

const prs = dedupePrs([
  ...parsePrCsv(await readFile(path.join(source, "prs_all.csv"), "utf8")),
  ...parsePrCsv(await readFile(path.join(source, "sugarwod_prs_export_raw.csv"), "utf8")),
]);
const barbellMaxes = parseBarbellMaxes(await readFile(path.join(source, "barbell_maxes.md"), "utf8"));
const personalRecords = parsePersonalRecords(
  await readFile(path.join(source, "personal_records.md"), "utf8"),
);
const months = parseWorkoutLog(await readFile(path.join(source, "workout_log.md"), "utf8"));

const dates = workouts.map((workout) => workout.date).sort();
const seed = {
  source: "CrossFit Excel (SugarWOD)",
  workoutCount: workouts.length,
  prCount: prs.length,
  dateStart: dates[0] || null,
  dateEnd: dates[dates.length - 1] || null,
  workouts,
  prs,
  barbellMaxes,
  personalRecords,
  months,
};

const outDir = path.join(root, "src", "data");
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "sugarwod.json"), `${JSON.stringify(seed)}\n`);
console.log(
  `SugarWOD seed: ${workouts.length} workouts, ${prs.length} PRs, ${barbellMaxes.length} lifts, ${months.length} months`,
);
