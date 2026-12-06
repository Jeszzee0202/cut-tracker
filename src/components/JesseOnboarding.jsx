import { useState } from "react";
import { todayISO } from "../lib/model.js";
import { ImportScreen } from "./ImportScreen.jsx";

export function JesseOnboarding({ onDone }) {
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
