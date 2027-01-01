import test from 'node:test';
import assert from 'node:assert/strict';
import { shoppingList, applyShopping } from '../public/js/shopping.js';
import { mentioned, splitSteps, stepInfo, duration } from '../public/js/cooking.js';
import { piecesLabel, gramsOf, stepPieces } from '../public/js/pieces.js';
import { partsOf, sortByPart, reorder, moveRow, dropPart } from '../public/js/parts.js';
import { fromProduct } from '../src/openfoodfacts.js';

const foods = new Map([['u', { id: 'u', name: 'Uova intere', piece_g: 55 }], ['z', { id: 'z', name: 'Zucchero' }], ['a', { id: 'a', name: 'Acqua' }]]);
const recipes = new Map([
  ['1', { id: '1', people: 4, ingredients: [{ food_id: 'u', grams: 100 }, { food_id: 'z', grams: 50 }, { food_id: 'a', grams: 500 }] }],
  ['2', { id: '2', people: 2, ingredients: [{ food_id: 'u', grams: 60 }] }],
]);
const base = () => ({ recipes: [{ recipe_id: '1', factor: 1.5 }, { recipe_id: '2', factor: 1 }], checks: [], extras: [] });

test('la spesa somma gli ingredienti uguali e salta l’acqua', () => {
  const l = shoppingList(base(), recipes, foods);
  assert.deepEqual(l.items.map((i) => [i.food.id, i.grams]), [['u', 210], ['z', 75]]);
  assert.equal(l.left, 2);
});
test('una spunta decade se poi ne serve di più', () => {
  const s = base();
  applyShopping(s, 'PUT', 'shopping-checks/u', { grams: 210 });
  assert.equal(shoppingList(s, recipes, foods).left, 1);
  applyShopping(s, 'PUT', 'shopping-recipes/2', { factor: 2 });
  assert.equal(shoppingList(s, recipes, foods).left, 2);
  assert.equal(s.recipes.length, 2);
  applyShopping(s, 'DELETE', 'shopping-recipes/2');
  assert.equal(shoppingList(s, recipes, foods).left, 1);
  applyShopping(s, 'DELETE', 'shopping/all');
  assert.deepEqual(s, { recipes: [], checks: [], extras: [] });
});
test('ingredienti nominati nel passaggio, anche al plurale', () => {
  const list = ['Tuorlo', 'Zucchero', 'Latte intero', 'Insalata lattuga', 'Savoiardi', 'Uova intere'].map((name) => ({ name }));
  assert.deepEqual(mentioned('Monta i tuorli con lo zucchero.', list).map((f) => f.name), ['Tuorlo', 'Zucchero']);
  assert.deepEqual(mentioned('Versa il latte', list).map((f) => f.name), ['Latte intero']);
  assert.deepEqual(mentioned('Inforna', list), []);
});

/* Risposte vere di Open Food Facts, ridotte ai campi usati (26/12/2026). */
const barilla = { code: '8076800195057', product_name: 'Spaghetti Nº5', product_name_it: 'Spaghetti n.5', brands: 'Barilla, BARILLA NORGE ASbarilla', quantity: '500 g', product_quantity_unit: 'g', data_quality_errors_tags: [],
  nutriments: { 'energy-kcal_100g': 359, energy_100g: 1521, proteins_100g: 13, carbohydrates_100g: 71, sugars_100g: 3.5, fat_100g: 2, 'saturated-fat_100g': 0.5, fiber_100g: 3, salt_100g: 0.01 } };
const cocco = { code: '3560071006846', product_name: 'Jugo de coco', product_name_it: 'Latte di cocco', brands: ['xx:Carrefour'], nutriments: { 'energy-kcal_100g': 175, fat_100g: 18, 'saturated-fat_100g': 15, carbohydrates_100g: 2.9, sugars_100g: 1, proteins_100g: 0, salt_100g: 0.05 } };

test('prodotto completo', () => {
  const p = fromProduct(barilla);
  assert.equal(p.name, 'Spaghetti n.5 Barilla');
  assert.deepEqual(p.per100, { kcal: 359, protein: 13, carbs: 71, sugars: 3.5, fat: 2, satfat: 0.5, fiber: 3, salt: 0.01 });
  assert.deepEqual([p.complete, p.warnings], [true, []]);
});
test('risultato della ricerca: nome italiano e marca', () => assert.equal(fromProduct(cocco).name, 'Latte di cocco Carrefour'));
test('dati mancanti, incoerenti o solo in kJ', () => {
  const miss = fromProduct({ code: '1', product_name: 'X', nutriments: {} });
  assert.equal(miss.complete, false);
  assert.match(miss.warnings[0], /mancano/);
  assert.equal(fromProduct({ ...barilla, nutriments: { ...barilla.nutriments, 'energy-kcal_100g': undefined } }).per100.kcal, 363.53);
  assert.match(fromProduct({ ...barilla, nutriments: { ...barilla.nutriments, 'energy-kcal_100g': 1521 } }).warnings.join(), /impossibile/);
  assert.match(fromProduct({ ...barilla, nutriments: { ...barilla.nutriments, 'energy-kcal_100g': 90 } }).warnings.join(), /non tornano/);
  assert.match(fromProduct({ ...barilla, product_quantity_unit: 'ml' }).warnings.join(), /100 ml/);
});

test('pezzi e grammi', () => {
  const egg = { piece_g: 55 }, sponge = { piece_g: 8 };
  assert.equal(piecesLabel(egg, 110), '2 pz');
  assert.equal(piecesLabel(egg, 100), 'circa 2 pz');
  assert.equal(piecesLabel(egg, 82.5), '1,5 pz');
  assert.equal(piecesLabel(egg, 5), '');
  assert.equal(piecesLabel({ piece_g: null }, 100), '');
  assert.equal(piecesLabel(sponge, 290, { buy: true }), '37 pz');
  assert.equal(piecesLabel(egg, 5, { buy: true }), '1 pz');
  assert.equal(gramsOf(egg, 2), 110);
  assert.deepEqual([stepPieces(0, 1), stepPieces(1.8, 1), stepPieces(1.8, -1), stepPieces(1, -1), stepPieces(3, -1)], [1, 2, 1, 1, 2]);
});

test('testo diviso in passaggi', () => {
  assert.deepEqual(splitSteps('1. Uno\n\n2) Due\r\n- Tre\n1.5 l di acqua'), ['Uno', 'Due', 'Tre', '1.5 l di acqua']);
  assert.deepEqual(splitSteps('Uno\n', { keepLast: true }), ['Uno', '']);
  assert.deepEqual(splitSteps('\n', { keepLast: true }), ['']);
});
test('cottura di un passaggio', () => {
  const tags = new Map([['f', { name: 'Forno' }]]);
  assert.equal(stepInfo({ method_id: 'f', temp: 180, minutes: 35 }, tags), 'Forno, 180 °C, 35 min');
  assert.equal(stepInfo({ method_id: null, temp: null, minutes: 90 }, tags), '1 h 30 min');
  assert.equal(stepInfo({ text: 'x' }, tags), '');
  assert.deepEqual([duration(360), duration(2.5), duration(60)], ['6 h', '2 min 30 s', '1 h']);
});

test('parti: gruppi con numerazione continua', () => {
  const g = partsOf({ parts: [{ name: 'Crema' }, { name: 'Bagna' }], ingredients: [{ food_id: 'z', part: 0 }, { food_id: 'z', part: 1 }], steps: [{ text: 'a', part: 0 }, { text: 'b', part: 1 }] });
  assert.deepEqual(g.map((p) => [p.name, p.ingredients.length, p.steps.map((s) => s.n)]), [['Crema', 1, [0]], ['Bagna', 1, [1]]]);
  assert.equal(partsOf({ parts: [], ingredients: [{}], steps: [] }).length, 1);
});
test('parti: spostare e togliere senza perdere righe', () => {
  const parts = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], rows = [{ x: 1, part: 'a' }, { x: 2, part: 'a' }, { x: 3, part: 'b' }];
  const xs = () => rows.map((r) => `${r.x}${r.part}`).join(' ');
  assert.equal(moveRow(parts, rows, 1, { dir: 1 }), 1); // non esce dalla sua parte
  assert.equal(moveRow(parts, rows, 0, { to: 1 }), 2);
  assert.equal(xs(), '2a 3b 1b');
  reorder(parts, rows, [{ i: 2, part: 0 }, { i: 0, part: 0 }, { i: 1, part: 2 }]);
  assert.equal(xs(), '1a 2a 3c');
  dropPart(parts, 2, rows); assert.equal(xs(), '1a 2a 3b');
  dropPart(parts, 0, rows); assert.equal(xs(), '1b 2b 3b'); assert.equal(parts.length, 0);
  sortByPart(parts, rows); assert.equal(rows.length, 3);
});
test('la spesa unisce lo stesso ingrediente di parti diverse', () => {
  const r = new Map([['1', { id: '1', people: 4, ingredients: [{ food_id: 'z', grams: 50, part: 0 }, { food_id: 'z', grams: 30, part: 1 }] }]]);
  const l = shoppingList({ recipes: [{ recipe_id: '1', factor: 2 }], checks: [], extras: [] }, r, foods);
  assert.deepEqual(l.items.map((i) => [i.food.id, i.grams, i.from.length]), [['z', 160, 1]]);
});
