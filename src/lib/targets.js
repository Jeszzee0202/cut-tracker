import { LB_PER_KG } from "./units.js";

export const ACTIVITIES = [
  { id: "sedentary", label: "Sedentary", detail: "Desk job, little exercise", factor: 1.2 },
  { id: "light", label: "Light", detail: "Easy movement, 1–3 sessions", factor: 1.375 },
  { id: "moderate", label: "Moderate", detail: "On your feet, 3–5 sessions", factor: 1.55 },
  { id: "active", label: "Very active", detail: "Hard training most days", factor: 1.725 },
  { id: "extra", label: "Extra", detail: "Physical job plus training", factor: 1.9 },
];

export function proteinPerLb(goal) {
  if (goal === "gain") return 0.8;
  if (goal === "maintain") return 0.9;
  return 1;
}

export function rateChoices(goal) {
  if (goal === "gain") return [0.25, 0.5];
  if (goal === "cut") return [0.5, 1];
  return [0];
}

export function mifflinStJeor({ sex, age, heightCm, weightKg }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === "female" ? base - 161 : base + 5;
}

function round10(value) {
  return Math.round(value / 10) * 10;
}

function dayMacros(targetKcal, protein, goalLb) {
  const kcalTarget = Math.max(800, round10(targetKcal));
  let fat = Math.round((kcalTarget * 0.25) / 9);
  let p = protein;
  let carbs = Math.round((kcalTarget - p * 4 - fat * 9) / 4);
  if (carbs < 20) {
    fat = Math.max(25, Math.round((kcalTarget * 0.2) / 9));
    carbs = Math.round((kcalTarget - p * 4 - fat * 9) / 4);
  }
  if (carbs < 20) {
    const floor = Math.round(0.7 * goalLb);
    p = Math.max(floor, Math.round((kcalTarget - fat * 9 - 80) / 4));
    carbs = Math.round((kcalTarget - p * 4 - fat * 9) / 4);
  }
  carbs = Math.max(0, carbs);
  return { kcal: p * 4 + carbs * 4 + fat * 9, p, c: carbs, f: fat };
}

export function buildPlan(profile) {
  const weightKg = profile.weightLb / LB_PER_KG;
  const bmr = mifflinStJeor({
    sex: profile.sex,
    age: profile.age,
    heightCm: profile.heightCm,
    weightKg,
  });
  const activity = ACTIVITIES.find((item) => item.id === profile.activity) || ACTIVITIES[2];
  const maintenance = bmr * activity.factor;
  const rate = profile.goal === "maintain" ? 0 : Number(profile.rateLb) || 0;
  const daily = (rate * 3500) / 7;
  const signed = profile.goal === "gain" ? daily : profile.goal === "cut" ? -daily : 0;
  const floor = profile.sex === "female" ? 1200 : 1500;
  const average = Math.max(floor, maintenance + signed);
  const trainDays = Math.min(7, Math.max(0, Math.round(Number(profile.trainingDays) || 0)));
  const restDays = 7 - trainDays;
  let trainKcal = average;
  let restKcal = average;
  if (trainDays > 0 && restDays > 0) {
    restKcal = (average * 7) / (trainDays * 1.12 + restDays);
    trainKcal = restKcal * 1.12;
  }
  const perLb = proteinPerLb(profile.goal);
  const protein = Math.round(perLb * profile.goalWeightLb);
  return {
    bmr: Math.round(bmr),
    maintenance: Math.round(maintenance),
    average: Math.round(average),
    proteinPerLb: perLb,
    activity,
    training: dayMacros(trainKcal, protein, profile.goalWeightLb),
    rest: dayMacros(restKcal, protein, profile.goalWeightLb),
  };
}

export function profileError(profile, part = "all") {
  if (!profile) return "Add your details to calculate targets.";
  if (part === "all" || part === "body") {
    if (!(profile.age >= 15 && profile.age <= 90)) return "Age needs to be between 15 and 90.";
    if (!(profile.heightCm >= 120 && profile.heightCm <= 230)) return "Height looks out of range.";
    if (!(profile.weightLb >= 80 && profile.weightLb <= 500)) return "Weight looks out of range.";
  }
  if (part === "all" || part === "goal") {
    if (!(profile.goalWeightLb >= 80 && profile.goalWeightLb <= 500)) return "Goal weight looks out of range.";
  }
  if (part === "all" || part === "activity") {
    if (!ACTIVITIES.some((item) => item.id === profile.activity)) return "Pick an activity level.";
    if (!(profile.trainingDays >= 0 && profile.trainingDays <= 7)) return "Training days need to be from 0 to 7.";
  }
  return "";
}
