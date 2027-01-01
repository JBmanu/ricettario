import { APP, STATUS } from './config.js';
import { store, load, sync } from './store.js';
import { html, icon, message } from './ui.js';
import { ROUTE, paths } from './paths.js';
import { watch } from './timers.js';
import * as router from './router.js';
import list from './views/list.js';
import dish from './views/dish.js';
import form from './views/form.js';
import cook from './views/cook.js';
import shopping from './views/shopping.js';
import foods from './views/foods.js';
import settings from './views/settings.js';

const main = document.getElementById('main');
const nav = document.getElementById('nav');
const notice = document.getElementById('notice');

const ROUTES = {
  [ROUTE.done]: { view: (el, r) => list(el, r, 'done'), title: STATUS.done.title },
  [ROUTE.todo]: { view: (el, r) => list(el, r, 'todo'), title: STATUS.todo.title },
  [ROUTE.dish]: { view: dish, title: 'Ricetta' },
  [ROUTE.create]: { view: form, title: 'Nuova ricetta', noNav: true },
  [ROUTE.edit]: { view: form, title: 'Modifica ricetta', noNav: true },
  [ROUTE.cook]: { view: cook, title: 'In cucina', noNav: true },
  [ROUTE.shopping]: { view: shopping, title: 'Spesa' },
  [ROUTE.foods]: { view: foods, title: 'Ingredienti', tab: ROUTE.settings },
  [ROUTE.settings]: { view: settings, title: 'Altro' },
};
/** Barra in basso: pagina e icona. I nomi sono i titoli delle pagine. */
const TABS = [[ROUTE.done, STATUS.done.icon], [ROUTE.todo, STATUS.todo.icon], [ROUTE.create, 'plus'], [ROUTE.shopping, 'shopping-cart'], [ROUTE.settings, 'settings']];

function tab([name, ic], current) {
  const add = name === ROUTE.create;
  const href = add ? paths.create({ status: current === ROUTE.todo && 'todo' }) : `#/${name}`;
  return html`<a href="${href}" class="${add ? 'add' : ''}" ${name === current ? html`aria-current="page"` : ''}><span class="pic">${icon(ic)}${name === ROUTE.shopping && store.list.left ? html`<b><span class="sr">Da comprare: </span>${store.list.left}</b>` : ''}</span>${add ? 'Aggiungi' : ROUTES[name].title}</a>`;
}

let current = '';
const drawNav = () => { nav.innerHTML = html`${TABS.map((t) => tab(t, current))}`; };
document.addEventListener('shopping-changed', drawNav);
document.addEventListener('data-loaded', () => { if (nav.childElementCount) drawNav(); });

// Toccare la pagina in cui sei già riporta in cima, come nelle app del telefono.
nav.addEventListener('click', (e) => { if (e.target.closest('a')?.hash === location.hash) { e.preventDefault(); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } });

function render(route) {
  const r = ROUTES[route.name] || ROUTES[ROUTE.done];
  document.title = `${r.title} – ${APP.name}`;
  nav.hidden = !!r.noNav;
  document.body.classList.toggle('no-nav', !!r.noNav);
  current = r.tab ?? route.name;
  drawNav();
  // Ogni pagina ha un contenitore nuovo: così i suoi ascoltatori spariscono con lei.
  const el = document.createElement('div');
  el.className = 'view';
  main.replaceChildren(el);
  r.view(el, route);
}

function showNotice() {
  notice.innerHTML = store.fromCache ? html`<p>${icon('wifi-off')} Senza rete: vedi l’ultima copia salvata.</p>` : '';
}
document.addEventListener('data-loaded', showNotice);

async function boot() {
  main.innerHTML = message('Apro il ricettario…');
  try {
    await load();
    showNotice();
    router.start(render);
    watch(); // timer rimasti accesi prima di chiudere l'app
    sync();
  } catch (e) {
    main.innerHTML = message(e.message, html`<button class="btn primary" type="button">${e.login ? 'Accedi' : 'Riprova'}</button>`);
    main.querySelector('button').onclick = () => (e.login ? location.reload() : boot());
  }
}

document.getElementById('skip').onclick = (e) => { e.preventDefault(); main.focus(); };
for (const ev of ['online', 'pageshow']) addEventListener(ev, () => { if (store.ready) sync(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && store.ready) sync(); });
addEventListener('online', async () => { if (store.fromCache) { await load().catch(() => {}); showNotice(); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
boot();
