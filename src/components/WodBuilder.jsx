import { useEffect, useMemo, useRef, useState } from "react";
import { useCut } from "../context.js";
import { JESSE_ATHLETE } from "../data/jesse-athlete.js";
import seed from "../data/seed.js";
import { FRESH, todayISO, uid } from "../lib/model.js";
import { generateWod, recentTextFromState } from "../lib/wod/generate.js";
import { LIFT_FIELDS, resolveLifts } from "../lib/wod/lifts.js";
import { BAG_WEIGHTS, BALL_WEIGHTS, DB_WEIGHTS, ENV_LABELS, GEAR_LABELS, KB_WEIGHTS, LOCATION_PRESETS, RUN_COURSES, cloneGear } from "../lib/wod/locations.js";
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
  const [tier, setTier] = useState(state.settings.wodTier || "intermediate");
  const [locks, setLocks] = useState({});
  const [placeName, setPlaceName] = useState("");
  const [timing, setTiming] = useState(false);
  const [logging, setLogging] = useState(false);
  const audioRef = useRef(null);
  const gearKey = JSON.stringify(equipment);
  const athlete = useMemo(() => ({
    sex: state.settings.wodSex || state.settings.profile?.sex || JESSE_ATHLETE?.sex || "male",
    jesse: !FRESH,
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
      if (key === "barbell" && next.barbell && !next.barbellMax) next.barbellMax = 300;
      return next;
    });
  }

  function setOwned(field, next) {
    setPresetId("custom");
    setEquipment((current) => ({ ...current, [field]: next }));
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
      await downloadWodPng(wod, tier);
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
        scaling,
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
        <span>Place</span>
        <div className="chips">
          {ENV_LABELS.map(([key, label]) => (
            <button type="button" key={key} className={equipment[key] ? "chip on" : "chip"} onClick={() => toggleGear(key)}>{label}</button>
          ))}
        </div>
        {equipment.run ? (
          <div className="chips">
            {RUN_COURSES.map(([id, label]) => (
              <button type="button" key={id} className={equipment.runCourse === id ? "chip on" : "chip"} onClick={() => setOwned("runCourse", id)}>{label}</button>
            ))}
          </div>
        ) : <p className="fine">No run: the generator uses a rower, bike, or ski, or else burpees, jumping jacks, or high knees.</p>}
      </div>
      <div className="field">
        <span>Equipment</span>
        <div className="chips">
          {GEAR_LABELS.map(([key, label]) => (
            <button type="button" key={key} className={equipment[key] ? "chip on" : "chip"} onClick={() => toggleGear(key)}>{label}</button>
          ))}
        </div>
        {equipment.barbell ? (
          <label className="field">
            <span>Max load on the bar, lb</span>
            <input inputMode="numeric" value={equipment.barbellMax ?? ""} onChange={(event) => setOwned("barbellMax", event.target.value ? Number(event.target.value) : null)} />
          </label>
        ) : null}
        <OwnedWeights label="Dumbbells" hint="Tap once for a pair, again for a single, again to remove." options={DB_WEIGHTS} owned={equipment.dumbbells} onChange={(next) => setOwned("dumbbells", next)} />
        <OwnedWeights label="Kettlebells" hint="Same as dumbbells. A single 53 and a pair of 35s can both be saved." options={KB_WEIGHTS} owned={equipment.kettlebells} onChange={(next) => setOwned("kettlebells", next)} />
        <NumberWeights label="Wall balls" note={equipment.wall ? "" : "Wall balls also need a wall."} options={BALL_WEIGHTS} owned={equipment.wallballs} onChange={(next) => setOwned("wallballs", next)} />
        <NumberWeights label="Sandbags" options={BAG_WEIGHTS} owned={equipment.sandbags} onChange={(next) => setOwned("sandbags", next)} />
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
      {wod.error ? <p className="empty">{wod.error}</p> : <WodCard wod={wod} tier={tier} setTier={setTier} locks={locks} onLock={toggleLock} onStart={startTimer} onLog={() => setLogging(true)} onCopy={copyText} onShare={shareImage} />}
      <LiftHint lifts={athlete.lifts} />
      {timing && !wod.error ? <WodTimer wod={wod} tier={tier} audio={audioRef.current} onClose={() => setTiming(false)} onLog={() => setLogging(true)} /> : null}
      {logging && !wod.error ? <LogSheet type={type} tier={tier} onClose={() => setLogging(false)} onSave={logWorkout} /> : null}
    </div>
  );
}

function WodCard({ wod, tier, setTier, locks, onLock, onStart, onLog, onCopy, onShare }) {
  return (
    <section className="card whiteboard">
      <div className="card-title">Whiteboard</div>
      <h2 className="wod-title display">{wod.title}</h2>
      <p className="wod-format">{wod.format}</p>
      {wod.caps ? <p className="fine">Caps · Beg {wod.caps.beginner}:00 · Int {wod.caps.intermediate}:00 · RX {wod.caps.rx}:00</p> : null}
      <div className="seg thirds tier-tabs">
        {[["beginner", "Beginner"], ["intermediate", "Int"], ["rx", "RX"]].map(([id, label]) => (
          <button type="button" key={id} className={tier === id ? "on training" : ""} onClick={() => setTier(id)}>{label}</button>
        ))}
      </div>
      {wod.partnerNote ? <p>{wod.partnerNote}</p> : null}
      {wod.strength?.tiers ? (
        <div className="wod-block">
          <div className="stat-label">Strength · {tierLabel(tier)}</div>
          <p>{wod.strength.tiers[tier].line}</p>
          {wod.strength.jesse ? <p className="fine">Jesse · {wod.strength.jesse}</p> : null}
          {wod.strength.build ? <p className="fine">{wod.strength.build}</p> : null}
        </div>
      ) : null}
      <div className="wod-block">
        {wod.interval ? <p className="fine">{wod.interval.rounds} rounds · {formatSeconds(wod.interval.work)} work / {formatSeconds(wod.interval.rest)} rest</p> : null}
        {wod.movements.map((movement, index) => (
          <div className="wod-move" key={`${movement.id}-${index}`}>
            <div>
              <strong>{movement.tiers[tier].text}</strong>
              {movement.jesse ? <p className="fine">Jesse · {movement.jesse}</p> : null}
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

function LogSheet({ type, tier, onClose, onSave }) {
  const [score, setScore] = useState("");
  const [scaling, setScaling] = useState(tier || "intermediate");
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
          {[["beginner", "Beginner"], ["intermediate", "Int"], ["rx", "RX"]].map(([id, label]) => (
            <button type="button" key={id} className={scaling === id ? "on training" : ""} onClick={() => setScaling(id)}>{label}</button>
          ))}
        </div>
        <button type="button" className="btn primary wide" onClick={() => onSave(score, scaling)}>Save to the log</button>
      </div>
    </div>
  );
}

function WodTimer({ wod, tier, audio, onClose, onLog }) {
  const minutes = wod.caps?.[tier] || wod.metconMinutes;
  const length = wod.timer === "intervals"
    ? (wod.interval.work + wod.interval.rest) * wod.interval.rounds
    : minutes * 60;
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
      const mark = markAt(wod, next, length);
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

function markAt(wod, elapsed, length) {
  if (wod.timer === "emom") return Math.floor(elapsed / 60);
  if (wod.timer === "intervals") {
    const span = wod.interval.work + wod.interval.rest;
    return Math.floor(elapsed / span) * 2 + (elapsed % span >= wod.interval.work ? 1 : 0);
  }
  return elapsed >= length ? -1 : 0;
}

function tierLabel(tier) {
  return tier === "beginner" ? "Beginner" : tier === "rx" ? "RX" : "Intermediate";
}

function OwnedWeights({ label, hint, options, owned, onChange }) {
  const [custom, setCustom] = useState("");
  function cycle(lb) {
    const current = owned.find((item) => item.lb === lb);
    const next = !current ? [...owned, { lb, pair: true }]
      : current.pair ? owned.map((item) => item.lb === lb ? { ...item, pair: false } : item)
      : owned.filter((item) => item.lb !== lb);
    onChange(next.sort((a, b) => a.lb - b.lb));
  }
  function addCustom() {
    const lb = Math.round(Number(custom));
    if (!lb || lb < 1 || lb > 300) return;
    if (owned.some((item) => item.lb === lb)) return;
    onChange([...owned, { lb, pair: true }].sort((a, b) => a.lb - b.lb));
    setCustom("");
  }
  return (
    <div className="field">
      <span>{label}</span>
      <div className="chips">
        {options.map((lb) => {
          const item = owned.find((entry) => entry.lb === lb);
          const text = !item
            ? (lb === 70 && label.startsWith("Dumb") ? "70+" : String(lb))
            : item.pair ? `${lb} pair` : `${lb} single`;
          return <button type="button" key={lb} className={item ? "chip on" : "chip"} onClick={() => cycle(lb)}>{text}</button>;
        })}
        {owned.filter((item) => !options.includes(item.lb)).map((item) => (
          <button type="button" key={item.lb} className="chip on" onClick={() => cycle(item.lb)}>{item.pair ? `${item.lb} pair` : `${item.lb} single`}</button>
        ))}
      </div>
      <div className="action-row">
        <input inputMode="numeric" value={custom} placeholder="Custom lb" aria-label={`Custom ${label} weight`} onChange={(event) => setCustom(event.target.value)} />
        <button type="button" className="btn ghost" onClick={addCustom}>Add</button>
      </div>
      <p className="fine">{hint}</p>
    </div>
  );
}

function NumberWeights({ label, note, options, owned, onChange }) {
  const [custom, setCustom] = useState("");
  function toggle(lb) {
    onChange(owned.includes(lb) ? owned.filter((item) => item !== lb) : [...owned, lb].sort((a, b) => a - b));
  }
  return (
    <div className="field">
      <span>{label}</span>
      <div className="chips">
        {options.map((lb) => (
          <button type="button" key={lb} className={owned.includes(lb) ? "chip on" : "chip"} onClick={() => toggle(lb)}>{lb}</button>
        ))}
      </div>
      <div className="action-row">
        <input inputMode="numeric" value={custom} placeholder="Custom lb" aria-label={`Custom ${label} weight`} onChange={(event) => setCustom(event.target.value)} />
        <button type="button" className="btn ghost" onClick={() => {
          const lb = Math.round(Number(custom));
          if (lb > 0 && !owned.includes(lb)) onChange([...owned, lb].sort((a, b) => a - b));
          setCustom("");
        }}>Add</button>
      </div>
      {note ? <p className="fine">{note}</p> : null}
    </div>
  );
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
