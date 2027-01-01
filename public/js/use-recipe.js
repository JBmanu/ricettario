/** Scegliere una ricetta da usare dentro un'altra: collegata o copiata, e quanta. */
import { DEFAULT_VARIANT } from './config.js';
import { category, readNum, sameName } from './domain.js';
import { store } from './store.js';
import { contains } from './compose.js';
import { html, icon, num, decimal, byName, sheet, searchBar, onSearch, matcher, chip } from './ui.js';

export const recipeName = (r) => (sameName(r.variant, DEFAULT_VARIANT) ? r.dish.name : `${r.dish.name}, ${r.variant}`);

const amountField = (r, grams) => (r.totals.weight > 0 ? html`<label class="field"><span>Quanta ne usi?</span><span class="unit"><input id="u-g" inputmode="decimal" value="${decimal(grams)}" placeholder="${num(r.totals.weight)} (tutta)" autocomplete="off" aria-describedby="u-err"><em>g</em></span></label>
  <div class="chips">${[['Metà', 0.5], ['Tutta', 1], ['Doppia', 2]].map(([label, k]) => chip({ label, attrs: html`data-k="${k}"` }))}</div><p class="error" id="u-err" role="alert"></p>` : html`<p class="muted">Questa ricetta non ha ancora ingredienti: quando li aggiungi compaiono anche qui.</p>`);

/** Fa funzionare il campo quantità; restituisce una funzione che dà i grammi, null per tutta, undefined se c'è un errore. */
function amountLogic(d, r) {
  d.addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k) { d.querySelector('#u-g').value = k === '1' ? '' : decimal(Math.round(r.totals.weight * k)); d.querySelector('#u-err').textContent = ''; }
  });
  return () => {
    const input = d.querySelector('#u-g'), g = input ? readNum(input.value) : null;
    if (g === null || g > 0) return g;
    d.querySelector('#u-err').textContent = 'Scrivi i grammi con un numero maggiore di 0, o lascia vuoto per usarla tutta.';
    input.focus();
    return undefined;
  };
}

/** Cambia la quantità di una ricetta già collegata. Restituisce { grams } oppure null. */
export function amountSheet(source, grams) {
  return new Promise((resolve) => {
    let out = null;
    const d = sheet(recipeName(source), html`<form novalidate>${amountField(source, grams)}<div class="actions"><button type="button" class="btn" data-close>Annulla</button><button class="btn primary">Aggiorna</button></div></form>`, { onClose: () => resolve(out) });
    const read = amountLogic(d, source);
    d.querySelector('form').onsubmit = (e) => { e.preventDefault(); const g = read(); if (g !== undefined) { out = { grams: g }; d.close(); } };
  });
}

/** Restituisce { source, grams, linked } oppure null. `id` è la ricetta che stai scrivendo. */
export function useRecipe(id) {
  return new Promise((resolve) => {
    let out = null;
    const all = store.recipes.filter((r) => r.id !== id && !contains(r, id, store.recipeById)).sort((a, b) => byName(a.dish, b.dish));
    const d = sheet('Usa una ricetta', html`<div id="u"></div>`, { onClose: () => resolve(out) });
    const box = d.querySelector('#u');

    function choose() {
      box.innerHTML = html`${searchBar({ id: 'u-q', label: 'Cerca una ricetta', placeholder: 'es. crema pasticcera' })}<ul class="foods" id="u-list"></ul>`;
      const draw = (q = '') => {
        const hit = matcher(q), rows = all.filter((r) => hit(`${r.dish.name} ${r.variant}`));
        box.querySelector('#u-list').innerHTML = rows.length ? html`${rows.map((r) => html`<li><button type="button" data-u="${r.id}"><span class="what"><strong>${recipeName(r)}</strong><span class="vars">${category(r.dish.category)?.label}${r.totals.weight > 0 ? `, ${num(r.totals.weight)} g` : ', senza ingredienti'}</span></span>${icon('chevron-right')}</button></li>`)}`
          : html`<li class="empty"><p>${all.length ? 'Nessuna ricetta con questo nome.' : 'Non ci sono altre ricette da usare. Scrivi prima quella di base, es. la crema.'}</p></li>`;
      };
      onSearch(box.querySelector('#u-q'), draw);
      draw();
    }
    function setup(r) {
      box.innerHTML = html`<form novalidate><h3>${recipeName(r)}</h3><fieldset class="options"><legend class="sr">Come usarla</legend>
        <label><input type="radio" name="u-mode" value="link" checked><span><strong>${icon('link')} Collegata</strong>Se cambi quella ricetta, cambia anche qui. La scrivi una volta sola.</span></label>
        <label><input type="radio" name="u-mode" value="copy"><span><strong>${icon('copy')} Copia</strong>Parti dai suoi dati e li modifichi solo qui. L’originale non cambia.</span></label></fieldset>
        ${amountField(r, null)}<div class="actions"><button type="button" class="btn" data-again>Indietro</button><button class="btn primary">Aggiungi</button></div></form>`;
      const form = box.querySelector('form'), read = amountLogic(form, r);
      form.querySelector('[data-again]').onclick = choose;
      form.onsubmit = (e) => { e.preventDefault(); const grams = read(); if (grams !== undefined) { out = { source: r, grams, linked: form.elements['u-mode'].value === 'link' }; d.close(); } };
      form.querySelector(':checked').focus();
      d.scrollTop = 0;
    }
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-u]'); if (b) setup(store.recipeById.get(b.dataset.u)); });
    choose();
  });
}
