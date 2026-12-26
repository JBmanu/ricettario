/** Navigazione con #/indirizzi: il tasto indietro del telefono e quello dell'app fanno la stessa cosa. */
import { closeSheets } from './ui.js';

const scrolls = new Map();
let current = null; // { i, hash }
let onRoute;

export const parse = (hash = location.hash) => {
  const [path, query = ''] = hash.replace(/^#/, '').split('?');
  const [name = '', id = ''] = path.replace(/^\//, '').split('/');
  return { name, id, query: new URLSearchParams(query) };
};

export function start(cb) {
  onRoute = cb;
  history.scrollRestoration = 'manual';
  if (history.state?.i == null) history.replaceState({ i: 0 }, '', location.hash || '#/');
  addEventListener('popstate', (e) => {
    if (location.hash === '#main') return;
    const back = e.state?.i != null;
    if (!back) history.replaceState({ i: (current?.i ?? 0) + 1 }, '');
    show(back);
  });
  show(false);
}

function show(restore) {
  closeSheets();
  document.dispatchEvent(new Event('leave-page')); // chi tiene acceso qualcosa (schermo, ascoltatori) lo spegne
  if (current) scrolls.set(current.i, scrollY);
  current = { i: history.state.i, hash: location.hash };
  if (!restore) scrolls.delete(current.i);
  onRoute(parse());
  scrollTo(0, scrolls.get(current.i) || 0);
}

export function go(hash, { replace = false } = {}) {
  if (replace) history.replaceState({ i: history.state.i }, '', hash);
  else history.pushState({ i: history.state.i + 1 }, '', hash);
  show(false);
}
/** Cambia l'indirizzo senza ridisegnare (filtri): tornando indietro si ritrovano com'erano. */
export const silent = (hash) => history.replaceState({ i: history.state.i }, '', hash);

export function back(parent) {
  if (history.state.i > 0) history.back();
  else go(parent, { replace: true });
}
export const canGoBack = () => history.state.i > 0;
