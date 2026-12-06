import { useEffect, useState } from "react";
import { ACTIVITIES, rateChoices } from "../lib/targets.js";
import { LB_PER_KG, cmFromFeet, feetFromCm } from "../lib/units.js";

function DecimalField({ label, value, resetKey, onCommit, suffix }) {
  const [text, setText] = useState(() => value == null ? "" : String(value));
  useEffect(() => {
    setText(value == null ? "" : String(value));
    // Reset only when the unit system changes. Following `value` would erase a trailing decimal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);
  return (
    <label className="field">
      <span>{label}</span>
      <div className="weigh-line">
        <input
          inputMode="decimal"
          value={text}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            const parsed = Number(next);
            if (next.trim() !== "" && Number.isFinite(parsed)) onCommit(parsed);
          }}
        />
        {suffix ? <em>{suffix}</em> : null}
      </div>
    </label>
  );
}

function roundTo(value, digits) {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

export function ProfileForm({ profile, onChange, part }) {
  const metric = profile.units === "metric";
  const feet = feetFromCm(profile.heightCm);
  const weightShown = roundTo(metric ? profile.weightLb / LB_PER_KG : profile.weightLb, 1);
  const goalShown = roundTo(metric ? profile.goalWeightLb / LB_PER_KG : profile.goalWeightLb, 1);
  const patch = (next) => onChange({ ...profile, ...next });

  return (
    <>
      {part === "body" ? (
        <>
          <label className="field">
            <span>Name, optional</span>
            <input value={profile.name} maxLength={40} placeholder="Alex" onChange={(event) => patch({ name: event.target.value })} />
          </label>
          <div className="field">
            <span>Sex</span>
            <div className="seg">
              <button type="button" className={profile.sex === "male" ? "on training" : ""} onClick={() => patch({ sex: "male" })}>Male</button>
              <button type="button" className={profile.sex === "female" ? "on rest" : ""} onClick={() => patch({ sex: "female" })}>Female</button>
            </div>
            <p className="fine">Used only for the calorie equation.</p>
          </div>
          <DecimalField label="Age" value={profile.age} resetKey="age" onCommit={(age) => patch({ age: Math.round(age) })} />
          <div className="field">
            <span>Units</span>
            <div className="seg">
              <button type="button" className={!metric ? "on training" : ""} onClick={() => patch({ units: "us" })}>ft / lb</button>
              <button type="button" className={metric ? "on rest" : ""} onClick={() => patch({ units: "metric" })}>cm / kg</button>
            </div>
          </div>
          {metric ? (
            <DecimalField
              label="Height"
              suffix="cm"
              value={Math.round(profile.heightCm)}
              resetKey={profile.units}
              onCommit={(cm) => patch({ heightCm: cm })}
            />
          ) : (
            <div className="fields-2">
              <DecimalField
                label="Feet"
                suffix="ft"
                value={feet.feet}
                resetKey={profile.units}
                onCommit={(nextFeet) => patch({ heightCm: cmFromFeet(nextFeet, feet.inches) })}
              />
              <DecimalField
                label="Inches"
                suffix="in"
                value={feet.inches}
                resetKey={profile.units}
                onCommit={(nextInches) => patch({ heightCm: cmFromFeet(feet.feet, nextInches) })}
              />
            </div>
          )}
          <DecimalField
            label="Weight"
            suffix={metric ? "kg" : "lb"}
            value={weightShown}
            resetKey={profile.units}
            onCommit={(value) => patch({ weightLb: metric ? value * LB_PER_KG : value })}
          />
        </>
      ) : null}

      {part === "activity" ? (
        <>
          <div className="choice-list">
            {ACTIVITIES.map((item) => (
              <button type="button" key={item.id} className={profile.activity === item.id ? "choice on" : "choice"} onClick={() => patch({ activity: item.id })}>
                <b>{item.label}</b>
                <span>{item.detail}</span>
              </button>
            ))}
          </div>
          <div className="field">
            <span>Training days a week</span>
            <div className="chips">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((count) => (
                <button type="button" key={count} className={profile.trainingDays === count ? "chip on" : "chip"} onClick={() => patch({ trainingDays: count })}>{count}</button>
              ))}
            </div>
            <p className="fine">These days get the higher calorie target. The rest of the week uses the rest-day target.</p>
          </div>
        </>
      ) : null}

      {part === "goal" ? (
        <>
          <div className="seg thirds">
            {[["cut", "Cut"], ["maintain", "Maintain"], ["gain", "Gain"]].map(([id, label]) => (
              <button
                type="button"
                key={id}
                className={profile.goal === id ? (id === "gain" ? "on rest" : "on training") : ""}
                onClick={() => patch({
                  goal: id,
                  rateLb: id === "maintain" ? 0 : rateChoices(id).includes(profile.rateLb) ? profile.rateLb : rateChoices(id)[0],
                })}
              >{label}</button>
            ))}
          </div>
          <DecimalField
            label="Goal weight"
            suffix={metric ? "kg" : "lb"}
            value={goalShown}
            resetKey={`${profile.units}-goal`}
            onCommit={(value) => patch({ goalWeightLb: metric ? value * LB_PER_KG : value })}
          />
          {profile.goal === "maintain" ? (
            <p className="fine">Calories stay near maintenance. Protein stays high enough to hold muscle.</p>
          ) : (
            <div className="field">
              <span>{profile.goal === "cut" ? "Loss per week" : "Gain per week"}</span>
              <div className="chips">
                {rateChoices(profile.goal).map((rate) => (
                  <button type="button" key={rate} className={profile.rateLb === rate ? "chip on" : "chip"} onClick={() => patch({ rateLb: rate })}>
                    {rate} lb
                  </button>
                ))}
              </div>
              <p className="fine">About {Math.round((profile.rateLb * 3500) / 7)} kcal a day {profile.goal === "cut" ? "under" : "over"} maintenance. The rate is in pounds either way.</p>
            </div>
          )}
        </>
      ) : null}
    </>
  );
}
