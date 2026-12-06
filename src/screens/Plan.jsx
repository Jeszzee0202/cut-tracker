import { Donut, LineTrend, StackedBar } from "../components/Charts.jsx";
import { useCut } from "../context.js";
import {
  FRESH,
  fmt,
  formatRate,
  kcal,
  macroPercents,
  planDay,
  rollingAverage,
  weeklyLossLbs,
  weeksToGoal,
} from "../lib/model.js";

const RULES = [
  ["01", "Weigh daily", "Morning, after the bathroom, before food or coffee. Same scale. Trust the 7-day average, not any single weigh-in.", "#ff7a1a"],
  ["02", "Stall for 2 weeks", "If the weekly average barely moves for two weeks, cut about 80 kcal from carbs or fat, keep protein, or add steps.", "#ffd23f"],
  ["03", "Dropping too fast", "Faster than about 1 lb a week for two weeks, or lifts feel flat: add 80–200 kcal, preferably from carbs around training.", "#f472b6"],
  ["04", "8,000–10,000 steps", "Every day, including an easy walk on rest days. Keep it steady. Don't chase the scale with extra mileage.", "#22d3ee"],
  ["05", "120–140 oz water", "More on training days and in the heat. Pale yellow is the cue.", "#a78bfa"],
];

const TIPS = [
  ["01", "Time your carbs", "Put most carbs around training. Banana and rice cakes 60–90 minutes before, then the last of the rice at dinner.", "#ff7a1a"],
  ["02", "Rest days drop starch", "Cut carbs from rice and potatoes. Lunch rice goes from 2 cups to 1 cup. Dinner uses a medium potato instead of a large one.", "#22d3ee"],
  ["03", "Keep fat steady", "Fat stays near 70–75 g and is spread through the day: peanut butter, avocado, and olive oil.", "#ffd23f"],
  ["04", "Carb foods", "Rice, potatoes, ancient grains, fruit, and oats. Weigh rice and potatoes cooked.", "#c6f531"],
  ["05", "Fat foods", "Olive oil, avocado, nuts, and peanut butter. About 2 tsp of oil is enough to keep the day in range.", "#f472b6"],
];

function ink(color) {
  return color === "#a78bfa" || color === "#f472b6" ? "#ffffff" : "#102033";
}

export function Plan() {
  const { state, today } = useCut();
  const { settings } = state;
  const roll = rollingAverage(state.days, today, 7);
  const current = roll.avg ?? settings.startWeight;
  const loss = weeklyLossLbs(settings);
  const weeks = weeksToGoal(current, settings.goalWeight, loss);
  const trainDays = settings.profile?.trainingDays ?? 5;
  const restDays = 7 - trainDays;
  const training = planDay("training");
  const rest = planDay("rest");
  const [pPct, cPct, fPct] = macroPercents(settings.training.p, settings.training.c, settings.training.f);
  const projection = weeks
    ? Array.from({ length: 6 }, (_, index) => {
        const week = (weeks * index) / 5;
        return {
          key: `w${index}`,
          label: String(Math.round(week)),
          caption: `Week ${Math.round(week)}`,
          value: settings.goalWeight >= current
            ? Math.min(settings.goalWeight, current - loss * week)
            : Math.max(settings.goalWeight, current - loss * week),
        };
      })
    : [];

  return (
    <div className="screen">
      <header className="page-head">
        <div>
          <h1>{FRESH ? "Your plan" : "Cut Plan"}</h1>
          <p>{fmt(current, 1)} lb → {fmt(settings.goalWeight, 0)} · {weeks ? `~${Math.round(weeks)} weeks` : "estimate"}</p>
        </div>
        <div className="goal-badge">
          <div className="goal-num display">{fmt(settings.goalWeight, settings.goalWeight % 1 ? 1 : 0)}</div>
          <div className="goal-label">Goal weight</div>
        </div>
      </header>

      <div className="grid-2">
        <article className="stat" style={{ "--accent": "#7dd3fc" }}>
          <div className="stat-label">Maintenance</div>
          <div className="stat-value display">~{fmt(settings.maintenance)}</div>
          <div className="stat-sub">kcal / day · estimated</div>
        </article>
        <article className="stat" style={{ "--accent": "var(--orange)" }}>
          <div className="stat-label">Training day</div>
          <div className="stat-value display" style={{ color: "var(--orange)" }}>{fmt(settings.training.kcal)}</div>
          <div className="stat-sub">kcal · {trainDays} {trainDays === 1 ? "day" : "days"} a week</div>
        </article>
        <article className="stat" style={{ "--accent": "var(--cyan)" }}>
          <div className="stat-label">Rest day</div>
          <div className="stat-value display" style={{ color: "var(--cyan)" }}>{fmt(settings.rest.kcal)}</div>
          <div className="stat-sub">kcal · {restDays} {restDays === 1 ? "day" : "days"} a week</div>
        </article>
        <article className="stat" style={{ "--accent": "var(--lime)" }}>
          <div className="stat-label">Weekly rate</div>
          <div className="stat-value display lime">{formatRate(loss)}</div>
          <div className="stat-sub">lb / week · ~{weeks ? Math.round(weeks) : "—"} weeks</div>
        </article>
      </div>
      <p className="fine">{trainDays} training and {restDays} rest days. Weekly rate assumes about 3,500 kcal per pound. Estimates only.</p>

      <section className="card">
        <div className="card-title">Training-day macros</div>
        <div className="donut-box">
          <Donut protein={settings.training.p} carbs={settings.training.c} fat={settings.training.f} center={fmt(settings.training.kcal)} caption="KCAL" />
          <div className="legend">
            <div className="legend-row"><i style={{ background: "var(--cyan)" }} /><span>Protein</span><b className="display" style={{ color: "var(--cyan)" }}>{settings.training.p}g</b><em>{pPct}%</em></div>
            <div className="legend-row"><i style={{ background: "var(--orange)" }} /><span>Carbs</span><b className="display" style={{ color: "var(--orange)" }}>{settings.training.c}g</b><em>{cPct}%</em></div>
            <div className="legend-row"><i style={{ background: "var(--gold)" }} /><span>Fat</span><b className="display" style={{ color: "var(--gold)" }}>{settings.training.f}g</b><em>{fPct}%</em></div>
          </div>
        </div>
        <p className="fine">Rest day is {settings.rest.p}p / {settings.rest.c}c / {settings.rest.f}f · {fmt(settings.rest.kcal)} kcal. Same protein. Carbs do the cutting.</p>
      </section>

      <section className="card">
        <div className="card-title">Training vs rest</div>
        <Compare label="Training day" kcalValue={settings.training.kcal} color="var(--orange)" macros={settings.training} />
        <Compare label="Rest day" kcalValue={settings.rest.kcal} color="var(--cyan)" macros={settings.rest} />
      </section>

      {projection.length ? (
        <section className="card">
          <div className="card-title">Projected weekly average</div>
          <LineTrend points={projection} goal={settings.goalWeight} goalLabel={String(settings.goalWeight)} format={(value) => fmt(value, 1)} />
          <p className="fine">Straight-line estimate from {fmt(current, 1)} lb at {formatRate(loss)} lb/week. Not a promise.</p>
        </section>
      ) : null}

      {FRESH ? (
        <section className="card">
          <div className="card-title">How the split works</div>
          <p>Protein stays the same on both days, about {settings.profile?.goal === "gain" ? "0.8" : settings.profile?.goal === "maintain" ? "0.9" : "1"} g per pound of goal weight. Fat is about a quarter of calories. Carbs make up the rest, and training days get a few more of them.</p>
          <p className="fine">Quick-add meals are examples. They will not add up to your exact target. Change the targets any time in Settings.</p>
        </section>
      ) : (
        <>
      <DayBreakdown title="Training day — carbs and fat" note="Same protein every day. Carbs come from breakfast, lunch, the pre-WOD snack, and dinner." rows={training} target={settings.training} />
      <DayBreakdown title="Rest day — carbs and fat" note="Carbs come down mostly from rice and potatoes. Fat stays in the same ballpark. No pre-WOD snack." rows={rest} target={settings.rest} />

      <section>
        <h2 className="month-label">Check-in rules</h2>
        {RULES.map(([num, title, body, color]) => (
          <article className="tip" key={num} style={{ "--accent": color }}>
            <div className="tip-no display">{num}</div>
            <div>
              <h3>{title}</h3>
              <p>{body}</p>
            </div>
          </article>
        ))}
      </section>
      <section>
        <h2 className="month-label">How to use this</h2>
        {TIPS.map(([num, title, body, color]) => (
          <article className="tip" key={num} style={{ "--accent": color }}>
            <div className="tip-no display">{num}</div>
            <div>
              <h3>{title}</h3>
              <p>{body}</p>
            </div>
          </article>
        ))}
      </section>
      <p className="fine">Estimates only, not medical advice. Change one thing at a time and give it two weeks.</p>
        </>
      )}
    </div>
  );
}

function Compare({ label, kcalValue, color, macros }) {
  return (
    <div className="compare">
      <div className="row-between">
        <span className="stat-label">{label}</span>
        <b className="display" style={{ color }}>{fmt(kcalValue)} <small>kcal</small></b>
      </div>
      <StackedBar segments={[
        { key: "p", value: macros.p, color: "#22d3ee", label: `${macros.p}g` },
        { key: "c", value: macros.c, color: "#ff7a1a", label: `${macros.c}g` },
        { key: "f", value: macros.f, color: "#ffd23f", label: `${macros.f}g` },
      ]} />
    </div>
  );
}

function DayBreakdown({ title, note, rows, target }) {
  const totals = rows.reduce((sum, row) => ({
    p: sum.p + row.p, c: sum.c + row.c, f: sum.f + row.f, kcal: sum.kcal + kcal(row.p, row.c, row.f),
  }), { p: 0, c: 0, f: 0, kcal: 0 });
  const segments = (key) => rows.map((row) => ({
    key: `${row.id}-${key}`,
    value: row[key],
    color: row.color,
    ink: ink(row.color),
    label: String(row[key]),
  }));
  return (
    <section className="card">
      <div className="card-title">{title}</div>
      <p className="fine">{note}</p>
      <div className="stack-key">Carbs</div>
      <StackedBar segments={segments("c")} />
      <div className="stack-key">Fat</div>
      <StackedBar segments={segments("f")} />
      {rows.map((row) => (
        <div className="plan-row" key={row.id}>
          <div>
            <div className="meal-label" style={{ color: row.color }}>{row.group}</div>
            <strong>{row.name}</strong>
            <p>{row.detail}</p>
          </div>
          <div className="pills">
            <b style={{ color: "var(--cyan)" }}>{row.p}</b>
            <b style={{ color: "var(--orange)" }}>{row.c}</b>
            <b style={{ color: "var(--gold)" }}>{row.f}</b>
          </div>
        </div>
      ))}
      <div className="day-total">
        <span>Day total</span>
        <b>{totals.p}p · {totals.c}c · {totals.f}f · {fmt(totals.kcal)}</b>
      </div>
      <p className="fine">Target {target.p}p / {target.c}c / {target.f}f · {fmt(target.kcal)} kcal. Usual meals land close, not exact.</p>
    </section>
  );
}
