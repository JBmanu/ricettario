import { NUTRIENTS, LIMITS } from '../config.js';
import { validateFood, sameName, readNum, count } from '../domain.js';
import { store, actions } from '../store.js';
import { kcalFromMacros } from '../nutrition.js';
import { html, icon, num, decimal, byName, newId, sheet, confirmDelete, toast, busy, searchBar, onSearch, matcher } from '../ui.js';

export default function foods(el) {
  el.innerHTML = html`
    <header class="paper"><h1>Ingredienti</h1>
      ${searchBar({ id: 'fq', label: 'Cerca un ingrediente', placeholder: 'Cerca un ingrediente', button: html`<button type="button" class="filter-btn" data-new>${icon('plus')}<span class="sr">Nuovo ingrediente</span></button>` })}</header>
    <div class="wrap"><p class="count" role="status"></p><ul class="foods"></ul></div>`;
  const q = el.querySelector('#fq');
  const draw = () => {
    const hit = matcher(q.value);
    const rows = store.foods.filter((f) => hit(f.name)).sort(byName);
    el.querySelector('.count').textContent = `${count(rows.length, 'ingrediente', 'ingredienti')}, valori per 100 g`;
    el.querySelector('.foods').innerHTML = rows.length ? html`${rows.map((f) => {
      const p = f.per100, use = store.foodUse.get(f.id);
      return html`<li><button type="button" data-food="${f.id}"><span class="what"><strong>${f.name}</strong><span class="vars">Prot ${num(p.protein, 1)}, carb ${num(p.carbs, 1)}, grassi ${num(p.fat, 1)}${use ? `. In ${count(use, 'ricetta', 'ricette')}` : ''}</span></span><span class="kcal"><b>${num(p.kcal)}</b><small>kcal</small></span></button></li>`;
    })}` : html`<li class="empty"><p>Nessun ingrediente con questo nome.</p><button type="button" class="btn primary" data-new>${icon('plus')} Crea “${q.value.trim()}”</button></li>`;
  };
  onSearch(q, draw);
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-food]'), n = e.target.closest('[data-new]');
    if (!b && !n) return;
    const done = await foodSheet(b ? store.foodById.get(b.dataset.food) : { name: q.value.trim() });
    if (done) draw();
    if (done && done !== 'deleted') toast('Ingrediente salvato');
  });
  draw();
}

/** Finestra per creare o correggere un ingrediente. Restituisce l'id salvato, 'deleted' oppure null. */
export function foodSheet(food = {}) {
  return new Promise((resolve) => {
    let result = null;
    const p = food.per100 || {};
    const use = store.foodUse.get(food.id) || 0;
    const d = sheet(food.id ? 'Modifica ingrediente' : 'Nuovo ingrediente', html`<form novalidate>
      <label class="field"><span>Nome</span><input id="f-name" value="${food.name || ''}" maxlength="${LIMITS.name}" autocomplete="off"></label>
      <fieldset class="group"><legend>Valori per 100 g</legend><p class="muted small">Li trovi nella tabella sull’etichetta. Quelli facoltativi puoi lasciarli vuoti.</p>
        <div class="nutgrid">${NUTRIENTS.map((n) => html`<label class="field ${n.parent ? 'sub' : ''}"><span>${n.label}${!n.required && html` <small>facoltativo</small>`}</span><span class="unit"><input id="f-${n.key}" inputmode="decimal" value="${decimal(p[n.key])}" autocomplete="off"><em>${n.unit}</em></span></label>`)}</div>
        <p class="hint" id="f-hint" role="status"></p></fieldset>
      <label class="field"><span>Peso di un pezzo <small>facoltativo, es. un uovo 55 g</small></span><span class="unit"><input id="f-piece_g" inputmode="decimal" value="${decimal(food.piece_g)}" autocomplete="off"><em>g</em></span></label>
      <p class="error" id="f-err" role="alert"></p>
      ${use ? html`<p class="muted small">È in ${count(use, 'ricetta', 'ricette')}: con i nuovi valori si ricalcola tutto da solo.</p>` : ''}
      <div class="actions sticky">${food.id && html`<button type="button" class="btn is-danger" data-del>${icon('trash-2')} Elimina</button>`}<button class="btn primary" data-busy="Salvo…">Salva ingrediente</button></div></form>`, { onClose: () => resolve(result) });
    const $ = (s) => d.querySelector(s);
    if (!food.name) $('#f-name').focus(); else if (!food.id) $('#f-kcal').focus();

    const read = () => Object.fromEntries(NUTRIENTS.map((n) => [n.key, readNum($(`#f-${n.key}`).value)]));
    const check = () => {
      const v = read(), hint = $('#f-hint');
      hint.innerHTML = '';
      if (![v.protein, v.carbs, v.fat].every((x) => x >= 0 && x != null)) return;
      const k = Math.round(kcalFromMacros(v));
      if (v.kcal == null) hint.innerHTML = html`<button type="button" class="chip" id="usek">Usa ${num(k)} kcal, calcolate dai macro</button>`;
      else if (Math.abs(k - v.kcal) > Math.max(25, v.kcal * 0.2)) hint.textContent = `Con questi macro verrebbero circa ${num(k)} kcal: ricontrolla i numeri. Se c’è alcol o un dolcificante può essere giusto così.`;
      if ($('#usek')) $('#usek').onclick = () => { $('#f-kcal').value = k; check(); };
    };
    d.addEventListener('input', check);

    $('form').onsubmit = (e) => {
      e.preventDefault();
      d.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
      const { value, errors } = validateFood({ name: $('#f-name').value, piece_g: readNum($('#f-piece_g').value), per100: read() });
      const same = store.foods.find((f) => f.id !== food.id && sameName(f.name, value.name));
      if (same) errors.unshift({ field: 'name', message: `“${same.name}” c’è già: puoi usare quello.` });
      $('#f-err').textContent = errors[0]?.message || '';
      if (errors.length) { const x = $(`#f-${errors[0].field}`); x.setAttribute('aria-invalid', 'true'); x.focus(); return; }
      const id = food.id || (food.newId ??= newId());
      busy($('.primary'), async () => {
        await actions.saveFood(id, value);
        result = id;
        d.close();
      });
    };
    if (food.id) $('[data-del]').onclick = async () => {
      if (use) return void ($('#f-err').textContent = `Non si può eliminare: è in ${count(use, 'ricetta', 'ricette')}.`);
      if (await confirmDelete({ title: 'Eliminare l’ingrediente?', message: `“${food.name}” verrà eliminato per sempre.`, run: () => actions.deleteFood(food.id), done: 'Ingrediente eliminato' })) { result = 'deleted'; d.close(); }
    };
  });
}
