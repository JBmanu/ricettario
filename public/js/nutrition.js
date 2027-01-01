/** Calcoli nutrizionali: funzioni pure, senza schermo (test in /test). */
import { NUTRIENTS } from './config.js';

const KEYS = NUTRIENTS.map((n) => n.key);

/**
 * Totali dell'intera ricetta.
 * `weight` è il peso dopo la cottura se indicato, altrimenti la somma degli ingredienti:
 * cuocendo se ne va soprattutto acqua, quindi le kcal totali restano quelle degli ingredienti.
 * `unknown` elenca i nutrienti che mancano in almeno un ingrediente (il totale è un minimo).
 */
export function recipeTotals(recipe, foodById) {
  const sum = Object.fromEntries(KEYS.map((k) => [k, 0]));
  const unknown = new Set();
  let raw = 0;
  for (const { food_id, grams } of recipe.ingredients) {
    const food = foodById.get(food_id);
    if (!food || !(grams > 0)) continue;
    raw += grams;
    for (const k of KEYS) {
      const v = food.per100[k];
      if (v == null) unknown.add(k);
      else sum[k] += (v * grams) / 100;
    }
  }
  return { raw, weight: recipe.final_g > 0 ? recipe.final_g : raw - (recipe.loss || 0), sum, unknown };
}

/** Valori di una porzione di `grams` grammi. */
export function portion(totals, grams) {
  const f = totals.weight > 0 ? grams / totals.weight : 0;
  return Object.fromEntries(KEYS.map((k) => [k, totals.sum[k] * f]));
}

/** Quanti grammi servono per arrivare a `kcal`. */
export function gramsForKcal(totals, kcal) {
  return totals.sum.kcal > 0 ? (kcal / totals.sum.kcal) * totals.weight : 0;
}

/** kcal attese dai macro (4/4/9, fibre 2): serve a scovare errori di battitura. */
export function kcalFromMacros(p) {
  return 4 * (p.protein || 0) + 4 * (p.carbs || 0) + 9 * (p.fat || 0) + 2 * (p.fiber || 0);
}

/** kcal attese se sono lontane da quelle scritte, altrimenti null. */
export function kcalMismatch(p) {
  if (![p.kcal, p.protein, p.carbs, p.fat].every((x) => x != null && x >= 0)) return null;
  const k = Math.round(kcalFromMacros(p));
  return Math.abs(k - p.kcal) > Math.max(25, p.kcal * 0.2) ? k : null;
}

/** Quota di kcal data da ciascun macro, in percentuale. */
export function macroShare(v) {
  const e = { protein: 4 * v.protein, carbs: 4 * v.carbs, fat: 9 * v.fat };
  const t = e.protein + e.carbs + e.fat;
  return t > 0 ? { protein: (100 * e.protein) / t, carbs: (100 * e.carbs) / t, fat: (100 * e.fat) / t } : { protein: 0, carbs: 0, fat: 0 };
}
