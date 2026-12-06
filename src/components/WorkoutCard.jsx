import { formatScore, formatShort, sourceMeta } from "../lib/model.js";

export function WorkoutCard({ workout, expanded, onToggle, onEdit, onOpenDay }) {
  const source = sourceMeta(workout.source);
  const score = formatScore(workout);
  return (
    <article className="wcard" style={{ "--accent": source.color }}>
      <div className="wtop">
        <button type="button" className="wopen" onClick={onToggle}>
          {workout.date && onOpenDay ? (
            <span className="date-link" onClick={(event) => { event.stopPropagation(); onOpenDay(workout.date); }} role="link">{formatShort(workout.date)}</span>
          ) : null}
          <h3>{workout.title}</h3>
        </button>
        {score ? <div className="wscore display">{score}</div> : null}
      </div>
      <div className="wmeta">
        <span className="source-chip" style={{ color: source.color, borderColor: source.color }}>{source.label}</span>
        {workout.scaling === "rx" ? <span className="badge rx">RX</span> : null}
        {workout.scaling === "intermediate" ? <span className="badge scaled">INT</span> : null}
        {workout.scaling === "beginner" ? <span className="badge scaled">BEG</span> : null}
        {workout.scaling === "scaled" ? <span className="badge scaled">SCALED</span> : null}
        {workout.durationMin ? <span>{workout.durationMin} min</span> : null}
        {workout.rpe ? <span>RPE {workout.rpe}</span> : null}
        {workout.avgHr ? <span>{workout.avgHr} bpm</span> : null}
        {workout.activeKcal ? <span>{workout.activeKcal} kcal</span> : null}
      </div>
      {workout.versus ? <p className={`versus ${workout.versus.tone}`}>{workout.versus.text}</p> : null}
      {expanded ? (
        <div className="expand">
          {workout.description ? <pre>{workout.description}</pre> : null}
          {workout.sets?.length ? <div className="sets">{workout.sets.map((set, index) => <span key={`${set}-${index}`}>{set}</span>)}</div> : null}
          {workout.notes ? <p className="notes">{workout.notes}</p> : null}
          {onEdit ? <button type="button" className="btn ghost" onClick={onEdit}>Edit or delete</button> : null}
        </div>
      ) : null}
    </article>
  );
}
