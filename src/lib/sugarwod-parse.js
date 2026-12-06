const SCORE_LINE =
  /^(LOAD|TIME|REPS|ROUNDS \+ REPS|CHECKBOX|CALORIES|OTHER \/ TEXT|INCHES|METERS) \/ (RX|SCALED)\s*$/;

const SCORE_MAP = {
  LOAD: "load",
  TIME: "time",
  REPS: "reps",
  "ROUNDS + REPS": "rounds",
  CHECKBOX: "checkbox",
  CALORIES: "calories",
  "OTHER / TEXT": "other",
  INCHES: "inches",
  METERS: "meters",
};

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export function parseHumanDate(value) {
  const match = String(value || "").trim().match(/^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/);
  if (!match) return null;
  const month = MONTHS[match[1].slice(0, 3).toLowerCase()];
  if (!month) return null;
  return `${match[3]}-${String(month).padStart(2, "0")}-${String(match[2]).padStart(2, "0")}`;
}

export function parseCsv(text, delimiter = ",") {
  const rows = [];
  let row = [];
  let cur = "";
  let quoted = false;
  const src = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(cur);
      cur = "";
    } else if (ch === "\n") {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else if (ch !== "\r") cur += ch;
  }
  if (cur.length || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => String(cell).trim()));
}

function cleanNotes(value) {
  const notes = String(value || "").trim();
  if (!notes || notes.toLowerCase() === "no notes.") return "";
  return notes;
}

export function parseLogbook(text) {
  const workouts = [];
  const parts = String(text || "").split(/\n(?=={5} )/);
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part.startsWith("=====")) continue;
    const header = part.match(
      /^===== (\d{4}-\d{2}-\d{2}) \(result id ([^)]+)\) =====\r?\n([^\n]*)\r?\n/,
    );
    if (!header) continue;
    const marker = "\nJesse Adams\n";
    const jesse = part.lastIndexOf(marker);
    if (jesse < 0) continue;
    const head = part.slice(0, jesse);
    const tail = part.slice(jesse + marker.length);
    const workoutAt = head.indexOf("\nWorkout:\n");
    const description = (workoutAt >= 0 ? head.slice(workoutAt + "\nWorkout:\n".length) : "")
      .trim();
    const lines = tail.split(/\r?\n/);
    let index = 1;
    while (index < lines.length && lines[index].trim() === "") index += 1;
    const scoreLines = [];
    while (index < lines.length && !SCORE_LINE.test(lines[index].trim())) {
      scoreLines.push(lines[index]);
      index += 1;
    }
    let scoreType = "other";
    let scaling = null;
    if (index < lines.length && SCORE_LINE.test(lines[index].trim())) {
      const match = lines[index].trim().match(SCORE_LINE);
      scoreType = SCORE_MAP[match[1]] || "other";
      scaling = match[2].toLowerCase();
      index += 1;
    }
    const rest = `\n${lines.slice(index).join("\n")}`;
    const setsMatch = rest.match(/\nSets:\n([\s\S]*?)\nNotes:\n/);
    const notesMatch = rest.match(/\nNotes:\n([\s\S]*)$/);
    const sets = setsMatch
      ? setsMatch[1]
          .split(/\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => line.replace(/^\d+\)\s*/, ""))
      : [];
    workouts.push({
      externalId: header[2],
      date: header[1],
      title: header[3].trim(),
      description,
      score: scoreLines.join("\n").trim(),
      scoreType,
      scaling,
      notes: cleanNotes(notesMatch ? notesMatch[1] : ""),
      sets,
    });
  }
  return workouts;
}

export function parsePrCsv(text) {
  const rows = parseCsv(text);
  const records = [];
  for (const cells of rows) {
    const [name, date, notes, result] = cells;
    if (!name || name === "PR / Workout") continue;
    const iso = parseHumanDate(date);
    if (!iso) continue;
    records.push({
      name: name.trim(),
      date: iso,
      result: String(result || "").trim(),
      notes: cleanNotes(notes),
    });
  }
  return records;
}

export function dedupePrs(records) {
  const byKey = new Map();
  for (const record of records) {
    const key = `${record.name.toLowerCase()}|${record.date}|${record.result}`;
    const existing = byKey.get(key);
    if (!existing || record.notes.length > existing.notes.length) byKey.set(key, record);
  }
  return [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
}

export function parseBarbellMaxes(text) {
  const lifts = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    if (!line.trim().startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 5) continue;
    if (cells[0] === "Lift" || /^-+$/.test(cells[0].replace(/:/g, ""))) continue;
    if (cells.every((cell) => /^-+$/.test(cell))) continue;
    const num = (value) => {
      if (!value) return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    lifts.push({
      lift: cells[0],
      rm1: num(cells[1]),
      rm2: num(cells[2]),
      rm3: num(cells[3]),
      rm5: num(cells[4]),
    });
  }
  return lifts;
}

export function parsePersonalRecords(text) {
  const records = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    if (!line.startsWith("- ")) continue;
    const bits = line.slice(2).split("|").map((bit) => bit.trim());
    if (bits.length < 3) continue;
    records.push({
      name: bits[0],
      date: bits[1],
      result: bits[2],
      notes: bits[3] || "",
    });
  }
  return records;
}

export function parseWorkoutLog(text) {
  const months = [];
  let current = null;
  for (const line of String(text || "").split(/\r?\n/)) {
    const month = line.match(/^## (.+?) \((.+)\)\s*$/);
    if (month) {
      current = { label: month[1], detail: month[2], movements: [], entries: 0 };
      months.push(current);
      continue;
    }
    if (!current) continue;
    const movements = line.match(/^- Movements: (.+)$/);
    if (movements) {
      current.movements = movements[1].split(",").map((part) => {
        const match = part.trim().match(/^(.*)\s+(\d+)$/);
        return match
          ? { name: match[1].trim(), count: Number(match[2]) }
          : { name: part.trim(), count: null };
      }).filter((item) => item.name);
      continue;
    }
    if (/^- \d{4}-\d{2}-\d{2} \| /.test(line)) current.entries += 1;
  }
  return months;
}

export function prKind(pr) {
  const result = String(pr.result || "");
  const name = String(pr.name || "");
  if (/^\d+:\d{2}/.test(result) || /^\d+\+\d+/.test(result)) return "benchmark";
  if (!/\d/.test(name) || /\b(run|row|ski|bike|murph|fran|grace|nancy|chad)\b/i.test(name)) {
    return "benchmark";
  }
  return "lift";
}
