export const TIMER_MODES = [
  ["fortime", "For time"],
  ["amrap", "AMRAP"],
  ["emom", "EMOM"],
  ["tabata", "Tabata"],
  ["intervals", "Intervals"],
  ["countdown", "Countdown"],
  ["stopwatch", "Stopwatch"],
  ["rest", "Rest"],
];

export function defaultConfig(mode = "amrap") {
  const base = { mode, leadIn: 10, voice: true, name: "" };
  if (mode === "fortime") return { ...base, cap: 20 * 60, name: "For time 20" };
  if (mode === "emom") return { ...base, every: 60, rounds: 10, name: "EMOM 10" };
  if (mode === "tabata") return { ...base, work: 20, rest: 10, rounds: 8, name: "Tabata" };
  if (mode === "intervals") return { ...base, blocks: [{ work: 180, rest: 60, rounds: 3 }], name: "3 x 3:00 / 1:00" };
  if (mode === "countdown") return { ...base, cap: 60, name: "Countdown 1:00" };
  if (mode === "stopwatch") return { ...base, cap: 0, name: "Stopwatch" };
  if (mode === "rest") return { ...base, cap: 90, name: "Rest 1:30" };
  return { ...base, cap: 12 * 60, name: "AMRAP 12" };
}

export function presetFromWod(wod, tier = "intermediate") {
  const minutes = wod?.caps?.[tier] || wod?.metconMinutes || 12;
  const name = wod?.title || "Built WOD";
  const labels = (wod?.movements || []).map((movement) => movement.tiers?.[tier]?.name || movement.name).filter(Boolean);
  const names = (wod?.roster || []).map((person) => person.name).filter(Boolean);
  const partner = names.length > 1 ? { partners: names, switchCue: true } : {};
  const format = wod?.partnerFormat;
  if (format === "emom" && names.length > 1) {
    return { ...defaultConfig("emom"), every: 60, rounds: minutes, labels: names, name, ...partner };
  }
  if (["ygig", "relay", "hold"].includes(format) && names.length > 1) {
    const work = format === "relay" ? 90 : format === "hold" ? 40 : 50;
    const rest = 10;
    const rounds = Math.max(names.length * 2, Math.round((minutes * 60) / (work + rest)));
    return { ...defaultConfig("intervals"), blocks: [{ work, rest, rounds, name: "Switch" }], name, ...partner };
  }
  if (wod?.timer === "amrap") return { ...defaultConfig("amrap"), cap: minutes * 60, name, ...partner, switchCue: false };
  if (wod?.timer === "emom") return { ...defaultConfig("emom"), every: 60, rounds: minutes, labels, name, ...partner };
  if (wod?.timer === "intervals" && wod.interval) {
    return {
      ...defaultConfig("intervals"),
      blocks: [{ work: wod.interval.work, rest: wod.interval.rest, rounds: wod.interval.rounds }],
      name,
      ...partner,
    };
  }
  return { ...defaultConfig("fortime"), cap: minutes * 60, name, ...partner, switchCue: false };
}

export function compileProgram(config) {
  const lead = clamp(config?.leadIn ?? 10, 0, 60);
  const segments = [];
  let cursor = 0;
  const push = (phase, dur, label, round, rounds, next, extra = {}) => {
    const length = Math.max(0, dur);
    if (!length) return;
    segments.push({
      phase,
      start: cursor,
      end: cursor + length,
      label,
      round,
      rounds,
      next: next || "",
      who: extra.who || "",
      switchTo: extra.switchTo || "",
    });
    cursor += length;
  };
  if (lead > 0) push("lead", lead, "Get ready", 0, 0, "Go");
  const mode = config?.mode || "amrap";
  if (mode === "stopwatch") push("work", 24 * 3600, "Stopwatch", 1, 1, "");
  else if (mode === "fortime") push("work", clamp(config.cap || 20 * 60, 1, 24 * 3600), "For time", 1, 1, "Done");
  else if (mode === "amrap") push("work", clamp(config.cap || 12 * 60, 1, 24 * 3600), "AMRAP", 1, 1, "Done");
  else if (mode === "countdown") push("work", clamp(config.cap || 60, 1, 24 * 3600), "Countdown", 1, 1, "Done");
  else if (mode === "rest") push("rest", clamp(config.cap || 60, 1, 24 * 3600), "Rest", 1, 1, "Done");
  else if (mode === "emom") {
    const every = clamp(config.every || 60, 5, 30 * 60);
    const rounds = clamp(config.rounds || 10, 1, 200);
    const labels = Array.isArray(config.labels) ? config.labels : [];
    for (let i = 1; i <= rounds; i += 1) {
      const who = partnerAt(config, i);
      const label = who || labels[(i - 1) % Math.max(labels.length, 1)] || (every === 120 ? "E2MOM" : every === 60 ? "EMOM" : `Every ${formatClock(every)}`);
      const nextWho = partnerAt(config, i + 1);
      const next = i === rounds ? "Done" : (nextWho ? `Switch · ${nextWho}` : (labels[i % Math.max(labels.length, 1)] || `Round ${i + 1}`));
      push("work", every, label, i, rounds, next, { who, switchTo: config.switchCue ? who : "" });
    }
  } else {
    const blocks = mode === "tabata"
      ? [{ work: config.work ?? 20, rest: config.rest ?? 10, rounds: config.rounds ?? 8 }]
      : (Array.isArray(config.blocks) && config.blocks.length ? config.blocks : [{ work: 180, rest: 60, rounds: 3 }]);
    const totalRounds = blocks.reduce((sum, block) => sum + clamp(block.rounds || 1, 1, 200), 0);
    let round = 0;
    blocks.forEach((block, index) => {
      const rounds = clamp(block.rounds || 1, 1, 200);
      const work = clamp(block.work || 60, 1, 3600);
      const rest = clamp(block.rest || 0, 0, 3600);
      for (let i = 0; i < rounds; i += 1) {
        round += 1;
        const who = partnerAt(config, round);
        const switching = Boolean(config.switchCue && who);
        const nextWho = partnerAt(config, round + 1);
        push("work", work, switching ? who : (block.name || `Block ${index + 1}`), round, totalRounds, rest ? (switching && nextWho ? `Switch · ${nextWho}` : "Rest") : (round === totalRounds ? "Done" : "Work"), { who, switchTo: switching ? who : "" });
        if (rest) push("rest", rest, switching ? "Switch" : "Rest", round, totalRounds, round === totalRounds ? "Done" : (nextWho || "Work"));
      }
    });
  }
  const leadEnd = lead;
  return {
    segments,
    total: cursor,
    lead,
    countUp: mode === "fortime" || mode === "stopwatch",
    mode,
    halfwayAt: leadEnd + Math.max(0, cursor - leadEnd) / 2,
  };
}

export function positionAt(program, elapsed) {
  const time = Math.max(0, Number(elapsed) || 0);
  if (!program?.segments?.length) return { phase: "done", remaining: 0, display: 0, done: true, label: "Done", round: 0, rounds: 0, next: "", final: false, flash: false };
  const segment = program.segments.find((item) => time >= item.start && time < item.end)
    || { phase: "done", start: program.total, end: program.total, label: "Done", round: 0, rounds: 0, next: "" };
  const done = segment.phase === "done" || time >= program.total;
  const remaining = done ? 0 : Math.max(0, segment.end - time);
  const into = done ? 0 : time - segment.start;
  const display = !done && program.countUp && segment.phase === "work" ? into : remaining;
  return {
    phase: done ? "done" : segment.phase,
    remaining,
    display,
    into,
    done,
    label: segment.label,
    round: segment.round,
    rounds: segment.rounds,
    next: segment.next,
    who: segment.who || "",
    final: !done && segment.end - segment.start >= 20 && remaining <= 10 && remaining > 3,
    flash: !done && remaining <= 3 && remaining > 0,
    segment,
  };
}

export function cueSchedule(program) {
  const cues = [];
  const lead = program.segments.find((segment) => segment.phase === "lead");
  if (lead && lead.end - lead.start >= 3) {
    for (const value of [3, 2, 1]) cues.push({ at: lead.end - value, kind: "count", value: String(value) });
  }
  for (const segment of program.segments) {
    if (segment.phase === "lead") continue;
    const firstWork = segment.phase === "work" && segment.round === 1 && segment.start === (lead?.end || 0);
    const lastRound = segment.phase === "work" && segment.rounds > 1 && segment.round === segment.rounds;
    const previous = program.segments[program.segments.indexOf(segment) - 1];
    const covered = previous?.label === "Switch";
    const say = segment.phase === "rest" && segment.label === "Switch"
      ? "switch"
      : segment.switchTo && segment.round > 1 && !covered
        ? `switch, ${segment.switchTo}`
        : firstWork ? "go" : lastRound ? "last round" : segment.phase === "rest" ? "rest" : "";
    cues.push({
      at: segment.start,
      kind: "phase",
      phase: segment.phase,
      say,
    });
    if (segment.end - segment.start > 5) {
      for (const value of [3, 2, 1]) cues.push({ at: segment.end - value, kind: "tick", value: String(value) });
    }
  }
  if (program.total - program.lead >= 20) cues.push({ at: program.halfwayAt, kind: "halfway" });
  cues.push({ at: program.total, kind: "done" });
  return cues.sort((a, b) => a.at - b.at);
}

export function cuesDue(schedule, from, to) {
  const due = schedule.filter((cue) => cue.at > from + 0.001 && cue.at <= to + 0.04);
  if (to - from > 1.6 && due.length > 1) return [due[due.length - 1]];
  return due;
}

export function formatClock(seconds, tenths = false) {
  const safe = Math.max(0, Number(seconds) || 0);
  const whole = Math.floor(safe);
  const hours = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  const body = hours > 0
    ? `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${mins}:${String(secs).padStart(2, "0")}`;
  if (!tenths) return body;
  return `${body}.${Math.floor((safe % 1) * 10)}`;
}

export function resultScore(config, elapsed, rounds, reps) {
  const program = compileProgram(config);
  const workElapsed = Math.max(0, Math.min(elapsed, program.total) - program.lead);
  if (config.mode === "amrap") return { score: `${rounds}+${reps}`, scoreType: "rounds" };
  if (config.mode === "stopwatch" || config.mode === "fortime") return { score: formatClock(workElapsed), scoreType: "time" };
  return { score: formatClock(workElapsed), scoreType: "time" };
}

function partnerAt(config, round) {
  const names = Array.isArray(config?.partners) ? config.partners.filter(Boolean) : [];
  if (!names.length || !config?.switchCue) return "";
  return names[(Math.max(1, round) - 1) % names.length];
}

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, number));
}
