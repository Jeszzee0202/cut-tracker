import { useMemo, useState } from "react";
import { DailyWod } from "../components/DailyWod.jsx";
import { GymTimer, logTimerWorkout } from "../components/GymTimer.jsx";
import { WodBuilder } from "../components/WodBuilder.jsx";
import { WorkoutCard } from "../components/WorkoutCard.jsx";
import { useCut } from "../context.js";
import seed from "../data/seed.js";
import { prKind } from "../lib/sugarwod-parse.js";
import { liftIdFromName } from "../lib/wod/lifts.js";
import {
  FRESH,
  SOURCES,
  allWorkouts,
  annotateRepeats,
  fmt,
  formatMonth,
  formatPretty,
  todayISO,
} from "../lib/model.js";

export function Train() {
  const { state, openWorkout, openDay, loadSugarwod, today, commit } = useCut();
  const [query, setQuery] = useState("");
  const [scale, setScale] = useState("all");
  const [source, setSource] = useState("all");
  const [panel, setPanel] = useState("log");
  const [openId, setOpenId] = useState(null);
  const [prQuery, setPrQuery] = useState("");
  const [prName, setPrName] = useState("");
  const [prResult, setPrResult] = useState("");

  const workouts = useMemo(() => annotateRepeats(allWorkouts(state)), [state]);
  const filtered = workouts.filter((workout) => {
    if (scale !== "all" && workout.scaling !== scale) return false;
    if (source !== "all" && workout.source !== source) return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return `${workout.title} ${workout.description} ${workout.notes} ${workout.score}`.toLowerCase().includes(needle);
  });
  const groups = query.trim() ? [{ label: `${filtered.length} results`, items: filtered }] : groupMonths(filtered);
  const sugarCount = workouts.filter((workout) => workout.origin === "sugarwod").length;
  const month = seed.months?.[0];
  const prs = [...seed.prs, ...(state.prs || [])].filter((pr, index, list) => list.findIndex((item) => item.name === pr.name && item.date === pr.date && item.result === pr.result) === index).filter((pr) => {
    const needle = prQuery.trim().toLowerCase();
    if (!needle) return true;
    return `${pr.name} ${pr.notes} ${pr.result}`.toLowerCase().includes(needle);
  });
  const benchmarks = prs.filter((pr) => prKind(pr) === "benchmark");
  const lifts = prs.filter((pr) => prKind(pr) === "lift");

  return (
    <div className="screen">
      <header className="page-head">
        <div>
          <h1>Train</h1>
          <p>{workouts.length} workouts · {seed.dateStart ? `${formatPretty(seed.dateStart)} – ${formatPretty(seed.dateEnd)}` : "No history yet"}</p>
        </div>
      </header>
      <DailyWod date={today} />
      <div className="seg quad">
        <button type="button" className={panel === "log" ? "on training" : ""} onClick={() => setPanel("log")}>Log</button>
        <button type="button" className={panel === "build" ? "on training" : ""} onClick={() => setPanel("build")}>Build</button>
        <button type="button" className={panel === "timers" ? "on training" : ""} onClick={() => setPanel("timers")}>Timers</button>
        <button type="button" className={panel === "prs" ? "on rest" : ""} onClick={() => setPanel("prs")}>PRs</button>
      </div>
      {panel === "timers" ? <GymTimer onLog={(result) => logTimerWorkout(commit, today, result, state.settings.wodTier)} /> : panel === "build" ? <WodBuilder /> : panel === "log" ? (
        <>
          <div className="action-row">
            <button type="button" className="btn primary" onClick={() => openWorkout(today)}>Log workout</button>
            <a className="btn ghost" href="https://www.crossfit.com/wod" target="_blank" rel="noreferrer">CrossFit.com</a>
          </div>
          {FRESH ? null : sugarCount === 0 ? (
            <button type="button" className="btn ghost wide" onClick={loadSugarwod}>Load SugarWOD history</button>
          ) : (
            <p className="fine">{sugarCount} CrossFit Excel workouts loaded from SugarWOD.</p>
          )}
          {!FRESH && month?.movements?.length ? (
            <div className="move-row">
              <span>{month.label}</span>
              {month.movements.slice(0, 8).map((item) => (
                <em key={item.name}>{item.name} {item.count}</em>
              ))}
            </div>
          ) : null}
          <label className="field search-field">
            <span>Search workouts</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={FRESH ? "Squat, run, row" : "Fran, back squat, Murph"} />
          </label>
          <div className="chips">
            {[["all", "All"], ["rx", "RX"], ["scaled", "Scaled"]].map(([id, label]) => (
              <button type="button" key={id} className={scale === id ? "chip on" : "chip"} onClick={() => setScale(id)}>{label}</button>
            ))}
            <button type="button" className={source === "all" ? "chip on" : "chip"} onClick={() => setSource("all")}>Any source</button>
            {SOURCES.filter((item) => item.id !== "apple").map((item) => (
              <button type="button" key={item.id} className={source === item.id ? "chip on" : "chip"} style={source === item.id ? { background: item.color, color: "#102033", borderColor: item.color } : undefined} onClick={() => setSource(item.id)}>{item.short}</button>
            ))}
          </div>
          {filtered.length === 0 ? <p className="empty">No workouts match that search.</p> : null}
          {groups.map((group) => (
            <section key={group.label}>
              <h2 className="month-label">{group.label}</h2>
              {group.items.map((workout) => (
                <WorkoutCard
                  key={workout.id}
                  workout={workout}
                  expanded={openId === workout.id}
                  onToggle={() => setOpenId(openId === workout.id ? null : workout.id)}
                  onOpenDay={openDay}
                  onEdit={() => openWorkout(workout.date, workout)}
                />
              ))}
            </section>
          ))}
        </>
      ) : (
        <>
          <PrForm
            name={prName}
            result={prResult}
            setName={setPrName}
            setResult={setPrResult}
            onSave={() => {
              const name = prName.trim();
              const result = prResult.trim();
              if (!name || !result) return;
              const date = todayISO();
              commit({ type: "add-pr", pr: { name, result, date, notes: "" } });
              const liftId = liftIdFromName(name);
              const weight = Number(String(result).replace(/[^0-9.]/g, ""));
              if (liftId && weight > 0) {
                commit({ type: "patch-settings", patch: { lifts: { ...(state.settings.lifts || {}), [liftId]: Math.round(weight) } } });
              }
              setPrName("");
              setPrResult("");
            }}
          />
          <label className="field search-field">
            <span>Search PRs</span>
            <input value={prQuery} onChange={(event) => setPrQuery(event.target.value)} placeholder="Deadlift, Fran, mile" />
          </label>
          <section className="card">
            <div className="card-title">Barbell maxes</div>
            <div className="table-wrap">
              <table className="max-table">
                <thead>
                  <tr><th>Lift</th><th>1RM</th><th>2RM</th><th>3RM</th><th>5RM</th></tr>
                </thead>
                <tbody>
                  {(seed.barbellMaxes || []).filter((lift) => !prQuery.trim() || lift.lift.toLowerCase().includes(prQuery.trim().toLowerCase())).map((lift) => (
                    <tr key={lift.lift}>
                      <td>{lift.lift}</td>
                      <td>{cell(lift.rm1)}</td>
                      <td>{cell(lift.rm2)}</td>
                      <td>{cell(lift.rm3)}</td>
                      <td>{cell(lift.rm5)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {!benchmarks.length && !lifts.length && !(seed.barbellMaxes || []).length ? <p className="empty">No PRs yet. Imported personal records show up here.</p> : null}
          <PrList title="Benchmarks" items={benchmarks} />
          <PrList title="Lift PRs" items={lifts} />
        </>
      )}
    </div>
  );
}

function PrForm({ name, result, setName, setResult, onSave }) {
  return (
    <section className="card">
      <div className="card-title">Add a PR</div>
      <p className="fine">A plain lift name, like Back squat, updates the 1RM used by Build a WOD.</p>
      <label className="field">
        <span>Name</span>
        <input value={name} placeholder="Back squat" onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="field">
        <span>Result</span>
        <input value={result} placeholder="185 lb" onChange={(event) => setResult(event.target.value)} />
      </label>
      <button type="button" className="btn primary wide" onClick={onSave}>Save PR</button>
    </section>
  );
}

function cell(value) {
  return value == null ? "—" : fmt(value);
}

function groupMonths(list) {
  const groups = [];
  for (const item of list) {
    const label = formatMonth(item.date);
    const last = groups[groups.length - 1];
    if (!last || last.label !== label) groups.push({ label, items: [item] });
    else last.items.push(item);
  }
  return groups;
}

function PrList({ title, items }) {
  if (!items.length) return null;
  return (
    <section className="card">
      <div className="card-title">{title}</div>
      {items.map((pr) => (
        <article className="pr" key={`${pr.name}-${pr.date}-${pr.result}`}>
          <div>
            <h3>{pr.name}</h3>
            <p>{formatPretty(pr.date)}{pr.notes ? ` · ${pr.notes}` : ""}</p>
          </div>
          <b className="display">{pr.result}</b>
        </article>
      ))}
    </section>
  );
}
