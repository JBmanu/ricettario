/**
 * Ricette fatte di altre ricette (test in /test). Si salva solo il collegamento; qui diventa l'elenco completo.
 * Dopo compose() ogni ricetta ha: `own` = quello che è scritto in lei, e ingredients/steps/parts = tutto, collegate comprese.
 * Kcal, spesa, cucina e filtri leggono i secondi e non devono sapere dei collegamenti.
 */
import { recipeTotals } from './nutrition.js';

/** Quello che porta `source` usandone `grams` grammi (null = tutta): dosi in proporzione, ingredienti uguali sommati. */
export function portionOf(source, grams) {
  const t = source.totals;
  if (!t) return { ingredients: [], steps: [], yield: 0, loss: 0 };
  const factor = grams > 0 && t.weight > 0 ? grams / t.weight : 1, sum = new Map();
  for (const i of source.ingredients) sum.set(i.food_id, (sum.get(i.food_id) || 0) + i.grams * factor);
  return {
    ingredients: [...sum].map(([food_id, g]) => ({ food_id, grams: g })),
    steps: source.steps.map(({ text, method_id, temp, minutes }) => ({ text, method_id, temp, minutes })),
    yield: t.weight * factor,
    loss: (t.raw - t.weight) * factor, // acqua evaporata nella ricetta collegata
  };
}

export function compose(recipes, byId, foodById) {
  const seen = new Set();
  const visit = (r) => {
    if (seen.has(r)) return;
    seen.add(r);
    const own = (r.own = { ingredients: r.ingredients, steps: r.steps, parts: r.parts });
    if (own.parts.some((p) => byId.has(p.source_id))) {
      r.ingredients = []; r.steps = []; r.loss = 0;
      r.parts = own.parts.map((p, part) => {
        const source = byId.get(p.source_id), put = (x) => ({ ...x, part });
        if (source) visit(source);
        const from = source ? portionOf(source, p.grams) : { ingredients: own.ingredients.filter((i) => (i.part || 0) === part), steps: own.steps.filter((s) => (s.part || 0) === part), loss: 0 };
        r.ingredients.push(...from.ingredients.map(put));
        r.steps.push(...from.steps.map(put));
        r.loss += from.loss;
        return source ? { ...p, source, loss: from.loss } : p;
      });
    }
    r.totals = recipeTotals(r, foodById);
  };
  recipes.forEach(visit);
}

const sources = (r) => r.own.parts.map((p) => p.source_id).filter(Boolean);
/** Ricette che contengono questa. */
export const usedIn = (id, recipes) => recipes.filter((r) => sources(r).includes(id));
/** true se `r` contiene `id`, anche attraverso altre ricette: collegarle al contrario creerebbe un giro senza fine. */
export const contains = (r, id, byId) => sources(r).some((s) => s === id || (byId.has(s) && contains(byId.get(s), id, byId)));

/** Contenuto di `r` con la ricetta `id` copiata dentro al posto del collegamento. */
export function detach(r, id, byId) {
  const { parts, ingredients, steps } = structuredClone(r.own);
  parts.forEach((p, part) => {
    if (p.source_id !== id) return;
    const from = portionOf(byId.get(id), p.grams);
    ingredients.push(...from.ingredients.map((x) => ({ ...x, part })));
    steps.push(...from.steps.map((x) => ({ ...x, part })));
    p.source_id = p.grams = null;
  });
  const order = (a, b) => (a.part || 0) - (b.part || 0);
  return { parts, ingredients: ingredients.sort(order), steps: steps.sort(order) };
}
