import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { norm, sameName, count, readNum, cleanUrl, validateFood, validateRecipe, validateStatus } from '../public/js/domain.js';

const food = { name: 'Riso', piece_g: null, per100: { kcal: 350, protein: 7, carbs: 78, fat: 1 } };
const recipe = { dish: { name: 'Tiramisù', category: 'dolci' }, variant: 'Fit', status: 'done', cooked_on: '2026-12-25', ingredients: [{ food_id: 'a', grams: 10 }], tags: [{ kind: 'dieta', name: 'Fit' }], url: 'example.com/x' };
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
  assert.deepEqual(fields(validateRecipe({ ...recipe, parts: 0.4 })), ['parts']);
  assert.deepEqual(fields(validateRecipe({ ...recipe, tags: 'x' })), ['tags']);
  assert.ok(fields(validateRecipe(null)).includes('dish'));
});
test('la data resta solo se la ricetta è stata fatta', () => {
  assert.equal(validateStatus({ status: 'todo', cooked_on: '2026-01-01' }).value.cooked_on, null);
  assert.deepEqual(fields(validateStatus({ status: 'toString' })), ['status']);
});
test('voto da 1 a 5, solo se la ricetta è stata fatta', () => {
  assert.equal(validateRecipe({ ...recipe, rating: 5 }).value.rating, 5);
  assert.equal(validateRecipe(recipe).value.rating, null);
  assert.equal(validateStatus({ status: 'todo', rating: 4 }).value.rating, null);
  for (const rating of [6, -1, 2.5, '4']) assert.deepEqual(fields(validateStatus({ status: 'done', rating })), ['rating']);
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
