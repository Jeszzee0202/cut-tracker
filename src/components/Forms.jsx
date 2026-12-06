import { useEffect, useState } from "react";
import { FRESH, kcal, MEALS, SCORE_TYPES, SOURCES, WORKOUT_TYPES, fmt } from "../lib/model.js";

export function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <div className="handle" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmSheet({ title, body, confirm, tone = "primary", onConfirm, onClose }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="confirm-copy">{body}</p>
      <button type="button" className={`btn wide ${tone === "danger" ? "danger" : "primary"}`} onClick={onConfirm}>{confirm}</button>
      <button type="button" className="btn ghost wide" onClick={onClose}>Cancel</button>
    </Sheet>
  );
}

function Chip({ active, color, onClick, children }) {
  return (
    <button type="button" className={active ? "chip on" : "chip"} style={active && color ? { background: color, color: "#102033", borderColor: color } : undefined} onClick={onClick}>
      {children}
    </button>
  );
}

export function FoodForm({ entry, meal, onSave, onDelete, onClose }) {
  const [name, setName] = useState(entry?.name || "");
  const [mealId, setMealId] = useState(entry?.meal || meal || "breakfast");
  const [p, setP] = useState(entry ? String(entry.p) : "");
  const [c, setC] = useState(entry ? String(entry.c) : "");
  const [f, setF] = useState(entry ? String(entry.f) : "");
  const [saveQuick, setSaveQuick] = useState(false);
  const macros = [p, c, f].map((value) => Number(value));
  const valid = name.trim() && macros.every((value) => Number.isFinite(value) && value >= 0 && value <= 500);
  const live = valid ? kcal(macros[0], macros[1], macros[2]) : null;

  function save(event) {
    event.preventDefault();
    if (!valid) return;
    onSave({
      id: entry?.id,
      name: name.trim(),
      meal: mealId,
      p: macros[0],
      c: macros[1],
      f: macros[2],
      saveQuick: !entry && saveQuick,
    });
  }

  return (
    <Sheet title={entry ? "Edit food" : "Custom food"} onClose={onClose}>
      <form onSubmit={save} className="form">
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Greek yogurt" maxLength={80} required />
        </label>
        <div className="field">
          <span>Meal</span>
          <div className="chips">
            {MEALS.map((item) => (
              <Chip key={item.id} active={mealId === item.id} color={item.color} onClick={() => setMealId(item.id)}>{item.label}</Chip>
            ))}
          </div>
        </div>
        <div className="fields-3">
          <label className="field"><span>Protein</span><input inputMode="decimal" value={p} onChange={(event) => setP(event.target.value)} placeholder="0" /></label>
          <label className="field"><span>Carbs</span><input inputMode="decimal" value={c} onChange={(event) => setC(event.target.value)} placeholder="0" /></label>
          <label className="field"><span>Fat</span><input inputMode="decimal" value={f} onChange={(event) => setF(event.target.value)} placeholder="0" /></label>
        </div>
        <p className="kcal-live display">{live == null ? "—" : fmt(live)} <small>KCAL</small></p>
        {!entry ? (
          <label className="check">
            <input type="checkbox" checked={saveQuick} onChange={(event) => setSaveQuick(event.target.checked)} />
            Save as a quick-add
          </label>
        ) : null}
        <button type="submit" className="btn primary wide" disabled={!valid}>{entry ? "Save changes" : "Add to today"}</button>
        {entry && onDelete ? <button type="button" className="btn danger wide" onClick={onDelete}>Delete</button> : null}
      </form>
    </Sheet>
  );
}

export function WorkoutForm({ workout, date, onSave, onDelete, onClose }) {
  const editing = Boolean(workout);
  const [form, setForm] = useState({
    date: date,
    source: workout?.source && workout.source !== "apple" ? workout.source : workout?.source || (FRESH ? "gym" : "sugarwod"),
    type: workout?.type || (FRESH ? "strength" : "crossfit"),
    typeTouched: Boolean(workout),
    title: workout?.title || "",
    description: workout?.description || "",
    score: workout?.score || "",
    scoreType: workout?.scoreType || "time",
    scaling: workout?.scaling === "scaled" ? "intermediate" : (workout?.scaling || "intermediate"),
    notes: workout?.notes || "",
    durationMin: workout?.durationMin ?? "",
    activeKcal: workout?.activeKcal ?? "",
    avgHr: workout?.avgHr ?? "",
    rpe: workout?.rpe ?? null,
  });

  function set(patch) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function pickSource(id) {
    setForm((current) => {
      const next = { ...current, source: id };
      if (!current.typeTouched) {
        if (id === "hyrox") next.type = "hyrox";
        else if (id === "gym") next.type = "strength";
        else if (id === "sugarwod" || id === "crossfit.com") next.type = "crossfit";
      }
      return next;
    });
  }

  function optional(raw, min, max) {
    if (raw === "" || raw == null) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) return undefined;
    return parsed;
  }

  function save(event) {
    event.preventDefault();
    const title = form.title.trim();
    const description = form.description.trim();
    if (!title && !description) return;
    const durationMin = optional(form.durationMin, 1, 600);
    const activeKcal = optional(form.activeKcal, 0, 5000);
    const avgHr = optional(form.avgHr, 30, 230);
    if (durationMin === undefined || activeKcal === undefined || avgHr === undefined) return;
    onSave(form.date, {
      id: workout?.id,
      externalId: workout?.externalId || null,
      origin: workout?.origin || "manual",
      source: form.source,
      type: form.type,
      title: title || "Workout",
      description,
      score: form.score.trim(),
      scoreType: form.scoreType,
      scaling: form.scaling === "none" ? null : form.scaling,
      notes: form.notes.trim(),
      sets: workout?.sets || [],
      durationMin: durationMin == null ? null : Math.round(durationMin * 10) / 10,
      activeKcal: activeKcal == null ? null : Math.round(activeKcal),
      avgHr: avgHr == null ? null : Math.round(avgHr),
      rpe: form.rpe,
    });
  }

  const sources = SOURCES.filter((source) => source.id !== "apple" || form.source === "apple");
  const scoreTypes = SCORE_TYPES.filter((item) => ["time", "rounds", "load", "reps", "other"].includes(item.id) || item.id === form.scoreType);

  return (
    <Sheet title={editing ? "Edit workout" : "Log workout"} onClose={onClose}>
      <form onSubmit={save} className="form">
        <a className="btn ghost wide" href="https://www.crossfit.com/wod" target="_blank" rel="noreferrer">Open CrossFit.com WOD</a>
        <label className="field">
          <span>Date</span>
          <input type="date" value={form.date} max="9999-12-31" onChange={(event) => set({ date: event.target.value })} required />
        </label>
        <div className="field">
          <span>Source</span>
          <div className="chips">
            {sources.map((source) => (
              <Chip key={source.id} active={form.source === source.id} color={source.color} onClick={() => pickSource(source.id)}>{source.short}</Chip>
            ))}
          </div>
        </div>
        <div className="field">
          <span>Type</span>
          <div className="chips">
            {WORKOUT_TYPES.map((type) => (
              <Chip key={type.id} active={form.type === type.id} onClick={() => set({ type: type.id, typeTouched: true })}>{type.label}</Chip>
            ))}
          </div>
        </div>
        <label className="field">
          <span>Title</span>
          <input value={form.title} onChange={(event) => set({ title: event.target.value })} placeholder="Fran, noon class, 5k" maxLength={140} />
        </label>
        <label className="field">
          <span>Workout</span>
          <textarea value={form.description} onChange={(event) => set({ description: event.target.value })} placeholder="Paste the workout" rows={5} />
        </label>
        <label className="field">
          <span>Score</span>
          <input value={form.score} onChange={(event) => set({ score: event.target.value })} placeholder="4:51, 6+125, 225, 193" maxLength={40} />
        </label>
        <div className="chips">
          {scoreTypes.map((item) => (
            <Chip key={item.id} active={form.scoreType === item.id} onClick={() => set({ scoreType: item.id })}>{item.label}</Chip>
          ))}
        </div>
        <div className="chips">
          <Chip active={form.scaling === "beginner"} color="#22d3ee" onClick={() => set({ scaling: "beginner" })}>Beginner</Chip>
          <Chip active={form.scaling === "intermediate"} color="#ffd23f" onClick={() => set({ scaling: "intermediate" })}>Int</Chip>
          <Chip active={form.scaling === "rx"} color="#c6f531" onClick={() => set({ scaling: "rx" })}>RX</Chip>
          <Chip active={form.scaling === "none"} onClick={() => set({ scaling: "none" })}>None</Chip>
        </div>
        <div className="fields-3">
          <label className="field"><span>Minutes</span><input inputMode="decimal" value={form.durationMin} onChange={(event) => set({ durationMin: event.target.value })} placeholder="—" /></label>
          <label className="field"><span>Active kcal</span><input inputMode="decimal" value={form.activeKcal} onChange={(event) => set({ activeKcal: event.target.value })} placeholder="—" /></label>
          <label className="field"><span>Avg HR</span><input inputMode="numeric" value={form.avgHr} onChange={(event) => set({ avgHr: event.target.value })} placeholder="—" /></label>
        </div>
        <div className="field">
          <span>RPE</span>
          <div className="rpe">
            {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
              <button type="button" key={value} className={form.rpe === value ? "on" : ""} onClick={() => set({ rpe: form.rpe === value ? null : value })}>{value}</button>
            ))}
          </div>
        </div>
        <label className="field">
          <span>Notes</span>
          <textarea value={form.notes} onChange={(event) => set({ notes: event.target.value })} rows={2} placeholder="How it felt" />
        </label>
        <button type="submit" className="btn primary wide" disabled={!form.title.trim() && !form.description.trim()}>{editing ? "Save workout" : "Add workout"}</button>
        {editing && onDelete ? <button type="button" className="btn danger wide" onClick={onDelete}>Delete</button> : null}
      </form>
    </Sheet>
  );
}
