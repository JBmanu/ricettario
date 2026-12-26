import { store, local } from '../store.js';
import { html, icon, weight, pieces, num, message, checkRow, toast } from '../ui.js';
import { servingsLabel } from '../servings.js';
import { mentioned, stepsOf } from '../cooking.js';
import { cookSheet } from '../diary.js';
import { go, back } from '../router.js';
import { paths } from '../paths.js';

const KEY = 'in-cucina', HOURS = 12;
/** Ricetta che stai cucinando: resta sul telefono, così se esci riprendi da dove eri. */
const session = () => { const s = local.get(KEY); return s && Date.now() - s.at < HOURS * 3.6e6 && store.recipeById.has(s.id) ? s : null; };
export const endCooking = () => local.del(KEY);
export function resumeBanner() {
  const s = session();
  return s && html`<div class="resume"><p>Stavi cucinando <strong>${store.recipeById.get(s.id).dish.name}</strong></p><a class="btn primary" href="${paths.cook(s.id, s.factor)}">Riprendi</a><button type="button" class="icon-btn" data-endcook aria-label="Ho finito, non mostrare più">${icon('x')}</button></div>`;
}

export default function cook(el, { id, query }) {
  const r = store.recipeById.get(id);
  if (!r) return void (el.innerHTML = message('Questa ricetta non c’è più.', html`<a class="btn primary" href="${paths.list('done')}">Vai alle ricette</a>`));
  const factor = Number(query.get('q')) > 0 ? Number(query.get('q')) : 1;
  const steps = stepsOf(r), foods = r.ingredients.map((i) => ({ ...store.foodById.get(i.food_id), grams: i.grams * factor }));
  const old = session();
  const s = old?.id === id && old.factor === factor ? old : { id, factor, step: 0, ticks: [], tab: foods.length ? 'ing' : 'steps' };
  s.step = Math.min(s.step, Math.max(0, steps.length - 1));
  const keep = () => { s.at = Date.now(); local.set(KEY, s); };
  const home = paths.dish(r.dish_id, r.id);
  const dose = (f) => { const p = pieces(f, f.grams); return p ? `${weight(f.grams)}, ${num(p, 1)} pz` : weight(f.grams); };

  el.className = 'view cooking';
  el.innerHTML = html`<header class="formbar"><button type="button" class="icon-btn" data-exit aria-label="Esci dalla cucina">${icon('x')}</button><h1>${r.dish.name}</h1></header>
    <div class="wrap"><p class="muted" id="wake" role="status"></p>
      ${foods.length && steps.length ? html`<div class="seg" role="group" aria-label="Cosa vedere"><button type="button" data-tab="ing"></button><button type="button" data-tab="steps">Procedimento</button></div>` : ''}
      <div id="stage"></div></div>
    <div class="savebar" id="bar"></div>`;
  const $ = (q) => el.querySelector(q);

  function draw() {
    const ing = s.tab === 'ing' || !steps.length;
    el.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.tab === 'ing') === ing)));
    if ($('[data-tab=ing]')) $('[data-tab=ing]').textContent = `Ingredienti ${s.ticks.length}/${foods.length}`;
    if (ing) {
      $('#stage').innerHTML = html`<p class="muted">Per ${servingsLabel(r, factor)}. Spunta quello che hai preparato.</p><ul class="checks big">${foods.map((f, i) => checkRow({ attrs: html`data-tick="${i}"`, checked: s.ticks.includes(i), label: f.name, value: dose(f) }))}</ul>`;
      $('#bar').innerHTML = steps.length ? html`<button type="button" class="btn primary" data-tab="steps">Vai al procedimento</button>` : html`<button type="button" class="btn primary" data-end>Finito</button>`;
    } else {
      const now = mentioned(steps[s.step], foods), last = s.step === steps.length - 1;
      $('#stage').innerHTML = html`<div class="step" tabindex="-1" aria-live="polite"><p class="muted">Passaggio ${s.step + 1} di ${steps.length}</p><progress max="${steps.length}" value="${s.step + 1}" aria-hidden="true"></progress><p class="say">${steps[s.step]}</p>
        ${now.length ? html`<ul class="now">${now.map((f) => html`<li><span>${f.name}</span><b>${dose(f)}</b></li>`)}</ul>` : ''}</div>`;
      $('#bar').innerHTML = html`<div class="pair"><button type="button" class="btn" data-go="-1" ${s.step ? '' : 'disabled'}>Indietro</button>${last ? html`<button type="button" class="btn primary" data-end>Finito</button>` : html`<button type="button" class="btn primary" data-go="1">Avanti</button>`}</div>`;
    }
    keep();
  }

  el.addEventListener('change', (e) => {
    const i = Number(e.target.dataset.tick);
    s.ticks = e.target.checked ? [...s.ticks, i] : s.ticks.filter((x) => x !== i);
    keep();
    if ($('[data-tab=ing]')) $('[data-tab=ing]').textContent = `Ingredienti ${s.ticks.length}/${foods.length}`;
  });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) { s.tab = b.dataset.tab; draw(); scrollTo(0, 0); }
    else if (b.dataset.go) { s.step += +b.dataset.go; draw(); scrollTo(0, 0); (b.isConnected ? b : $(`[data-go="${b.dataset.go}"]:not(:disabled)`) || $('#bar .primary')).focus({ preventScroll: true }); }
    else if ('exit' in b.dataset) back(home);
    else if ('end' in b.dataset) {
      const done = await cookSheet(r);
      if (!done || !el.isConnected) return;
      endCooking();
      go(home, { replace: true });
      toast('Aggiunta al diario');
    }
  });

  /* Schermo sempre acceso: il telefono lo spegne se cambi app, quindi si richiede ogni volta che torni. */
  let lock = null, here = true;
  const awake = async () => {
    if (document.hidden || !here) return;
    try {
      lock = await navigator.wakeLock.request('screen');
      if (!here) return void lock.release();
      $('#wake').textContent = 'Lo schermo resta acceso.';
    } catch { $('#wake').textContent = 'Su questo telefono lo schermo può spegnersi: aumenta il tempo di blocco nelle impostazioni.'; }
  };
  document.addEventListener('visibilitychange', awake);
  document.addEventListener('leave-page', () => { here = false; document.removeEventListener('visibilitychange', awake); lock?.release().catch(() => {}); }, { once: true });
  draw();
  awake();
}
