/** Lista della spesa: funzioni pure, senza schermo (test in /test). */
import { NOT_SHOPPED } from './config.js';
import { norm } from './domain.js';

const skipped = new Set(NOT_SHOPPED.map(norm));

/** Somma gli ingredienti uguali delle ricette scelte. Una spunta vale finché basta quello che hai già preso. */
export function shoppingList(shopping, recipeById, foodById) {
  const recipes = shopping.recipes.filter((s) => recipeById.has(s.recipe_id)).map((s) => ({ recipe: recipeById.get(s.recipe_id), factor: s.factor }));
  const need = new Map();
  for (const { recipe, factor } of recipes) for (const { food_id, grams } of recipe.ingredients) {
    const food = foodById.get(food_id);
    if (!food || skipped.has(norm(food.name))) continue;
    const item = need.get(food_id) || need.set(food_id, { food, grams: 0, from: [] }).get(food_id);
    item.grams += grams * factor;
    if (!item.from.includes(recipe)) item.from.push(recipe);
  }
  const taken = new Map(shopping.checks.map((c) => [c.food_id, c.grams]));
  const items = [...need.values()].map((i) => ({ ...i, checked: (taken.get(i.food.id) ?? 0) >= i.grams - 0.5 })).sort((a, b) => a.food.name.localeCompare(b.food.name, 'it'));
  const extras = shopping.extras.map((e) => ({ ...e, checked: !!e.checked }));
  return { recipes, items, extras, left: [...items, ...extras].filter((x) => !x.checked).length };
}

/** Applica una modifica ai dati in memoria: serve per spuntare subito, anche senza rete. */
export function applyShopping(shopping, method, path, body) {
  const [kind, id] = path.split('/');
  if (kind === 'shopping') { shopping.recipes = []; shopping.checks = []; shopping.extras = []; return; }
  const [list, key] = { 'shopping-recipes': ['recipes', 'recipe_id'], 'shopping-checks': ['checks', 'food_id'], 'shopping-extras': ['extras', 'id'] }[kind];
  const i = shopping[list].findIndex((x) => x[key] === id);
  if (method === 'DELETE') { if (i >= 0) shopping[list].splice(i, 1); } else if (i >= 0) shopping[list][i] = { [key]: id, ...body };
  else shopping[list].push({ [key]: id, ...body });
}
