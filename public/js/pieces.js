/**
 * Pezzi ↔ grammi (test in /test). Si salvano solo i grammi: i pezzi si ricavano dal peso di un pezzo
 * dell'ingrediente, così i due numeri non possono contraddirsi.
 */
import { num } from './ui.js';

/** 110 g di uova da 55 g → 2. null se l'ingrediente non si conta a pezzi. */
export const piecesOf = (food, grams) => (food.piece_g > 0 ? grams / food.piece_g : null);
export const gramsOf = (food, pieces) => Math.round(pieces * food.piece_g * 10) / 10;

/** Un pezzo in più o in meno, passando per i numeri interi: 1,8 → 2 → 3. Mai sotto 1. */
export const stepPieces = (n, dir) => Math.max(1, dir > 0 ? Math.floor(n + 0.01) + 1 : Math.ceil(n - 0.01) - 1);

/** "2 pz", "circa 1,5 pz" o "" se non ha senso contarli. `buy`: pezzi interi da comprare, per eccesso. */
export function piecesLabel(food, grams, { buy } = {}) {
  const n = piecesOf(food, grams);
  if (!n) return '';
  if (buy) return `${num(Math.max(1, Math.ceil(n - 0.05)))} pz`;
  const whole = Math.round(n), half = Math.round(n * 2) / 2;
  if (whole && Math.abs(n - whole) < 0.03) return `${num(whole)} pz`;
  return half ? `${Math.abs(n - half) < 0.03 ? '' : 'circa '}${num(half, 1)} pz` : '';
}
