import { useState } from "react";
import { APP_NAME } from "../lib/brand.js";
import { buildPlan, profileError, proteinPerLb } from "../lib/targets.js";
import { fmt, todayISO } from "../lib/model.js";
import { fromLb, weightSuffix } from "../lib/units.js";
import { ImportScreen } from "./ImportScreen.jsx";
import { ProfileForm } from "./ProfileForm.jsx";

const STEPS = ["welcome", "body", "activity", "goal", "review"];

const EMPTY = {
  name: "",
  sex: "male",
  age: 30,
  units: "us",
  heightCm: 178,
  weightLb: 180,
  activity: "moderate",
  trainingDays: 4,
  goal: "cut",
  goalWeightLb: 170,
  rateLb: 0.5,
};

export function FreshOnboarding({ onDone }) {
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState(EMPTY);
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const id = STEPS[step];

  function start() {
    const problem = profileError(profile, "all");
    if (problem) {
      setError(problem);
      return;
    }
    const plan = buildPlan(profile);
    onDone({
      settings: {
        goalWeight: roundLb(profile.goalWeightLb),
        startWeight: roundLb(profile.weightLb),
        maintenance: plan.maintenance,
        training: plan.training,
        rest: plan.rest,
        profile: { ...profile, name: profile.name.trim(), goalWeightLb: roundLb(profile.goalWeightLb), weightLb: roundLb(profile.weightLb) },
        wodSex: profile.sex,
        wodTier: "intermediate",
      },
      weighIn: { date: todayISO(), weight: roundLb(profile.weightLb) },
    });
  }

  function next() {
    const part = id === "body" || id === "goal" || id === "activity" ? id : null;
    const check = part ? profileError(profile, part) : "";
    if (check) {
      setError(check);
      return;
    }
    setError("");
    setStep((current) => Math.min(STEPS.length - 1, current + 1));
  }

  if (importing) return <ImportScreen onClose={() => setImporting(false)} />;

  const plan = id === "review" ? buildPlan(profile) : null;
  const unit = weightSuffix({ profile });

  return (
    <div className="import-screen">
      <header className="page-head">
        <div>
          <h1>{id === "welcome" ? APP_NAME : "Set your targets"}</h1>
          <p>{id === "welcome" ? "Your data stays on this phone." : stepLabel(id)}</p>
        </div>
      </header>
      <div className="steps" aria-hidden="true">
        {STEPS.map((item, index) => <i key={item} className={index <= step ? "on" : ""} />)}
      </div>

      {id === "welcome" ? (
        <section className="card">
          <div className="card-title">On this phone</div>
          <p>Meals, weigh-ins, workouts, and imports stay in this browser. Nothing is uploaded.</p>
          <p className="fine">Next you’ll add your body, training, and goal so the targets are yours. You can change every number later in Settings.</p>
        </section>
      ) : null}

      {id === "body" || id === "activity" || id === "goal" ? (
        <section className="card">
          <ProfileForm profile={profile} onChange={setProfile} part={id} />
          {error ? <p className="fine">{error}</p> : null}
        </section>
      ) : null}

      {plan ? (
        <>
          <section className="card">
            <div className="card-title">{profile.name.trim() ? `${profile.name.trim()}'s targets` : "Your targets"}</div>
            <p className="fine">Mifflin–St Jeor × {plan.activity.label.toLowerCase()} activity. Protein is {proteinPerLb(profile.goal)} g per lb of goal weight. Fat is about 25% of calories, and carbs fill the rest.</p>
            <div className="grid-2">
              <article className="stat" style={{ "--accent": "#7dd3fc" }}>
                <div className="stat-label">Maintenance</div>
                <div className="stat-value display">{fmt(plan.maintenance)}</div>
                <div className="stat-sub">kcal · BMR {fmt(plan.bmr)}</div>
              </article>
              <article className="stat" style={{ "--accent": "var(--lime)" }}>
                <div className="stat-label">Goal</div>
                <div className="stat-value display lime">{fmt(fromLb(profile.goalWeightLb, { profile }), 1)}</div>
                <div className="stat-sub">{unit} · {goalPhrase(profile)}</div>
              </article>
            </div>
          </section>
          <MacroDay title="Training day" color="var(--orange)" macros={plan.training} days={profile.trainingDays} />
          <MacroDay title="Rest day" color="var(--cyan)" macros={plan.rest} days={7 - profile.trainingDays} />
          <p className="fine">Training days are a little higher so the week still averages the target. Estimates only, not medical advice.</p>
        </>
      ) : null}

      {id === "welcome" ? <button type="button" className="btn primary wide" onClick={next}>Get started</button> : null}
      {id === "body" || id === "activity" || id === "goal" ? (
        <div className="action-row">
          <button type="button" className="btn ghost" onClick={() => { setError(""); setStep((current) => current - 1); }}>Back</button>
          <button type="button" className="btn primary" onClick={next}>Continue</button>
        </div>
      ) : null}
      {id === "review" ? (
        <>
          <button type="button" className="btn primary wide" onClick={start}>Start tracking</button>
          <button type="button" className="btn ghost wide" onClick={() => setImporting(true)}>Import data</button>
          <button type="button" className="btn ghost wide" onClick={() => setStep(3)}>Back</button>
          <p className="fine">Your data stays on this phone. Importing a file parses it here and skips rows you already have.</p>
        </>
      ) : null}
    </div>
  );
}

function MacroDay({ title, color, macros, days }) {
  return (
    <section className="card">
      <div className="card-title">{title}</div>
      <p className="stat-value display" style={{ color }}>{fmt(macros.kcal)}</p>
      <p className="fine">{macros.p}p · {macros.c}c · {macros.f}f · {days} {days === 1 ? "day" : "days"} a week</p>
    </section>
  );
}

function goalPhrase(profile) {
  if (profile.goal === "maintain") return "maintain";
  const word = profile.goal === "cut" ? "cut" : "gain";
  return `${word} ${profile.rateLb} lb/week`;
}

function stepLabel(id) {
  if (id === "body") return "Body";
  if (id === "activity") return "Activity";
  if (id === "goal") return "Goal";
  return "Review";
}

function roundLb(value) {
  return Math.round(Number(value) * 10) / 10;
}
