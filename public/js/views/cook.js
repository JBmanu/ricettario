import { store, local } from '../store.js';
import { TIMER, APP } from '../config.js';
import { html, icon, weight, message, checkRow, toast } from '../ui.js';
import { timersFor, startTimer, stopTimer, stopTimersOf, secondsLeft, clock } from '../timers.js';
import { servingsLabel } from '../servings.js';
import { piecesLabel } from '../pieces.js';
import { partsOf } from '../parts.js';
import { mentioned, stepInfo, duration } from '../cooking.js';
import { cookSheet } from '../diary.js';
import { go, back } from '../router.js';
import { paths } from '../paths.js';

const KEY = 'in-cucina', HOURS = 12;
/** Ricetta che stai cucinando: resta sul telefono, così se esci riprendi da dove eri. */
const session = () => { const s = local.get(KEY); return s && Date.now() - s.at < HOURS * 3.6e6 && store.recipeById.has(s.id) ? s : null; };
export const endCooking = () => { const s = local.get(KEY); if (s) stopTimersOf(s.id); local.del(KEY); };
export function resumeBanner() {
  const s = session(), [next] = s ? timersFor(s.id) : [];
  return s && html`<div class="resume"><p>Stavi cucinando <strong>${store.recipeById.get(s.id).dish.name}</strong>${next && html`<br><small>${next.label}: suona alle ${new Date(next.end).toLocaleTimeString(APP.locale, { hour: '2-digit', minute: '2-digit' })}</small>`}</p><a class="btn primary" href="${paths.cook(s.id, s.factor)}">Riprendi</a><button type="button" class="icon-btn" data-endcook aria-label="Ho finito, non mostrare più">${icon('x')}</button></div>`;
}

export default function cook(el, { id, query }) {
  const r = store.recipeById.get(id);
  if (!r) return void (el.innerHTML = message('Questa ricetta non c’è più.', html`<a class="btn primary" href="${paths.list('done')}">Vai alle ricette</a>`));
  const factor = Number(query.get('q')) > 0 ? Number(query.get('q')) : 1;
  const { steps } = r, foods = r.ingredients.map((i) => ({ ...store.foodById.get(i.food_id), grams: i.grams * factor, part: i.part || 0 }));
  const parts = partsOf(r);
  const old = session();
  const s = old?.id === id && old.factor === factor ? old : { id, factor, step: 0, ticks: [], tab: foods.length ? 'ing' : 'steps' };
  s.step = Math.min(s.step, Math.max(0, steps.length - 1));
  const keep = () => { s.at = Date.now(); local.set(KEY, s); };
  const home = paths.dish(r.dish_id, r.id);
  const dose = (f) => [piecesLabel(f, f.grams), weight(f.grams)].filter(Boolean).join(', ');

  el.className = 'view cooking';
  el.innerHTML = html`<header class="formbar"><button type="button" class="icon-btn" data-exit aria-label="Esci dalla cucina">${icon('x')}</button><h1>${r.dish.name}</h1></header>
    <div class="wrap"><p class="muted" id="wake" role="status"></p>
      ${foods.length && steps.length ? html`<div class="seg" role="group" aria-label="Cosa vedere"><button type="button" data-tab="ing"></button><button type="button" data-tab="steps">Procedimento</button></div>` : ''}
      <ul class="timers" id="timers" aria-label="Timer in corso"></ul><div id="stage"></div></div>
    <div class="savebar" id="bar"></div>`;
  const $ = (q) => el.querySelector(q);

  function draw() {
    const ing = s.tab === 'ing' || !steps.length;
    el.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.tab === 'ing') === ing)));
    if ($('[data-tab=ing]')) $('[data-tab=ing]').textContent = `Ingredienti ${s.ticks.length}/${foods.length}`;
    if (ing) {
      $('#stage').innerHTML = html`<p class="muted">Per ${servingsLabel(r, factor)}. Spunta quello che hai preparato.</p>${parts.filter((p) => p.ingredients.length).map((p) => html`${p.name && html`<h3>${p.name}</h3>`}<ul class="checks big">${p.ingredients.map(({ n }) => checkRow({ attrs: html`data-tick="${n}"`, checked: s.ticks.includes(n), label: foods[n].name, value: dose(foods[n]) }))}</ul>`)}`;
      $('#bar').innerHTML = steps.length ? html`<button type="button" class="btn primary" data-tab="steps">Vai al procedimento</button>` : html`<button type="button" class="btn primary" data-end>Finito</button>`;
    } else {
      const step = steps[s.step], name = r.parts[step.part || 0]?.name, last = s.step === steps.length - 1;
      // Prima gli ingredienti di questa parte: lo zucchero della crema non è quello del biscotto.
      const mine = mentioned(step.text, foods.filter((f) => f.part === (step.part || 0))), now = mine.length ? mine : mentioned(step.text, foods);
      $('#stage').innerHTML = html`<div class="step" tabindex="-1" aria-live="polite"><p class="muted">${name && html`<strong class="where">${name}</strong>`}Passaggio ${s.step + 1} di ${steps.length}</p><progress max="${steps.length}" value="${s.step + 1}" aria-hidden="true"></progress><p class="say">${step.text}</p>
        ${stepInfo(step, store.tagById) && html`<p class="heat big">${icon('timer')}${stepInfo(step, store.tagById)}</p>`}<div id="start"></div>
        ${now.length ? html`<ul class="now">${now.map((f) => html`<li><span>${f.name}${!mine.length && r.parts.length ? html` <small>${r.parts[f.part].name}</small>` : ''}</span><b>${dose(f)}</b></li>`)}</ul>` : ''}</div>`;
      $('#bar').innerHTML = html`<div class="pair"><button type="button" class="btn" data-go="-1" ${s.step ? '' : 'disabled'}>Indietro</button>${last ? html`<button type="button" class="btn primary" data-end>Finito</button>` : html`<button type="button" class="btn primary" data-go="1">Avanti</button>`}</div>`;
    }
    drawTimers();
    keep();
  }

  /** Timer in corso di questa ricetta, sempre in vista, e il pulsante del passaggio attuale. */
  function drawTimers() {
    const list = timersFor(r.id), step = steps[s.step], min = step?.minutes, start = $('#start');
    $('#timers').innerHTML = html`${list.map((t) => html`<li><button type="button" data-goto="${t.step}"><span>${t.label}</span><b data-left="${t.id}">${clock(secondsLeft(t))}</b></button><button type="button" class="icon-btn" data-stop="${t.id}" aria-label="Ferma il timer: ${t.label}">${icon('x')}</button></li>`)}`;
    if (!start) return;
    const on = list.some((t) => t.step === s.step);
    start.innerHTML = !min ? '' : min > TIMER.max ? html`<p class="muted">È un’attesa lunga: per questa usa la sveglia del telefono.</p>` : on ? html`<p class="muted" role="status">Il timer di questo passaggio è partito.</p>` : html`<button type="button" class="btn" data-start>${icon('timer')} Avvia il timer, ${duration(min)}</button>`;
  }
  const tickTimers = () => { for (const t of timersFor(r.id)) { const b = $(`[data-left="${t.id}"]`); if (b) b.textContent = clock(secondsLeft(t)); } };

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
    else if ('start' in b.dataset) { const step = steps[s.step]; startTimer({ recipe_id: r.id, step: s.step, label: store.tagById.get(step.method_id)?.name || `Passaggio ${s.step + 1}`, dish: r.dish.name, minutes: step.minutes }); $('#timers button')?.focus({ preventScroll: true }); }
    else if (b.dataset.stop) stopTimer(b.dataset.stop);
    else if (b.dataset.goto) { s.step = +b.dataset.goto; s.tab = 'steps'; draw(); }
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
  document.addEventListener('timers-changed', drawTimers);
  document.addEventListener('timers-tick', tickTimers);
  document.addEventListener('leave-page', () => { here = false; document.removeEventListener('timers-changed', drawTimers); document.removeEventListener('timers-tick', tickTimers); document.removeEventListener('visibilitychange', awake); lock?.release().catch(() => {}); }, { once: true });
  draw();
  awake();
}
