import { useState, useRef } from "react";
import { ProfileForm } from "../components/ProfileForm.jsx";
import { useCut } from "../context.js";
import { JESSE_ATHLETE } from "../data/jesse-athlete.js";
import { APP_NAME, FRESH, fmt, uid } from "../lib/model.js";
import { buildPlan, profileError } from "../lib/targets.js";
import { LIFT_FIELDS } from "../lib/wod/lifts.js";

function NumField({ label, value, min, max, onCommit }) {
  const [text, setText] = useState(null);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        inputMode="decimal"
        value={text == null ? String(value) : text}
        onFocus={() => setText(String(value))}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const parsed = Number(text);
          if (text != null && String(text).trim() !== "" && Number.isFinite(parsed) && parsed >= min && parsed <= max) onCommit(parsed);
          setText(null);
        }}
      />
    </label>
  );
}

export function Settings() {
  const {
    state, commit, loadSugarwod, importHealth, exportData, importJson, confirmReset, healthJob, healthSummary, openImport,
  } = useCut();
  const { settings } = state;
  const healthRef = useRef(null);
  const jsonRef = useRef(null);
  const [last90, setLast90] = useState(true);

  function patchTraining(key, value) {
    commit({ type: "patch-settings", patch: { training: { ...settings.training, [key]: value } } });
  }
  function patchRest(key, value) {
    commit({ type: "patch-settings", patch: { rest: { ...settings.rest, [key]: value } } });
  }

  return (
    <div className="screen">
      <header className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Targets, backup, and Apple Health</p>
        </div>
      </header>

      {FRESH ? <ProfileSettings /> : null}
      <TierSettings />
      <PartnerSettings />
      <LiftSettings />

      <section className="card">
        <div className="card-title">Training day</div>
        <div className="fields-2">
          <NumField label="Calories" value={settings.training.kcal} min={800} max={8000} onCommit={(value) => patchTraining("kcal", value)} />
          <NumField label="Protein g" value={settings.training.p} min={0} max={800} onCommit={(value) => patchTraining("p", value)} />
          <NumField label="Carbs g" value={settings.training.c} min={0} max={800} onCommit={(value) => patchTraining("c", value)} />
          <NumField label="Fat g" value={settings.training.f} min={0} max={800} onCommit={(value) => patchTraining("f", value)} />
        </div>
      </section>
      <section className="card">
        <div className="card-title">Rest day</div>
        <div className="fields-2">
          <NumField label="Calories" value={settings.rest.kcal} min={800} max={8000} onCommit={(value) => patchRest("kcal", value)} />
          <NumField label="Protein g" value={settings.rest.p} min={0} max={800} onCommit={(value) => patchRest("p", value)} />
          <NumField label="Carbs g" value={settings.rest.c} min={0} max={800} onCommit={(value) => patchRest("c", value)} />
          <NumField label="Fat g" value={settings.rest.f} min={0} max={800} onCommit={(value) => patchRest("f", value)} />
        </div>
      </section>
      <section className="card">
        <div className="card-title">Check-in</div>
        <div className="fields-2">
          <NumField label="Goal weight" value={settings.goalWeight} min={50} max={700} onCommit={(value) => commit({ type: "patch-settings", patch: { goalWeight: value } })} />
          <NumField label="Start weight" value={settings.startWeight} min={50} max={700} onCommit={(value) => commit({ type: "patch-settings", patch: { startWeight: value } })} />
          <NumField label="Maintenance kcal" value={settings.maintenance} min={800} max={8000} onCommit={(value) => commit({ type: "patch-settings", patch: { maintenance: value } })} />
          <NumField label="Sleep goal" value={settings.sleepGoal} min={4} max={12} onCommit={(value) => commit({ type: "patch-settings", patch: { sleepGoal: value } })} />
          <NumField label="Steps low" value={settings.stepsLow} min={0} max={100000} onCommit={(value) => commit({ type: "patch-settings", patch: { stepsLow: value } })} />
          <NumField label="Steps high" value={settings.stepsHigh} min={1} max={100000} onCommit={(value) => commit({ type: "patch-settings", patch: { stepsHigh: value } })} />
          <NumField label="Water low oz" value={settings.waterLow} min={0} max={400} onCommit={(value) => commit({ type: "patch-settings", patch: { waterLow: value } })} />
          <NumField label="Water high oz" value={settings.waterHigh} min={1} max={400} onCommit={(value) => commit({ type: "patch-settings", patch: { waterHigh: value } })} />
        </div>
      </section>

      <section className="card">
        <div className="card-title">Import data</div>
        <p className="fine">{FRESH ? "Apple Health, MyFitnessPal, a workouts CSV, or a Macro Tracker backup. Files open from the iPhone Files picker. Parsing stays on this phone." : "SugarWOD, Apple Health, MyFitnessPal, a spreadsheet, or a Cut Tracker backup. Files open from the iPhone Files picker. Parsing stays on this phone."}</p>
        <button type="button" className="btn primary wide" onClick={openImport}>Open import</button>
      </section>

      <section className="card" id="health-import">
        <div className="card-title">Apple Health</div>
        <p className="fine">On iPhone: Health → profile photo → Export All Health Data. Then upload the zip or the export.xml inside it. The file is parsed on this phone and never uploaded.</p>
        <label className="check">
          <input type="checkbox" checked={last90} onChange={(event) => setLast90(event.target.checked)} />
          Last 90 days only
        </label>
        <input ref={healthRef} type="file" accept=".zip,.xml,application/zip,text/xml" hidden onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) importHealth(file, last90);
        }} />
        <button type="button" className="btn primary wide" onClick={() => healthRef.current?.click()} disabled={Boolean(healthJob)}>
          {healthJob ? "Reading export…" : "Import Health export"}
        </button>
        {healthJob ? <p className="fine">{(healthJob.bytes / 1048576).toFixed(1)} MB read · {fmt(healthJob.records)} records</p> : null}
        {healthSummary ? (
          <div className="import-summary">
            <strong>Import summary</strong>
            <p>{healthSummary.days} days updated · {healthSummary.workoutsAdded} workouts added · {healthSummary.workoutsDuplicate} duplicates skipped</p>
            <p>Steps {healthSummary.steps} · water {healthSummary.water} · sleep {healthSummary.sleep} · resting HR {healthSummary.restingHr} · active kcal {healthSummary.activeCals} · weigh-ins {healthSummary.weights}</p>
            {healthSummary.weightsSkipped || healthSummary.fieldsSkipped ? <p>{healthSummary.weightsSkipped} manual weigh-ins and {healthSummary.fieldsSkipped} manual health fields were left alone.</p> : null}
            {healthSummary.from ? <p>{healthSummary.from} through {healthSummary.to}</p> : null}
          </div>
        ) : null}
      </section>

      <section className="card">
        <div className="card-title">USDA FoodData Central</div>
        <p className="fine">Food search uses the shared DEMO_KEY unless you paste your own key from fdc.nal.usda.gov. The key stays on this phone.</p>
        <label className="field">
          <span>API key</span>
          <input
            value={settings.usdaApiKey || ""}
            autoComplete="off"
            spellCheck="false"
            placeholder="Optional"
            onChange={(event) => commit({ type: "patch-settings", patch: { usdaApiKey: event.target.value } })}
          />
        </label>
      </section>

      {FRESH ? null : (
      <section className="card">
        <div className="card-title">SugarWOD</div>
        <p className="fine">CrossFit Excel class history is bundled with the app. Loading it again will not duplicate workouts.</p>
        <button type="button" className="btn ghost wide" onClick={loadSugarwod}>Load SugarWOD history</button>
      </section>
      )}

      <section className="card">
        <div className="card-title">Backup</div>
        <button type="button" className="btn primary wide" onClick={exportData}>Export JSON</button>
        <input ref={jsonRef} type="file" accept="application/json,.json" hidden onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) importJson(file);
        }} />
        <button type="button" className="btn ghost wide" onClick={() => jsonRef.current?.click()}>Import JSON</button>
        <p className="fine">The file includes meals, weigh-ins, health, workouts, and settings.</p>
      </section>

      <section className="card">
        <div className="card-title">Custom foods</div>
        {settings.customFoods.length === 0 ? <p className="empty">Save a custom food from the today screen and it shows up here.</p> : settings.customFoods.map((food) => (
          <div className="entry" key={food.id}>
            <span>{food.name}</span>
            <button type="button" className="text-btn" onClick={() => commit({ type: "delete-custom-food", id: food.id }, `Removed ${food.name}`)}>Remove</button>
          </div>
        ))}
      </section>

      <section className="card">
        <div className="card-title">On your phone</div>
        <p className="fine">Add {APP_NAME} to the iPhone home screen from Safari's Share menu. After the first visit it opens offline. Data stays in this browser until you export it.</p>
      </section>

      <button type="button" className="btn danger wide" onClick={confirmReset}>Erase data on this phone</button>
      <p className="fine">Nothing here is sent to a server.</p>
    </div>
  );
}

function TierSettings() {
  const { state, commit } = useCut();
  const sex = state.settings.wodSex || "male";
  const tier = state.settings.wodTier || "intermediate";
  return (
    <section className="card">
      <div className="card-title">Workout scaling</div>
      <p className="fine">RX dumbbells are 50/35, kettlebells 53/35, and wall balls 20/14 for men and women. Build a WOD opens on your default tier.</p>
      <div className="seg">
        <button type="button" className={sex === "male" ? "on training" : ""} onClick={() => commit({ type: "patch-settings", patch: { wodSex: "male" } })}>Men</button>
        <button type="button" className={sex === "female" ? "on rest" : ""} onClick={() => commit({ type: "patch-settings", patch: { wodSex: "female" } })}>Women</button>
      </div>
      <div className="seg thirds">
        {[["beginner", "Beginner"], ["intermediate", "Int"], ["rx", "RX"]].map(([id, label]) => (
          <button type="button" key={id} className={tier === id ? "on training" : ""} onClick={() => commit({ type: "patch-settings", patch: { wodTier: id } })}>{label}</button>
        ))}
      </div>
    </section>
  );
}

function PartnerSettings() {
  const { state, commit } = useCut();
  const partners = state.settings.partners || [];
  const [openId, setOpenId] = useState("");
  const [draft, setDraft] = useState("");
  function save(next, message) {
    commit({ type: "patch-settings", patch: { partners: next } }, message);
  }
  function update(id, patch) {
    save(partners.map((partner) => partner.id === id ? { ...partner, ...patch } : partner));
  }
  return (
    <section className="card">
      <div className="card-title">Partners</div>
      <p className="fine">Each partner keeps a tier, a sex for the RX standards, and optional maxes. Weekend suggestions are partner workouts unless you turn that off.</p>
      <label className="check">
        <input
          type="checkbox"
          checked={state.settings.partnerWeekends !== false}
          onChange={(event) => commit({ type: "patch-settings", patch: { partnerWeekends: event.target.checked } })}
        />
        Partner day on Saturday and Sunday
      </label>
      {partners.map((partner) => (
        <div key={partner.id} className="partner-edit">
          <input aria-label={`${partner.name} name`} defaultValue={partner.name} key={`${partner.id}-${partner.name}`} onBlur={(event) => {
            const name = event.target.value.trim();
            if (name && name !== partner.name) update(partner.id, { name });
          }} />
          <div className="seg">
            <button type="button" className={partner.sex === "male" ? "on training" : ""} onClick={() => update(partner.id, { sex: "male" })}>Men</button>
            <button type="button" className={partner.sex === "female" ? "on rest" : ""} onClick={() => update(partner.id, { sex: "female" })}>Women</button>
          </div>
          <div className="seg thirds">
            {[["beginner", "Beginner"], ["intermediate", "Int"], ["rx", "RX"]].map(([id, label]) => (
              <button type="button" key={id} className={partner.tier === id ? "on training" : ""} onClick={() => update(partner.id, { tier: id })}>{label}</button>
            ))}
          </div>
          <button type="button" className="text-btn" onClick={() => setOpenId(openId === partner.id ? "" : partner.id)}>{openId === partner.id ? "Hide maxes" : "Maxes"}</button>
          {openId === partner.id ? (
            <div className="fields-2">
              {LIFT_FIELDS.map((field) => (
                <NumField
                  key={field.id}
                  label={field.label}
                  value={partner.lifts?.[field.id] ?? ""}
                  min={45}
                  max={800}
                  onCommit={(value) => update(partner.id, { lifts: { ...partner.lifts, [field.id]: value } })}
                />
              ))}
            </div>
          ) : null}
          <button type="button" className="text-btn" onClick={() => save(partners.filter((item) => item.id !== partner.id), `Removed ${partner.name}`)}>Remove {partner.name}</button>
        </div>
      ))}
      <div className="action-row">
        <input value={draft} placeholder="Partner name" aria-label="New partner name" onChange={(event) => setDraft(event.target.value)} />
        <button type="button" className="btn ghost" onClick={() => {
          const name = draft.trim();
          if (!name) return;
          save([...partners, { id: uid(), name, tier: "intermediate", sex: state.settings.wodSex === "female" ? "female" : "male", lifts: {} }], `Added ${name}`);
          setDraft("");
        }}>Add</button>
      </div>
    </section>
  );
}

function LiftSettings() {
  const { state, commit } = useCut();
  const lifts = state.settings.lifts || {};
  function setLift(id, raw) {
    const next = { ...lifts };
    const parsed = Number(raw);
    if (raw === "" || !Number.isFinite(parsed)) delete next[id];
    else next[id] = Math.round(parsed);
    commit({ type: "patch-settings", patch: { lifts: next } });
  }
  return (
    <section className="card">
      <div className="card-title">Lifting maxes</div>
      <p className="fine">Build a WOD uses these for percentages, like a 5 x 3 at 80%. Leave a lift blank for a standard RX load.</p>
      <div className="fields-2">
        {LIFT_FIELDS.map((field) => (
          <NumField
            key={field.id}
            label={field.label}
            value={lifts[field.id] ?? JESSE_ATHLETE?.lifts?.[field.id] ?? ""}
            min={45}
            max={800}
            onCommit={(value) => setLift(field.id, value)}
          />
        ))}
      </div>
    </section>
  );
}

function ProfileSettings() {
  const { state, commit } = useCut();
  const [profile, setProfile] = useState(state.settings.profile);
  const [error, setError] = useState("");
  function apply() {
    const problem = profileError(profile, "all");
    if (problem) {
      setError(problem);
      return;
    }
    const plan = buildPlan(profile);
    const round = (value) => Math.round(Number(value) * 10) / 10;
    setError("");
    commit({
      type: "patch-settings",
      patch: {
        profile: { ...profile, name: profile.name.trim(), weightLb: round(profile.weightLb), goalWeightLb: round(profile.goalWeightLb) },
        goalWeight: round(profile.goalWeightLb),
        startWeight: round(profile.weightLb),
        maintenance: plan.maintenance,
        training: plan.training,
        rest: plan.rest,
      },
    }, "Targets updated");
  }
  return (
    <section className="card">
      <div className="card-title">About you</div>
      <p className="fine">Recalculate replaces the calorie targets below. You can still edit those numbers by hand afterward.</p>
      <ProfileForm profile={profile} onChange={setProfile} part="body" />
      <ProfileForm profile={profile} onChange={setProfile} part="activity" />
      <ProfileForm profile={profile} onChange={setProfile} part="goal" />
      {error ? <p className="fine">{error}</p> : null}
      <button type="button" className="btn primary wide" onClick={apply}>Recalculate targets</button>
    </section>
  );
}
