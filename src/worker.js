import { createRemoteJWKSet, jwtVerify } from 'jose';
import { PHOTO, MESSAGES } from '../public/js/config.js';
import { norm, validateRecipe, validateFood, validateCook, validateAmount, validateExtra, validBarcode, validateTag, validateTags } from '../public/js/domain.js';
import { lookupBarcode, searchProducts, LookupError } from './openfoodfacts.js';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (m) => new HttpError(400, m);

/** Applica una regola di domain.js: restituisce il dato pulito o risponde con il primo errore. */
const valid = ({ value, errors }) => { if (errors.length) throw bad(errors[0].message); return value; };

/** Errori del database tradotti per chi usa l'app. */
const DB_ERRORS = [
  [/no such (table|column)|has no column named/, 'Il database non è aggiornato: lancia “npm run db:migrate” dalla cartella del progetto.', 503],
  [/UNIQUE constraint failed: dishes/, 'Esiste già un piatto con questo nome. Sceglilo dall’elenco per unire le varianti.'],
  [/UNIQUE constraint failed: foods\.barcode/, 'Questo codice a barre è già di un altro ingrediente.'],
  [/UNIQUE constraint failed: foods/, 'Esiste già un ingrediente con questo nome.'],
  [/UNIQUE constraint failed: tags/, 'Esiste già un tag con questo nome.'],
  [/FOREIGN KEY constraint failed/, 'Un elemento collegato non esiste più o è ancora in uso. Ricarica e riprova.'],
];

const json = (data, status = 200) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
      await authenticate(request, env);
      checkWrite(request, url);
      return await route(request, env, url);
    } catch (e) {
      if (e instanceof LookupError) return json({ error: e.message }, 502);
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      const known = DB_ERRORS.find(([re]) => re.test(e.message));
      if (known) return json({ error: known[1] }, known[2] ?? 409);
      console.error(e);
      return json({ error: 'Il server ha avuto un problema. Riprova tra poco.' }, 500);
    }
  },
};

/* ---------- Accesso ---------- */

let jwks, jwksFor;

/** Verifica il token di Cloudflare Access. Se Access non è configurato rifiuta: i dati non restano mai aperti. */
async function authenticate(request, env) {
  if (env.DEV_USER_EMAIL) return; // solo in locale: .dev.vars non viene mai pubblicato
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) {
    throw new HttpError(503, 'Accesso non ancora configurato: compila ACCESS_TEAM_DOMAIN e ACCESS_AUD in wrangler.jsonc (vedi README).');
  }
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token) throw new HttpError(401, MESSAGES.login);
  const issuer = `https://${env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  if (jwksFor !== issuer) {
    jwks = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    jwksFor = issuer;
  }
  try {
    await jwtVerify(token, jwks, { issuer, audience: env.ACCESS_AUD });
  } catch {
    throw new HttpError(401, MESSAGES.login);
  }
}

/** Le modifiche devono partire dal sito stesso, non da altre pagine aperte nel browser. */
function checkWrite(request, url) {
  if (request.method === 'GET') return;
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== url.host) throw new HttpError(403, 'Richiesta non consentita.');
  if (request.method !== 'DELETE' && !/^application\/json/.test(request.headers.get('content-type') || '')) {
    throw new HttpError(415, 'Formato non valido.');
  }
}

/* ---------- Rotte ---------- */

async function route(request, env, url) {
  const db = env.DB;
  const [, , resource, id, sub] = url.pathname.split('/');
  const m = request.method;
  if (id && !/^[\w-]{1,40}$/.test(id)) throw bad('Identificativo non valido.');
  const body = m === 'PUT' ? await request.json().catch(() => { throw bad('Dati non validi.'); }) : null;

  if (resource === 'data' && m === 'GET') return json(await allData(db));
  if (resource === 'recipes' && id) {
    if (sub === 'photo') {
      if (m === 'GET') return getPhoto(db, id, url);
      if (m === 'PUT') return putPhoto(db, id, body);
      if (m === 'DELETE') return remove(db, 'photos', 'recipe_id', id);
    } else if (sub === 'tags' && m === 'PUT') { await db.batch(tagStatements(db, id, valid(validateTags(body.tags)))); return json({ ok: true }); }
    else if (!sub && m === 'PUT') return saveRecipe(db, id, body);
    else if (!sub && m === 'DELETE') {
      await db.batch([db.prepare('DELETE FROM recipes WHERE id=?').bind(id), cleanDishes(db)]);
      return json({ ok: true });
    }
  }
  if (resource === 'foods' && id) {
    if (m === 'PUT') return saveFood(db, id, body);
    if (m === 'DELETE') return remove(db, 'foods', 'id', id);
  }
  if (resource === 'tags' && id) {
    if (m === 'PUT') { const t = valid(validateTag(body)); await upsert(db, 'tags', { id, ...t, name_key: norm(t.name) }).run(); return json({ id }); }
    if (m === 'DELETE') return remove(db, 'tags', 'id', id);
  }
  if (resource === 'cooks' && id) {
    if (m === 'PUT') return save(upsert(db, 'cooks', { id, recipe_id: String(body.recipe_id), ...valid(validateCook(body)) }));
    if (m === 'DELETE') return remove(db, 'cooks', 'id', id);
  }
  if (resource === 'shopping' && id === 'all' && m === 'DELETE') {
    await db.batch(['recipes', 'checks', 'extras'].map((t) => db.prepare(`DELETE FROM shopping_${t}`)));
    return json({ ok: true });
  }
  if (resource === 'shopping-recipes' && id) {
    if (m === 'PUT') return save(upsert(db, 'shopping_recipes', { recipe_id: id, factor: valid(validateAmount('factor', body.factor)) }));
    if (m === 'DELETE') return remove(db, 'shopping_recipes', 'recipe_id', id);
  }
  if (resource === 'shopping-checks' && id) {
    if (m === 'PUT') return save(upsert(db, 'shopping_checks', { food_id: id, grams: valid(validateAmount('grams', body.grams)) }));
    if (m === 'DELETE') return remove(db, 'shopping_checks', 'food_id', id);
  }
  if (resource === 'shopping-extras' && id) {
    if (m === 'PUT') return save(upsert(db, 'shopping_extras', { id, ...valid(validateExtra(body)) }));
    if (m === 'DELETE') return remove(db, 'shopping_extras', 'id', id);
  }
  if (resource === 'catalog' && m === 'GET') {
    if (!id) return json({ products: await searchProducts((url.searchParams.get('q') || '').slice(0, 80), env, url.host) });
    if (!validBarcode(id)) throw bad('Il codice a barre non è valido.');
    return json({ product: await lookupBarcode(id, env, url.host) });
  }
  throw new HttpError(404, 'Non trovato.');
}

async function save(statement) { await statement.run(); return json({ ok: true }); }

/** `table` e `column` sono sempre scritti nel codice, mai presi dalla richiesta. */
async function remove(db, table, column, id) {
  await db.prepare(`DELETE FROM ${table} WHERE ${column}=?`).bind(id).run();
  return json({ ok: true });
}

async function allData(db) {
  const [dishes, recipes, ingredients, recipeTags, foods, tags, cooks, shopRecipes, shopChecks, shopExtras, steps, parts] = (await db.batch([
    db.prepare('SELECT id, name, category FROM dishes'),
    db.prepare('SELECT r.*, p.version AS photo FROM recipes r LEFT JOIN photos p ON p.recipe_id = r.id ORDER BY r.created_at, r.rowid'),
    db.prepare('SELECT recipe_id, food_id, grams, part FROM recipe_ingredients ORDER BY recipe_id, position'),
    db.prepare('SELECT recipe_id, tag_id FROM recipe_tags'),
    db.prepare('SELECT id, name, piece_g, per100, barcode, source FROM foods'),
    db.prepare('SELECT id, kind, name FROM tags'),
    db.prepare('SELECT id, recipe_id, cooked_on, rating, note FROM cooks ORDER BY cooked_on DESC, created_at DESC, rowid DESC'),
    db.prepare('SELECT recipe_id, factor FROM shopping_recipes ORDER BY rowid'),
    db.prepare('SELECT food_id, grams FROM shopping_checks'),
    db.prepare('SELECT id, name, checked FROM shopping_extras ORDER BY rowid'),
    db.prepare('SELECT recipe_id, text, method_id, temp, minutes, part FROM recipe_steps ORDER BY recipe_id, position'),
    db.prepare('SELECT recipe_id, name, source_id, grams FROM recipe_parts ORDER BY recipe_id, position'),
  ])).map((r) => r.results);
  const byId = new Map(recipes.map((r) => [r.id, Object.assign(r, { ingredients: [], tags: [], steps: [], parts: [] })]));
  for (const { recipe_id, ...i } of ingredients) byId.get(recipe_id)?.ingredients.push(i);
  for (const { recipe_id, ...s } of steps) byId.get(recipe_id)?.steps.push(s);
  for (const { recipe_id, ...p } of parts) byId.get(recipe_id)?.parts.push(p);
  for (const t of recipeTags) byId.get(t.recipe_id)?.tags.push(t.tag_id);
  for (const f of foods) f.per100 = JSON.parse(f.per100);
  return { dishes, recipes, foods, tags, cooks, shopping: { recipes: shopRecipes, checks: shopChecks, extras: shopExtras } };
}

const cleanDishes = (db) => db.prepare('DELETE FROM dishes WHERE id NOT IN (SELECT dish_id FROM recipes)');
const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 12);

/** Crea o aggiorna una ricetta. L'id lo sceglie il telefono: ripetere l'invio non crea doppioni. */
async function saveRecipe(db, id, body) {
  const r = valid(validateRecipe(body));
  const { dish } = r, key = norm(dish.name), sources = r.parts.map((p) => p.source_id).filter(Boolean);
  // Una ricetta non può contenere sé stessa, nemmeno passando da altre.
  if (sources.length && await db.prepare(`WITH RECURSIVE inside(id) AS (SELECT value FROM json_each(?1) UNION SELECT p.source_id FROM recipe_parts p JOIN inside ON p.recipe_id = inside.id WHERE p.source_id IS NOT NULL)
    SELECT 1 AS found FROM inside WHERE id = ?2`).bind(JSON.stringify(sources), id).first()) throw bad('Questa ricetta è già dentro quella che vuoi collegare: si rincorrerebbero all’infinito.');
  const dishId = (/^[\w-]{1,40}$/.test(dish.id ?? '') && dish.id) || (await db.prepare('SELECT id FROM dishes WHERE name_key=?').bind(key).first('id')) || newId();

  await db.batch([
    upsert(db, 'dishes', { id: dishId, name: dish.name, name_key: key, category: dish.category }),
    upsert(db, 'recipes', { id, dish_id: dishId, variant: r.variant, people: r.people, final_g: r.final_g, notes: r.notes, url: r.url }, "updated_at=datetime('now')"),
    db.prepare('DELETE FROM recipe_parts WHERE recipe_id=?').bind(id),
    db.prepare("INSERT INTO recipe_parts (recipe_id,position,name,source_id,grams) SELECT ?1, key, value->>'name', value->>'source_id', value->>'grams' FROM json_each(?2)").bind(id, JSON.stringify(r.parts)),
    db.prepare('DELETE FROM recipe_ingredients WHERE recipe_id=?').bind(id),
    db.prepare("INSERT INTO recipe_ingredients (recipe_id,position,food_id,grams,part) SELECT ?1, key, value->>'food_id', value->>'grams', value->>'part' FROM json_each(?2)").bind(id, JSON.stringify(r.ingredients)),
    db.prepare('DELETE FROM recipe_steps WHERE recipe_id=?').bind(id),
    db.prepare("INSERT INTO recipe_steps (recipe_id,position,text,method_id,temp,minutes,part) SELECT ?1, key, value->>'text', value->>'method_id', value->>'temp', value->>'minutes', value->>'part' FROM json_each(?2)").bind(id, JSON.stringify(r.steps)),
    ...tagStatements(db, id, r.tags),
    ...(r.cook ? [upsert(db, 'cooks', { id: r.cook.id, recipe_id: id, cooked_on: r.cook.cooked_on, rating: r.cook.rating, note: r.cook.note })] : []),
    cleanDishes(db),
  ]);
  return json({ id, dish_id: dishId });
}

/** Crea i tag che mancano e sostituisce quelli della ricetta. */
function tagStatements(db, id, tags) {
  const list = JSON.stringify(tags.map((t) => ({ ...t, key: norm(t.name) })));
  return [
    db.prepare("INSERT OR IGNORE INTO tags (kind,name,name_key) SELECT value->>'kind', value->>'name', value->>'key' FROM json_each(?)").bind(list),
    db.prepare('DELETE FROM recipe_tags WHERE recipe_id=?').bind(id),
    db.prepare("INSERT OR IGNORE INTO recipe_tags (recipe_id,tag_id) SELECT ?1, t.id FROM json_each(?2) j JOIN tags t ON t.kind=j.value->>'kind' AND t.name_key=j.value->>'key'").bind(id, list),
  ];
}

/** Inserisce la riga o, se l'id (prima colonna) c'è già, la aggiorna. Tabella e colonne sono scritte nel codice. */
function upsert(db, table, row, extra) {
  const [idCol, ...cols] = Object.keys(row);
  const set = [...cols.map((c) => `${c}=excluded.${c}`), ...(extra ? [extra] : [])].join(', ');
  return db.prepare(`INSERT INTO ${table} (${[idCol, ...cols]}) VALUES (${Object.keys(row).map(() => '?')}) ON CONFLICT(${idCol}) DO UPDATE SET ${set}`).bind(...Object.values(row));
}

async function saveFood(db, id, body) {
  const f = valid(validateFood(body));
  await upsert(db, 'foods', { id, name: f.name, name_key: norm(f.name), piece_g: f.piece_g, per100: JSON.stringify(f.per100), barcode: f.barcode, source: f.source }).run();
  return json({ id });
}

/* ---------- Foto ---------- */

async function getPhoto(db, id, url) {
  const col = url.searchParams.get('size') === 'thumb' ? 'thumb' : 'full';
  const data = await db.prepare(`SELECT ${col} AS d FROM photos WHERE recipe_id=?`).bind(id).first('d');
  if (!data) throw new HttpError(404, 'Foto non trovata.');
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  // L'indirizzo contiene la versione della foto, quindi si può tenere in memoria per sempre.
  return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
}

async function putPhoto(db, id, b) {
  for (const k of ['full', 'thumb']) {
    // "/9j/" è l'inizio di ogni JPEG in base64.
    if (typeof b[k] !== 'string' || !b[k].startsWith('/9j/') || !/^[A-Za-z0-9+/]+=*$/.test(b[k])) throw bad('Foto non valida.');
  }
  if (b.full.length + b.thumb.length > PHOTO.maxChars) throw bad('La foto è troppo grande.');
  const version = newId();
  await upsert(db, 'photos', { recipe_id: id, version, full: b.full, thumb: b.thumb }).run();
  return json({ version });
}
