import { count } from '../domain.js';
import { store } from '../store.js';
import { html, icon, num, byName, toast, searchBar, onSearch, matcher } from '../ui.js';
import { foodSheet } from '../food-sheet.js';
import { finderButtons, onFinder } from '../finder.js';

export default function foods(el) {
  el.innerHTML = html`
    <header class="paper"><h1>Ingredienti</h1>
      ${searchBar({ id: 'fq', label: 'Cerca un ingrediente', placeholder: 'Cerca un ingrediente', button: html`<button type="button" class="filter-btn" data-new>${icon('plus')}<span class="sr">Nuovo ingrediente</span></button>` })}</header>
    <div class="wrap">${finderButtons()}<p class="count" role="status"></p><ul class="foods"></ul></div>`;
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
  onFinder(el, () => q.value.trim(), (id) => { q.value = store.foodById.get(id).name; draw(); });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-food]'), n = e.target.closest('[data-new]');
    if (!b && !n) return;
    const done = await foodSheet(b ? store.foodById.get(b.dataset.food) : { name: q.value.trim() });
    if (done) draw();
    if (done && done !== 'deleted') toast('Ingrediente salvato');
  });
  draw();
}
