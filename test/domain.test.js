import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { norm, sameName, count, readNum, cleanUrl, variantNames, validateFood, validateRecipe, validateCook, validBarcode } from '../public/js/domain.js';

const food = { name: 'Riso', piece_g: null, per100: { kcal: 350, protein: 7, carbs: 78, fat: 1 } };
const recipe = { dish: { name: 'Tiramisù', category: 'dolci' }, variant: 'Fit', ingredients: [{ food_id: 'a', grams: 10 }], tags: [{ kind: 'dieta', name: 'Fit' }], url: 'example.com/x' };
const fields = (r) => r.errors.map((e) => e.field);

test('nomi uguali anche con accenti, maiuscole e spazi diversi', () => {
  assert.equal(norm('  TIRAMISÙ   al  caffè '), 'tiramisu al caffe');
  assert.ok(sameName('Tiramisù', 'tiramisu'));
});
test('plurali, numeri, link', () => {
  assert.equal(count(1, 'ricetta', 'ricette'), '1 ricetta');
  assert.equal(count(0, 'ricetta', 'ricette'), '0 ricette');
  assert.equal(readNum(''), null);
  assert.ok(Number.isNaN(readNum('abc')));
  assert.equal(cleanUrl('example.com'), 'https://example.com');
});
test('varianti: le tue si aggiungono a quelle di partenza, senza doppioni', () => {
  const v = variantNames([{ variant: 'Al pistacchio' }, { variant: 'al  Pistacchio' }, { variant: 'fit' }]);
  assert.deepEqual(v.slice(0, 3), ['Al pistacchio', 'Fit', 'Classica']);
  assert.equal(v.length, 6);
});
test('ingrediente', () => {
  assert.deepEqual(fields(validateFood(food)), []);
  assert.deepEqual(fields(validateFood({ ...food, name: ' ' })), ['name']);
  assert.deepEqual(fields(validateFood({ ...food, per100: { ...food.per100, sugars: 80 } })), ['sugars']);
  assert.deepEqual(fields(validateFood({ ...food, per100: { ...food.per100, fat: 40 } })), ['protein']);
  assert.deepEqual(fields(validateFood({ ...food, piece_g: 0 })), ['piece_g']);
  assert.ok(validateFood(null).errors.length);
});
test('ricetta', () => {
  const ok = validateRecipe(recipe);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.value.url, 'https://example.com/x');
  assert.deepEqual(fields(validateRecipe({ ...recipe, url: 'javascript:alert(1)' })), ['url']);
  assert.deepEqual(fields(validateRecipe({ ...recipe, ingredients: [{ food_id: 'a', grams: null }] })), ['ingredients.0']);
  assert.deepEqual(fields(validateRecipe({ ...recipe, people: 0.4 })), ['people']);
  assert.deepEqual(fields(validateRecipe({ ...recipe, tags: 'x' })), ['tags']);
  assert.deepEqual(fields(validateRecipe({ ...recipe, tags: [{ kind: 'cottura', name: 'Forno' }] })), ['tags']);
  assert.deepEqual(validateRecipe({ ...recipe, steps: [{ text: ' Inforna ', method_id: 'f', temp: 180, minutes: 35 }] }).value.steps, [{ text: 'Inforna', part: 0, method_id: 'f', temp: 180, minutes: 35 }]);
  assert.deepEqual(fields(validateRecipe({ ...recipe, steps: [{ text: '', temp: 900 }, { text: 'ok', minutes: 0 }] })), ['steps.0', 'temp.0', 'minutes.1']);
  assert.ok(fields(validateRecipe(null)).includes('dish'));
  const p = validateRecipe({ ...recipe, parts: [{ name: 'Crema' }, { name: ' ' }], ingredients: [{ food_id: 'a', grams: 1, part: 1 }, { food_id: 'a', grams: 1, part: 9 }] });
  assert.deepEqual(fields(p), ['parts.1']);
  assert.deepEqual(p.value.ingredients.map((i) => i.part), [1, 0]);
  const l = { ...recipe, parts: [{ name: 'Crema', source_id: 'x', grams: 200 }, { name: 'Base', grams: 5 }] };
  assert.deepEqual(fields(validateRecipe(l)), ['ingredients']); // righe dentro una ricetta collegata
  assert.deepEqual(validateRecipe({ ...l, ingredients: [] }).value.parts, [{ name: 'Crema', source_id: 'x', grams: 200 }, { name: 'Base', source_id: null, grams: null }]);
  assert.deepEqual(fields(validateRecipe({ ...l, ingredients: [], parts: [{ name: 'C', source_id: 'x', grams: 0 }] })), ['parts']);
});
test('diario: voto da 1 a 5 e data valida', () => {
  assert.deepEqual(validateCook({ rating: 5, cooked_on: '2026-12-25', note: ' ok ' }), { value: { cooked_on: '2026-12-25', rating: 5, note: 'ok' }, errors: [] });
  assert.equal(validateCook({}).value.rating, null);
  for (const rating of [1, 2.5, 4.5]) assert.equal(validateCook({ rating }).value.rating, rating);
  for (const rating of [6, 5.5, 0.5, -1, 2.3, '4']) assert.deepEqual(fields(validateCook({ rating })), ['rating']);
  assert.deepEqual(fields(validateCook({ cooked_on: '25/12/2026' })), ['cooked_on']);
  assert.equal(validateRecipe(recipe).value.cook, null);
  assert.deepEqual(fields(validateRecipe({ ...recipe, cook: { id: 'x', rating: 9 } })), ['rating']);
});
test('codici a barre: la cifra di controllo deve tornare', () => {
  for (const c of ['8076800195057', '8002626305011', '96385074', '036000291452']) assert.ok(validBarcode(c), c);
  for (const c of ['8076800195058', '123', '', 'abcdefghijklm', '80768001950570000']) assert.ok(!validBarcode(c), c);
  assert.deepEqual(fields(validateFood({ ...food, barcode: '8076800195058' })), ['barcode']);
});
test('le chiavi scritte nel database iniziale seguono norm()', () => {
  const sql = readFileSync(new URL('../migrations/0002_ingredienti_base.sql', import.meta.url), 'utf8');
  const rows = [...sql.matchAll(/\(6\)\)\), '((?:[^']|'')*)', '((?:[^']|'')*)'/g)];
  assert.ok(rows.length > 90);
  for (const [, name, key] of rows) assert.equal(norm(name), key);
});
test('ogni icona usata esiste nello sprite', () => {
  const sprite = readFileSync(new URL('../public/icons/sprite.svg', import.meta.url), 'utf8');
  const dir = new URL('../public/js/', import.meta.url);
  const code = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  const used = [...code.matchAll(/icon\('([\w-]+)'/g), ...code.matchAll(/icon: '([\w-]+)'/g)].map((m) => m[1]);
  assert.ok(used.length > 20);
  for (const name of new Set(used)) assert.ok(sprite.includes(`id="${name}"`), `manca l'icona ${name}`);
});
test('i file generati sono aggiornati (altrimenti: npm run build)', () => {
  execFileSync(process.execPath, [new URL('../scripts/build.mjs', import.meta.url).pathname, '--check']);
});
