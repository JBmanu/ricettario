import test from 'node:test';
import assert from 'node:assert/strict';
import { recipeTotals, portion, gramsForKcal, kcalFromMacros, macroShare } from '../public/js/nutrition.js';
import { parseNum } from '../public/js/domain.js';

const foods = new Map([
  ['a', { per100: { kcal: 400, protein: 10, carbs: 80, fat: 4, sugars: 20 } }],
  ['b', { per100: { kcal: 100, protein: 20, carbs: 0, fat: 2 } }],
]);
const recipe = { final_g: null, ingredients: [{ food_id: 'a', grams: 200 }, { food_id: 'b', grams: 300 }] };

test('somma ingredienti', () => {
  const t = recipeTotals(recipe, foods);
  assert.equal(t.weight, 500);
  assert.equal(t.sum.kcal, 1100);
  assert.equal(t.sum.protein, 80);
  assert.ok(t.unknown.has('sugars') && !t.unknown.has('kcal'));
});
test('porzione in grammi e inverso da kcal', () => {
  const t = recipeTotals(recipe, foods);
  assert.equal(portion(t, 100).kcal, 220);
  assert.equal(gramsForKcal(t, 220), 100);
});
test('il peso dopo la cottura concentra i valori ma non cambia il totale', () => {
  const t = recipeTotals({ ...recipe, final_g: 400 }, foods);
  assert.equal(portion(t, 400).kcal, 1100);
  assert.equal(portion(t, 100).kcal, 275);
});
test('ricetta vuota', () => {
  const t = recipeTotals({ ingredients: [] }, foods);
  assert.equal(portion(t, 100).kcal, 0);
  assert.equal(gramsForKcal(t, 100), 0);
  assert.equal(macroShare(portion(t, 1)).fat, 0);
});
test('numeri scritti all’italiana', () => {
  assert.equal(parseNum('12,5'), 12.5);
  assert.equal(parseNum(' 3. '), 3);
  for (const x of ['', 'abc', '-1', '1,2,3', '1e5']) assert.equal(parseNum(x), null);
});
test('kcal dai macro', () => assert.equal(kcalFromMacros({ protein: 10, carbs: 10, fat: 10 }), 170));
