import { useEffect, useMemo, useRef, useState } from "react";
import { useCut } from "../context.js";
import { JESSE_ATHLETE } from "../data/jesse-athlete.js";
import seed from "../data/seed.js";
import { FRESH, todayISO, uid } from "../lib/model.js";
import { generateWod, recentTextFromState } from "../lib/wod/generate.js";
import { LIFT_FIELDS, resolveLifts } from "../lib/wod/lifts.js";
import { DB_WEIGHTS, GEAR_LABELS, KB_WEIGHTS, LOCATION_PRESETS, cloneGear } from "../lib/wod/locations.js";
import { downloadWodPng } from "../lib/wod/share.js";

const TIMES = [10, 20, 30, 45, 60];
const TYPES = [
  ["amrap", "AMRAP"],
  ["fortime", "For time"],
  ["emom", "EMOM"],
  ["intervals", "Intervals"],
  ["chipper", "Chipper"],
  ["strength", "Strength + MetCon"],
  ["hyrox", "HYROX-style"],
];
const FOCUSES = [
  ["full", "Full body"],
  ["upper", "Upper"],
  ["lower", "Lower"],
  ["engine", "Engine"],
  ["gymnastics", "Gymnastics"],
  ["hyrox", "HYROX"],
];

export function WodBuilder() {
  const { state, commit, today, notify } = useCut();
  const garage = JESSE_ATHLETE?.garage || null;
  const presets = useMemo(() => [
    ...(garage ? [{ id: "garage", name: "My garage", equipment: garage }] : []),
    ...LOCATION_PRESETS,
    ...(state.settings.wodLocations || []),
  ], [garage, state.settings.wodLocations]);
  const [presetId, setPresetId] = useState(garage ? "garage" : "home");
  const [equipment, setEquipment] = useState(() => cloneGear((garage || LOCATION_PRESETS[0].equipment)));
  const [minutes, setMinutes] = useState(20);
  const [type, setType] = useState("amrap");
  const [focus, setFocus] = useState("full");
  const [intensity, setIntensity] = useState("moderate");
  const [partner, setPartner] = useState(false);
  const [seedNum, setSeedNum] = useState(1);
  const [locks, setLocks] = useState({});
  const [placeName, setPlaceName] = useState("");
  const [timing, setTiming] = useState(false);
  const [logging, setLogging] = useState(false);
  const audioRef = useRef(null);
  const gearKey = JSON.stringify(equipment);
  const athlete = useMemo(() => ({
    sex: state.settings.profile?.sex || JESSE_ATHLETE?.sex || "male",
    lifts: resolveLifts(state.settings, JESSE_ATHLETE, seed),
    gymnastics: JESSE_ATHLETE?.gymnastics || {},
    dbScaled: JESSE_ATHLETE?.dbScaled,
    kbScaled: JESSE_ATHLETE?.kbScaled,
    frequency: JESSE_ATHLETE?.frequency || {},
  }), [state.settings]);
  const recentText = useMemo(() => recentTextFromState(state, today), [state, today]);
  const wod = useMemo(() => generateWod({
    equipment, minutes, type, focus, intensity, partner, seed: seedNum, locks, recentText, athlete,
  }), [equipment, minutes, type, focus, intensity, partner, seedNum, locks, recentText, athlete]);

  useEffect(() => {
    setLocks({});
  }, [gearKey, minutes, type, focus, intensity]);

  function choosePreset(preset) {
    setPresetId(preset.id);
    setEquipment(cloneGear(preset.equipment));
  }

  function toggleGear(key) {
    setPresetId("custom");
    setEquipment((current) => {
      const next = { ...current, [key]: !current[key] };
      if (key === "dumbbell" && next.dumbbell && !next.dumbbellWeights.length) next.dumbbellWeights = [20, 35, 50];
      if (key === "kettlebell" && next.kettlebell && !next.kettlebellWeights.length) next.kettlebellWeights = [35, 53];
      return next;
    });
  }

  function toggleWeight(kind, weight) {
    setPresetId("custom");
    const field = kind === "db" ? "dumbbellWeights" : "kettlebellWeights";
    setEquipment((current) => {
      const has = current[field].includes(weight);
      return { ...current, [field]: has ? current[field].filter((item) => item !== weight) : [...current[field], weight].sort((a, b) => a - b) };
    });
  }

  function savePlace() {
    const name = placeName.trim();
    if (!name) return;
    const next = [...(state.settings.wodLocations || []), { id: uid(), name: name.slice(0, 40), equipment: cloneGear(equipment) }];
    commit({ type: "patch-settings", patch: { wodLocations: next } }, `Saved ${name}`);
    setPlaceName("");
  }

  function removePlace(id) {
    commit({
      type: "patch-settings",
      patch: { wodLocations: (state.settings.wodLocations || []).filter((place) => place.id !== id) },
    }, "Removed location");
  }

  function toggleLock(index) {
    setLocks((current) => {
      const next = { ...current };
      if (next[index]) delete next[index];
      else if (wod.movements?.[index]) next[index] = wod.movements[index].id;
      return next;
    });
  }

  async function copyText() {
    if (!wod.text) return;
    try {
      await navigator.clipboard.writeText(wod.text);
    } catch {
      const area = document.createElement("textarea");
      area.value = wod.text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    notify("Workout copied");
  }

  async function shareImage() {
    try {
      await downloadWodPng(wod);
      notify("Image saved");
    } catch {
      notify("Couldn't save the image.");
    }
  }

  function startTimer() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx && !audioRef.current) audioRef.current = new Ctx();
    audioRef.current?.resume?.();
    beep(audioRef.current, 660, 0.12);
    setTiming(true);
  }

  function logWorkout(score, scaling) {
    const clean = score.trim();
    if (!clean) return;
    commit({
      type: "save-workout",
      previousDate: null,
      date: today || todayISO(),
      workout: {
        id: uid(),
        externalId: null,
        origin: "manual",
        source: "built",
        type: type === "hyrox" || focus === "hyrox" ? "hyrox" : (FRESH ? "class" : "crossfit"),
        title: wod.title,
        description: wod.text,
        score: clean.slice(0, 40),
        scoreType: /^\d+\+\d+/.test(clean) ? "rounds" : /^\d+:\d{2}/.test(clean) ? "time" : "other",
        scaling: scaling === "none" ? null : scaling,
        notes: "",
        sets: [],
        durationMin: minutes,
        activeKcal: null,
        avgHr: null,
        rpe: null,
      },
    }, `Logged ${wod.title}`);
    setLogging(false);
    setTiming(false);
  }

  return (
    <div className="wod-builder">
      <p className="fine">Built on this phone. No account and no network.</p>
      <div className="field">
        <span>Location</span>
        <div className="chips">
          {presets.map((preset) => (
            <button type="button" key={preset.id} className={presetId === preset.id ? "chip on" : "chip"} onClick={() => choosePreset(preset)}>{preset.name}</button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Equipment</span>
        <div className="chips">
          {GEAR_LABELS.map(([key, label]) => (
            <button type="button" key={key} className={equipment[key] ? "chip on" : "chip"} onClick={() => toggleGear(key)}>{label}</button>
          ))}
        </div>
        {equipment.dumbbell ? (
          <div className="chips">
            <span>DB pairs</span>
            {DB_WEIGHTS.map((weight) => (
              <button type="button" key={weight} className={equipment.dumbbellWeights.includes(weight) ? "chip on" : "chip"} onClick={() => toggleWeight("db", weight)}>{weight}</button>
            ))}
          </div>
        ) : null}
        {equipment.kettlebell ? (
          <div className="chips">
            <span>KB</span>
            {KB_WEIGHTS.map((weight) => (
              <button type="button" key={weight} className={equipment.kettlebellWeights.includes(weight) ? "chip on" : "chip"} onClick={() => toggleWeight("kb", weight)}>{weight}</button>
            ))}
          </div>
        ) : null}
        <div className="action-row">
          <input value={placeName} placeholder="My garage" aria-label="Custom location name" onChange={(event) => setPlaceName(event.target.value)} />
          <button type="button" className="btn ghost" onClick={savePlace}>Save location</button>
        </div>
        {(state.settings.wodLocations || []).map((place) => (
          <button type="button" key={place.id} className="text-btn" onClick={() => removePlace(place.id)}>Remove {place.name}</button>
        ))}
      </div>
      <div className="field">
        <span>Time</span>
        <div className="chips">
          {TIMES.map((value) => (
            <button type="button" key={value} className={minutes === value ? "chip on" : "chip"} onClick={() => setMinutes(value)}>{value}</button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Type</span>
        <div className="chips">
          {TYPES.map(([id, label]) => (
            <button type="button" key={id} className={type === id ? "chip on" : "chip"} onClick={() => setType(id)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Focus</span>
        <div className="chips">
          {FOCUSES.map(([id, label]) => (
            <button type="button" key={id} className={focus === id ? "chip on" : "chip"} onClick={() => setFocus(id)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Intensity</span>
        <div className="seg thirds">
          {[["easy", "Easy"], ["moderate", "Moderate"], ["hard", "Hard"]].map(([id, label]) => (
            <button type="button" key={id} className={intensity === id ? "on training" : ""} onClick={() => setIntensity(id)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="seg">
        <button type="button" className={!partner ? "on training" : ""} onClick={() => setPartner(false)}>Solo</button>
        <button type="button" className={partner ? "on rest" : ""} onClick={() => setPartner(true)}>Partner</button>
      </div>
      <button type="button" className="btn primary wide" onClick={() => setSeedNum((value) => value + 1)}>Shuffle</button>
      {wod.error ? <p className="empty">{wod.error}</p> : <WodCard wod={wod} locks={locks} onLock={toggleLock} onStart={startTimer} onLog={() => setLogging(true)} onCopy={copyText} onShare={shareImage} />}
      <LiftHint lifts={athlete.lifts} />
      {timing && !wod.error ? <WodTimer wod={wod} audio={audioRef.current} onClose={() => setTiming(false)} onLog={() => setLogging(true)} /> : null}
      {logging && !wod.error ? <LogSheet type={type} onClose={() => setLogging(false)} onSave={logWorkout} /> : null}
    </div>
  );
}

function WodCard({ wod, locks, onLock, onStart, onLog, onCopy, onShare }) {
  return (
    <section className="card whiteboard">
      <div className="card-title">Whiteboard</div>
      <h2 className="wod-title display">{wod.title}</h2>
      <p className="wod-format">{wod.format}</p>
      {wod.cap ? <p className="fine">Cap {wod.cap}</p> : null}
      {wod.partnerNote ? <p>{wod.partnerNote}</p> : null}
      {wod.strength ? (
        <div className="wod-block">
          <div className="stat-label">Strength</div>
          <p>{wod.strength.line}</p>
          {wod.strength.build ? <p className="fine">{wod.strength.build}</p> : null}
        </div>
      ) : null}
      <div className="wod-block">
        {wod.interval ? <p className="fine">{wod.interval.rounds} rounds · {formatSeconds(wod.interval.work)} work / {formatSeconds(wod.interval.rest)} rest</p> : null}
        {wod.movements.map((movement, index) => (
          <div className="wod-move" key={`${movement.id}-${index}`}>
            <div>
              <strong>{movement.detail} {movement.name}</strong>
              <p className="fine">{movement.loads ? `RX ${movement.loads.rxLabel} · ${movement.loads.personal ? "Yours" : "Scaled"} ${movement.loads.scaledLabel}` : movement.rx === movement.scaled ? "" : `RX ${movement.rx} · Scaled ${movement.scaled}`}</p>
            </div>
            <button type="button" className={locks[index] ? "chip on" : "chip"} onClick={() => onLock(index)}>{locks[index] ? "Locked" : "Lock"}</button>
          </div>
        ))}
      </div>
      <p>{wod.stimulus}</p>
      <p className="fine">{wod.loadNote}</p>
      <div className="wod-block">
        <div className="stat-label">Warm-up</div>
        {wod.warmup.map((item) => <p key={item}>{item}</p>)}
      </div>
      <div className="action-row">
        <button type="button" className="btn primary" onClick={onStart}>Start</button>
        <button type="button" className="btn ghost" onClick={onLog}>Log result</button>
      </div>
      <div className="action-row">
        <button type="button" className="btn ghost" onClick={onCopy}>Copy as text</button>
        <button type="button" className="btn ghost" onClick={onShare}>Share as image</button>
      </div>
    </section>
  );
}

function LiftHint({ lifts }) {
  const named = LIFT_FIELDS.filter((field) => lifts[field.id]).slice(0, 4).map((field) => `${field.label} ${lifts[field.id]}`);
  if (!named.length) return <p className="fine">Add a 1RM in Settings or on the PRs screen and the next shuffle will use it. Until then, loads are standard RX.</p>;
  return <p className="fine">Using {named.join(" · ")}.</p>;
}

function LogSheet({ type, onClose, onSave }) {
  const [score, setScore] = useState("");
  const [scaling, setScaling] = useState("scaled");
  const placeholder = type === "amrap" ? "7+12" : type === "fortime" || type === "chipper" ? "14:32" : "Done";
  return (
    <div className="import-overlay">
      <div className="import-screen">
        <header className="page-head">
          <div>
            <h1>Log result</h1>
            <p>Saved with the source Built WOD.</p>
          </div>
          <button type="button" className="text-btn" onClick={onClose}>Close</button>
        </header>
        <label className="field">
          <span>Score</span>
          <input value={score} placeholder={placeholder} onChange={(event) => setScore(event.target.value)} />
        </label>
        <div className="seg thirds">
          {[["rx", "RX"], ["scaled", "Scaled"], ["none", "None"]].map(([id, label]) => (
            <button type="button" key={id} className={scaling === id ? "on training" : ""} onClick={() => setScaling(id)}>{label}</button>
          ))}
        </div>
        <button type="button" className="btn primary wide" onClick={() => onSave(score, scaling)}>Save to the log</button>
      </div>
    </div>
  );
}

function WodTimer({ wod, audio, onClose, onLog }) {
  const length = wod.timer === "intervals"
    ? (wod.interval.work + wod.interval.rest) * wod.interval.rounds
    : wod.metconMinutes * 60;
  const [running, setRunning] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(Date.now());
  const offset = useRef(0);
  const lastMark = useRef(0);

  useEffect(() => {
    let lock;
    navigator.wakeLock?.request?.("screen").then((value) => { lock = value; }).catch(() => {});
    return () => { lock?.release?.(); };
  }, []);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      const next = offset.current + (Date.now() - started.current) / 1000;
      setElapsed(next);
      const mark = markAt(wod, next);
      if (mark !== lastMark.current) {
        lastMark.current = mark;
        beep(audio, mark < 0 ? 520 : 880, 0.15);
      }
    }, 200);
    return () => clearInterval(id);
  }, [running, audio, wod]);

  const done = elapsed >= length;
  const left = Math.max(0, length - elapsed);
  const show = wod.timer === "fortime" ? elapsed : left;
  const minute = Math.min(wod.movements.length - 1, Math.floor(elapsed / 60));
  const phase = phaseAt(wod, elapsed);

  function pause() {
    if (running) {
      offset.current += (Date.now() - started.current) / 1000;
      setRunning(false);
    } else {
      started.current = Date.now();
      setRunning(true);
    }
  }

  return (
    <div className="import-overlay timer-screen">
      <div className="import-screen">
        <header className="page-head">
          <div>
            <h1>{wod.timer === "fortime" ? "For time" : wod.timer === "emom" ? "EMOM" : wod.timer === "intervals" ? "Intervals" : "AMRAP"}</h1>
            <p>{wod.title}</p>
          </div>
          <button type="button" className="text-btn" onClick={onClose}>Close</button>
        </header>
        <p className="timer-digits display">{formatClock(show)}</p>
        {done ? <p className="wod-format">Time.</p> : null}
        {wod.timer === "emom" && wod.movements[minute] ? <p className="wod-format">{wod.movements[minute % wod.movements.length].name}</p> : null}
        {phase ? <p className="wod-format">{phase}</p> : null}
        <button type="button" className="btn primary wide" onClick={pause}>{running ? "Pause" : "Resume"}</button>
        <button type="button" className="btn ghost wide" onClick={onLog}>Log result</button>
      </div>
    </div>
  );
}

function markAt(wod, elapsed) {
  if (wod.timer === "emom") return Math.floor(elapsed / 60);
  if (wod.timer === "intervals") {
    const span = wod.interval.work + wod.interval.rest;
    return Math.floor(elapsed / span) * 2 + (elapsed % span >= wod.interval.work ? 1 : 0);
  }
  const cap = wod.metconMinutes * 60;
  return elapsed >= cap ? -1 : 0;
}

function phaseAt(wod, elapsed) {
  if (wod.timer !== "intervals") return "";
  const span = wod.interval.work + wod.interval.rest;
  const into = elapsed % span;
  const round = Math.min(wod.interval.rounds, Math.floor(elapsed / span) + 1);
  return into < wod.interval.work ? `Round ${round} · work` : `Round ${round} · rest`;
}

function formatClock(seconds) {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatSeconds(seconds) {
  return seconds >= 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : `:${String(seconds).padStart(2, "0")}`;
}

function beep(audio, freq, seconds) {
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = freq;
  gain.gain.value = 0.08;
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + seconds);
}
