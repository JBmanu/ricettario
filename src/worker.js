import { createRemoteJWKSet, jwtVerify } from 'jose';
import { PHOTO, MESSAGES } from '../public/js/config.js';
import { norm, validateRecipe, validateFood, validateStatus, validateTag, validateTags } from '../public/js/domain.js';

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
      return await route(request, env.DB, url);
    } catch (e) {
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

async function route(request, db, url) {
  const [, , resource, id, sub] = url.pathname.split('/');
  const m = request.method;
  if (id && !/^[\w-]{1,40}$/.test(id)) throw bad('Identificativo non valido.');
  const body = m === 'PUT' || m === 'PATCH' ? await request.json().catch(() => { throw bad('Dati non validi.'); }) : null;

  if (resource === 'data' && m === 'GET') return json(await allData(db));
  if (resource === 'recipes' && id) {
    if (sub === 'photo') {
      if (m === 'GET') return getPhoto(db, id, url);
      if (m === 'PUT') return putPhoto(db, id, body);
      if (m === 'DELETE') return remove(db, 'photos', 'recipe_id', id);
    } else if (sub === 'tags' && m === 'PUT') { await db.batch(tagStatements(db, id, valid(validateTags(body.tags)))); return json({ ok: true }); }
    else if (sub === 'status' && m === 'PATCH') return setStatus(db, id, body);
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
  throw new HttpError(404, 'Non trovato.');
}

/** `table` e `column` sono sempre scritti nel codice, mai presi dalla richiesta. */
async function remove(db, table, column, id) {
  await db.prepare(`DELETE FROM ${table} WHERE ${column}=?`).bind(id).run();
  return json({ ok: true });
}

async function allData(db) {
  const [dishes, recipes, ingredients, recipeTags, foods, tags] = (await db.batch([
    db.prepare('SELECT id, name, category FROM dishes'),
    db.prepare('SELECT r.*, p.version AS photo FROM recipes r LEFT JOIN photos p ON p.recipe_id = r.id ORDER BY r.created_at, r.rowid'),
    db.prepare('SELECT recipe_id, food_id, grams FROM recipe_ingredients ORDER BY recipe_id, position'),
    db.prepare('SELECT recipe_id, tag_id FROM recipe_tags'),
    db.prepare('SELECT id, name, piece_g, per100 FROM foods'),
    db.prepare('SELECT id, kind, name FROM tags'),
  ])).map((r) => r.results);
  const byId = new Map(recipes.map((r) => [r.id, Object.assign(r, { ingredients: [], tags: [] })]));
  for (const { recipe_id, ...i } of ingredients) byId.get(recipe_id)?.ingredients.push(i);
  for (const t of recipeTags) byId.get(t.recipe_id)?.tags.push(t.tag_id);
  for (const f of foods) f.per100 = JSON.parse(f.per100);
  return { dishes, recipes, foods, tags };
}

const cleanDishes = (db) => db.prepare('DELETE FROM dishes WHERE id NOT IN (SELECT dish_id FROM recipes)');
const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 12);

/** Crea o aggiorna una ricetta. L'id lo sceglie il telefono: ripetere l'invio non crea doppioni. */
async function saveRecipe(db, id, body) {
  const r = valid(validateRecipe(body));
  const { dish } = r, key = norm(dish.name);
  const dishId = (/^[\w-]{1,40}$/.test(dish.id ?? '') && dish.id) || (await db.prepare('SELECT id FROM dishes WHERE name_key=?').bind(key).first('id')) || newId();

  await db.batch([
    upsert(db, 'dishes', { id: dishId, name: dish.name, name_key: key, category: dish.category }),
    upsert(db, 'recipes', { id, dish_id: dishId, variant: r.variant, status: r.status, cooked_on: r.cooked_on, rating: r.rating, parts: r.parts, final_g: r.final_g, steps: r.steps, notes: r.notes, url: r.url }, "updated_at=datetime('now')"),
    db.prepare('DELETE FROM recipe_ingredients WHERE recipe_id=?').bind(id),
    db.prepare("INSERT INTO recipe_ingredients (recipe_id,position,food_id,grams) SELECT ?1, key, value->>'food_id', value->>'grams' FROM json_each(?2)").bind(id, JSON.stringify(r.ingredients)),
    ...tagStatements(db, id, r.tags),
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

async function setStatus(db, id, body) {
  const { status, cooked_on, rating } = valid(validateStatus(body));
  const r = await db.prepare("UPDATE recipes SET status=?, cooked_on=?, rating=?, updated_at=datetime('now') WHERE id=?").bind(status, cooked_on, rating, id).run();
  if (!r.meta.changes) throw new HttpError(404, 'Questa ricetta non esiste più.');
  return json({ ok: true });
}

async function saveFood(db, id, body) {
  const f = valid(validateFood(body));
  await upsert(db, 'foods', { id, name: f.name, name_key: norm(f.name), piece_g: f.piece_g, per100: JSON.stringify(f.per100) }).run();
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
