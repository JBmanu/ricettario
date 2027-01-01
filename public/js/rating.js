/** Voto a stelle, anche mezze: lo usano la pagina della ricetta, "L'ho fatta", il modulo e l'elenco. */
import { RATINGS, RATING_STEP } from './config.js';
import { ratingLabel } from './domain.js';
import { html, icon, num } from './ui.js';

const show = (n) => num(n, 1);
const HALVES = RATING_STEP < 1;

/** "★ 3,5" per elenchi e schede; vuoto se la ricetta non ha voto. */
export const ratingText = (r) => (r.rating ? `★ ${show(r.rating)}` : '');

/** La stella in posizione i (da 0) per il voto n: piena, mezza o vuota. */
const star = (n, i) => html`<span class="star ${n >= i + 1 ? 'full' : n > i ? 'half' : ''}">${icon('star')}${icon('star', 'ink')}</span>`;

/** Stelle da toccare dentro `box`: metà sinistra = mezzo voto. Restituisce { value() }: il voto, oppure null. */
export function ratingPicker(box, initial, onChange = () => {}) {
  let value = initial ?? null;
  const choice = (n) => html`<label><input type="radio" name="rating" value="${n}" ${value === n ? 'checked' : ''}><span class="sr">${show(n)}, ${ratingLabel(n)}</span></label>`;
  const paint = () => {
    box.innerHTML = html`<fieldset class="rating"><legend class="sr">Voto</legend>
      <div class="stars">${RATINGS.map((_, i) => html`<div class="pick">${star(value, i)}${HALVES && i > 0 && choice(i + 0.5)}${choice(i + 1)}</div>`)}</div>
      <span class="verdict">${value ? `${show(value)} su ${RATINGS.length}: ${ratingLabel(value).toLowerCase()}` : HALVES ? 'Tocca una stella, o solo metà' : 'Tocca una stella'}</span>
      ${value && html`<button type="button" class="link" data-unrate>Togli voto</button>`}</fieldset>`;
  };
  const set = (v) => {
    value = v;
    paint();
    box.querySelector(v ? ':checked' : 'input').focus();
    onChange(v);
  };
  box.addEventListener('change', (e) => { e.stopPropagation(); set(Number(e.target.value)); });
  box.addEventListener('input', (e) => e.stopPropagation());
  box.addEventListener('click', (e) => { if (e.target.closest('[data-unrate]')) set(null); });
  paint();
  return { value: () => value };
}

/** Stelle da leggere, non da toccare. */
export const ratingStars = (n) => html`<span class="stars-ro" role="img" aria-label="${show(n)} su ${RATINGS.length}, ${ratingLabel(n)}">${RATINGS.map((_, i) => star(n, i))}</span>`;
