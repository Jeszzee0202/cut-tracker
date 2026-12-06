import { Unzip, UnzipInflate, UnzipPassThrough } from "fflate";

const TRACKED = new Set([
  "HKQuantityTypeIdentifierStepCount",
  "HKQuantityTypeIdentifierActiveEnergyBurned",
  "HKQuantityTypeIdentifierRestingHeartRate",
  "HKQuantityTypeIdentifierBodyMass",
  "HKQuantityTypeIdentifierDietaryWater",
  "HKCategoryTypeIdentifierSleepAnalysis",
]);

const ASLEEP = new Set([
  "HKCategoryValueSleepAnalysisAsleepUnspecified",
  "HKCategoryValueSleepAnalysisAsleep",
  "HKCategoryValueSleepAnalysisAsleepCore",
  "HKCategoryValueSleepAnalysisAsleepDeep",
  "HKCategoryValueSleepAnalysisAsleepREM",
]);

const STAGED = new Set([
  "HKCategoryValueSleepAnalysisAsleepCore",
  "HKCategoryValueSleepAnalysisAsleepDeep",
  "HKCategoryValueSleepAnalysisAsleepREM",
]);

const ACTIVITY = {
  HKWorkoutActivityTypeRunning: ["run", "Run"],
  HKWorkoutActivityTypeWalking: ["other", "Walk"],
  HKWorkoutActivityTypeHiking: ["other", "Hike"],
  HKWorkoutActivityTypeCycling: ["erg", "Bike"],
  HKWorkoutActivityTypeHandCycling: ["erg", "Bike"],
  HKWorkoutActivityTypeRowing: ["erg", "Row"],
  HKWorkoutActivityTypeStairClimbing: ["erg", "Stair climber"],
  HKWorkoutActivityTypeElliptical: ["erg", "Elliptical"],
  HKWorkoutActivityTypeJumpRope: ["other", "Jump rope"],
  HKWorkoutActivityTypeTraditionalStrengthTraining: ["strength", "Strength"],
  HKWorkoutActivityTypeFunctionalStrengthTraining: ["strength", "Functional strength"],
  HKWorkoutActivityTypeCoreTraining: ["strength", "Core"],
  HKWorkoutActivityTypeHighIntensityIntervalTraining: ["crossfit", "HIIT"],
  HKWorkoutActivityTypeCrossTraining: ["crossfit", "Cross training"],
  HKWorkoutActivityTypeMixedCardio: ["crossfit", "Mixed cardio"],
  HKWorkoutActivityTypeFlexibility: ["other", "Mobility"],
  HKWorkoutActivityTypeYoga: ["other", "Yoga"],
  HKWorkoutActivityTypeSwimming: ["other", "Swim"],
  HKWorkoutActivityTypeDownhillSkiing: ["erg", "Ski"],
  HKWorkoutActivityTypeCrossCountrySkiing: ["erg", "Ski"],
  HKWorkoutActivityTypeSnowSports: ["other", "Snow sport"],
};

function decodeXml(value) {
  return String(value)
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function tagAttrs(tag) {
  const attrs = {};
  const re = /([\w:.-]+)="([^"]*)"/g;
  let match = re.exec(tag);
  while (match) {
    attrs[match[1]] = decodeXml(match[2]);
    match = re.exec(tag);
  }
  return attrs;
}

export function parseHealthDate(value) {
  const match = String(value || "").match(
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})\s*([+-]\d{4})?/,
  );
  if (!match) return null;
  const iso = `${match[1]}T${match[2]}${match[3] ? `${match[3].slice(0, 3)}:${match[3].slice(3)}` : "Z"}`;
  const ms = Date.parse(iso);
  return { date: match[1], ms: Number.isNaN(ms) ? null : ms };
}

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toOunces(value, unit) {
  const amount = num(value);
  if (amount == null) return null;
  const name = String(unit || "").toLowerCase();
  if (name === "ml" || name === "milliliter" || name === "milliliters") return amount / 29.5735295625;
  if (name === "l" || name === "liter" || name === "liters") return amount * 33.8140227018;
  if (name.includes("cup")) return amount * 8;
  return amount;
}

function toPounds(value, unit) {
  const amount = num(value);
  if (amount == null) return null;
  const name = String(unit || "lb").toLowerCase();
  if (name === "kg" || name.startsWith("kilogram")) return amount * 2.2046226218;
  if (name === "g" || name === "gram" || name === "grams") return (amount / 1000) * 2.2046226218;
  if (name === "st" || name.startsWith("stone")) return amount * 14;
  return amount;
}

function toKcal(value, unit) {
  const amount = num(value);
  if (amount == null) return null;
  const name = String(unit || "kcal").toLowerCase();
  if (name === "kj" || name === "kilojoule" || name === "kilojoules") return amount * 0.23900573614;
  return amount;
}

function toMinutes(value, unit) {
  const amount = num(value);
  if (amount == null) return null;
  const name = String(unit || "min").toLowerCase();
  if (name.startsWith("sec")) return amount / 60;
  if (name === "h" || name.startsWith("hr") || name.startsWith("hour")) return amount * 60;
  return amount;
}

function titleFromActivity(activity) {
  if (ACTIVITY[activity]) return ACTIVITY[activity];
  const raw = String(activity || "Workout").replace(/^HKWorkoutActivityType/, "");
  const words = raw.replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  return ["other", words || "Workout"];
}

function inWindow(date, since) {
  return !since || date >= since;
}

function createBuckets() {
  return {
    records: 0,
    workoutsSeen: 0,
    steps: [],
    energy: [],
    hr: [],
    weights: [],
    water: [],
    sleep: [],
    workouts: [],
    workoutIds: new Set(),
  };
}

function takeQuantity(buckets, attrs, since) {
  const type = attrs.type;
  if (!TRACKED.has(type)) return;
  const start = parseHealthDate(attrs.startDate);
  const end = parseHealthDate(attrs.endDate || attrs.startDate);
  if (!start) return;
  buckets.records += 1;
  if (type === "HKCategoryTypeIdentifierSleepAnalysis") {
    if (!ASLEEP.has(attrs.value) || !end?.date) return;
    if (!inWindow(end.date, since)) return;
    if (start.ms == null || end.ms == null || end.ms <= start.ms) return;
    buckets.sleep.push({
      date: end.date,
      source: attrs.sourceName || "Unknown",
      start: start.ms,
      end: end.ms,
      staged: STAGED.has(attrs.value),
    });
    return;
  }
  if (!inWindow(start.date, since)) return;
  const source = attrs.sourceName || "Unknown";
  if (type === "HKQuantityTypeIdentifierStepCount") {
    const value = num(attrs.value);
    if (value == null || start.ms == null || end?.ms == null) return;
    buckets.steps.push({ date: start.date, source, start: start.ms, end: end.ms, value });
  } else if (type === "HKQuantityTypeIdentifierActiveEnergyBurned") {
    const value = toKcal(attrs.value, attrs.unit);
    if (value == null || start.ms == null || end?.ms == null) return;
    buckets.energy.push({ date: start.date, source, start: start.ms, end: end.ms, value });
  } else if (type === "HKQuantityTypeIdentifierRestingHeartRate") {
    const value = num(attrs.value);
    if (value == null) return;
    buckets.hr.push({ date: start.date, start: start.ms ?? 0, value });
  } else if (type === "HKQuantityTypeIdentifierBodyMass") {
    const value = toPounds(attrs.value, attrs.unit);
    if (value == null) return;
    buckets.weights.push({ date: start.date, start: start.ms ?? 0, value });
  } else if (type === "HKQuantityTypeIdentifierDietaryWater") {
    const value = toOunces(attrs.value, attrs.unit);
    if (value == null) return;
    buckets.water.push({ date: start.date, value });
  }
}

function brandName(tag) {
  const re = /<MetadataEntry\b[^>]*>/g;
  let match = re.exec(tag);
  while (match) {
    const attrs = tagAttrs(match[0]);
    if (/brand|workoutname|title/i.test(attrs.key || "") && attrs.value) return attrs.value;
    match = re.exec(tag);
  }
  return "";
}

function takeWorkout(buckets, tag, since) {
  const attrs = tagAttrs(tag);
  const start = parseHealthDate(attrs.startDate);
  if (!start || !inWindow(start.date, since)) return;
  const durationMin = toMinutes(attrs.duration, attrs.durationUnit);
  const activity = attrs.workoutActivityType || "";
  const externalId = `${attrs.startDate || start.date}|${activity}|${durationMin == null ? "" : Math.round(durationMin)}`;
  if (buckets.workoutIds.has(externalId)) return;
  buckets.workoutIds.add(externalId);
  buckets.workoutsSeen += 1;
  const [type, fallbackTitle] = titleFromActivity(activity);
  const branded = brandName(tag);
  buckets.workouts.push({
    date: start.date,
    externalId,
    type,
    title: branded || fallbackTitle,
    durationMin: durationMin == null ? null : Math.round(durationMin * 10) / 10,
    activeKcal: (() => {
      const kcal = toKcal(attrs.totalEnergyBurned, attrs.totalEnergyBurnedUnit);
      return kcal == null ? null : Math.round(kcal);
    })(),
    sourceName: attrs.sourceName || "",
    activity,
  });
}

function dedupeContained(samples) {
  const ordered = samples.slice().sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const kept = [];
  for (const sample of ordered) {
    const inside = kept.some((item) => sample.start >= item.start - 1000 && sample.end <= item.end + 1000);
    if (!inside) kept.push(sample);
  }
  return kept.reduce((sum, sample) => sum + sample.value, 0);
}

function bestSourceTotal(samples) {
  const bySource = new Map();
  for (const sample of samples) {
    if (!bySource.has(sample.source)) bySource.set(sample.source, []);
    bySource.get(sample.source).push(sample);
  }
  let best = 0;
  for (const group of bySource.values()) best = Math.max(best, dedupeContained(group));
  return best;
}

function mergeHours(intervals) {
  const ordered = intervals.slice().sort((a, b) => a.start - b.start);
  let total = 0;
  let cursorStart = null;
  let cursorEnd = null;
  for (const interval of ordered) {
    if (cursorStart == null) {
      cursorStart = interval.start;
      cursorEnd = interval.end;
      continue;
    }
    if (interval.start <= cursorEnd) cursorEnd = Math.max(cursorEnd, interval.end);
    else {
      total += cursorEnd - cursorStart;
      cursorStart = interval.start;
      cursorEnd = interval.end;
    }
  }
  if (cursorStart != null) total += cursorEnd - cursorStart;
  return total / 3600000;
}

function round(value, places) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

export function aggregateHealth(buckets) {
  const days = {};
  const touch = (date) => {
    if (!days[date]) days[date] = {};
    return days[date];
  };

  const stepsByDay = groupBy(buckets.steps, (sample) => sample.date);
  for (const [date, samples] of stepsByDay) {
    const total = bestSourceTotal(samples);
    if (total > 0) touch(date).steps = Math.round(total);
  }
  const energyByDay = groupBy(buckets.energy, (sample) => sample.date);
  for (const [date, samples] of energyByDay) {
    const total = bestSourceTotal(samples);
    if (total > 0) touch(date).activeCals = Math.round(total);
  }
  const hrByDay = groupBy(buckets.hr, (sample) => sample.date);
  for (const [date, samples] of hrByDay) {
    const avg = samples.reduce((sum, sample) => sum + sample.value, 0) / samples.length;
    touch(date).restingHr = Math.round(avg);
  }
  const weightByDay = groupBy(buckets.weights, (sample) => sample.date);
  for (const [date, samples] of weightByDay) {
    samples.sort((a, b) => a.start - b.start);
    touch(date).weight = round(samples[0].value, 1);
  }
  const waterByDay = groupBy(buckets.water, (sample) => sample.date);
  for (const [date, samples] of waterByDay) {
    const total = samples.reduce((sum, sample) => sum + sample.value, 0);
    if (total > 0) touch(date).water = round(total, 1);
  }

  const sleepGroups = new Map();
  for (const sample of buckets.sleep) {
    const key = `${sample.date}|${sample.source}`;
    if (!sleepGroups.has(key)) sleepGroups.set(key, []);
    sleepGroups.get(key).push(sample);
  }
  const sleepByDay = new Map();
  for (const [key, samples] of sleepGroups) {
    const date = key.split("|")[0];
    const staged = samples.filter((sample) => sample.staged);
    const hours = mergeHours(staged.length ? staged : samples);
    if (!sleepByDay.has(date)) sleepByDay.set(date, 0);
    sleepByDay.set(date, Math.max(sleepByDay.get(date), hours));
  }
  for (const [date, hours] of sleepByDay) {
    if (hours > 0) touch(date).sleep = round(hours, 2);
  }

  const dates = Object.keys(days).sort();
  return {
    days,
    workouts: buckets.workouts,
    stats: {
      records: buckets.records,
      dayCount: dates.length,
      workouts: buckets.workouts.length,
      from: dates[0] || null,
      to: dates[dates.length - 1] || null,
    },
  };
}

function groupBy(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

export function createScanner({ since = null } = {}) {
  const buckets = createBuckets();
  let buf = "";
  let mode = "scan";

  function consume() {
    while (buf.length) {
      if (mode === "scan") {
        const recordAt = buf.indexOf("<Record");
        const workoutAt = buf.indexOf("<Workout");
        if (recordAt < 0 && workoutAt < 0) {
          if (buf.length > 64) buf = buf.slice(-64);
          return;
        }
        const recordFirst = recordAt >= 0 && (workoutAt < 0 || recordAt < workoutAt);
        mode = recordFirst ? "record" : "workout";
        buf = buf.slice(recordFirst ? recordAt : workoutAt);
        continue;
      }
      const firstClose = buf.indexOf(">");
      if (firstClose < 0) return;
      if (mode === "record") {
        const tag = buf.slice(0, firstClose + 1);
        if (tag.startsWith("<Record")) takeQuantity(buckets, tagAttrs(tag), since);
        buf = buf.slice(firstClose + 1);
        mode = "scan";
        continue;
      }
      const selfClosing = buf[firstClose - 1] === "/";
      if (selfClosing) {
        takeWorkout(buckets, buf.slice(0, firstClose + 1), since);
        buf = buf.slice(firstClose + 1);
        mode = "scan";
        continue;
      }
      const close = buf.indexOf("</Workout>");
      if (close < 0) return;
      takeWorkout(buckets, buf.slice(0, close), since);
      buf = buf.slice(close + "</Workout>".length);
      mode = "scan";
    }
  }

  return {
    push(text) {
      if (!text) return;
      buf += text;
      consume();
    },
    finish() {
      if (buf.includes("<Record") || buf.includes("<Workout")) consume();
      buf = "";
      return aggregateHealth(buckets);
    },
    get recordCount() {
      return buckets.records;
    },
  };
}

export function scanXml(xml, since = null) {
  const scanner = createScanner({ since });
  scanner.push(xml);
  return scanner.finish();
}

export async function scanTextStream(stream, since = null, onProgress) {
  const scanner = createScanner({ since });
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      scanner.push(decoder.decode());
      break;
    }
    bytes += value.byteLength;
    scanner.push(decoder.decode(value, { stream: true }));
    onProgress?.({ bytes, records: scanner.recordCount, phase: "xml" });
  }
  return scanner.finish();
}

export function scanZipBuffer(bytes, since = null) {
  return scanZipReader(
    {
      async read() {
        if (this.done) return { done: true, value: undefined };
        this.done = true;
        return { done: false, value: bytes };
      },
      done: false,
    },
    since,
  );
}

export function scanZipStream(stream, since = null, onProgress) {
  return scanZipReader(stream.getReader(), since, onProgress);
}

function scanZipReader(reader, since, onProgress) {
  const scanner = createScanner({ since });
  const decoder = new TextDecoder();
  let found = false;
  let failed = null;
  let bytes = 0;
  const unzipper = new Unzip();
  unzipper.register(UnzipPassThrough);
  unzipper.register(UnzipInflate);
  unzipper.onfile = (file) => {
    const base = file.name.split("/").pop();
    if (base !== "export.xml") {
      file.ondata = () => {};
      try { file.start(); } catch { /* skip unknown compression */ }
      return;
    }
    found = true;
    file.ondata = (err, data, final) => {
      if (err) {
        failed = err;
        return;
      }
      if (data?.length) {
        bytes += data.byteLength;
        scanner.push(decoder.decode(data, { stream: true }));
        onProgress?.({ bytes, records: scanner.recordCount, phase: "xml" });
      }
      if (final) scanner.push(decoder.decode());
    };
    try {
      file.start();
    } catch (error) {
      failed = error;
    }
  };

  return (async () => {
    while (true) {
      const { done, value } = await reader.read();
      unzipper.push(value || new Uint8Array(), !!done);
      if (failed) throw failed;
      if (done) break;
    }
    if (!found) {
      throw new Error("That zip doesn't contain export.xml. Export All Health Data from the Health app.");
    }
    return scanner.finish();
  })();
}
