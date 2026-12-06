import { useMemo, useState } from "react";

function arcPath(cx, cy, radius, start, end) {
  const p1x = cx + radius * Math.cos(start);
  const p1y = cy + radius * Math.sin(start);
  const p2x = cx + radius * Math.cos(end);
  const p2y = cy + radius * Math.sin(end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${p1x} ${p1y} A ${radius} ${radius} 0 ${large} 1 ${p2x} ${p2y}`;
}

export function Donut({ protein, carbs, fat, center, caption }) {
  const parts = [
    { value: protein * 4, color: "#22d3ee" },
    { value: carbs * 4, color: "#ff7a1a" },
    { value: fat * 9, color: "#ffd23f" },
  ].filter((part) => part.value > 0);
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const arcs = [];
  if (total > 0) {
    const gap = parts.length > 1 ? 0.16 : 0;
    let angle = -Math.PI / 2;
    for (const part of parts) {
      const sweep = (part.value / total) * Math.PI * 2;
      const draw = sweep - gap;
      if (draw > 0.02) {
        arcs.push({ d: arcPath(80, 80, 58, angle + gap / 2, angle + gap / 2 + draw), color: part.color });
      }
      angle += sweep;
    }
  }
  return (
    <svg className="donut" viewBox="0 0 160 160" role="img" aria-label={`${caption} ${center}`}>
      <circle cx="80" cy="80" r="58" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="16" />
      {arcs.map((arc) => (
        <path key={arc.color + arc.d.slice(0, 24)} d={arc.d} fill="none" stroke={arc.color} strokeWidth="16" strokeLinecap="round" />
      ))}
      <text x="80" y="78" textAnchor="middle" className="donut-value">{center}</text>
      <text x="80" y="98" textAnchor="middle" className="donut-caption">{caption}</text>
    </svg>
  );
}

export function StackedBar({ segments }) {
  const total = segments.reduce((sum, segment) => sum + (segment.value || 0), 0);
  if (total <= 0) return <div className="stack is-empty">Nothing logged</div>;
  return (
    <div className="stack" role="img">
      {segments.filter((segment) => segment.value > 0).map((segment) => {
        const pct = (segment.value / total) * 100;
        return (
          <span key={segment.key} style={{ width: `${pct}%`, background: segment.color, color: segment.ink || "#102033" }}>
            {pct >= 8 ? segment.label : ""}
          </span>
        );
      })}
    </div>
  );
}

function niceStep(span, count = 3) {
  const rough = span / Math.max(1, count);
  if (!Number.isFinite(rough) || rough <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const err = rough / pow;
  const nice = err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
  return nice * pow;
}

function ticksFrom(lo, hi, count = 3) {
  const step = niceStep(hi - lo, count);
  const ticks = [];
  const start = Math.ceil((lo - step * 0.01) / step) * step;
  for (let value = start; value <= hi + step * 0.01; value += step) {
    const rounded = Math.round(value * 1000) / 1000;
    if (rounded >= lo - step * 0.05 && rounded <= hi + step * 0.05) ticks.push(rounded);
  }
  return ticks.length ? ticks : [lo, hi];
}

function domain(values, { zero = false, extra = [] } = {}) {
  const all = [...values, ...extra].filter((value) => value != null && Number.isFinite(value));
  if (!all.length) return [0, 1];
  let lo = zero ? 0 : Math.min(...all);
  let hi = Math.max(...all, zero ? 0 : Math.min(...all));
  if (lo === hi) hi = lo + 1;
  if (!zero) {
    const pad = (hi - lo) * 0.14;
    lo -= pad;
    hi += pad;
  } else hi *= 1.08;
  return [lo, hi];
}

function ChartFrame({ children, readout }) {
  return (
    <div className="chart-frame">
      {readout ? <p className="chart-readout">{readout}</p> : null}
      {children}
    </div>
  );
}

export function LineTrend({ points, color = "#ff7a1a", goal, goalLabel, format, empty = "Nothing logged in this window." }) {
  const [selected, setSelected] = useState(null);
  const values = points.map((point) => point.value).filter((value) => value != null);
  const layout = useMemo(() => {
    if (!values.length) return null;
    const [lo, hi] = domain(values, { extra: goal == null ? [] : [goal] });
    const width = 360;
    const height = 188;
    const pad = { l: 42, r: 8, t: 16, b: 24 };
    const innerW = width - pad.l - pad.r;
    const innerH = height - pad.t - pad.b;
    const x = (index) => pad.l + (points.length === 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);
    const y = (value) => pad.t + ((hi - value) / (hi - lo)) * innerH;
    const ticks = ticksFrom(lo, hi);
    const segs = [];
    let current = [];
    points.forEach((point, index) => {
      if (point.value == null) {
        if (current.length) segs.push(current);
        current = [];
      } else current.push(index);
    });
    if (current.length) segs.push(current);
    return { width, height, pad, x, y, ticks, segs, lo, hi };
  }, [points, goal, values.length]);

  if (!layout) return <p className="empty">{empty}</p>;
  const active = points.find((point) => point.key === selected && point.value != null)
    || [...points].reverse().find((point) => point.value != null);
  const labelStep = points.length > 20 ? 5 : points.length > 10 ? 2 : 1;
  const fmt = format || ((value) => Math.round(value).toLocaleString("en-US"));

  return (
    <ChartFrame readout={active ? `${active.caption || active.label} · ${fmt(active.value)}` : ""}>
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="chart" role="img">
        {layout.ticks.map((tick) => (
          <g key={tick}>
            <line x1={layout.pad.l} x2={layout.width - layout.pad.r} y1={layout.y(tick)} y2={layout.y(tick)} className="grid" />
            <text x={layout.pad.l - 6} y={layout.y(tick) - 4} textAnchor="end" className="axis">{fmt(Math.abs(tick) < 0.05 ? 0 : tick)}</text>
          </g>
        ))}
        {goal != null ? (
          <g>
            <line x1={layout.pad.l} x2={layout.width - layout.pad.r} y1={layout.y(goal)} y2={layout.y(goal)} className="goal-line" />
            {goalLabel ? <text x={layout.width - layout.pad.r} y={layout.y(goal) - 4} textAnchor="end" className="goal-text">{goalLabel}</text> : null}
          </g>
        ) : null}
        {layout.segs.map((segment) => (
          <polyline key={segment.join("-")} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={segment.map((index) => `${layout.x(index)},${layout.y(points[index].value)}`).join(" ")} />
        ))}
        {points.map((point, index) => point.value == null ? null : (
          <circle key={point.key} cx={layout.x(index)} cy={layout.y(point.value)} r={point.key === active?.key ? 5 : 3.4} fill={color} stroke="#10192c" strokeWidth="1.5" />
        ))}
        {points.map((point, index) => (
          <text key={`${point.key}-l`} x={layout.x(index)} y={layout.height - 6} textAnchor="middle" className={point.key === active?.key ? "axis on" : "axis"}>
            {index % labelStep === 0 ? point.label : ""}
          </text>
        ))}
        {points.map((point, index) => (
          <rect key={`${point.key}-hit`} x={layout.x(index) - 12} y={layout.pad.t} width="24" height={layout.height - layout.pad.t - layout.pad.b} fill="transparent" onClick={() => point.value != null && setSelected(point.key)} />
        ))}
      </svg>
    </ChartFrame>
  );
}

export function BarTrend({
  rows,
  getValue,
  getTarget,
  colorFor,
  format,
  goal,
  goalLabel,
  empty = "Nothing logged in this window.",
}) {
  const [selected, setSelected] = useState(null);
  const values = rows.map((row) => getValue(row)).filter((value) => value != null);
  const targets = getTarget ? rows.map((row) => getTarget(row)).filter((value) => value != null) : [];
  if (!values.length && !targets.length) return <p className="empty">{empty}</p>;
  const width = 360;
  const height = 188;
  const pad = { l: 42, r: 8, t: 16, b: 24 };
  const [lo, hi] = domain(values, { zero: true, extra: [...targets, goal].filter((value) => value != null) });
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const y = (value) => pad.t + ((hi - value) / (hi - lo)) * innerH;
  const ticks = ticksFrom(lo, hi).filter((tick) => tick <= hi);
  const slot = innerW / Math.max(1, rows.length);
  const barW = Math.max(3, slot * 0.62);
  const fmt = format || ((value) => Math.round(value).toLocaleString("en-US"));
  const labelStep = rows.length > 20 ? 5 : rows.length > 12 ? 2 : 1;
  const active = rows.find((row) => row.key === selected) || [...rows].reverse().find((row) => getValue(row) != null) || rows[rows.length - 1];
  const activeValue = active ? getValue(active) : null;
  const activeTarget = active && getTarget ? getTarget(active) : null;

  return (
    <ChartFrame readout={active ? `${active.caption || active.label} · ${activeValue == null ? "no log" : fmt(activeValue)}${activeTarget ? ` / ${fmt(activeTarget)}` : ""}` : ""}>
      <svg viewBox={`0 0 ${width} ${height}`} className="chart" role="img">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.l} x2={width - pad.r} y1={y(tick)} y2={y(tick)} className="grid" />
            <text x={pad.l - 6} y={y(tick) - 4} textAnchor="end" className="axis">{fmt(Math.abs(tick) < 0.05 ? 0 : tick)}</text>
          </g>
        ))}
        {goal != null ? <line x1={pad.l} x2={width - pad.r} y1={y(goal)} y2={y(goal)} className="goal-line" /> : null}
        {goalLabel ? <text x={width - pad.r} y={y(goal) - 4} textAnchor="end" className="goal-text">{goalLabel}</text> : null}
        {rows.map((row, index) => {
          const value = getValue(row);
          const target = getTarget ? getTarget(row) : null;
          const x = pad.l + index * slot + (slot - barW) / 2;
          const color = colorFor ? colorFor(row) : "#ff7a1a";
          return (
            <g key={row.key} onClick={() => setSelected(row.key)}>
              <rect x={pad.l + index * slot} y={pad.t} width={slot} height={innerH} fill="transparent" />
              {target != null ? <rect x={x} y={y(target)} width={barW} height={Math.max(0, y(0) - y(target))} rx="3" className="ghost" /> : null}
              {value != null && value > 0 ? <rect x={x} y={y(value)} width={barW} height={Math.max(0, y(0) - y(value))} rx="3" fill={color} opacity={row.key === active?.key ? 1 : 0.9} /> : null}
              {target != null && value != null ? <line x1={x - 1} x2={x + barW + 1} y1={y(target)} y2={y(target)} className="target-tick" /> : null}
              <text x={x + barW / 2} y={height - 6} textAnchor="middle" className={row.key === active?.key ? "axis on" : "axis"}>
                {index % labelStep === 0 ? row.label : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </ChartFrame>
  );
}
