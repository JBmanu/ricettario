import { NUTRIENTS, MACROS, DEFAULT_PARTS, LIMITS } from '../config.js';
import { category, parseNum } from '../domain.js';
import { store, actions, inShopping, ownTagList, kcal100, photoUrl } from '../store.js';
import { portion, gramsForKcal, macroShare, recipeTotals } from '../nutrition.js';
import { html, icon, num, longDate, sheet, confirmDelete, toast, busy, message, macroDot } from '../ui.js';
import { go, silent, back } from '../router.js';
import { paths } from '../paths.js';
import { piecesLabel } from '../pieces.js';
import { tagPicker } from '../tags.js';
import { ratingPicker, ratingText } from '../rating.js';
import { cookSheet, diaryRows, timesText } from '../diary.js';
import { servingsStepper, servingsLabel, stepFactor } from '../servings.js';
import { stepInfo } from '../cooking.js';
import { partsOf } from '../parts.js';
import { usedIn } from '../compose.js';
import { recipeName } from '../use-recipe.js';

export default function dish(el, { id, query }) {
  const d = store.dishById.get(id);
  if (!d) {
    el.innerHTML = message('Questo piatto non c’è più.', html`<a class="btn primary" href="${paths.list('done')}">Vai alle ricette</a>`);
    return;
  }
  const r = store.recipeById.get(query.get('v'))?.dish_id === id ? store.recipeById.get(query.get('v')) : d.recipes[0];
  const cat = category(d.category);
  const home = paths.list(r.status);
  const T = r.totals;
  const { steps } = r, hosts = usedIn(r.id, store.recipes);
  const cooked = steps.filter((x) => store.tagById.has(x.method_id));
  const single = d.recipes.length === 1;
  const s = { parts: r.people || DEFAULT_PARTS, grams: 0, factor: inShopping(r.id) ?? 1 };
  s.grams = T.weight / s.parts;

  el.innerHTML = html`
    <header class="paper dish-head">
      <div class="bar"><button type="button" class="icon-btn" data-back aria-label="Indietro">${icon('chevron-left')}</button>
        <button type="button" class="icon-btn" data-menu aria-label="Altre azioni" aria-haspopup="dialog">${icon('ellipsis-vertical')}</button></div>
      ${r.photo && html`<img class="window" src="${photoUrl(r)}" alt="${d.name}, ${r.variant}">`}
      <h1>${d.name}</h1>
      <div class="variants" role="group" aria-label="Varianti">
        ${d.recipes.map((x) => html`<button type="button" data-variant="${x.id}" aria-pressed="${String(x === r)}"><strong>${x.variant} ${ratingText(x)}</strong><small>${kcal100(x) != null ? `${num(kcal100(x))} kcal/100 g` : 'senza ingredienti'}${x.status === 'todo' ? ', da provare' : ''}</small></button>`)}
        <a href="${paths.create({ from: r.id })}" class="addv">${icon('plus')}<span>${single ? 'Crea una variante' : 'Variante'}</span></a>
      </div>
    </header>
    <div class="wrap">
      ${r.status === 'todo' && html`<div class="todo"><p>È tra le ricette da provare.</p><button type="button" class="btn primary" data-done>${icon('check')} L’ho fatta</button></div>`}
      ${r.status === 'done' && html`<div id="rating"></div>${r.cooks.length > 1 && r.rating && r.rated.cooked_on && html`<p class="muted small">Voto del ${longDate(r.rated.cooked_on)}. Gli altri sono nel diario.</p>`}`}
      ${T.raw > 0 || steps.length ? html`<div class="actions quick"><a class="btn ${r.status === 'done' ? 'primary' : ''}" id="cook" href="${paths.cook(r.id, s.factor)}">${icon('cooking-pot')} Cucina</a>${T.raw > 0 && html`<button type="button" class="btn" data-shop>${icon('shopping-cart')} <span id="shop-l"></span></button>`}</div>` : ''}
      ${cooked.length ? html`<div class="chips cooked" role="group" aria-label="Cotture">${cooked.map((x) => html`<a class="chip" href="${paths.list(r.status, { tag: x.method_id })}">${icon('timer')}${stepInfo(x, store.tagById)}</a>`)}</div>` : ''}
      <div class="chips facts">
        <a class="chip" href="${paths.list(r.status, { cat: d.category })}">${icon(cat?.icon || 'utensils')}${cat?.label}</a>
        ${ownTagList(r).map((t) => html`<a class="chip" href="${paths.list(r.status, { tag: t.id })}">${t.kind === 'chef' && icon('chef-hat')}${t.name}</a>`)}
        <button type="button" class="chip" data-tags aria-haspopup="dialog">${icon('plus')}Tag</button>
      </div>
      ${T.weight > 0 ? html`<section class="scale" aria-labelledby="h-scale"><h2 id="h-scale">Quanto ne mangi?</h2><div id="scale"></div></section>` : ''}
      <section aria-labelledby="h-ing"><div class="h-row"><h2 id="h-ing">Ingredienti</h2>${T.raw > 0 && html`<div id="serve">${servingsStepper(r, s.factor)}</div>`}</div>
        ${T.raw > 0 ? html`<div id="ings"></div>${!r.people && html`<p class="help"><a href="${paths.edit(r.id)}">Scrivi per quante persone è</a>, così le dosi si calcolano da sole.</p>`}` : html`<div class="empty"><p>Aggiungi gli ingredienti per vedere kcal e macro.</p><a class="btn" href="${paths.edit(r.id)}">Aggiungi gli ingredienti</a></div>`}
      </section>
      ${steps.length ? html`<section aria-labelledby="h-steps"><h2 id="h-steps">Procedimento</h2>${partsOf(r).filter((p) => p.steps.length).map((p) => html`${p.name && html`<h3>${p.name}</h3>`}<ol class="steps" style="counter-set: s ${p.steps[0].n}">${p.steps.map((x) => html`<li><div>${x.text}${stepInfo(x, store.tagById) && html`<p class="heat">${icon('timer')}${stepInfo(x, store.tagById)}</p>`}</div></li>`)}</ol>`)}</section>` : ''}
      ${r.notes && html`<section aria-labelledby="h-notes"><h2 id="h-notes">Note</h2><p class="pre">${r.notes}</p></section>`}
      ${r.url && html`<p><a class="btn" href="${r.url}" target="_blank" rel="noopener noreferrer">${icon('external-link')} Apri la ricetta originale</a></p>`}
      ${hosts.length ? html`<section aria-labelledby="h-used"><h2 id="h-used">Usata in</h2><div class="chips">${hosts.map((x) => html`<a class="chip" href="${paths.dish(x.dish_id, x.id)}">${icon('link')}${recipeName(x)}</a>`)}</div></section>` : ''}
      ${r.status === 'done' && html`<section aria-labelledby="h-diary"><div class="h-row"><h2 id="h-diary" tabindex="-1">Diario</h2><button type="button" class="btn" data-again>${icon('plus')} L’ho rifatta</button></div><p class="muted">${timesText(r)}. Tocca una riga per cambiare data, voto o nota.</p><div id="diary">${diaryRows(r)}</div></section>`}
    </div>`;
  const $ = (q) => el.querySelector(q);

  /* ---------- Dosatore: grammi, parti e kcal sono tre modi di dire la stessa porzione ---------- */
  if (T.weight > 0) {
    const W = T.weight;
    const step = niceStep(W);
    const ticks = [];
    for (let g = step; g < W * 0.97; g += step) ticks.push(g);
    $('#scale').innerHTML = html`
      <div class="trio">
        <label><input id="g" inputmode="decimal" autocomplete="off"><span>grammi</span></label>
        <label><input id="p" inputmode="decimal" autocomplete="off"><span id="p-l">parti</span></label>
        <label><input id="k" inputmode="decimal" autocomplete="off"><span>kcal</span></label>
      </div>
      <div class="jug"><div class="glass"><div class="fill"></div>
          ${ticks.map((g) => html`<i style="left:${(g / W) * 100}%"><em>${num(g)}</em></i>`)}<div class="cuts"></div></div>
        <input type="range" id="range" min="0" max="${W}" step="${W > 500 ? 5 : 1}" aria-label="Grammi della porzione"></div>
      <div class="cut-row"><span>Dividi in</span><div class="stepper" role="group" aria-label="Numero di parti"><button type="button" data-part="-1" aria-label="Una parte in meno">${icon('minus')}</button><input id="n" inputmode="numeric" aria-label="Numero di parti" autocomplete="off"><button type="button" data-part="1" aria-label="Una parte in più">${icon('plus')}</button></div>
        <button type="button" class="chip" data-g="100">100 g</button><button type="button" class="chip" data-g="${W}">Tutto</button></div>
      <div class="split" aria-hidden="true"></div>
      <table class="nut"><caption class="sr">Valori nutrizionali</caption><thead><tr><th scope="col"><span class="sr">Nutriente</span></th><th scope="col" id="th-p"></th><th scope="col">100 g</th></tr></thead><tbody></tbody></table>
      <p class="muted small">Peso totale ${num(W)} g${r.final_g ? ` dopo la cottura (${num(T.raw)} g gli ingredienti)` : ', somma degli ingredienti'}.${T.unknown.size ? ' Il segno ≥ indica che per qualche ingrediente manca il valore.' : ''}</p>`;

    const per100 = portion(T, 100);
    const show = (n, v) => `${T.unknown.has(n.key) ? '≥ ' : ''}${num(v, n.dec)}`;
    const paint = (from) => {
      const v = portion(T, s.grams), pct = Math.min(100, (s.grams / W) * 100);
      const set = (id, val, dec) => { if (from !== id) $(`#${id}`).value = num(val, dec).replace(/\./g, ''); };
      set('g', s.grams, s.grams < 10 ? 1 : 0); set('p', (s.grams / W) * s.parts, 2); set('k', v.kcal, 0); set('n', s.parts, 0);
      $('#p-l').textContent = $('#p').value === '1' ? 'parte' : 'parti';
      if (from !== 'range') $('#range').value = s.grams;
      $('#range').setAttribute('aria-valuetext', `${num(s.grams)} grammi, ${num(v.kcal)} kcal`);
      $('.fill').style.width = `${pct}%`;
      $('.cuts').innerHTML = s.parts <= 40 ? html`${Array.from({ length: s.parts - 1 }, (_, i) => html`<i style="left:${((i + 1) / s.parts) * 100}%"></i>`)}` : '';
      const m = macroShare(v);
      $('.split').innerHTML = html`${MACROS.map((n) => html`<i class="m-${n.key}" style="flex-grow:${m[n.key]}"></i>`)}`;
      $('#th-p').textContent = `${num(s.grams, s.grams < 10 ? 1 : 0)} g`;
      $('.nut tbody').innerHTML = html`${NUTRIENTS.map((n) => html`<tr class="${n.parent ? 'sub' : ''}"><th scope="row">${n.macro && macroDot(n)}${n.label}</th><td>${show(n, v[n.key])} ${n.unit}</td><td>${show(n, per100[n.key])} ${n.unit}</td></tr>`)}`;
    };
    const setParts = (n) => { s.parts = Math.max(1, Math.min(LIMITS.parts, Math.round(n))); s.grams = W / s.parts; };
    $('#scale').addEventListener('input', (e) => {
      const i = e.target.id, v = i === 'range' ? Number(e.target.value) : parseNum(e.target.value);
      if (v == null) return;
      if (i === 'g' || i === 'range') s.grams = v;
      if (i === 'p') s.grams = (v * W) / s.parts;
      if (i === 'k') { if (!(T.sum.kcal > 0)) return; s.grams = gramsForKcal(T, v); }
      if (i === 'n') { if (v < 1) return; setParts(v); }
      s.grams = Math.min(s.grams, LIMITS.grams);
      paint(i);
    });
    $('#scale').addEventListener('focusin', (e) => { if (e.target.matches('input:not([type=range])')) e.target.select(); });
    $('#scale').addEventListener('focusout', () => paint());
    $('#scale').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur?.(); });
    $('#scale').addEventListener('click', (e) => {
      const p = e.target.closest('[data-part]'), g = e.target.closest('[data-g]');
      if (p) setParts(s.parts + +p.dataset.part); else if (g) s.grams = +g.dataset.g; else return;
      paint();
    });
    paint();
  }

  /* ---------- Ingredienti e dosi ---------- */
  const paintIngs = () => {
    if ($('#cook')) $('#cook').href = paths.cook(r.id, s.factor);
    if ($('#shop-l')) $('#shop-l').textContent = inShopping(r.id) ? 'Nella spesa' : 'Alla spesa';
    if (!$('#ings')) return;
    $('#serve output').textContent = servingsLabel(r, s.factor);
    $('#ings').innerHTML = html`${partsOf(r).filter((p) => p.ingredients.length).map((p) => {
      const t = recipeTotals(p, store.foodById);
      return html`${p.name && html`<h3>${p.name}<small>${num(t.weight * s.factor)} g, ${num(t.sum.kcal * s.factor)} kcal</small></h3>`}${p.source && html`<p class="from"><a href="${paths.dish(p.source.dish_id, p.source.id)}">${icon('link')}Ricetta: ${recipeName(p.source)}</a></p>`}<ul class="ings">${p.ingredients.map((i) => {
        const f = store.foodById.get(i.food_id), g = i.grams * s.factor, pcs = piecesLabel(f, g);
        return html`<li><span>${f.name}${pcs ? html` <small class="pz">${pcs}</small>` : ''}</span><small>${num((f.per100.kcal * g) / 100)} kcal</small><b>${num(g, g < 10 ? 1 : 0)} g</b></li>`;
      })}</ul>`;
    })}`;
  };
  paintIngs();

  /** Ridisegna la pagina senza perdere il punto in cui eri. */
  function redraw(variantId, focus) {
    const y = scrollY;
    silent(paths.dish(d.id, variantId));
    const fresh = el.cloneNode(false);
    el.replaceWith(fresh);
    dish(fresh, { id, query: new URLSearchParams({ v: variantId }) });
    scrollTo(0, y);
    fresh.querySelector(focus)?.focus({ preventScroll: true });
  }

  if (r.status === 'done') ratingPicker($('#rating'), r.rating, async (rating) => {
    const { id: cookId, ...cook } = r.rated;
    try {
      await actions.saveCook(cookId, { ...cook, rating });
      toast(rating ? 'Voto salvato' : 'Voto tolto');
    } catch (e) { toast(e.message, { error: true }); }
    if (el.isConnected) redraw(r.id, '.stars :checked, .stars input'); // se non si è salvato, torna il voto di prima
  });

  /** Aggiunge o modifica una volta nel diario. */
  async function openCook(cook) {
    const done = await cookSheet(r, cook);
    if (!done || !el.isConnected) return;
    redraw(r.id, '#h-diary');
    if (done === 'deleted') return;
    if (done.first) toast('Spostata nelle ricette', { action: 'Annulla', onAction: async () => {
      try { await actions.deleteCook(done.id); go(paths.dish(d.id, r.id), { replace: true }); } catch (e) { toast(e.message, { error: true }); }
    } });
    else toast(cook ? 'Diario aggiornato' : 'Aggiunta al diario');
  }
  function openShop() {
    const was = inShopping(r.id);
    let factor = was ?? s.factor;
    const w = sheet(was ? 'Nella spesa' : 'Aggiungi alla spesa', html`<p>${r.people ? 'Per quante persone cucini?' : 'Quante dosi fai?'}</p><div class="center">${servingsStepper(r, factor)}</div>
      <p class="muted small">Gli ingredienti uguali di ricette diverse si sommano.</p>
      <div class="actions">${was ? html`<button type="button" class="btn is-danger" data-unshop>Togli</button>` : html`<button type="button" class="btn" data-close>Annulla</button>`}<button type="button" class="btn primary" data-ok>${was ? 'Aggiorna' : 'Aggiungi'}</button></div>`);
    const end = (text) => { w.close(); s.factor = factor; paintIngs(); toast(text, { action: 'Vedi lista', onAction: () => go(paths.shopping()) }); };
    w.addEventListener('click', (e) => {
      const serve = e.target.closest('[data-serve]');
      if (serve) { factor = stepFactor(r, factor, +serve.dataset.serve); w.querySelector('output').textContent = servingsLabel(r, factor); }
      else if (e.target.closest('[data-ok]')) { actions.shopRecipe(r.id, factor); end(was ? 'Spesa aggiornata' : 'Aggiunta alla spesa'); }
      else if (e.target.closest('[data-unshop]')) { actions.shopRecipe(r.id, null); end('Tolta dalla spesa'); }
    });
  }
  function openTags() {
    const w = sheet('Tag', html`<div id="picker"></div><div class="actions sticky"><button type="button" class="btn" data-close>Annulla</button><button type="button" class="btn primary" data-busy="Salvo…" data-save>Salva i tag</button></div>`, { guard: true });
    const picker = tagPicker(w.querySelector('#picker'), ownTagList(r).map(({ kind, name }) => ({ kind, name })));
    w.querySelector('[data-save]').onclick = (e) => busy(e.currentTarget, async () => {
      await actions.setRecipeTags(r.id, picker.value());
      w.close();
      go(paths.dish(d.id, r.id), { replace: true });
      toast('Tag salvati');
    });
  }
  function openMenu() {
    const w = sheet(single ? d.name : `${d.name}, ${r.variant}`, html`<div class="menu">
      <a href="${paths.edit(r.id)}">${icon('pencil')} Modifica</a>
      <a href="${paths.create({ from: r.id })}">${icon('copy')} Crea una variante da questa</a>
      <button type="button" data-del class="is-danger">${icon('trash-2')} Elimina ${single ? 'la ricetta' : 'questa variante'}</button></div>`);
    w.querySelector('[data-del]').onclick = async () => {
      w.close();
      const gone = await confirmDelete({
        title: 'Eliminare la ricetta?', message: `“${d.name}, ${r.variant}” verrà eliminata per sempre.${single ? '' : ' Le altre varianti restano.'}${hosts.length ? ` È usata in ${hosts.map(recipeName).join('; ')}: lì ne resterà una copia.` : ''}`,
        run: () => actions.deleteRecipe(r.id), done: 'Ricetta eliminata',
      });
      if (gone && single) back(home); else if (gone) go(paths.dish(d.id), { replace: true });
    };
  }

  el.addEventListener('click', (e) => {
    const v = e.target.closest('[data-variant]'), serve = e.target.closest('[data-serve]'), cook = e.target.closest('[data-cook]');
    if (e.target.closest('[data-back]')) back(home);
    else if (e.target.closest('[data-menu]')) openMenu();
    else if (e.target.closest('[data-tags]')) openTags();
    else if (e.target.closest('[data-done], [data-again]')) openCook();
    else if (cook) openCook(r.cooks.find((c) => c.id === cook.dataset.cook));
    else if (e.target.closest('[data-alldiary]')) { $('#diary').innerHTML = diaryRows(r, true); }
    else if (e.target.closest('[data-shop]')) openShop();
    else if (serve) { s.factor = stepFactor(r, s.factor, +serve.dataset.serve); paintIngs(); }
    else if (v && v.dataset.variant !== r.id) {
      redraw(v.dataset.variant, '[data-variant][aria-pressed="true"]');
    }
  });
  const on = $('.variants [aria-pressed="true"]');
  on.parentElement.scrollLeft = on.offsetLeft - 16;
}

/** Passo "tondo" per le tacche: 5 o 6 su tutta la lunghezza. */
function niceStep(w) {
  const raw = w / 5, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= raw * 0.9);
}
