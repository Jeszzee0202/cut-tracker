import { useState } from "react";
import { Donut, StackedBar } from "../components/Charts.jsx";
import { DailyWod } from "../components/DailyWod.jsx";
import { WorkoutCard } from "../components/WorkoutCard.jsx";
import { useCut } from "../context.js";
import {
  MEALS,
  addDays,
  fmt,
  fmtFlex,
  formatPretty,
  getDay,
  kcal,
  macroPercents,
  metricAverage,
  presetsFor,
  rollingAverage,
  sumEntries,
  targetsFor,
  APP_NAME,
  FRESH,
  uid,
} from "../lib/model.js";
import { fromLb, toLb, usesMetric, weightSuffix } from "../lib/units.js";

function MacroCard({ label, eaten, target, unit, color }) {
  const over = eaten > target + 0.05;
  const pct = target ? Math.min(100, (eaten / target) * 100) : 0;
  const delta = Math.abs(target - eaten);
  return (
    <article className="stat" style={{ "--accent": color }}>
      <div className="stat-label">{label}</div>
      <div className="stat-value display" style={{ color }}>
        {fmt(Math.round(eaten))}
        {unit ? <small>{unit}</small> : null}
      </div>
      <div className={over ? "stat-sub over" : "stat-sub"}>
        of {fmt(target)}{unit} · {fmt(Math.round(delta))}{unit} {over ? "over" : "left"}
      </div>
      <div className="meter"><span style={{ width: `${pct}%`, background: over ? "var(--danger)" : color }} /></div>
    </article>
  );
}

function HealthControl({ label, value, unit, color, sub, progress, met, children }) {
  return (
    <article className="stat health-stat" style={{ "--accent": color }}>
      <div className="stat-label">{label}</div>
      <div className="stat-value display" style={{ color }}>
        {value == null ? "—" : value}
        {unit ? <small>{unit}</small> : null}
      </div>
      <div className={met ? "stat-sub met" : "stat-sub"}>{sub}</div>
      <div className="meter"><span style={{ width: `${progress}%`, background: met ? "var(--lime)" : color }} /></div>
      <div className="step-row">{children}</div>
    </article>
  );
}

function StepButton({ children, onClick, label }) {
  return <button type="button" className="step-btn" onClick={onClick} aria-label={label}>{children}</button>;
}

export function Today() {
  const { state, date, setDate, today, commit, openWorkout, openFood } = useCut();
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [weightText, setWeightText] = useState(null);
  const day = getDay(state, date);
  const targets = targetsFor(day.type, state.settings);
  const totals = sumEntries(day.entries);
  const roll = rollingAverage(state.days, date, 7);
  const activeAvg = metricAverage(state.days, date, "activeCals", 7);
  const sleepAvg = metricAverage(state.days, date, "sleep", 7);
  const hrAvg = metricAverage(state.days, date, "restingHr", 7);
  const foods = presetsFor(day.type, state.settings.customFoods, showAll ? "all" : "day");
  const splitSource = totals.kcal > 0 ? totals : targets;
  const [pPct, cPct, fPct] = macroPercents(splitSource.p, splitSource.c, splitSource.f);
  const settings = state.settings;
  const isToday = date === today;
  const metric = usesMetric(settings);
  const weightUnit = weightSuffix(settings);
  const weightShown = weightText == null ? (day.weight == null ? "" : String(fromLb(day.weight, settings))) : weightText;
  const workoutKcal = (day.workouts || []).reduce((sum, workout) => sum + (workout.activeKcal || 0), 0);

  function stepHealth(field, delta, fromNull) {
    commit({ type: "step-health", date, field, delta, fromNull });
  }

  function commitWeight() {
    const text = String(weightText ?? weightShown).trim();
    setWeightText(null);
    if (!text) {
      commit({ type: "set-weight", date, weight: null });
      return;
    }
    const parsed = Number(text);
    if (!Number.isFinite(parsed)) return;
    const pounds = toLb(parsed, settings);
    commit({ type: "set-weight", date, weight: Math.round(pounds * 10) / 10 });
  }

  function addPreset(preset) {
    commit({
      type: "add-entry",
      date,
      entry: { id: uid(), name: preset.name, meal: preset.meal, p: preset.p, c: preset.c, f: preset.f },
    }, `Added ${preset.name}`);
  }

  const steps = day.health?.steps ?? null;
  const water = day.health?.water ?? null;
  const sleep = day.health?.sleep ?? null;
  const hr = day.health?.restingHr ?? null;
  const active = day.health?.activeCals ?? null;
  const stepsPct = steps == null ? 0 : Math.min(100, (steps / settings.stepsHigh) * 100);
  const waterPct = water == null ? 0 : Math.min(100, (water / settings.waterHigh) * 100);
  const sleepPct = sleep == null ? 0 : Math.min(100, (sleep / settings.sleepGoal) * 100);

  return (
    <div className="screen">
      <header className="page-head">
        <div>
          <h1>{APP_NAME}</h1>
          <p>{settings.profile?.name ? `${settings.profile.name} · ` : ""}{isToday ? "Today" : formatPretty(date)} · {day.type === "training" ? "Training day" : "Rest day"}</p>
        </div>
        <div className="goal-badge">
          <div className="goal-num display">{fmt(fromLb(settings.goalWeight, settings), fromLb(settings.goalWeight, settings) % 1 ? 1 : 0)}</div>
          <div className="goal-label">Goal weight</div>
        </div>
      </header>

      <div className="date-nav">
        <button type="button" className="icon-btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>‹</button>
        <div>
          <strong>{isToday ? "Today" : formatPretty(date)}</strong>
          {!isToday ? <button type="button" className="text-btn" onClick={() => setDate(today)}>Back to today</button> : <span>{formatPretty(date)}</span>}
        </div>
        <button type="button" className="icon-btn" aria-label="Next day" disabled={isToday} onClick={() => setDate(addDays(date, 1))}>›</button>
      </div>

      <DailyWod date={date} />

      <div className="seg" role="group" aria-label="Day type">
        <button type="button" className={day.type === "training" ? "on training" : ""} onClick={() => commit({ type: "set-type", date, dayType: "training" })}>Training</button>
        <button type="button" className={day.type === "rest" ? "on rest" : ""} onClick={() => commit({ type: "set-type", date, dayType: "rest" })}>Rest</button>
      </div>

      <div className="grid-2">
        <MacroCard label="Calories" eaten={totals.kcal} target={targets.kcal} unit="" color={day.type === "training" ? "var(--orange)" : "var(--cyan)"} />
        <MacroCard label="Protein" eaten={totals.p} target={targets.p} unit="g" color="var(--cyan)" />
        <MacroCard label="Carbs" eaten={totals.c} target={targets.c} unit="g" color="var(--orange)" />
        <MacroCard label="Fat" eaten={totals.f} target={targets.f} unit="g" color="var(--gold)" />
      </div>

      <section className="card">
        <div className="card-title">Macro split</div>
        <div className="donut-box">
          <Donut protein={splitSource.p} carbs={splitSource.c} fat={splitSource.f} center={fmt(kcal(splitSource.p, splitSource.c, splitSource.f))} caption={totals.kcal > 0 ? "EATEN" : "TARGET"} />
          <div className="legend">
            <div className="legend-row"><i style={{ background: "var(--cyan)" }} /><span>Protein</span><b className="display" style={{ color: "var(--cyan)" }}>{fmt(Math.round(splitSource.p))}g</b><em>{pPct}%</em></div>
            <div className="legend-row"><i style={{ background: "var(--orange)" }} /><span>Carbs</span><b className="display" style={{ color: "var(--orange)" }}>{fmt(Math.round(splitSource.c))}g</b><em>{cPct}%</em></div>
            <div className="legend-row"><i style={{ background: "var(--gold)" }} /><span>Fat</span><b className="display" style={{ color: "var(--gold)" }}>{fmt(Math.round(splitSource.f))}g</b><em>{fPct}%</em></div>
          </div>
        </div>
        <div className="stack-wrap">
          <div className="stack-key">Eaten</div>
          <StackedBar segments={[
            { key: "p", value: totals.p, color: "#22d3ee", label: `${Math.round(totals.p)}g` },
            { key: "c", value: totals.c, color: "#ff7a1a", label: `${Math.round(totals.c)}g` },
            { key: "f", value: totals.f, color: "#ffd23f", label: `${Math.round(totals.f)}g` },
          ]} />
          <div className="stack-key">Target</div>
          <StackedBar segments={[
            { key: "p", value: targets.p, color: "#22d3ee", label: `${targets.p}g` },
            { key: "c", value: targets.c, color: "#ff7a1a", label: `${targets.c}g` },
            { key: "f", value: targets.f, color: "#ffd23f", label: `${targets.f}g` },
          ]} />
        </div>
      </section>

      <section className="card weigh">
        <div className="weigh-grid">
          <label className="field">
            <span>This morning</span>
            <div className="weigh-line">
              <input
                inputMode="decimal"
                value={weightShown}
                placeholder={metric ? "80.0" : FRESH ? "180.0" : "240.0"}
                aria-label={metric ? "Morning weight in kilograms" : "Morning weight in pounds"}
                onFocus={() => setWeightText(day.weight ?? "")}
                onChange={(event) => setWeightText(event.target.value)}
                onBlur={commitWeight}
              />
              <em>{weightUnit}</em>
            </div>
          </label>
          <div className="avg-block">
            <div className="stat-label">7-day average</div>
            <div className="stat-value display lime">{roll.avg == null ? "—" : fmt(roll.avg, 1)}</div>
            <div className="stat-sub">{roll.avg == null ? "No weigh-ins yet" : !FRESH ? `${fmt(Math.max(0, roll.avg - settings.goalWeight), 1)} lb to ${fmt(settings.goalWeight, 0)} · ${roll.count}/7` : weightGap(roll, settings)}</div>
          </div>
        </div>
        <p className="fine">The weekly check-in uses this average, not a single morning.</p>
      </section>

      <section className="card" id="health">
        <div className="card-title">Health</div>
        <div className="health-grid">
          <HealthControl
            label="Steps"
            value={steps == null ? null : fmt(steps)}
            color="var(--cyan)"
            met={steps != null && steps >= settings.stepsLow}
            progress={stepsPct}
            sub={steps == null ? `Goal ${fmt(settings.stepsLow)}–${fmt(settings.stepsHigh)}` : steps >= settings.stepsLow ? "In the 8–10k range" : `${fmt(settings.stepsLow - steps)} to 8k`}
          >
            <StepButton label="Remove 500 steps" onClick={() => stepHealth("steps", -500)}>−500</StepButton>
            <StepButton label="Add 500 steps" onClick={() => stepHealth("steps", 500)}>+500</StepButton>
            <StepButton label="Add 1000 steps" onClick={() => stepHealth("steps", 1000)}>+1k</StepButton>
          </HealthControl>
          <HealthControl
            label="Water"
            value={water == null ? null : fmtFlex(water, 0)}
            unit="oz"
            color="var(--cyan)"
            met={water != null && water >= settings.waterLow}
            progress={waterPct}
            sub={water == null ? `Goal ${settings.waterLow}–${settings.waterHigh} oz` : water >= settings.waterLow ? "In the 120–140 oz range" : `${fmt(settings.waterLow - water)} oz to go`}
          >
            <StepButton label="Remove 8 ounces" onClick={() => stepHealth("water", -8)}>−8</StepButton>
            <StepButton label="Add 8 ounces" onClick={() => stepHealth("water", 8)}>+8</StepButton>
            <StepButton label="Add 16 ounces" onClick={() => stepHealth("water", 16)}>+16</StepButton>
            <StepButton label="Add 24 ounces" onClick={() => stepHealth("water", 24)}>+24</StepButton>
          </HealthControl>
          <HealthControl
            label="Sleep"
            value={sleep == null ? null : fmtFlex(sleep, 1)}
            unit="h"
            color="var(--purple)"
            met={sleep != null && sleep >= settings.sleepGoal}
            progress={sleepPct}
            sub={sleepAvg.avg == null ? `Goal ${fmtFlex(settings.sleepGoal, 1)} h` : `7-day avg ${fmt(sleepAvg.avg, 1)} h`}
          >
            <StepButton label="Remove half hour of sleep" onClick={() => stepHealth("sleep", -0.5)}>−0.5</StepButton>
            <StepButton label="Add half hour of sleep" onClick={() => stepHealth("sleep", 0.5)}>+0.5</StepButton>
          </HealthControl>
          <HealthControl
            label="Resting HR"
            value={hr == null ? null : fmt(hr)}
            unit="bpm"
            color="var(--pink)"
            met={false}
            progress={hr == null ? 0 : Math.min(100, (hr / 80) * 100)}
            sub={hrAvg.avg == null ? "Morning resting rate" : `7-day avg ${fmt(hrAvg.avg, 0)}`}
          >
            <StepButton label="Lower resting heart rate" onClick={() => stepHealth("restingHr", -1, 60)}>−1</StepButton>
            <StepButton label="Raise resting heart rate" onClick={() => stepHealth("restingHr", 1, 60)}>+1</StepButton>
          </HealthControl>
          <HealthControl
            label="Active calories"
            value={active == null ? null : fmt(active)}
            color="var(--orange)"
            met={false}
            progress={active == null ? 0 : Math.min(100, (active / 800) * 100)}
            sub={workoutKcal ? `Workouts logged ${fmt(workoutKcal)} kcal` : activeAvg.avg ? `7-day avg ${fmt(activeAvg.avg, 0)}` : "Watch or a workout"}
          >
            <StepButton label="Remove 25 active calories" onClick={() => stepHealth("activeCals", -25)}>−25</StepButton>
            <StepButton label="Add 25 active calories" onClick={() => stepHealth("activeCals", 25)}>+25</StepButton>
            <StepButton label="Add 100 active calories" onClick={() => stepHealth("activeCals", 100)}>+100</StepButton>
          </HealthControl>
        </div>
      </section>

      <section className="card" id="workouts">
        <div className="row-between">
          <div className="card-title">Workouts</div>
          <button type="button" className="btn tiny" onClick={() => openWorkout(date, null)}>Log</button>
        </div>
        {day.workouts.length ? day.workouts.map((workout) => (
          <WorkoutCard
            key={workout.id}
            workout={workout}
            expanded={openId === workout.id}
            onToggle={() => setOpenId(openId === workout.id ? null : workout.id)}
            onEdit={() => openWorkout(date, workout)}
          />
        )) : <p className="empty">No workout yet. Logging one sets this day to training.</p>}
        <a className="btn ghost wide" href="https://www.crossfit.com/wod" target="_blank" rel="noreferrer">Open CrossFit.com WOD</a>
      </section>

      <section className="card">
        <div className="card-title">Log</div>
        {MEALS.map((meal) => {
          const entries = day.entries.filter((entry) => entry.meal === meal.id);
          const mealKcal = entries.reduce((sum, entry) => sum + kcal(entry.p, entry.c, entry.f), 0);
          return (
            <div className="meal-block" key={meal.id}>
              <div className="meal-head">
                <span style={{ color: meal.color }}>{meal.label}</span>
                <em>{entries.length ? fmt(mealKcal) : "—"}</em>
                <button type="button" className="icon-btn" aria-label={`Add custom ${meal.label}`} onClick={() => openFood(date, null, meal.id)}>+</button>
              </div>
              {entries.map((entry) => (
                <button type="button" className="entry" key={entry.id} onClick={() => openFood(date, entry, entry.meal)}>
                  <span>{entry.name}</span>
                  <span className="pills">
                    <b style={{ color: "var(--cyan)" }}>{fmtFlex(entry.p, 0)}</b>
                    <b style={{ color: "var(--orange)" }}>{fmtFlex(entry.c, 0)}</b>
                    <b style={{ color: "var(--gold)" }}>{fmtFlex(entry.f, 0)}</b>
                    <small>{kcal(entry.p, entry.c, entry.f)}</small>
                  </span>
                </button>
              ))}
            </div>
          );
        })}
      </section>

      <section className="card">
        <div className="row-between">
          <div className="card-title">Quick add</div>
          <button type="button" className="text-btn" onClick={() => setShowAll((value) => !value)}>{showAll ? "This day" : "All foods"}</button>
        </div>
        <div className="quick-list">
          {foods.map((food) => (
            <button type="button" className="quick-btn" key={food.id} onClick={() => addPreset(food)}>
              <span>
                <strong>{food.name}</strong>
                <small>{food.detail}</small>
              </span>
              <span className="pills">
                <b style={{ color: "var(--cyan)" }}>{food.p}</b>
                <b style={{ color: "var(--orange)" }}>{food.c}</b>
                <b style={{ color: "var(--gold)" }}>{food.f}</b>
                <small>{kcal(food.p, food.c, food.f)}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function weightGap(roll, settings) {
  const unit = weightSuffix(settings);
  const delta = fromLb(roll.avg - settings.goalWeight, settings);
  const goal = fromLb(settings.goalWeight, settings);
  const amount = fmt(Math.abs(delta), 1);
  const goalText = fmt(goal, Math.abs(goal % 1) > 0.05 ? 1 : 0);
  const phrase = delta < -0.05 ? `${amount} ${unit} to gain` : `${amount} ${unit} to ${goalText}`;
  return `${phrase} · ${roll.count}/7`;
}
