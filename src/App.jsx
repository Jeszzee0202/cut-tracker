import { useEffect, useReducer, useRef, useState } from "react";
import { LookupAdd } from "./components/FoodSheet.jsx";
import { ConfirmSheet, FoodForm, WorkoutForm } from "./components/Forms.jsx";
import { FreshOnboarding } from "./components/FreshOnboarding.jsx";
import { ImportScreen } from "./components/ImportScreen.jsx";
import { JesseOnboarding } from "./components/JesseOnboarding.jsx";
import { CutContext } from "./context.js";
import seed from "./data/seed.js";
import { History } from "./screens/History.jsx";
import { Plan } from "./screens/Plan.jsx";
import { Settings } from "./screens/Settings.jsx";
import { Today } from "./screens/Today.jsx";
import { Train } from "./screens/Train.jsx";
import {
  FRESH,
  STORAGE_KEY,
  addDays,
  loadInitial,
  mergeHealth,
  mergeSugarwod,
  reducer,
  sanitize,
  todayISO,
  uid,
} from "./lib/model.js";

const TABS = [
  ["today", "Today", TodayIcon],
  ["train", "Train", TrainIcon],
  ["history", "History", HistoryIcon],
  ["plan", "Plan", PlanIcon],
  ["settings", "Settings", SettingsIcon],
];

export default function App() {
  const [state, dispatch] = useReducer(reducer, seed, loadInitial);
  const [tab, setTab] = useState("today");
  const [date, setDate] = useState(() => todayISO());
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState(null);
  const [healthJob, setHealthJob] = useState(null);
  const [healthSummary, setHealthSummary] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const stateRef = useRef(state);
  const toastTimer = useRef(null);
  stateRef.current = state;
  const today = todayISO();

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  function notify(message, undo) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = setTimeout(() => setToast(null), undo ? 4600 : 2600);
  }

  function commit(action, message) {
    const snapshot = message ? structuredClone(stateRef.current) : null;
    dispatch(action);
    if (message) notify(message, () => dispatch({ type: "replace", state: snapshot }));
  }

  function openDay(iso) {
    setDate(iso);
    setTab("today");
    setSheet(null);
  }

  function loadSugarwod() {
    if (FRESH) return;
    const snapshot = structuredClone(stateRef.current);
    const { state: next, added } = mergeSugarwod(stateRef.current, seed);
    dispatch({ type: "replace", state: next });
    notify(added ? `Loaded ${added} CrossFit Excel workouts` : "SugarWOD history already loaded", () => {
      dispatch({ type: "replace", state: snapshot });
    });
  }

  function readHealth(file, last90) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL("./health-worker.js", import.meta.url), { type: "module" });
      const since = last90 ? addDays(today, -89) : null;
      worker.onmessage = (event) => {
        const message = event.data;
        if (message.type === "progress") setHealthJob({ bytes: message.bytes || 0, records: message.records || 0 });
        if (message.type === "error") {
          setHealthJob(null);
          worker.terminate();
          reject(new Error(message.message));
        }
        if (message.type === "done") {
          setHealthJob(null);
          worker.terminate();
          resolve(mergeHealth(stateRef.current, message.payload));
        }
      };
      worker.onerror = () => {
        setHealthJob(null);
        worker.terminate();
        reject(new Error("Couldn't read that health export."));
      };
      worker.postMessage({ file, since });
    });
  }

  async function importHealth(file, last90) {
    const snapshot = structuredClone(stateRef.current);
    setTab("settings");
    try {
      const result = await readHealth(file, last90);
      dispatch({ type: "replace", state: result.state });
      setHealthSummary(result.summary);
      notify(`Imported ${result.summary.workoutsAdded} workouts · ${result.summary.days} days`, () => {
        dispatch({ type: "replace", state: snapshot });
        setHealthSummary(null);
      });
    } catch (error) {
      notify(error.message || "Couldn't read that health export.");
    }
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(stateRef.current, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${FRESH ? "macro-tracker" : "cut-tracker"}-${today}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify("Backup downloaded");
  }

  async function importJson(file) {
    try {
      const clean = sanitize(JSON.parse(await file.text()));
      if (!clean) {
        notify(FRESH ? "That file isn't a Macro Tracker backup." : "That file isn't a Cut Tracker backup.");
        return;
      }
      const snapshot = structuredClone(stateRef.current);
      dispatch({ type: "replace", state: clean });
      notify("Backup imported", () => dispatch({ type: "replace", state: snapshot }));
    } catch {
      notify("Couldn't read that JSON file.");
    }
  }

  function saveFood(foodDate, food) {
    const entry = {
      id: food.id || uid(),
      name: food.name,
      meal: food.meal,
      p: food.p,
      c: food.c,
      f: food.f,
    };
    if (food.id) commit({ type: "update-entry", date: foodDate, entry }, "Food updated");
    else {
      commit({
        type: "log-food",
        date: foodDate,
        entry,
        quick: food.saveQuick ? { id: uid(), name: food.name, detail: "Custom", p: food.p, c: food.c, f: food.f, meal: food.meal } : null,
        memory: food.memory || null,
      }, `Added ${food.name}`);
    }
    setSheet(null);
  }

  function saveWorkout(nextDate, workout) {
    const saved = { ...workout, id: workout.id || uid() };
    const isNew = !workout.id;
    commit({
      type: "save-workout",
      previousDate: isNew ? null : sheet?.date,
      date: nextDate,
      workout: saved,
    }, isNew ? `Logged ${saved.title}` : "Workout updated");
    setDate(nextDate);
    setSheet(null);
  }

  const api = {
    state,
    dispatch,
    date,
    setDate,
    today,
    tab,
    setTab,
    commit,
    notify,
    openDay,
    openWorkout: (workoutDate, workout = null) => setSheet({ type: "workout", date: workoutDate || date, workout }),
    openFood: (foodDate, entry, meal) => setSheet({ type: "food", date: foodDate, entry, meal }),
    loadSugarwod,
    importHealth,
    exportData,
    importJson,
    confirmReset: () => setSheet({
      type: "confirm",
      title: "Erase everything?",
      body: FRESH
        ? "This removes meals, weigh-ins, health logs, and workouts stored on this phone."
        : "This removes meals, weigh-ins, health logs, and workouts stored on this phone. The SugarWOD history can be loaded again.",
      confirm: "Erase data",
      tone: "danger",
      action: () => {
        dispatch({ type: "reset" });
        setHealthSummary(null);
        setSheet(null);
        notify("Data erased");
      },
    }),
    healthJob,
    healthSummary,
    openImport: () => setImportOpen(true),
    previewHealth: (file, last90) => readHealth(file, last90),
  };

  const Screen = { today: Today, train: Train, history: History, plan: Plan, settings: Settings }[tab];

  return (
    <CutContext.Provider value={api}>
      <div className="app">
        {!state.onboarded ? (
          <main>
            {FRESH ? (
              <FreshOnboarding onDone={(payload) => dispatch({ type: "finish-onboarding", ...payload })} />
            ) : (
              <JesseOnboarding onDone={() => dispatch({ type: "set-onboarded" })} />
            )}
          </main>
        ) : (
          <main>
            <Screen />
          </main>
        )}
        {state.onboarded ? <nav className="tabbar">
          {TABS.map(([id, label, Icon]) => (
            <button type="button" key={id} className={tab === id ? "tab on" : "tab"} onClick={() => setTab(id)}>
              <Icon />
              <span>{label}</span>
            </button>
          ))}
        </nav> : null}
        {toast ? (
          <div className="toast" role="status">
            <span>{toast.message}</span>
            {toast.undo ? <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button> : null}
          </div>
        ) : null}
        {sheet?.type === "food" && !sheet.entry ? (
          <LookupAdd meal={sheet.meal} onClose={() => setSheet(null)} onSave={(food) => saveFood(sheet.date, food)} />
        ) : null}
        {sheet?.type === "food" && sheet.entry ? (
          <FoodForm
            entry={sheet.entry}
            meal={sheet.meal}
            onClose={() => setSheet(null)}
            onSave={(food) => saveFood(sheet.date, food)}
            onDelete={() => {
              commit({ type: "delete-entry", date: sheet.date, id: sheet.entry.id }, "Food removed");
              setSheet(null);
            }}
          />
        ) : null}
        {importOpen ? (
          <div className="import-overlay">
            <ImportScreen onClose={() => setImportOpen(false)} />
          </div>
        ) : null}
        {sheet?.type === "workout" ? (
          <WorkoutForm
            workout={sheet.workout}
            date={sheet.date}
            onClose={() => setSheet(null)}
            onSave={saveWorkout}
            onDelete={sheet.workout ? () => {
              commit({ type: "delete-workout", date: sheet.date, id: sheet.workout.id }, "Workout deleted");
              setSheet(null);
            } : null}
          />
        ) : null}
        {sheet?.type === "confirm" ? (
          <ConfirmSheet
            title={sheet.title}
            body={sheet.body}
            confirm={sheet.confirm}
            tone={sheet.tone}
            onConfirm={sheet.action}
            onClose={() => setSheet(null)}
          />
        ) : null}
      </div>
    </CutContext.Provider>
  );
}

function TodayIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
}
function TrainIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12M8 8v8M16 8v8M5 16h4M15 16h4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
}
function HistoryIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16l4-5 3 3 5-7 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function PlanIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h12v14H6z" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M9 9h6M9 13h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
}
function SettingsIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
}
