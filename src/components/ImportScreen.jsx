import { useRef, useState } from "react";
import { useCut } from "../context.js";
import {
  foodsFromTable,
  genericWorkoutsFromTable,
  guessMapping,
  mergeBackup,
  mergeFoods,
  mergePrs,
  mergeWorkouts,
  parseTable,
  sugarwodPrsFromTable,
  sugarwodWorkoutsFromTable,
} from "../lib/importers.js";
import { addDays, fmt, todayISO } from "../lib/model.js";

const OPTIONS = [
  {
    id: "sugarwod",
    title: "SugarWOD workouts",
    tip: "In SugarWOD, export workouts or results as CSV. On iPhone, save that file in Files, then choose it here.",
    accept: ".csv,.tsv,.txt,text/csv",
    fields: ["date", "title", "description", "score", "scoreType", "scaling", "notes"],
  },
  {
    id: "prs",
    title: "SugarWOD PRs",
    tip: "Export personal records or barbell lifts from SugarWOD. A header like PR / Workout, Date, Notes, Result is enough.",
    accept: ".csv,.tsv,.txt,text/csv",
    fields: ["prName", "date", "notes", "prResult"],
  },
  {
    id: "health",
    title: "Apple Health",
    tip: "Open Health, tap your photo, then Export All Health Data. Share the zip or export.xml to Files and pick it here.",
    accept: ".zip,.xml,application/zip,text/xml",
  },
  {
    id: "mfp",
    title: "MyFitnessPal",
    tip: "On the MyFitnessPal website, open Settings, Export Information, and download the Nutrition CSV. Save it to Files.",
    accept: ".csv,.tsv,.txt,text/csv",
    fields: ["date", "food", "meal", "kcal", "protein", "carbs", "fat"],
  },
  {
    id: "generic-food",
    title: "Food spreadsheet",
    tip: "Use any CSV with a date and macros. You'll match the columns before anything is saved.",
    accept: ".csv,.tsv,.txt,text/csv",
    fields: ["date", "food", "meal", "kcal", "protein", "carbs", "fat"],
    map: true,
  },
  {
    id: "generic-workout",
    title: "Workout spreadsheet",
    tip: "Use a CSV with one workout per row. You'll match date, name, score, and notes.",
    accept: ".csv,.tsv,.txt,text/csv",
    fields: ["date", "title", "score", "notes"],
    map: true,
  },
  {
    id: "json",
    title: "Cut Tracker backup",
    tip: "Choose a JSON file from Settings → Export JSON on this app. Import merges it and skips rows already here.",
    accept: ".json,application/json",
  },
];

const FIELD_LABELS = {
  date: "Date",
  title: "Workout",
  description: "Description",
  score: "Score",
  scoreType: "Score type",
  scaling: "RX / scaled",
  notes: "Notes",
  food: "Food",
  meal: "Meal",
  kcal: "Calories",
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
  prName: "Lift or workout",
  prResult: "Result",
};

export function ImportScreen({ onClose }) {
  const { state, dispatch, notify, previewHealth } = useCut();
  const [option, setOption] = useState(null);
  const [table, setTable] = useState(null);
  const [mapping, setMapping] = useState(null);
  const [preview, setPreview] = useState(null);
  const [last90, setLast90] = useState(true);
  const [healthPreview, setHealthPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  function reset() {
    setOption(null);
    setTable(null);
    setMapping(null);
    setPreview(null);
    setHealthPreview(null);
  }

  async function onFile(file) {
    if (!option || !file) return;
    if (option.id === "health") {
      setBusy(true);
      try {
        const result = await previewHealth(file, last90);
        setHealthPreview(result);
      } catch (error) {
        notify(error.message || "Couldn't read that health export.");
      } finally {
        setBusy(false);
      }
      return;
    }
    const text = await file.text();
    if (option.id === "json") {
      try {
        const raw = JSON.parse(text);
        const result = mergeBackup(state, raw);
        if (!result) {
          notify("That file isn't a Cut Tracker backup.");
          return;
        }
        setPreview({ kind: "json", result, lines: jsonLines(result.summary) });
      } catch {
        notify("Couldn't read that JSON file.");
      }
      return;
    }
    const parsed = parseTable(text);
    if (parsed.headers.length < 2) {
      notify("That file needs a header row and at least one column.");
      return;
    }
    const guessed = guessMapping(parsed.headers, option.fields);
    setTable(parsed);
    setMapping(guessed);
    if (!option.map && requiredReady(option.id, guessed)) setPreview(buildPreview(option.id, parsed, guessed, state));
  }

  function apply() {
    if (healthPreview) {
      dispatch({ type: "replace", state: healthPreview.state });
      notify(`Imported Apple Health · ${healthPreview.summary.days} days`);
      reset();
      return;
    }
    if (!preview?.result) return;
    dispatch({ type: "replace", state: preview.result.state });
    notify("Import merged");
    reset();
  }

  return (
    <div className="import-screen">
      <header className="page-head">
        <div>
          <h1>Import data</h1>
          <p>Parsed on this phone. Nothing is uploaded.</p>
        </div>
        <button type="button" className="text-btn" onClick={onClose}>Close</button>
      </header>
      {!option ? OPTIONS.map((item) => (
        <section className="card" key={item.id}>
          <div className="card-title">{item.title}</div>
          <p className="fine">{item.tip}</p>
          <button type="button" className="btn primary wide" onClick={() => { setOption(item); setTimeout(() => inputRef.current?.click(), 0); }}>Choose file</button>
        </section>
      )) : null}
      <input ref={inputRef} type="file" hidden accept={option?.accept || ""} onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) onFile(file);
      }} />
      {option && !preview && !healthPreview ? (
        <section className="card">
          <div className="card-title">{option.title}</div>
          <p className="fine">{option.tip}</p>
          {option.id === "health" ? (
            <label className="check">
              <input type="checkbox" checked={last90} onChange={(event) => setLast90(event.target.checked)} />
              Last 90 days only
            </label>
          ) : null}
          <button type="button" className="btn primary wide" onClick={() => inputRef.current?.click()} disabled={busy}>{busy ? "Reading…" : "Choose file"}</button>
          {table && mapping ? (
            <>
              <div className="field">
                <span>Match columns</span>
                {option.fields.map((field) => (
                  <label className="map-row" key={field}>
                    <span>{FIELD_LABELS[field]}</span>
                    <select value={mapping[field] || ""} onChange={(event) => setMapping({ ...mapping, [field]: event.target.value })}>
                      <option value="">Skip</option>
                      {table.headers.map((header) => <option key={header} value={header}>{header}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              <button type="button" className="btn primary wide" onClick={() => setPreview(buildPreview(option.id, table, mapping, state))}>Preview</button>
            </>
          ) : null}
          <button type="button" className="btn ghost wide" onClick={reset}>Back</button>
        </section>
      ) : null}
      {preview ? (
        <section className="card">
          <div className="card-title">Preview</div>
          {preview.lines.map((line) => <p key={line}>{line}</p>)}
          {preview.rows?.length ? (
            <div className="preview-list">
              {preview.rows.map((row) => <p key={row} className="fine">{row}</p>)}
            </div>
          ) : null}
          <button type="button" className="btn primary wide" onClick={apply}>Merge into this phone</button>
          <button type="button" className="btn ghost wide" onClick={reset}>Cancel</button>
        </section>
      ) : null}
      {healthPreview ? (
        <section className="card">
          <div className="card-title">Apple Health preview</div>
          <p>{healthPreview.summary.days} days · {healthPreview.summary.workoutsAdded} workouts · {healthPreview.summary.workoutsDuplicate} duplicates skipped</p>
          <p className="fine">Steps {healthPreview.summary.steps} · water {healthPreview.summary.water} · sleep {healthPreview.summary.sleep} · resting HR {healthPreview.summary.restingHr} · weigh-ins {healthPreview.summary.weights}</p>
          {healthPreview.summary.from ? <p className="fine">{healthPreview.summary.from} through {healthPreview.summary.to}</p> : null}
          <button type="button" className="btn primary wide" onClick={apply}>Merge into this phone</button>
          <button type="button" className="btn ghost wide" onClick={reset}>Cancel</button>
        </section>
      ) : null}
    </div>
  );
}

function requiredReady(id, mapping) {
  if (id === "sugarwod") return mapping.date && mapping.title;
  if (id === "prs") return mapping.prName && mapping.date && mapping.prResult;
  if (id === "mfp") return mapping.date && (mapping.kcal || mapping.protein || mapping.carbs || mapping.fat);
  return false;
}

function buildPreview(id, table, mapping, state) {
  if (id === "sugarwod") {
    const parsed = sugarwodWorkoutsFromTable(table, mapping);
    const result = mergeWorkouts(state, parsed.workouts, "sugarwod-csv");
    return {
      kind: id,
      result,
      lines: [`${count(parsed.workouts.length, "workout")} read`, `${result.summary.added} new`, `${result.summary.duplicates} already on this phone`, parsed.skipped.length ? `${count(parsed.skipped.length, "row")} skipped` : ""],
      rows: parsed.workouts.slice(0, 6).map((workout) => `${workout.date} · ${workout.title} · ${workout.score || "no score"}${workout.scaling ? ` · ${workout.scaling}` : ""}`),
    };
  }
  if (id === "prs") {
    const parsed = sugarwodPrsFromTable(table, mapping);
    const result = mergePrs(state, parsed.prs);
    return {
      kind: id,
      result,
      lines: [`${count(parsed.prs.length, "PR")} read`, `${result.summary.added} new`, `${result.summary.duplicates} already saved`],
      rows: parsed.prs.slice(0, 6).map((pr) => `${pr.date} · ${pr.name} · ${pr.result}`),
    };
  }
  if (id === "mfp" || id === "generic-food") {
    const parsed = foodsFromTable(table, mapping);
    const result = mergeFoods(state, parsed.foods);
    return {
      kind: id,
      result,
      lines: [`${count(parsed.foods.length, "row")} read`, `${count(result.summary.added, "food")} on ${count(result.summary.days, "day")}`, `${count(result.summary.duplicates, "duplicate")} skipped`, parsed.skipped.length ? `${count(parsed.skipped.length, "row")} skipped` : ""],
      rows: parsed.foods.slice(0, 6).map((food) => `${food.date} · ${food.name} · ${fmt(food.kcal)} kcal`),
    };
  }
  const parsed = genericWorkoutsFromTable(table, mapping);
  const result = mergeWorkouts(state, parsed.workouts, "other");
  return {
    kind: id,
    result,
    lines: [`${count(parsed.workouts.length, "workout")} read`, `${result.summary.added} new`, `${count(result.summary.duplicates, "duplicate")} skipped`],
    rows: parsed.workouts.slice(0, 6).map((workout) => `${workout.date} · ${workout.title} · ${workout.score || "no score"}`),
  };
}

function count(n, word) {
  const plural = word === "PR" ? "PRs" : `${word}s`;
  return `${n} ${n === 1 ? word : plural}`;
}

function jsonLines(summary) {
  return [
    count(summary.foods, "food"),
    count(summary.workouts, "workout"),
    count(summary.prs, "PR"),
    `${count(summary.customFoods, "custom food")}`,
    `${count(summary.foodDuplicates + summary.workoutDuplicates, "duplicate")} skipped`,
  ];
}

export function Onboarding({ onImport, onDone }) {
  const [step, setStep] = useState(0);
  if (step === 1) return <ImportScreen onClose={onDone} />;
  return (
    <div className="import-screen">
      <header className="page-head">
        <div>
          <h1>Cut Tracker</h1>
          <p>Macros, weigh-ins, and workouts stay on this phone.</p>
        </div>
      </header>
      <section className="card">
        <div className="card-title">Training day</div>
        <p className="stat-value display" style={{ color: "var(--orange)" }}>2,850</p>
        <p className="fine">200p · 345c · 75f. Rest days are 2,400.</p>
      </section>
      <section className="card">
        <div className="card-title">Bring your history</div>
        <p className="fine">SugarWOD, Apple Health, MyFitnessPal, or a spreadsheet. Parsing happens here, then you can skip anything you don't have.</p>
      </section>
      <button type="button" className="btn primary wide" onClick={() => setStep(1)}>Import data</button>
      <button type="button" className="btn ghost wide" onClick={onDone}>Skip for now</button>
      <p className="fine">Today is {todayISO()}. The 7-day average is the weekly check-in, and the goal starts at 225 lb.</p>
    </div>
  );
}

export function since90() {
  return addDays(todayISO(), -89);
}
