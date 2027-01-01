import { compose, usedIn, detach } from './compose.js';
import { splitSteps } from './cooking.js';
import { shoppingList, applyShopping } from './shopping.js';
import { MESSAGES, TAG_KINDS } from './config.js';

/** Dati in memoria: si caricano tutti insieme, così ricerca e filtri sono immediati. */
export const store = { ready: false, fromCache: false, dishes: [], recipes: [], foods: [], tags: [] };

async function api(method, path, body) {
  let r;
  try {
    r = await fetch(`/api/${path}`, {
      method, redirect: 'manual',
      headers: { 'x-requested-with': 'XMLHttpRequest', ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error(method === 'GET' ? 'Nessuna connessione. Controlla la rete e riprova.' : 'Nessuna connessione: non ho salvato. Riprova quando torna la rete.'), { offline: true });
  }
  // Login scaduto: Cloudflare Access risponde 401 o prova a mandare alla pagina di accesso.
  if (r.type === 'opaqueredirect' || r.status === 401) throw Object.assign(new Error(MESSAGES.login), { login: true });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(data?.error || 'Qualcosa non ha funzionato. Riprova.'), { server: r.status >= 500 });
  store.lastFromCache = r.headers.get('x-from-cache') === '1';
  return data;
}

export async function load() {
  const d = await api('GET', 'data');
  d.cooks ??= []; // copia salvata prima dell'ultimo aggiornamento
  d.shopping ??= { recipes: [], checks: [], extras: [] };
  for (const [path, op] of Object.entries(waiting())) applyShopping(d.shopping, op.method, path, op.body);
  Object.assign(store, d, { ready: true, fromCache: store.lastFromCache });
  index();
  document.dispatchEvent(new Event('data-loaded'));
}

function index() {
  store.dishById = new Map(store.dishes.map((d) => [d.id, { ...d, recipes: [] }]));
  store.foodById = new Map(store.foods.map((f) => [f.id, f]));
  store.tagById = new Map(store.tags.map((t) => [t.id, t]));
  store.recipeById = new Map(store.recipes.map((r) => [r.id, r]));
  store.foodUse = new Map(); // in quante ricette compare ogni ingrediente
  store.tagUse = new Map();
  const add = (map, id) => map.set(id, (map.get(id) || 0) + 1);
  const kinds = TAG_KINDS.map((k) => k.id);
  for (const r of store.recipes) {
    r.dish = store.dishById.get(r.dish_id);
    r.dish.recipes.push(r);
    r.cooks = [];
    if (typeof r.steps === 'string') r.steps = r.steps ? splitSteps(r.steps).map((text) => ({ text })) : []; // copia salvata prima dell'ultimo aggiornamento
    r.parts ??= [];
  }
  compose(store.recipes, store.recipeById, store.foodById);
  for (const r of store.recipes) {
    r.ownTags = r.tags; // scelti a mano; a questi si aggiungono i metodi di cottura dei passaggi
    r.tags = [...new Set([...r.ownTags, ...r.steps.map((s) => s.method_id)])].filter((t) => store.tagById.has(t));
    r.tagList = r.tags.map((t) => store.tagById.get(t)).sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
    for (const f of new Set(r.own.ingredients.map((i) => i.food_id))) add(store.foodUse, f);
    for (const t of r.tags) add(store.tagUse, t);
  }
  for (const c of store.cooks) store.recipeById.get(c.recipe_id)?.cooks.push(c); // dal più recente
  for (const r of store.recipes) {
    r.status = r.cooks.length ? 'done' : 'todo';
    r.cooked_on = r.cooks[0]?.cooked_on ?? null;
    r.rated = r.cooks.find((c) => c.rating) ?? r.cooks[0] ?? null; // la volta a cui si riferisce il voto mostrato
    r.rating = r.rated?.rating ?? null;
  }
  indexShopping();
}
const indexShopping = () => { store.list = shoppingList(store.shopping, store.recipeById, store.foodById); };

/* ---------- Spesa: funziona anche senza rete, al supermercato spesso non c'è ---------- */
const QUEUE = 'coda-spesa';
const waiting = () => local.get(QUEUE) || {};
let syncing = null;
export const hasWaiting = () => Object.keys(waiting()).length > 0;

/** Mostra subito la modifica, la mette in coda sul telefono e prova a salvarla. */
function shop(method, path, body) {
  applyShopping(store.shopping, method, path, body);
  indexShopping();
  const q = path === 'shopping/all' ? {} : waiting();
  delete q[path]; // conta solo l'ultima, in fondo alla coda
  q[path] = { method, body, at: Date.now() + Math.random() };
  local.set(QUEUE, q);
  document.dispatchEvent(new Event('shopping-changed'));
  sync();
}

/** Svuota la coda, una modifica alla volta e in ordine. Senza rete o senza login riprova più tardi. */
export function sync() {
  return (syncing ??= (async () => {
    let first;
    while ((first = Object.entries(waiting())[0])) {
      const [path, op] = first;
      try { await api(op.method, path, op.body); } catch (e) { if (e.offline || e.login || e.server) break; }
      const q = waiting();
      if (q[path]?.at === op.at) { delete q[path]; local.set(QUEUE, q); } // se intanto è cambiata, resta in coda
    }
    document.dispatchEvent(new Event('shopping-synced'));
  })().finally(() => { syncing = null; }));
}

/** Ogni modifica passa da qui: salva e poi rilegge i dati, così lo schermo mostra sempre quello che c'è davvero. */
async function change(method, path, body) {
  await sync();
  const result = await api(method, path, body);
  await load();
  return result;
}
/** Una ricetta già salvata nella forma che si aspetta il server. */
const payload = (r) => ({ dish: { id: r.dish_id, name: r.dish.name, category: r.dish.category }, variant: r.variant, people: r.people, final_g: r.final_g, notes: r.notes, url: r.url, tags: ownTagList(r).map(({ kind, name }) => ({ kind, name })), ...r.own });

export const actions = {
  /** photo: { full, thumb } nuova, 'remove' per toglierla, null se non cambia. */
  async saveRecipe(id, recipe, photo) {
    await sync();
    const result = await api('PUT', `recipes/${id}`, recipe);
    let photoFailed = false;
    if (photo) await (photo === 'remove' ? api('DELETE', `recipes/${id}/photo`) : api('PUT', `recipes/${id}/photo`, photo)).catch(() => { photoFailed = true; });
    await load();
    return { ...result, photoFailed };
  },
  /** cook: { recipe_id, cooked_on, rating, note } */
  saveCook: (id, cook) => change('PUT', `cooks/${id}`, cook),
  deleteCook: (id) => change('DELETE', `cooks/${id}`),
  /** Dove è collegata ne resta prima una copia, così nessun'altra ricetta perde pezzi. */
  async deleteRecipe(id) {
    for (const r of usedIn(id, store.recipes)) await change('PUT', `recipes/${r.id}`, { ...payload(r), ...detach(r, id, store.recipeById) });
    return change('DELETE', `recipes/${id}`);
  },
  saveFood: (id, food) => change('PUT', `foods/${id}`, food),
  deleteFood: (id) => change('DELETE', `foods/${id}`),
  setRecipeTags: (id, tags) => change('PUT', `recipes/${id}/tags`, { tags }),
  saveTag: (id, tag) => change('PUT', `tags/${id}`, tag),
  deleteTag: (id) => change('DELETE', `tags/${id}`),
  shopRecipe: (id, factor) => (factor ? shop('PUT', `shopping-recipes/${id}`, { factor }) : shop('DELETE', `shopping-recipes/${id}`)),
  shopCheck: (foodId, grams) => (grams ? shop('PUT', `shopping-checks/${foodId}`, { grams }) : shop('DELETE', `shopping-checks/${foodId}`)),
  shopExtra: (id, extra) => (extra ? shop('PUT', `shopping-extras/${id}`, extra) : shop('DELETE', `shopping-extras/${id}`)),
  shopClear: () => shop('DELETE', 'shopping/all'),
};
/** Quanto di questa ricetta c'è nella spesa, o null. */
export const inShopping = (id) => store.shopping.recipes.find((s) => s.recipe_id === id)?.factor ?? null;

/** Catalogo online dei prodotti confezionati. */
export const catalog = {
  byBarcode: async (code) => (await api('GET', `catalog/${code}`)).product,
  search: async (q) => (await api('GET', `catalog?q=${encodeURIComponent(q)}`)).products,
};

/** Copia dei dati da scaricare: solo quelli salvati, senza i campi calcolati. */
export const backup = () => ({
  app: 'ricettario', versione: 5, data: new Date().toISOString(),
  dishes: store.dishes, recipes: store.recipes.map(({ dish, totals, tagList, search, photo, cooks, status, cooked_on, rated, rating, tags, ownTags, own, loss, ...r }) => ({ ...r, ...own, tags: ownTags })),
  cooks: store.cooks, foods: store.foods, tags: store.tags, shopping: store.shopping,
});

/** Tag scelti a mano, senza i metodi di cottura: sono quelli che si modificano dal selettore. */
export const ownTagList = (r) => r.tagList.filter((t) => r.ownTags.includes(t.id));

/** kcal per 100 g, o null se mancano gli ingredienti. */
export const kcal100 = (r) => (r.totals.weight > 0 ? (r.totals.sum.kcal / r.totals.weight) * 100 : null);
export const photoUrl = (r, size) => `/api/recipes/${r.id}/photo?v=${r.photo}${size === 'thumb' ? '&size=thumb' : ''}`;

/* Memoria del telefono: può non essere disponibile, quindi mai dare per scontato che funzioni. */
export const local = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* piena o bloccata */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* idem */ } },
};
