import { useEffect, useMemo, useState } from "react";
import { useCut } from "../context.js";
import { JESSE_ATHLETE } from "../data/jesse-athlete.js";
import seed from "../data/seed.js";
import { GymTimer } from "./GymTimer.jsx";
import { presetFromWod } from "../lib/gym-timer.js";
import { FRESH, addDays, uid } from "../lib/model.js";
import { chooseDailyLocation, dailySeed, loggedClass, planDaily } from "../lib/wod/daily.js";
import { generateWod, recentTextFromState } from "../lib/wod/generate.js";
import { resolveLifts } from "../lib/wod/lifts.js";
import { LOCATION_PRESETS, cloneGear } from "../lib/wod/locations.js";

export function DailyWod({ date }) {
  const { state, commit, today, notify } = useCut();
  const [tier, setTier] = useState(state.settings.wodTier || "intermediate");
  const [placesOpen, setPlacesOpen] = useState(false);
  const [clock, setClock] = useState(null);
  const [logging, setLogging] = useState(false);
  const [score, setScore] = useState("");
  const presets = useMemo(() => [
    ...(JESSE_ATHLETE?.garage ? [{ id: "garage", name: "My garage", equipment: JESSE_ATHLETE.garage }] : []),
    ...LOCATION_PRESETS,
    ...(state.settings.wodLocations || []),
  ], [state.settings.wodLocations]);
  const ids = presets.map((preset) => preset.id);
  const locationId = chooseDailyLocation({
    fresh: FRESH,
    logged: loggedClass(state.days?.[date]),
    chosen: state.settings.dailyLocation,
    ids,
  });
  const place = presets.find((preset) => preset.id === locationId) || presets[0];
  const plan = useMemo(() => planDaily(state, date), [state, date]);
  const roll = state.settings.dailyRolls?.[date] || 0;
  const equipment = useMemo(() => cloneGear(place?.equipment || {}), [place]);
  const athlete = useMemo(() => ({
    sex: state.settings.wodSex || state.settings.profile?.sex || "male",
    jesse: !FRESH,
    lifts: resolveLifts(state.settings, JESSE_ATHLETE, seed),
    gymnastics: JESSE_ATHLETE?.gymnastics || {},
    frequency: JESSE_ATHLETE?.frequency || {},
  }), [state.settings]);
  const wod = useMemo(() => generateWod({
    equipment,
    minutes: plan.minutes,
    type: plan.type,
    focus: plan.focus,
    intensity: plan.intensity,
    partner: plan.partner,
    seed: dailySeed(date, locationId, roll),
    recentText: recentTextFromState(state, addDays(date, -1), 7),
    athlete,
  }), [equipment, plan, date, locationId, roll, state, athlete]);

  useEffect(() => {
    if (date < today) return;
    const day = state.days?.[date];
    if (day?.typeLock) return;
    if ((day?.workouts || []).some((workout) => workout.source !== "daily")) return;
    const want = plan.recovery ? "rest" : "training";
    if (day && day.type === want) return;
    commit({ type: "suggest-type", date, dayType: want });
  }, [date, today, plan.recovery, state.days]);

  useEffect(() => {
    if (date !== today || !state.settings.dailyReminder || state.settings.dailyReminded === date) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    let cancelled = false;
    (async () => {
      try {
        const body = wod.title || "Your workout is ready.";
        const registration = navigator.serviceWorker?.controller
          ? await Promise.race([
            navigator.serviceWorker.ready,
            new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
          ])
          : null;
        if (cancelled) return;
        if (registration?.showNotification) await registration.showNotification("Today's WOD", { body, tag: `daily-wod-${date}` });
        else new Notification("Today's WOD", { body, tag: `daily-wod-${date}` });
        commit({ type: "patch-settings", patch: { dailyReminded: date } });
      } catch {
        // Notifications are optional. Skip them when the browser will not show one.
      }
    })();
    return () => { cancelled = true; };
  }, [date, today, state.settings.dailyReminder, state.settings.dailyReminded, wod.title]);

  async function enableReminder() {
    if (typeof Notification === "undefined") return;
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      notify("Notifications stay off.");
      return;
    }
    commit({ type: "patch-settings", patch: { dailyReminder: true, dailyReminded: "" } });
  }

  function log(scoreText = score) {
    const clean = String(scoreText || "").trim();
    if (!clean || wod.error) return;
    commit({
      type: "save-workout",
      previousDate: null,
      date,
      workout: {
        id: uid(),
        externalId: null,
        origin: "manual",
        source: "daily",
        type: plan.focus === "hyrox" ? "hyrox" : (FRESH ? "class" : "crossfit"),
        title: wod.title,
        description: wod.text,
        score: clean.slice(0, 40),
        scoreType: /^\d+\+\d+/.test(clean) ? "rounds" : /^\d+:\d{2}/.test(clean) ? "time" : "other",
        scaling: tier,
        notes: plan.reason,
        sets: [],
        durationMin: plan.minutes,
        activeKcal: null,
        avgHr: null,
        rpe: null,
      },
    }, `Logged ${wod.title}`);
    setLogging(false);
    setScore("");
    setClock(null);
  }

  if (!place || wod.error) return null;

  return (
    <section className="card daily-wod">
      <div className="card-title">Today's WOD</div>
      <h2 className="wod-title display">{wod.title}</h2>
      <p className="wod-format">{wod.format}{wod.partnerNote ? ` · ${wod.partnerNote}` : ""}</p>
      <p className="fine">{plan.reason} · {place.name} · {plan.recovery ? "Rest day targets" : "Training day targets"}</p>
      <div className="seg thirds">
        {[["beginner", "Beginner"], ["intermediate", "Int"], ["rx", "RX"]].map(([id, label]) => (
          <button type="button" key={id} className={tier === id ? "on training" : ""} onClick={() => setTier(id)}>{label}</button>
        ))}
      </div>
      {shownMoves(wod).map((movement) => (
        <p key={movement.id}><strong>{movement.tiers[tier].text}</strong>{movement.jesse ? <span className="fine"> · Jesse {movement.jesse}</span> : null}</p>
      ))}
      {wod.strength?.tiers ? <p className="fine">{wod.strength.tiers[tier].line}{wod.strength.jesse ? ` · Jesse ${wod.strength.jesse}` : ""}</p> : null}
      <div className="action-row">
        <button type="button" className="btn ghost" onClick={() => commit({
          type: "patch-settings",
          patch: { dailyRolls: { ...(state.settings.dailyRolls || {}), [date]: roll + 1 } },
        })}>Shuffle</button>
        <button type="button" className="btn ghost" onClick={() => setPlacesOpen((value) => !value)}>Change location</button>
      </div>
      {placesOpen ? (
        <div className="chips">
          {presets.map((preset) => (
            <button type="button" key={preset.id} className={preset.id === locationId ? "chip on" : "chip"} onClick={() => {
              commit({ type: "patch-settings", patch: { dailyLocation: preset.id } });
              setPlacesOpen(false);
            }}>{preset.name}</button>
          ))}
        </div>
      ) : null}
      <div className="action-row">
        <button type="button" className="btn primary" onClick={() => setClock({ autoStart: true })}>Start</button>
        <button type="button" className="btn ghost" onClick={() => setLogging(true)}>Log result</button>
      </div>
      {typeof Notification !== "undefined" && Notification.permission !== "denied" && !state.settings.dailyReminder ? (
        <button type="button" className="text-btn" onClick={enableReminder}>Daily reminder</button>
      ) : null}
      {clock ? (
        <GymTimer
          overlay
          autoStart={clock.autoStart}
          initial={presetFromWod(wod, tier)}
          onClose={() => setClock(null)}
          onLog={(result) => { setScore(result.score); setLogging(true); }}
        />
      ) : null}
      {logging ? (
        <div className="import-overlay">
          <div className="import-screen">
            <header className="page-head">
              <div>
                <h1>Log result</h1>
                <p>Saved as a Daily WOD · {tierLabel(tier)}</p>
              </div>
              <button type="button" className="text-btn" onClick={() => setLogging(false)}>Close</button>
            </header>
            <label className="field">
              <span>Score</span>
              <input value={score} placeholder="12:40 or 7+4" onChange={(event) => setScore(event.target.value)} />
            </label>
            <button type="button" className="btn primary wide" onClick={() => log(score)}>Save to the log</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function shownMoves(wod) {
  const shown = wod.movements.slice(0, 3);
  const extra = wod.movements.find((movement) => movement.jesse && !shown.includes(movement));
  return extra ? [...shown, extra] : shown;
}

function tierLabel(tier) {
  return tier === "beginner" ? "Beginner" : tier === "rx" ? "RX" : "Intermediate";
}
