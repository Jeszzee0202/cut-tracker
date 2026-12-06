import { useState } from "react";
import { BarTrend, LineTrend } from "../components/Charts.jsx";
import { WorkoutCard } from "../components/WorkoutCard.jsx";
import { useCut } from "../context.js";
import {
  adherence,
  fmt,
  fmtFlex,
  formatPretty,
  FRESH,
  formatShort,
  weeklySummary,
  windowRows,
} from "../lib/model.js";
import { fromLb, weightSuffix } from "../lib/units.js";

export function History() {
  const { state, today, notify, openDay } = useCut();
  const [days, setDays] = useState(14);
  const [openId, setOpenId] = useState(null);
  const rows = windowRows(state, today, days);
  const summary = weeklySummary(state, today);
  const score = adherence(rows);
  const chartRows = rows.map((row) => ({
    ...row,
    key: row.iso,
    label: String(Number(row.iso.slice(-2))),
    caption: formatPretty(row.iso),
  }));
  const weightPoints = chartRows.map((row) => ({
    key: row.key,
    label: row.label,
    caption: row.caption,
    value: row.weight == null ? null : fromLb(row.weight, state.settings),
  }));
  const hrPoints = chartRows.map((row) => ({ key: row.key, label: row.label, caption: row.caption, value: row.restingHr }));
  const workouts = chartRows.flatMap((row) => row.workouts.map((workout) => ({ ...workout, date: row.iso })));

  async function copySummary() {
    const text = summary.text;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    notify("Weekly summary copied");
  }

  return (
    <div className="screen">
      <header className="page-head">
        <div>
          <h1>History</h1>
          <p>Last {days} days</p>
        </div>
        <div className="goal-badge">
          <div className="goal-num display">{summary.avgWeight == null ? "—" : fmt(fromLb(summary.avgWeight, state.settings), 1)}</div>
          <div className="goal-label">7-day avg</div>
        </div>
      </header>
      <div className="seg">
        <button type="button" className={days === 14 ? "on training" : ""} onClick={() => setDays(14)}>14 days</button>
        <button type="button" className={days === 30 ? "on rest" : ""} onClick={() => setDays(30)}>30 days</button>
      </div>

      <section className="card week-card" id="week">
        <div className="card-title">7-day check-in</div>
        <p className="fine">{formatPretty(summary.start)} – {formatPretty(summary.end)} · Sunday check-in uses the weight average</p>
        <div className="summary-grid">
          <article className="stat" style={{ "--accent": "var(--lime)" }}>
            <div className="stat-label">Avg weight</div>
            <div className="stat-value display lime">{summary.avgWeight == null ? "—" : fmt(fromLb(summary.avgWeight, state.settings), 1)}</div>
            <div className="stat-sub">{summary.avgWeight == null ? "No weigh-ins" : !FRESH ? `${fmt(Math.max(0, summary.avgWeight - summary.goal), 1)} lb to ${fmt(summary.goal, 0)}` : historyGap(summary, state.settings)}</div>
          </article>
          <article className="stat" style={{ "--accent": "var(--orange)" }}>
            <div className="stat-label">Avg calories</div>
            <div className="stat-value display" style={{ color: "var(--orange)" }}>{summary.avgCalories == null ? "—" : fmt(summary.avgCalories, 0)}</div>
            <div className="stat-sub">{summary.avgTarget == null ? "No days logged" : `vs ${fmt(summary.avgTarget, 0)} target`}</div>
          </article>
          <article className="stat" style={{ "--accent": "var(--gold)" }}>
            <div className="stat-label">Workouts</div>
            <div className="stat-value display" style={{ color: "var(--gold)" }}>{summary.workouts}</div>
            <div className="stat-sub">Last 7 days</div>
          </article>
          <article className="stat" style={{ "--accent": "var(--cyan)" }}>
            <div className="stat-label">Avg steps</div>
            <div className="stat-value display" style={{ color: "var(--cyan)" }}>{summary.avgSteps == null ? "—" : fmt(summary.avgSteps, 0)}</div>
            <div className="stat-sub">{summary.stepsDays ? `${summary.stepsDays} days` : "Not logged"}</div>
          </article>
          <article className="stat" style={{ "--accent": "var(--purple)" }}>
            <div className="stat-label">Avg sleep</div>
            <div className="stat-value display" style={{ color: "var(--purple)" }}>{summary.avgSleep == null ? "—" : fmt(summary.avgSleep, 1)}</div>
            <div className="stat-sub">{summary.sleepDays ? `${summary.sleepDays} nights` : "Not logged"}</div>
          </article>
          <article className="stat" style={{ "--accent": "var(--lime)" }}>
            <div className="stat-label">Calorie match</div>
            <div className="stat-value display lime">{score.pct == null ? "—" : `${score.pct}%`}</div>
            <div className="stat-sub">{score.days ? `${score.onTarget}/${score.days} within 100 kcal` : "No food logs"}</div>
          </article>
        </div>
        <button type="button" className="btn primary wide" onClick={copySummary}>Copy weekly summary</button>
      </section>

      <section className="card" id="trends">
        <div className="card-title">Calories vs target</div>
        <BarTrend
          rows={chartRows}
          getValue={(row) => row.eaten}
          getTarget={(row) => row.target}
          colorFor={(row) => (row.type === "rest" ? "#22d3ee" : "#ff7a1a")}
          format={(value) => fmt(value, 0)}
          empty="Log a meal to see calories against the day's target."
        />
        <p className="fine">Orange is a training day, cyan is rest. The tick on each bar is that day's target.</p>
      </section>

      <section className="card">
        <div className="card-title">Weight</div>
        <LineTrend points={weightPoints} goal={fromLb(state.settings.goalWeight, state.settings)} goalLabel={fmt(fromLb(state.settings.goalWeight, state.settings), 0)} format={(value) => fmtFlex(value, 1)} empty="Log a morning weigh-in to see the trend." />
      </section>
      <section className="card">
        <div className="card-title">Steps</div>
        <BarTrend rows={chartRows} getValue={(row) => row.steps} colorFor={() => "#22d3ee"} goal={state.settings.stepsLow} goalLabel="8k" format={(value) => fmt(value, 0)} empty="Log steps or import Apple Health." />
      </section>
      <section className="card">
        <div className="card-title">Sleep</div>
        <BarTrend rows={chartRows} getValue={(row) => row.sleep} colorFor={() => "#a78bfa"} goal={state.settings.sleepGoal} goalLabel={`${state.settings.sleepGoal}h`} format={(value) => fmt(value, 1)} empty="Log sleep or import Apple Health." />
      </section>
      <section className="card">
        <div className="card-title">Resting heart rate</div>
        <LineTrend points={hrPoints} color="#f472b6" format={(value) => fmt(value, 0)} empty="Log resting HR or import Apple Health." />
      </section>

      <section className="card">
        <div className="card-title">Workouts in this window</div>
        {workouts.length === 0 ? <p className="empty">No workouts in the last {days} days.</p> : workouts.map((workout) => (
          <WorkoutCard
            key={`${workout.date}-${workout.id}`}
            workout={workout}
            expanded={openId === workout.id}
            onToggle={() => setOpenId(openId === workout.id ? null : workout.id)}
            onOpenDay={openDay}
          />
        ))}
        <p className="fine">Showing {formatShort(rows[0].iso)} through {formatShort(rows[rows.length - 1].iso)}.</p>
      </section>
    </div>
  );
}

function historyGap(summary, settings) {
  const unit = weightSuffix(settings);
  const delta = fromLb(summary.avgWeight - summary.goal, settings);
  const goal = fromLb(summary.goal, settings);
  const amount = fmt(Math.abs(delta), 1);
  const goalText = fmt(goal, Math.abs(goal % 1) > 0.05 ? 1 : 0);
  return delta < -0.05 ? `${amount} ${unit} to gain` : `${amount} ${unit} to ${goalText}`;
}
