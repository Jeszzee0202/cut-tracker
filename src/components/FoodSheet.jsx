import { useEffect, useMemo, useRef, useState } from "react";
import { useCut } from "../context.js";
import {
  LOCAL_FOODS,
  OZ_IN_GRAMS,
  asLookupFood,
  fitGrams,
  formatFit,
  gramsFor,
  offFood,
  parseQuick,
  scaleMacros,
  searchLocal,
  servingFor,
  usdaFood,
} from "../lib/foods.js";
import { MEALS, fmt, fmtFlex, getDay, sumEntries, targetsFor } from "../lib/model.js";
import { Sheet } from "./Forms.jsx";

export function LookupAdd({ meal, onSave, onClose }) {
  const { state, date } = useCut();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [amount, setAmount] = useState("100");
  const [unit, setUnit] = useState("g");
  const [mealId, setMealId] = useState(meal || "breakfast");
  const [saveQuick, setSaveQuick] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [remote, setRemote] = useState({ usda: [], off: [], error: "" });
  const [searching, setSearching] = useState(false);
  const day = getDay(state, date);
  const targets = targetsFor(day.type, state.settings);
  const eaten = sumEntries(day.entries);
  const remaining = {
    kcal: targets.kcal - eaten.kcal,
    p: targets.p - eaten.p,
    c: targets.c - eaten.c,
    f: targets.f - eaten.f,
  };
  const memory = state.foodMemory || [];
  const local = useMemo(() => searchLocal(query), [query]);
  const suggestion = useMemo(() => parseQuick(query), [query]);
  const grams = selected ? gramsFor(amount, unit, selected) : 0;
  const scaled = selected && grams != null ? scaleMacros(selected.per100, grams) : null;
  const fit = selected ? fitGrams(selected.per100, remaining) : null;

  useEffect(() => {
    const needle = query.trim();
    setRemote({ usda: [], off: [], error: "" });
    if (needle.length < 2) {
      setSearching(false);
      return undefined;
    }
    const controller = new AbortController();
    const handle = setTimeout(() => {
      setSearching(true);
      Promise.allSettled([
        searchUsda(needle, state.settings.usdaApiKey, controller.signal),
        searchOff(needle, controller.signal),
      ]).then(([usda, off]) => {
        if (controller.signal.aborted) return;
        const usdaFoods = usda.status === "fulfilled" ? usda.value : [];
        const offFoods = off.status === "fulfilled" ? off.value : [];
        const usdaFailed = usda.status === "rejected";
        const offFailed = off.status === "rejected";
        let error = "";
        if (usdaFailed && offFailed) error = "USDA and Open Food Facts are offline. Local foods still work.";
        else if (usdaFailed) error = "USDA is busy on the shared key. Local foods and Open Food Facts still work.";
        else if (offFailed) error = "Open Food Facts didn't respond. Local foods still work.";
        setRemote({ usda: usdaFoods, off: offFoods, error });
        setSearching(false);
      });
    }, 350);
    return () => {
      clearTimeout(handle);
      controller.abort();
    };
  }, [query, state.settings.usdaApiKey]);

  function choose(food, nextAmount = "100", nextUnit = "g") {
    setSelected(food);
    setAmount(String(nextAmount));
    setUnit(nextUnit);
  }

  function applySuggestion() {
    if (!suggestion) return;
    choose(asLookupFood(suggestion.food), suggestion.amount, suggestion.unit);
  }

  async function lookupBarcode(code) {
    const food = await fetchOffProduct(code);
    if (!food) return null;
    choose(food, food.servings[0] ? 1 : 100, food.servings[0] ? "piece" : "g");
    setScanning(false);
    return food;
  }

  function save(event) {
    event.preventDefault();
    if (!selected || !scaled || grams == null) return;
    const unitLabel = unit === "g" ? "g" : unit === "oz" ? "oz" : (servingFor(selected, unit)?.label || unit);
    onSave({
      name: `${selected.name} · ${amount} ${unitLabel}`.slice(0, 80),
      meal: mealId,
      p: scaled.p,
      c: scaled.c,
      f: scaled.f,
      saveQuick,
      memory: {
        key: selected.key,
        name: selected.name,
        source: selected.source,
        per100: selected.per100,
        servings: selected.servings || [],
        note: selected.note || "",
      },
    });
  }

  const frequent = [...memory].sort((a, b) => b.count - a.count).slice(0, 6);
  const recent = [...memory].sort((a, b) => b.last - a.last).slice(0, 6);

  return (
    <Sheet title="Add food" onClose={onClose}>
      {scanning ? (
        <BarcodeScan onCode={lookupBarcode} onClose={() => setScanning(false)} />
      ) : (
        <form onSubmit={save} className="form">
          <label className="field">
            <span>Search or type a portion</span>
            <input
              value={query}
              autoFocus
              onChange={(event) => setQuery(event.target.value)}
              placeholder="6 oz chicken breast, 1 cup rice, shawarma"
            />
          </label>
          <button type="button" className="btn ghost wide" onClick={() => setScanning(true)}>Scan barcode</button>
          {suggestion && !selected ? (
            <button type="button" className="suggest" onClick={applySuggestion}>
              Use {suggestion.amount} {suggestion.unit} {suggestion.food.name}
            </button>
          ) : null}
          {selected ? (
            <PortionPicker
              food={selected}
              amount={amount}
              unit={unit}
              scaled={scaled}
              grams={grams}
              fit={fit}
              onAmount={setAmount}
              onUnit={setUnit}
              onClear={() => setSelected(null)}
            />
          ) : (
            <div className="lookup-results">
              {!query.trim() && frequent.length ? <ResultGroup title="Frequent" foods={frequent.map(memoryFood)} onPick={(food) => choose(food)} /> : null}
              {!query.trim() && recent.length ? <ResultGroup title="Recent" foods={recent.map(memoryFood)} onPick={(food) => choose(food)} /> : null}
              <ResultGroup title="On this phone" foods={local.map((food) => asLookupFood(food))} onPick={(food) => choose(food)} />
              <ResultGroup title="USDA" foods={remote.usda} onPick={(food) => choose(food)} />
              <ResultGroup title="Open Food Facts" foods={remote.off} onPick={(food) => choose(food)} />
              {searching ? <p className="fine">Searching USDA and Open Food Facts…</p> : null}
              {remote.error ? <p className="fine">{remote.error}</p> : null}
            </div>
          )}
          <div className="field">
            <span>Meal</span>
            <div className="chips">
              {MEALS.map((item) => (
                <button type="button" key={item.id} className={mealId === item.id ? "chip on" : "chip"} style={mealId === item.id ? { background: item.color, color: "#102033", borderColor: item.color } : undefined} onClick={() => setMealId(item.id)}>{item.label}</button>
              ))}
            </div>
          </div>
          <label className="check">
            <input type="checkbox" checked={saveQuick} onChange={(event) => setSaveQuick(event.target.checked)} />
            Save as a quick-add
          </label>
          <button type="submit" className="btn primary wide" disabled={!scaled}>Add to {MEALS.find((item) => item.id === mealId)?.label}</button>
        </form>
      )}
    </Sheet>
  );
}

function memoryFood(item) {
  return {
    key: item.key,
    name: item.name,
    source: item.source || "local",
    per100: item.per100,
    servings: item.servings || [],
    note: item.note || "",
  };
}

function ResultGroup({ title, foods, onPick }) {
  if (!foods?.length) return null;
  return (
    <section>
      <div className="stack-key">{title}</div>
      {foods.map((food) => (
        <button type="button" className="hit" key={food.key} onClick={() => onPick(food)}>
          <span>
            <strong>{food.name}</strong>
            <small>{fmtFlex(food.per100.p, 1)}p · {fmtFlex(food.per100.c, 1)}c · {fmtFlex(food.per100.f, 1)}f / 100 g</small>
          </span>
          <em className={`src src-${food.source}`}>{sourceLabel(food.source)}</em>
        </button>
      ))}
    </section>
  );
}

function sourceLabel(source) {
  if (source === "usda") return "USDA";
  if (source === "off") return "Open Food Facts";
  return "Local";
}

function PortionPicker({ food, amount, unit, scaled, grams, fit, onAmount, onUnit, onClear }) {
  const units = [
    ["g", "Grams"],
    ["oz", "Ounces"],
    ...(food.servings || []).filter((serving) => serving.kind).map((serving) => [serving.kind, serving.label]),
  ];
  const seen = new Set();
  return (
    <section className="portion">
      <div className="row-between">
        <div>
          <div className="meal-label" style={{ color: "var(--orange)" }}>{sourceLabel(food.source)}</div>
          <strong>{food.name}</strong>
        </div>
        <button type="button" className="text-btn" onClick={onClear}>Change</button>
      </div>
      <p className="fine">Per 100 g · {fmtFlex(food.per100.p, 1)}p / {fmtFlex(food.per100.c, 1)}c / {fmtFlex(food.per100.f, 1)}f</p>
      {food.note ? <p className="cooked-note">{food.note}</p> : null}
      <div className="portion-row">
        <label className="field">
          <span>Amount</span>
          <input inputMode="decimal" value={amount} onChange={(event) => onAmount(event.target.value)} />
        </label>
      </div>
      <div className="chips">
        {units.filter(([id]) => (seen.has(id) ? false : seen.add(id))).map(([id, label]) => (
          <button type="button" key={id} className={unit === id ? "chip on" : "chip"} onClick={() => onUnit(id)}>{label}</button>
        ))}
      </div>
      {grams == null ? <p className="fine">That measure isn't on this food. Switch to grams.</p> : null}
      {scaled ? (
        <div className="portion-macros">
          <b style={{ color: "var(--cyan)" }}>{fmtFlex(scaled.p, 1)}p</b>
          <b style={{ color: "var(--orange)" }}>{fmtFlex(scaled.c, 1)}c</b>
          <b style={{ color: "var(--gold)" }}>{fmtFlex(scaled.f, 1)}f</b>
          <b className="display">{fmt(scaled.kcal)} <small>kcal</small></b>
        </div>
      ) : null}
      {fit ? (
        <button type="button" className="suggest" onClick={() => {
          if (unit === "oz") onAmount(String(Math.round((fit.grams / OZ_IN_GRAMS) * 10) / 10));
          else if (unit === "g") onAmount(String(Math.max(0, Math.round(fit.grams))));
          else {
            const serving = servingFor(food, unit);
            onAmount(serving ? String(Math.round((fit.grams / serving.grams) * 10) / 10) : String(Math.round(fit.grams)));
            if (!serving) onUnit("g");
          }
        }}
        >
          {formatFit(fit)} Use it
        </button>
      ) : null}
    </section>
  );
}

function BarcodeScan({ onCode, onClose }) {
  const videoRef = useRef(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const [manual, setManual] = useState("");
  const [status, setStatus] = useState("Starting the camera…");
  const [error, setError] = useState("");

  useEffect(() => {
    let stopped = false;
    let stop = () => {};
    (async () => {
      try {
        if ("BarcodeDetector" in window) {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          if (stopped) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          stop = () => stream.getTracks().forEach((track) => track.stop());
          const detector = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"] });
          setStatus("Point the camera at a barcode");
          const tick = async () => {
            if (stopped) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes[0]?.rawValue) {
                stopped = true;
                stop();
                const found = await onCodeRef.current(codes[0].rawValue);
                if (!found) {
                  stopped = false;
                  setError(`No Open Food Facts product for ${codes[0].rawValue}.`);
                  tick();
                }
                return;
              }
            } catch { /* next frame */ }
            if (!stopped) requestAnimationFrame(tick);
          };
          tick();
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const reader = new BrowserMultiFormatReader();
          setStatus("Point the camera at a barcode");
          let busy = false;
          const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current, async (result) => {
            const code = result?.getText?.();
            if (!code || busy || stopped) return;
            busy = true;
            const found = await onCodeRef.current(code);
            if (found) {
              stopped = true;
              controls.stop();
            } else {
              busy = false;
              setError(`No Open Food Facts product for ${code}.`);
            }
          });
          stop = () => controls.stop();
        }
      } catch {
        setStatus("");
        setError("This browser couldn't open the camera. Type the barcode instead.");
      }
    })();
    return () => {
      stopped = true;
      stop();
    };
  }, []);

  return (
    <div className="scan">
      <div className="viewfinder">
        <video ref={videoRef} muted playsInline />
      </div>
      <p className="fine">{status}</p>
      {error ? <p className="cooked-note">{error}</p> : null}
      <label className="field">
        <span>Barcode</span>
        <input inputMode="numeric" value={manual} onChange={(event) => setManual(event.target.value)} placeholder="012345678905" />
      </label>
      <button type="button" className="btn primary wide" onClick={async () => {
        const found = await onCode(manual.trim());
        if (!found) setError("No Open Food Facts product for that code.");
      }}>Look up barcode</button>
      <button type="button" className="btn ghost wide" onClick={onClose}>Back to search</button>
    </div>
  );
}

async function searchUsda(query, apiKey, signal) {
  const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  url.searchParams.set("api_key", apiKey?.trim() || "DEMO_KEY");
  url.searchParams.set("query", query);
  url.searchParams.set("pageSize", "6");
  url.searchParams.set("dataType", "Foundation,SR Legacy");
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("usda");
  const data = await response.json();
  const localIds = new Set(LOCAL_FOODS.map((food) => food.fdcId));
  return (data.foods || []).filter((food) => !localIds.has(food.fdcId)).map(usdaFood).filter((food) => food && matchesQuery(food.name, query));
}

async function searchOff(query, signal) {
  const url = new URL("https://world.openfoodfacts.org/api/v2/search");
  url.searchParams.set("search_terms", query);
  url.searchParams.set("page_size", "6");
  url.searchParams.set("fields", "code,product_name,brands,nutriments,serving_size,serving_quantity");
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("off");
  const data = await response.json();
  return (data.products || []).map(offFood).filter((food) => food && matchesQuery(food.name, query));
}

function matchesQuery(name, query) {
  const words = query.toLowerCase().split(/\s+/).filter((word) => word.length > 2);
  const hay = name.toLowerCase();
  return words.some((word) => hay.includes(word));
}

async function fetchOffProduct(code) {
  const digits = String(code || "").replace(/\D/g, "");
  if (digits.length < 8) return null;
  const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${digits}.json?fields=code,product_name,brands,nutriments,serving_size,serving_quantity`);
  if (!response.ok) return null;
  const data = await response.json();
  if (data.status !== 1) return null;
  return offFood(data.product);
}
