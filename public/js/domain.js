/**
 * REGOLE CENTRALI, usate sia dal sito sia dal server: così il modulo e il database
 * accettano esattamente le stesse cose, con gli stessi messaggi.
 */
import { CATEGORIES, TAG_KINDS, NUTRIENTS, STATUS, RATINGS, LIMITS, DEFAULT_VARIANT } from './config.js';

const byId = (list) => { const m = new Map(list.map((x) => [x.id, x])); return (id) => m.get(id); };
export const category = byId(CATEGORIES);
export const tagKind = byId(TAG_KINDS);
const nutrient = (key) => NUTRIENTS.find((n) => n.key === key);

/** Chiave di confronto dei nomi: "Tiramisù", "tiramisu " e "TIRAMISÙ" sono la stessa cosa. */
export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
export const sameName = (a, b) => norm(a) === norm(b);

/** count(2, 'ricetta', 'ricette') → "2 ricette" */
export const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** "12,5" → 12.5; vuoto o non valido → null. */
export function parseNum(s) {
  const t = String(s ?? '').trim().replace(',', '.');
  return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : null;
}
/** Per i moduli: vuoto → null (non indicato), scritto male → NaN (errore). */
export const readNum = (s) => (String(s ?? '').trim() ? parseNum(s) ?? NaN : null);

/** Aggiunge https:// se manca. */
export const cleanUrl = (s) => { const t = String(s ?? '').trim(); return t && !/^[a-z][a-z\d+.-]*:/i.test(t) ? `https://${t}` : t; };

/* ---------- Validazione: { value, errors: [{ field, message }] } ---------- */

function checker() {
  const errors = [];
  const fail = (field, message) => { errors.push({ field, message }); };
  return {
    errors, fail,
    text(field, v, max, required) {
      const s = typeof v === 'string' ? v.trim() : '';
      if (!s && required) fail(field, required);
      if (s.length > max) fail(field, `Testo troppo lungo: massimo ${max} caratteri.`);
      return s;
    },
    number(field, v, { min = 0, over, max, message }) {
      if (v == null) return null;
      if (typeof v !== 'number' || !Number.isFinite(v) || v < min || (over != null && v <= over) || v > max) fail(field, message);
      return v;
    },
    list(field, v, max, what) {
      if (!Array.isArray(v ?? [])) { fail(field, 'Dati non validi.'); return []; }
      if ((v ?? []).length > max) fail(field, `Troppi ${what}: massimo ${max}.`);
      return v ?? [];
    },
  };
}
const oneTag = (c, field, t) => {
  if (!tagKind(t?.kind)) c.fail(field, 'Tipo di tag non valido.');
  return { kind: t?.kind, name: c.text(field, t?.name, LIMITS.tag, 'Scrivi il nome del tag.') };
};
const tagList = (c, tags) => c.list('tags', tags, LIMITS.tags, 'tag').map((t) => oneTag(c, 'tags', t));

export function validateFood(raw) {
  const c = checker();
  const name = c.text('name', raw?.name, LIMITS.name, 'Scrivi il nome dell’ingrediente.');
  const per100 = {};
  for (const n of NUTRIENTS) {
    const v = raw?.per100?.[n.key];
    if (v == null) { if (n.required) c.fail(n.key, `Manca il valore di “${n.label}”. Se non ne contiene, scrivi 0.`); continue; }
    per100[n.key] = c.number(n.key, v, { max: n.max, message: `“${n.label}” deve essere un numero tra 0 e ${n.max}.` });
    if (n.parent && v > per100[n.parent]) c.fail(n.key, `“${n.label}” non può superare “${nutrient(n.parent).label}”.`);
  }
  if (per100.protein + per100.carbs + per100.fat > 100.5) c.fail('protein', 'Proteine, carboidrati e grassi insieme superano 100 g: controlla i numeri.');
  const piece_g = c.number('piece_g', raw?.piece_g, { over: 0, max: LIMITS.grams, message: 'Il peso di un pezzo deve essere un numero maggiore di 0.' });
  return { value: { name, piece_g, per100 }, errors: c.errors };
}

export function validateRecipe(raw) {
  const c = checker();
  const r = raw ?? {};
  const value = {
    dish: { id: r.dish?.id || null, name: c.text('dish', r.dish?.name, LIMITS.name, 'Scrivi il nome del piatto.'), category: r.dish?.category },
    variant: c.text('variant', r.variant, LIMITS.name, `Dai un nome alla variante, es. ${DEFAULT_VARIANT}.`),
    status: r.status,
    cooked_on: null,
    rating: null,
    ingredients: c.list('ingredients', r.ingredients, LIMITS.ingredients, 'ingredienti').map((i, n) => ({
      food_id: String(i?.food_id),
      grams: c.number(`ingredients.${n}`, i?.grams ?? NaN, { over: 0, max: LIMITS.grams, message: 'Scrivi i grammi di ogni ingrediente, o toglilo.' }),
    })),
    parts: c.number('parts', r.parts, { min: 1, max: LIMITS.parts, message: `Scrivi un numero da 1 a ${LIMITS.parts}.` }),
    final_g: c.number('final_g', r.final_g, { over: 0, max: LIMITS.grams, message: 'Scrivi un peso maggiore di 0.' }),
    steps: c.text('steps', r.steps, LIMITS.steps),
    notes: c.text('notes', r.notes, LIMITS.notes),
    url: c.text('url', cleanUrl(r.url), LIMITS.url),
    tags: tagList(c, r.tags),
  };
  if (value.parts) value.parts = Math.round(value.parts);
  if (!category(value.dish.category)) c.fail('category', 'Scegli una categoria.');
  if (value.url && !(/^https?:\/\/\S+$/i.test(value.url) && URL.canParse(value.url))) c.fail('url', 'Questo link non è valido: copialo di nuovo dal browser.');
  const st = validateStatus(r);
  c.errors.push(...st.errors);
  Object.assign(value, st.value);
  return { value, errors: c.errors };
}

export function validateStatus(raw) {
  const c = checker();
  if (!Object.hasOwn(STATUS, raw?.status ?? '')) c.fail('status', 'Stato non valido.');
  const done = raw?.status === 'done'; // data e voto hanno senso solo se è stata fatta
  const cooked_on = (done && raw.cooked_on) || null;
  const rating = (done && raw.rating) || null;
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= RATINGS.length)) c.fail('rating', `Il voto va da 1 a ${RATINGS.length}.`);
  if (cooked_on && !(/^\d{4}-\d{2}-\d{2}$/.test(cooked_on) && !Number.isNaN(Date.parse(cooked_on)))) c.fail('cooked_on', 'Data non valida.');
  return { value: { status: raw?.status, cooked_on, rating }, errors: c.errors };
}

export function validateTag(raw) {
  const c = checker();
  return { value: oneTag(c, 'name', raw), errors: c.errors };
}
export function validateTags(raw) {
  const c = checker();
  return { value: tagList(c, raw), errors: c.errors };
}
