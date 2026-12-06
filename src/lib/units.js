export const LB_PER_KG = 2.2046226218;

export function usesMetric(settings) {
  return settings?.profile?.units === "metric";
}

export function fromLb(lb, settings) {
  if (lb == null || Number.isNaN(Number(lb))) return null;
  return usesMetric(settings) ? Number(lb) / LB_PER_KG : Number(lb);
}

export function toLb(value, settings) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return usesMetric(settings) ? parsed * LB_PER_KG : parsed;
}

export function weightSuffix(settings) {
  return usesMetric(settings) ? "kg" : "lb";
}

export function cmFromFeet(feet, inches) {
  const total = Number(feet) * 12 + Number(inches);
  if (!Number.isFinite(total)) return null;
  return total * 2.54;
}

export function feetFromCm(cm) {
  const total = Number(cm) / 2.54;
  if (!Number.isFinite(total)) return { feet: 5, inches: 10 };
  let feet = Math.floor(total / 12);
  let inches = Math.round(total - feet * 12);
  if (inches === 12) {
    feet += 1;
    inches = 0;
  }
  return { feet, inches };
}
