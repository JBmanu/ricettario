import { recipeTotals } from './nutrition.js';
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
  if (!r.ok) throw new Error(data?.error || 'Qualcosa non ha funzionato. Riprova.');
  store.lastFromCache = r.headers.get('x-from-cache') === '1';
  return data;
}

export async function load() {
  const d = await api('GET', 'data');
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
    r.totals = recipeTotals(r, store.foodById);
    r.tagList = r.tags.map((t) => store.tagById.get(t)).sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
    for (const f of new Set(r.ingredients.map((i) => i.food_id))) add(store.foodUse, f);
    for (const t of r.tags) add(store.tagUse, t);
  }
}

/** Ogni modifica passa da qui: salva e poi rilegge i dati, così lo schermo mostra sempre quello che c'è davvero. */
async function change(method, path, body) {
  const result = await api(method, path, body);
  await load();
  return result;
}
export const actions = {
  /** photo: { full, thumb } nuova, 'remove' per toglierla, null se non cambia. */
  async saveRecipe(id, recipe, photo) {
    const result = await api('PUT', `recipes/${id}`, recipe);
    let photoFailed = false;
    if (photo) await (photo === 'remove' ? api('DELETE', `recipes/${id}/photo`) : api('PUT', `recipes/${id}/photo`, photo)).catch(() => { photoFailed = true; });
    await load();
    return { ...result, photoFailed };
  },
  /** state: { status, cooked_on, rating } */
  setStatus: (id, state) => change('PATCH', `recipes/${id}/status`, state),
  deleteRecipe: (id) => change('DELETE', `recipes/${id}`),
  saveFood: (id, food) => change('PUT', `foods/${id}`, food),
  deleteFood: (id) => change('DELETE', `foods/${id}`),
  setRecipeTags: (id, tags) => change('PUT', `recipes/${id}/tags`, { tags }),
  saveTag: (id, tag) => change('PUT', `tags/${id}`, tag),
  deleteTag: (id) => change('DELETE', `tags/${id}`),
};

/** Copia dei dati da scaricare: solo quelli salvati, senza i campi calcolati. */
export const backup = () => ({
  app: 'ricettario', versione: 1, data: new Date().toISOString(),
  dishes: store.dishes, recipes: store.recipes.map(({ dish, totals, tagList, search, photo, ...r }) => r), foods: store.foods, tags: store.tags,
});

/** kcal per 100 g, o null se mancano gli ingredienti. */
export const kcal100 = (r) => (r.totals.weight > 0 ? (r.totals.sum.kcal / r.totals.weight) * 100 : null);
export const photoUrl = (r, size) => `/api/recipes/${r.id}/photo?v=${r.photo}${size === 'thumb' ? '&size=thumb' : ''}`;

/* Memoria del telefono: può non essere disponibile, quindi mai dare per scontato che funzioni. */
export const local = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* piena o bloccata */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* idem */ } },
};
