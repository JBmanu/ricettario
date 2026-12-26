/** Voto a stelle: lo usano la pagina della ricetta, "L'ho fatta", il modulo e l'elenco. */
import { RATINGS } from './config.js';
import { html, icon } from './ui.js';

/** "★ 4" per elenchi e schede; vuoto se la ricetta non ha voto. */
export const ratingText = (r) => (r.rating ? `★ ${r.rating}` : '');

/** Stelle da toccare dentro `box`. Restituisce { value() }: da 1 a 5, oppure null. */
export function ratingPicker(box, initial, onChange = () => {}) {
  let value = initial ?? null;
  const paint = () => {
    box.innerHTML = html`<fieldset class="rating"><legend class="sr">Voto</legend>
      <div class="stars">${RATINGS.map((label, i) => html`<label><input type="radio" name="rating" value="${i + 1}" ${value === i + 1 ? 'checked' : ''}>${icon('star')}<span class="sr">${i + 1}, ${label}</span></label>`)}</div>
      <span class="verdict">${value ? RATINGS[value - 1] : 'Tocca una stella'}</span>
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
export const ratingStars = (n) => html`<span class="stars-ro" role="img" aria-label="${n} su ${RATINGS.length}, ${RATINGS[n - 1]}">${RATINGS.map((_, i) => icon('star', i < n ? 'on' : ''))}</span>`;
