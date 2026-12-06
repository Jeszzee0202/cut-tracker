export const PARTNER_FORMATS = [
  ["auto", "Auto"],
  ["ygig", "You-go-I-go"],
  ["split", "Split the work"],
  ["synchro", "Synchro"],
  ["hold", "One works, one holds"],
  ["relay", "Relay"],
  ["chipper", "Partner chipper"],
  ["doubles", "HYROX Doubles"],
  ["emom", "EMOM alternating"],
];

export const FORMAT_LABEL = Object.fromEntries(PARTNER_FORMATS.filter(([id]) => id !== "auto"));

const MACHINES = new Set(["row", "ski", "bike", "sled-push"]);

export function gearLimits(equipment) {
  const cardio = ["rower", "ski", "bike"].filter((key) => equipment?.[key]).length;
  const dbPairs = (equipment?.dumbbells || []).filter((item) => item.pair).length;
  const dbCount = (equipment?.dumbbells || []).length;
  const kbCount = (equipment?.kettlebells || []).length;
  const balls = (equipment?.wallballs || []).length;
  return {
    oneCardio: cardio === 1,
    oneBar: Boolean(equipment?.barbell),
    oneDb: dbCount > 0 && dbPairs < 2,
    oneKb: kbCount > 0 && kbCount < 2,
    oneBall: balls === 1,
    bodyweight: Boolean(equipment?.floor || equipment?.run),
  };
}

export function limitedStations(equipment) {
  const limits = gearLimits(equipment);
  return limits.oneCardio || limits.oneBar || limits.oneDb || limits.oneBall;
}

export function canDoTogether(movement, equipment) {
  if (!movement) return true;
  if (MACHINES.has(movement.id)) return false;
  if (movement.id === "run") return Boolean(equipment?.run);
  if (movement.implement === "db" || movement.needsPair) {
    return (equipment?.dumbbells || []).filter((item) => item.pair).length >= 2;
  }
  if (movement.implement === "kb") return (equipment?.kettlebells || []).length >= 2;
  if (movement.implement === "wallball" || movement.id === "wall-ball") return (equipment?.wallballs || []).length >= 2;
  if (movement.id === "sandbag") return (equipment?.sandbags || []).length >= 2;
  if (movement.rx || movement.gear?.includes("barbell")) return false;
  if (movement.gear?.includes("pullup") || movement.gear?.includes("climb")) return false;
  return true;
}

export function chooseFormat({ requested, equipment, type, focus }) {
  const limits = gearLimits(equipment);
  const limited = limitedStations(equipment);
  const asked = PARTNER_FORMATS.some(([id]) => id === requested) ? requested : "auto";
  if (asked === "synchro" && limited && !limits.bodyweight) {
    return { id: "ygig", adjusted: "Only one station, so this is you-go-I-go instead of synchro." };
  }
  if (asked === "synchro" && limited) {
    return { id: "synchro", alternateLimited: true, adjusted: "The single station is alternated. Everything else stays together." };
  }
  if (asked !== "auto") return { id: asked, adjusted: "" };
  if (type === "hyrox" || focus === "hyrox") return { id: "doubles", adjusted: "" };
  if (type === "emom") return { id: "emom", adjusted: "" };
  if (type === "chipper") return { id: "chipper", adjusted: "" };
  if (limits.oneCardio && (focus === "engine" || type === "intervals")) {
    return { id: "relay", adjusted: "One machine, so the cardio is a relay." };
  }
  if (limited) return { id: "ygig", adjusted: "One station, so partners take turns on it." };
  return { id: "synchro", adjusted: "" };
}

export function capFactor(format, crew) {
  const id = format?.id || format;
  const extra = Math.max(0, crew - 1);
  if (id === "emom") return 1;
  if (id === "synchro") return 1.1;
  if (id === "hold") return 1 + 0.22 * extra;
  return 1 + 0.12 * extra;
}

export const PARTNER_LABELS = ["Partner A", "Partner B", "Partner C", "Partner D"];

export function formatBlurb(format, roster) {
  const names = roster.map((person) => person.name);
  const pair = names.join(" / ");
  const crew = roster.length;
  const lines = {
    ygig: `${pair}. You-go-I-go: alternate full rounds, or trade movements.`,
    split: `${pair}. Split the work. Shared reps, any split.`,
    synchro: `${pair}. Synchro: move at the same time.`,
    hold: `${pair}. One works, one holds a plank, farmers hold, or wall sit, then switch.`,
    relay: `${pair}. Relay: alternate rounds on the run or the rower.`,
    chipper: `${pair}. Partner chipper: trade movements down the list.`,
    doubles: `${pair}. HYROX Doubles: run together, split the stations.`,
    emom: crew === 2
      ? `${names[0]} takes the odd minutes. ${names[1]} takes the even minutes.`
      : `${pair}. EMOM: rotate one minute each.`,
  };
  return lines[format] || pair;
}

export function teamNote(roster) {
  const others = (roster || []).slice(1).map((person) => person.name).filter(Boolean);
  if (!others.length) return "";
  return `Team score with ${others.join(", ")}`;
}

export function buildRoster({ user, people, crew }) {
  const count = Math.min(4, Math.max(1, Number(crew) || 1));
  const roster = [];
  for (let i = 0; i < count; i += 1) {
    const person = people?.[i] || {};
    const first = i === 0;
    const named = String(person.name || "").trim().slice(0, 24);
    roster.push({
      name: named || PARTNER_LABELS[i] || `P${i + 1}`,
      tier: ["beginner", "intermediate", "rx"].includes(person.tier) ? person.tier : (first ? (user?.tier || "intermediate") : "intermediate"),
      sex: person.sex === "female" || person.sex === "male" ? person.sex : (user?.sex === "female" ? "female" : "male"),
      lifts: person.lifts && Object.keys(person.lifts).length ? person.lifts : (first ? (user?.lifts || {}) : {}),
      you: first,
      jesse: first && Boolean(user?.jesse),
    });
  }
  return roster;
}

export function scaleDetail(detail, share) {
  if (!detail || share >= 0.98) return detail;
  return String(detail).replace(/\d+/g, (num) => {
    const value = Number(num);
    if (value >= 50) return String(Math.max(20, Math.round((value * share) / 10) * 10));
    return String(Math.max(3, Math.round(value * share)));
  });
}

export function assignPartner(wod, { format, roster, loadFor, together }) {
  const crew = roster.length;
  const share = format === "synchro" ? 0.85 : format === "emom" || format === "chipper" ? 1 : 1 / crew;
  const movements = wod.movements.map((movement, index) => {
    const mode = movementMode(format, movement, index, crew, together);
    const people = mode.owners === "one" ? [roster[index % crew]] : roster;
    const usedShare = mode.share ?? share;
    const slots = people.map((person, personIndex) => {
      const tier = person.tier || "intermediate";
      const piece = movement.tiers?.[tier] || movement.tiers?.intermediate || { name: movement.name, detail: movement.detail, load: "", note: "" };
      const load = loadFor ? loadFor(movement, person, piece) : piece.load;
      const detail = scaleDetail(piece.detail, usedShare);
      const text = pieceText(piece, detail, load);
      return {
        name: person.name,
        tier,
        text,
        style: mode.style,
        minute: mode.style === "minute" ? minuteLabel(personIndex, crew) : "",
        jesse: person.you && person.jesse ? movement.jesse || "" : "",
      };
    });
    return {
      ...movement,
      slots,
      style: mode.style,
      who: whoLine(slots, mode.style),
      shared: mode.style === "split" ? `Shared ${pieceText(movement.tiers?.intermediate || {}, movement.tiers?.intermediate?.detail, "")}, any split` : "",
    };
  });
  const factor = capFactor(format, crew);
  const caps = {};
  for (const tier of ["beginner", "intermediate", "rx"]) {
    caps[tier] = Math.max(8, Math.round((wod.caps?.[tier] || wod.metconMinutes || 12) * factor));
  }
  return {
    ...wod,
    movements,
    caps,
    cap: `${caps.intermediate}:00`,
    crew,
    roster,
    partnerFormat: format.id || format,
    partnerNote: [formatBlurb(format.id || format, roster), format.adjusted].filter(Boolean).join(" "),
    partnerLabel: FORMAT_LABEL[format.id || format] || "Partner",
  };
}

function movementMode(format, movement, index, crew, together) {
  const id = format.id || format;
  const rawTogether = together ? together(movement) : true;
  if (id === "chipper") return { style: "owns", owners: "one", share: 1 };
  if (id === "doubles" && movement.id === "run") return { style: "together", owners: "all", share: 1 };
  if (id === "doubles") return { style: "split", owners: "all", share: 1 / crew };
  if (id === "hold") return { style: "hold", owners: "all", share: 1 / Math.min(crew, 2) };
  if (id === "relay" && (MACHINES.has(movement.id) || movement.id === "run")) return { style: "relay", owners: "all", share: 1 / crew };
  if (id === "relay") return { style: "split", owners: "all", share: 1 / crew };
  if (id === "split") return { style: "split", owners: "all", share: 1 / crew };
  if (id === "emom") return { style: "minute", owners: "all", share: 1 };
  if (id === "synchro" && rawTogether) return { style: "together", owners: "all", share: 0.85 };
  if (id === "synchro") return { style: "alternate", owners: "all", share: 1 / crew };
  return { style: "alternate", owners: "all", share: 1 / crew };
}

function whoLine(slots, style) {
  const names = slots.map((slot) => slot.name);
  if (style === "together") return `${names.join(" + ")} together`;
  if (style === "split") return `Shared · ${names.join(" / ")}`;
  if (style === "minute") return names.join(" / ");
  if (slots.length === 1) return names[0];
  return names.join(" / ");
}

function minuteLabel(index, crew) {
  if (crew === 2) return index === 0 ? "odd minutes" : "even minutes";
  const starts = [];
  for (let minute = index + 1; minute <= 12; minute += crew) starts.push(minute);
  return `minutes ${starts.join(", ")}`;
}

function pieceText(piece, detail, load) {
  const name = piece?.name || "";
  const note = piece?.note ? ` · ${piece.note}` : "";
  const weight = load ? ` · ${load}` : "";
  const amount = detail ? `${detail} ` : "";
  return `${amount}${name}${weight}${note}`.trim();
}
