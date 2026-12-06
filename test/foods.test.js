import assert from "node:assert/strict";
import test from "node:test";
import { fitGrams, gramsFor, parseQuick, scaleMacros, searchLocal } from "../src/lib/foods.js";

test("local search finds cooked chicken, rice, and shawarma when bundled", () => {
  const chicken = searchLocal("chicken breast");
  assert.ok(chicken[0].name.toLowerCase().includes("chicken"));
  assert.ok(chicken[0].per100.p > 25);
  const rice = searchLocal("rice");
  assert.ok(rice.some((food) => /rice/i.test(food.name)));
  assert.match(rice.find((food) => /white rice/i.test(food.name))?.note || "", /cooked weight/i);
});

test("quick parse fills a portion from the local list", () => {
  const ounces = parseQuick("6 oz chicken breast");
  assert.equal(ounces.unit, "oz");
  assert.equal(ounces.amount, 6);
  assert.match(ounces.food.name, /chicken breast/i);
  const cup = parseQuick("1 cup rice");
  assert.equal(cup.unit, "cup");
  assert.match(cup.food.name, /rice/i);
  const eggs = parseQuick("2 eggs");
  assert.equal(eggs.unit, "egg");
  assert.equal(eggs.amount, 2);
  const oats = parseQuick("100g oats");
  assert.equal(oats.unit, "g");
  assert.equal(oats.amount, 100);
});

test("portions scale from per-100 g values and fit remaining macros", () => {
  const food = searchLocal("chicken breast")[0];
  const grams = gramsFor(6, "oz", food);
  assert.ok(Math.abs(grams - 170.1) < 0.2);
  const scaled = scaleMacros(food.per100, grams);
  assert.ok(scaled.p > 45 && scaled.p < 60);
  const fit = fitGrams({ p: 31, c: 0, f: 3.6, kcal: 165 }, { p: 62, c: 100, f: 20, kcal: 800 });
  assert.equal(fit.limit, "protein");
  assert.ok(Math.abs(fit.grams - 200) < 1);
});
