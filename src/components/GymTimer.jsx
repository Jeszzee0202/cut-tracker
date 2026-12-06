import { useEffect, useMemo, useRef, useState } from "react";
import { useCut } from "../context.js";
import {
  TIMER_MODES,
  compileProgram,
  cueSchedule,
  cuesDue,
  defaultConfig,
  formatClock,
  positionAt,
  resultScore,
} from "../lib/gym-timer.js";
import { FRESH, uid } from "../lib/model.js";

export function GymTimer({ initial, autoStart = false, overlay = false, onClose, onLog }) {
  const { state, commit, notify } = useCut();
  const [config, setConfig] = useState(() => ({ ...defaultConfig(initial?.mode || "amrap"), ...initial }));
  const [running, setRunning] = useState(autoStart);
  const [elapsedBase, setElapsedBase] = useState(0);
  const [stamp, setStamp] = useState(0);
  const [locked, setLocked] = useState(false);
  const [rounds, setRounds] = useState(0);
  const [reps, setReps] = useState(0);
  const [laps, setLaps] = useState([]);
  const [favoriteName, setFavoriteName] = useState("");
  const resumedAt = useRef(Date.now());
  const lastElapsed = useRef(0);
  const audio = useRef(null);
  const wake = useRef(null);

  const program = useMemo(() => compileProgram(config), [config]);
  const schedule = useMemo(() => cueSchedule(program), [program]);
  const elapsed = running ? elapsedBase + (Date.now() - resumedAt.current) / 1000 : elapsedBase;
  const position = positionAt(program, elapsed);

  useEffect(() => {
    if (!autoStart) return undefined;
    audio.current = createBeeper();
    audio.current.resume();
    requestWake();
    return undefined;
  }, [autoStart]);

  useEffect(() => {
    if (!running) return undefined;
    const tick = () => {
      const next = elapsedBase + (Date.now() - resumedAt.current) / 1000;
      playCues(schedule, lastElapsed.current, next, config.voice, audio.current);
      lastElapsed.current = next;
      setStamp(next);
      if (next >= program.total && config.mode !== "stopwatch") {
        setElapsedBase(program.total);
        setRunning(false);
      }
    };
    const interval = setInterval(tick, 100);
    return () => clearInterval(interval);
  }, [running, elapsedBase, schedule, program.total, config.mode, config.voice]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        setStamp(Date.now());
        requestWake();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => () => { wake.current?.release?.(); audio.current?.close?.(); }, []);

  function begin() {
    audio.current = audio.current || createBeeper();
    audio.current.resume();
    resumedAt.current = Date.now();
    lastElapsed.current = elapsedBase;
    setRunning(true);
    requestWake();
  }

  function pause() {
    if (locked) return;
    if (running) {
      const next = elapsedBase + (Date.now() - resumedAt.current) / 1000;
      setElapsedBase(next);
      lastElapsed.current = next;
      setRunning(false);
    } else begin();
  }

  function reset() {
    if (locked) return;
    setRunning(false);
    setElapsedBase(0);
    lastElapsed.current = 0;
    setRounds(0);
    setReps(0);
    setLaps([]);
  }

  function requestWake() {
    navigator.wakeLock?.request?.("screen").then((lock) => { wake.current = lock; }).catch(() => {});
  }

  function faceTap() {
    if (position.done || position.phase === "lead") return;
    if (config.mode === "amrap") setRounds((value) => value + 1);
    if (config.mode === "fortime" || config.mode === "stopwatch") {
      const split = Math.max(0, elapsed - program.lead);
      setLaps((list) => [...list, split].slice(-12));
    }
  }

  function finishScore() {
    return resultScore(config, Math.min(elapsed, program.total), rounds, reps);
  }

  function saveFavorite() {
    const name = (favoriteName || config.name || "Timer").trim().slice(0, 40);
    if (!name) return;
    const preset = { ...config, id: uid(), name };
    commit({
      type: "patch-settings",
      patch: { timerPresets: [...(state.settings.timerPresets || []), preset].slice(-20) },
    }, `Saved ${name}`);
    setFavoriteName("");
  }

  const setup = (
    <div className="timer-setup">
      <header className="page-head">
        <div>
          <h1>Timers</h1>
          <p>Gym clock. Stays on this phone.</p>
        </div>
        {onClose ? <button type="button" className="text-btn" onClick={onClose}>Close</button> : null}
      </header>
      <div className="chips">
        {TIMER_MODES.map(([id, label]) => (
          <button type="button" key={id} className={config.mode === id ? "chip on" : "chip"} onClick={() => setConfig(defaultConfig(id))}>{label}</button>
        ))}
      </div>
      <ModeFields config={config} setConfig={setConfig} />
      <div className="field">
        <span>Lead-in</span>
        <div className="chips">
          {[0, 3, 5, 10, 15].map((seconds) => (
            <button type="button" key={seconds} className={config.leadIn === seconds ? "chip on" : "chip"} onClick={() => setConfig({ ...config, leadIn: seconds })}>{seconds === 0 ? "None" : `${seconds}s`}</button>
          ))}
        </div>
      </div>
      <label className="check">
        <input type="checkbox" checked={config.voice !== false} onChange={(event) => setConfig({ ...config, voice: event.target.checked })} />
        Voice callouts
      </label>
      <button type="button" className="btn primary wide" onClick={begin}>Start</button>
      <div className="field">
        <span>Favorites</span>
        <div className="chips">
          {(state.settings.timerPresets || []).map((preset) => (
            <button type="button" key={preset.id} className="chip" onClick={() => setConfig({ ...defaultConfig(preset.mode), ...preset })}>{preset.name}</button>
          ))}
        </div>
        <div className="action-row">
          <input value={favoriteName} placeholder={config.name || "Name this timer"} aria-label="Favorite timer name" onChange={(event) => setFavoriteName(event.target.value)} />
          <button type="button" className="btn ghost" onClick={saveFavorite}>Save</button>
        </div>
        {(state.settings.timerPresets || []).map((preset) => (
          <button type="button" key={`${preset.id}-x`} className="text-btn" onClick={() => commit({
            type: "patch-settings",
            patch: { timerPresets: state.settings.timerPresets.filter((item) => item.id !== preset.id) },
          }, "Removed timer")}>Remove {preset.name}</button>
        ))}
      </div>
    </div>
  );

  const clock = (
    <div className={`gym-overlay ${position.phase} ${position.final ? "final" : ""} ${position.flash ? "flash" : ""}`} data-stamp={stamp}>
      <div className="gym-main">
        <header className="page-head">
          <div>
            <h1>{modeTitle(config)}</h1>
            <p>{config.name}</p>
          </div>
          <button type="button" className="text-btn" disabled={locked} onClick={onClose || reset}>Close</button>
        </header>
        {position.round && position.rounds > 1 ? <p className="gym-round">Round {position.round} / {position.rounds}</p> : null}
        <button type="button" className="gym-face" onClick={faceTap} aria-label={config.mode === "amrap" ? "Count a round" : "Clock"}>
          <span className="gym-digits display">{formatClock(position.display, config.mode === "stopwatch")}</span>
          <span className="gym-phase">{position.done ? "Time" : position.label}</span>
        </button>
        {position.next && !position.done ? <p className="gym-next">Next · {position.next}</p> : null}
        {config.mode === "amrap" ? (
          <div className="gym-count">
            <strong className="display">{rounds}+{reps}</strong>
            <button type="button" className="btn ghost" onClick={() => setReps((value) => value + 1)}>+ rep</button>
          </div>
        ) : null}
        {laps.length ? <p className="fine">{laps.slice(-3).map((lap, index) => `Split ${laps.length - 2 + index > 0 ? laps.length - laps.slice(-3).length + index + 1 : index + 1} ${formatClock(lap)}`).join(" · ")}</p> : null}
      </div>
      <div className={`gym-controls ${locked ? "is-locked" : ""}`}>
        <button type="button" className="btn primary" disabled={locked} onClick={pause}>{running ? "Pause" : "Resume"}</button>
        <button type="button" className="btn ghost" disabled={locked} onClick={reset}>Reset</button>
        <button type="button" className={locked ? "btn primary" : "btn ghost"} onClick={() => setLocked((value) => !value)}>{locked ? "Unlock" : "Lock"}</button>
        {position.done || elapsed > program.lead ? (
          <button type="button" className="btn ghost" onClick={() => onLog?.({ ...finishScore(), name: config.name, mode: config.mode })}>Log result</button>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      {overlay && !running && elapsedBase === 0 ? <div className="import-overlay"><div className="import-screen">{setup}</div></div> : null}
      {!overlay && !running && elapsedBase === 0 ? setup : null}
      {running || elapsedBase > 0 ? clock : null}
    </>
  );
}

function ModeFields({ config, setConfig }) {
  if (config.mode === "emom") {
    return (
      <>
        <div className="field">
          <span>Every</span>
          <div className="chips">
            {[[60, "EMOM"], [120, "E2MOM"], [180, "Every 3"]].map(([seconds, label]) => (
              <button type="button" key={seconds} className={config.every === seconds ? "chip on" : "chip"} onClick={() => setConfig({ ...config, every: seconds, name: label })}>{label}</button>
            ))}
          </div>
        </div>
        <NumberField label="Rounds" value={config.rounds} min={1} max={120} onChange={(rounds) => setConfig({ ...config, rounds })} />
      </>
    );
  }
  if (config.mode === "tabata") {
    return (
      <div className="fields-3">
        <NumberField label="Work sec" value={config.work} min={5} max={180} onChange={(work) => setConfig({ ...config, work })} />
        <NumberField label="Rest sec" value={config.rest} min={0} max={180} onChange={(rest) => setConfig({ ...config, rest })} />
        <NumberField label="Rounds" value={config.rounds} min={1} max={40} onChange={(rounds) => setConfig({ ...config, rounds })} />
      </div>
    );
  }
  if (config.mode === "intervals") {
    const blocks = config.blocks || [];
    return (
      <div className="field">
        <span>Blocks</span>
        {blocks.map((block, index) => (
          <div className="fields-3" key={`${index}-${block.work}`}>
            <NumberField label="Work sec" value={block.work} min={5} max={3600} onChange={(work) => updateBlock(config, setConfig, index, { work })} />
            <NumberField label="Rest sec" value={block.rest} min={0} max={3600} onChange={(rest) => updateBlock(config, setConfig, index, { rest })} />
            <NumberField label="Rounds" value={block.rounds} min={1} max={40} onChange={(rounds) => updateBlock(config, setConfig, index, { rounds })} />
          </div>
        ))}
        <button type="button" className="btn ghost wide" onClick={() => setConfig({ ...config, blocks: [...blocks, { work: 60, rest: 30, rounds: 2 }] })}>Add block</button>
      </div>
    );
  }
  if (config.mode === "stopwatch") return <p className="fine">Counts up. Tap the clock for a split.</p>;
  const minutes = Math.max(1, Math.round((config.cap || 60) / 60));
  return <NumberField label="Minutes" value={minutes} min={1} max={180} onChange={(value) => setConfig({ ...config, cap: value * 60, name: `${modeTitle(config)} ${value}` })} />;
}

function NumberField({ label, value, min, max, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input inputMode="numeric" value={value} onChange={(event) => {
        const parsed = Number(event.target.value);
        if (Number.isFinite(parsed)) onChange(Math.min(max, Math.max(min, Math.round(parsed))));
      }} />
    </label>
  );
}

function updateBlock(config, setConfig, index, patch) {
  const blocks = config.blocks.map((block, item) => item === index ? { ...block, ...patch } : block);
  setConfig({ ...config, blocks });
}

function modeTitle(config) {
  return TIMER_MODES.find((item) => item[0] === config.mode)?.[1] || "Timer";
}

function playCues(schedule, from, to, voice, beeper) {
  for (const cue of cuesDue(schedule, from, to)) {
    if (cue.kind === "count") {
      beeper?.beep(740, 0.09);
      say(String(cue.value), voice);
    } else if (cue.kind === "tick") beeper?.beep(660, 0.08);
    else if (cue.kind === "phase") {
      beeper?.beep(cue.phase === "rest" ? 520 : 880, 0.14);
      if (cue.say) say(cue.say, voice);
      navigator.vibrate?.(cue.phase === "rest" ? 30 : 50);
    } else if (cue.kind === "halfway") say("halfway", voice);
    else if (cue.kind === "done") {
      beeper?.beep(440, 0.28);
      say("time", voice);
      navigator.vibrate?.([80, 40, 80]);
    }
  }
}

function say(text, enabled) {
  if (!enabled || !window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1.05;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

function createBeeper() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = Ctx ? new Ctx() : null;
  return {
    resume() { ctx?.resume?.(); },
    beep(freq, dur) {
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.07;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    },
    close() { ctx?.close?.(); },
  };
}

export function logTimerWorkout(commit, today, result, tier) {
  const clean = String(result?.score || "").trim();
  if (!clean) return;
  commit({
    type: "save-workout",
    previousDate: null,
    date: today,
    workout: {
      id: uid(),
      externalId: null,
      origin: "manual",
      source: "built",
      type: FRESH ? "class" : "crossfit",
      title: result.name || "Timer",
      description: `${result.mode || "timer"} · ${clean}`,
      score: clean.slice(0, 40),
      scoreType: result.scoreType || "other",
      scaling: tier || null,
      notes: "",
      sets: [],
      durationMin: null,
      activeKcal: null,
      avgHr: null,
      rpe: null,
    },
  }, `Logged ${result.name || "timer"}`);
}
