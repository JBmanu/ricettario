/** Diario: ogni volta che cucini una ricetta, con data, voto e nota. */
import { LIMITS } from './config.js';
import { validateCook, count } from './domain.js';
import { actions } from './store.js';
import { html, icon, longDate, newId, today, sheet, confirmDelete, busy } from './ui.js';
import { ratingPicker, ratingStars } from './rating.js';

/** Aggiunge una volta o modifica `cook`. Restituisce { id, first }, 'deleted' oppure null. */
export function cookSheet(recipe, cook) {
  return new Promise((resolve) => {
    let result = null;
    const first = !recipe.cooks.length;
    const d = sheet(cook ? 'Modifica dal diario' : first ? 'L’hai fatta!' : 'L’hai rifatta!', html`<form novalidate>
      <label class="field"><span>Quando?</span><input type="date" id="c-cooked_on" value="${cook ? cook.cooked_on || '' : today()}" max="${today()}"></label>
      <div class="field"><span>Com’è venuta? <small>facoltativo</small></span><div id="c-rating"></div></div>
      <label class="field"><span>Nota <small>facoltativo</small></span><textarea id="c-note" rows="2" maxlength="${LIMITS.diary}" placeholder="es. meno zucchero, 5 minuti in più">${cook?.note}</textarea></label>
      <p class="error" id="c-err" role="alert"></p>
      <div class="actions">${cook ? html`<button type="button" class="btn is-danger" data-del>${icon('trash-2')} Elimina</button>` : html`<button type="button" class="btn" data-close>Annulla</button>`}<button class="btn primary" data-busy="Salvo…">${cook ? 'Salva' : first ? 'Sposta nelle ricette' : 'Aggiungi al diario'}</button></div></form>`,
    { guard: true, onClose: () => resolve(result) });
    const $ = (s) => d.querySelector(s);
    const picker = ratingPicker($('#c-rating'), cook?.rating);
    const id = cook?.id || newId();
    $('form').onsubmit = (e) => {
      e.preventDefault();
      const { value, errors } = validateCook({ cooked_on: $('#c-cooked_on').value, rating: picker.value(), note: $('#c-note').value });
      $('#c-err').textContent = errors[0]?.message || '';
      if (errors.length) return;
      busy($('.primary'), async () => { await actions.saveCook(id, { recipe_id: recipe.id, ...value }); result = { id, first }; d.close(); });
    };
    if (cook) $('[data-del]').onclick = async () => {
      const last = recipe.cooks.length === 1;
      if (await confirmDelete({ title: 'Eliminare dal diario?', message: last ? 'È l’unica volta che l’hai fatta: la ricetta torna tra quelle da provare.' : 'Data, voto e nota di questa volta verranno eliminati.', run: () => actions.deleteCook(cook.id), done: 'Eliminata dal diario' })) { result = 'deleted'; d.close(); }
    };
  });
}

const SHOWN = 3;
export const diaryRows = (recipe, all) => html`<ul class="diary">${recipe.cooks.slice(0, all ? undefined : SHOWN).map((c) => html`<li><button type="button" data-cook="${c.id}"><span class="what"><strong>${c.cooked_on ? longDate(c.cooked_on) : 'Senza data'}</strong>${c.note && html`<span class="vars">${c.note}</span>`}</span>${c.rating ? ratingStars(c.rating) : html`<span class="vars">Senza voto</span>`}${icon('pencil')}</button></li>`)}</ul>
  ${!all && recipe.cooks.length > SHOWN ? html`<button type="button" class="btn" data-alldiary>Mostra tutte (${recipe.cooks.length})</button>` : ''}`;
export const timesText = (recipe) => `Fatta ${count(recipe.cooks.length, 'volta', 'volte')}`;
