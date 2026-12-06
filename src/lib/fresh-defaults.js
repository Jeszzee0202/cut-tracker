export function productDefaults() {
  return {
    goalWeight: 170,
    startWeight: 170,
    maintenance: 2200,
    training: { kcal: 2300, p: 150, c: 250, f: 64 },
    rest: { kcal: 2100, p: 150, c: 210, f: 58 },
    stepsLow: 8000,
    stepsHigh: 10000,
    waterLow: 80,
    waterHigh: 120,
    sleepGoal: 8,
    usdaApiKey: "",
    customFoods: [],
    profile: {
      name: "",
      sex: "male",
      age: 30,
      units: "us",
      heightCm: 178,
      weightLb: 170,
      activity: "moderate",
      trainingDays: 4,
      goal: "cut",
      goalWeightLb: 160,
      rateLb: 0.5,
    },
  };
}
