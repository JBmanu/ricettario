import { LIMITS, STATUS } from '../config.js';
import { sameName, norm } from '../domain.js';
import { store, actions, inShopping, hasWaiting } from '../store.js';
import { html, icon, weight, newId, toast, confirmSheet, combobox, matcher, checkRow } from '../ui.js';
import { servingsStepper, stepFactor } from '../servings.js';
import { paths } from '../paths.js';
import { piecesLabel } from '../pieces.js';

const fullName = (r) => (r.dish.recipes.length > 1 ? `${r.dish.name}, ${r.variant}` : r.dish.name);
const amount = (i) => [piecesLabel(i.food, i.grams, { buy: true }), weight(i.grams)].filter(Boolean).join(', ');

export default function shopping(el) {
  el.innerHTML = html`<header class="paper"><h1>Spesa</h1>
      <div class="searchbar"><div class="search">${icon('plus')}<label class="sr" for="add">Aggiungi una ricetta o un prodotto</label><input id="add" placeholder="Aggiungi ricetta o prodotto" maxlength="${LIMITS.name}" enterkeyhint="done" autocomplete="off"></div></div></header>
    <div class="wrap"><p class="muted small" id="offline" role="status"></p><div id="shop"></div></div>`;
  const box = el.querySelector('#shop'), input = el.querySelector('#add');

  function draw() {
    const { recipes, items, extras, left } = store.list;
    const rows = [...items.map((i) => ({ checked: i.checked, row: checkRow({ attrs: html`data-food="${i.food.id}" data-grams="${i.grams}"`, checked: i.checked, label: i.food.name, small: recipes.length > 1 ? `per ${i.from.map(fullName).join('; ')}` : '', value: amount(i) }) })),
      ...extras.map((x) => ({ checked: x.checked, row: checkRow({ attrs: html`data-extra="${x.id}"`, checked: x.checked, label: x.name }) }))];
    const todo = rows.filter((r) => !r.checked), done = rows.filter((r) => r.checked);
    const bare = recipes.filter((r) => !r.recipe.ingredients.length);
    box.innerHTML = !recipes.length && !rows.length
      ? html`<div class="empty"><p>La lista è vuota. Scrivi qui sopra il nome di una ricetta: gli ingredienti si aggiungono da soli, già calcolati per le persone che vuoi.</p><a class="btn" href="${paths.list('done')}">${icon(STATUS.done.icon)} Scegli dalle ricette</a></div>`
      : html`${recipes.length ? html`<section><h2>Per cucinare</h2><ul class="shop-recipes">${recipes.map(({ recipe: r, factor }) => html`<li data-r="${r.id}"><a href="${paths.dish(r.dish_id, r.id)}">${fullName(r)}</a>${servingsStepper(r, factor)}<button type="button" class="icon-btn" data-rm aria-label="Togli ${fullName(r)} dalla spesa">${icon('x')}</button></li>`)}</ul>
          ${bare.length ? html`<p class="help">${bare.map((x) => x.recipe.dish.name).join(', ')}: non ha ancora ingredienti, quindi non aggiunge niente.</p>` : ''}</section>` : ''}
        <section><h2>Da comprare${left ? ` (${left})` : ''}</h2>${todo.length ? html`<ul class="checks">${todo.map((r) => r.row)}</ul>` : html`<p>Hai preso tutto.</p>`}</section>
        ${done.length ? html`<section><h2>Nel carrello (${done.length})</h2><ul class="checks done">${done.map((r) => r.row)}</ul></section>` : ''}
        <div class="actions"><button type="button" class="btn" data-clear>${icon('trash-2')} Svuota</button><button type="button" class="btn" data-share ${left ? '' : 'disabled'}>${icon('share-2')} Condividi</button></div>`;
    offline();
  }
  const offline = () => { el.querySelector('#offline').textContent = hasWaiting() && !navigator.onLine ? 'Senza rete: puoi spuntare lo stesso, si salva tutto appena torna.' : ''; };

  /** Ridisegna tenendo il cursore dov'era: chi usa la tastiera non perde il posto. */
  const keepFocus = (sel, fn) => { fn(); (sel && el.querySelector(sel))?.focus({ preventScroll: true }); };

  combobox(input, {
    options: (q) => {
      if (!q) return [];
      const hit = matcher(q);
      const found = store.recipes.filter((r) => hit(`${r.dish.name} ${r.variant}`)).slice(0, 5).map((r) => ({ label: fullName(r), hint: inShopping(r.id) ? 'già nella lista' : 'ricetta', value: r }));
      const first = found.some((o) => norm(o.label).startsWith(norm(q))); // Invio sceglie la prima voce
      const extra = { label: `Aggiungi “${q}”`, create: true, value: q };
      return first ? [...found, extra] : [extra, ...found];
    },
    pick: (o) => {
      input.value = '';
      if (!o.create) { if (inShopping(o.value.id)) toast('È già nella lista'); else { actions.shopRecipe(o.value.id, 1); toast(`${fullName(o.value)}: aggiunta`); } return; }
      const same = store.shopping.extras.find((x) => sameName(x.name, o.value));
      actions.shopExtra(same?.id || newId(), { name: same?.name || o.value, checked: 0 });
      input.focus();
    },
  });

  el.addEventListener('change', (e) => {
    const { food, grams, extra } = e.target.dataset, on = e.target.checked;
    if (food) actions.shopCheck(food, on && Number(grams));
    else if (extra) actions.shopExtra(extra, { name: store.shopping.extras.find((x) => x.id === extra).name, checked: on ? 1 : 0 });
  });
  el.addEventListener('click', async (e) => {
    const li = e.target.closest('[data-r]'), serve = e.target.closest('[data-serve]');
    if (li && serve) {
      const r = store.recipeById.get(li.dataset.r);
      keepFocus(`[data-r="${r.id}"] [data-serve="${serve.dataset.serve}"]`, () => actions.shopRecipe(r.id, stepFactor(r, inShopping(r.id), +serve.dataset.serve)));
    } else if (li && e.target.closest('[data-rm]')) {
      const r = store.recipeById.get(li.dataset.r), was = inShopping(r.id);
      actions.shopRecipe(r.id, null);
      toast(`${fullName(r)}: tolta`, { action: 'Annulla', onAction: () => actions.shopRecipe(r.id, was) });
    } else if (e.target.closest('[data-clear]')) {
      if (await confirmSheet('Svuotare la lista?', 'Tolgo ricette, prodotti e spunte. Le ricette restano nel ricettario.', 'Svuota')) { actions.shopClear(); toast('Lista svuotata'); }
    } else if (e.target.closest('[data-share]')) share();
  });

  async function share() {
    const { items, extras } = store.list;
    const text = [...items.filter((i) => !i.checked).map((i) => `- ${i.food.name}: ${amount(i)}`), ...extras.filter((x) => !x.checked).map((x) => `- ${x.name}`)].join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'Spesa', text });
      else { await navigator.clipboard.writeText(text); toast('Lista copiata'); }
    } catch (err) { if (err.name !== 'AbortError') toast('Non riesco a condividere la lista da questo browser.', { error: true }); }
  }

  const events = ['shopping-changed', 'data-loaded'], synced = () => offline();
  events.forEach((n) => document.addEventListener(n, draw));
  document.addEventListener('shopping-synced', synced);
  document.addEventListener('leave-page', () => { events.forEach((n) => document.removeEventListener(n, draw)); document.removeEventListener('shopping-synced', synced); }, { once: true });
  draw();
}
