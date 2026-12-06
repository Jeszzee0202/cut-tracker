export function productDefaults() {
  return {
    goalWeight: 225,
    startWeight: 240,
    maintenance: 3140,
    training: { kcal: 2850, p: 200, c: 345, f: 75 },
    rest: { kcal: 2400, p: 200, c: 240, f: 70 },
    stepsLow: 8000,
    stepsHigh: 10000,
    waterLow: 120,
    waterHigh: 140,
    sleepGoal: 8,
    usdaApiKey: "",
    customFoods: [],
  };
}
