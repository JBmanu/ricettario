/**
 * REGOLE CENTRALI, usate sia dal sito sia dal server: così il modulo e il database
 * accettano esattamente le stesse cose, con gli stessi messaggi.
 */
import { CATEGORIES, TAG_KINDS, NUTRIENTS, RATINGS, RATING_STEP, VARIANTS, LIMITS, DEFAULT_VARIANT } from './config.js';

const byId = (list) => { const m = new Map(list.map((x) => [x.id, x])); return (id) => m.get(id); };
export const category = byId(CATEGORIES);
export const tagKind = byId(TAG_KINDS);
const nutrient = (key) => NUTRIENTS.find((n) => n.key === key);

/** Chiave di confronto dei nomi: "Tiramisù", "tiramisu " e "TIRAMISÙ" sono la stessa cosa. */
export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
export const sameName = (a, b) => norm(a) === norm(b);

/** Nomi di variante da proporre: quelli già usati nelle ricette, dal più frequente, poi quelli di partenza. */
export function variantNames(recipes) {
  const seen = new Map(VARIANTS.map((name) => [norm(name), { name, n: 0 }]));
  for (const { variant } of recipes) { const k = norm(variant); (seen.get(k) || seen.set(k, { name: variant, n: 0 }).get(k)).n++; }
  return [...seen.values()].sort((a, b) => b.n - a.n).map((v) => v.name);
}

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
const tagList = (c, tags) => c.list('tags', tags, LIMITS.tags, 'tag').map((t) => {
  if (tagKind(t?.kind)?.fromSteps) c.fail('tags', 'Il metodo di cottura si sceglie nei passaggi.');
  return oneTag(c, 'tags', t);
});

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
  const barcode = raw?.barcode ? String(raw.barcode) : null;
  if (barcode && !validBarcode(barcode)) c.fail('barcode', 'Il codice a barre non è valido.');
  return { value: { name, piece_g, per100, barcode, source: c.text('source', raw?.source, LIMITS.name) || null }, errors: c.errors };
}

export function validateRecipe(raw) {
  const c = checker();
  const r = raw ?? {};
  const parts = c.list('parts', r.parts, LIMITS.sections, 'parti').map((p, n) => ({ name: c.text(`parts.${n}`, p?.name, LIMITS.tag, 'Dai un nome a questa parte, es. Crema.'),
    source_id: p?.source_id ? String(p.source_id) : null,
    grams: p?.source_id ? c.number('parts', p.grams, { over: 0, max: LIMITS.grams, message: 'Controlla quanta ne usi della ricetta collegata.' }) : null,
  }));
  const part = (x) => (Number.isInteger(x?.part) && x.part > 0 && x.part < parts.length ? x.part : 0);
  const value = {
    dish: { id: r.dish?.id || null, name: c.text('dish', r.dish?.name, LIMITS.name, 'Scrivi il nome del piatto.'), category: r.dish?.category },
    variant: c.text('variant', r.variant, LIMITS.name, `Dai un nome alla variante, es. ${DEFAULT_VARIANT}.`),
    parts,
    ingredients: c.list('ingredients', r.ingredients, LIMITS.ingredients, 'ingredienti').map((i, n) => ({
      food_id: String(i?.food_id),
      part: part(i),
      grams: c.number(`ingredients.${n}`, i?.grams ?? NaN, { over: 0, max: LIMITS.grams, message: 'Scrivi i grammi di ogni ingrediente, o toglilo.' }),
    })),
    people: c.number('people', r.people, { min: 1, max: LIMITS.parts, message: `Scrivi un numero da 1 a ${LIMITS.parts}.` }),
    final_g: c.number('final_g', r.final_g, { over: 0, max: LIMITS.grams, message: 'Scrivi un peso maggiore di 0.' }),
    steps: c.list('steps', r.steps, LIMITS.steps, 'passaggi').map((s, n) => ({
      text: c.text(`steps.${n}`, s?.text, LIMITS.step, 'Scrivi cosa si fa in questo passaggio.'),
      part: part(s),
      method_id: s?.method_id ? String(s.method_id) : null,
      temp: c.number(`temp.${n}`, s?.temp, { over: 0, max: LIMITS.temp, message: `I gradi vanno da 1 a ${LIMITS.temp}.` }),
      minutes: c.number(`minutes.${n}`, s?.minutes, { over: 0, max: LIMITS.minutes, message: 'Scrivi i minuti con un numero maggiore di 0.' }),
    })),
    notes: c.text('notes', r.notes, LIMITS.notes),
    url: c.text('url', cleanUrl(r.url), LIMITS.url),
    tags: tagList(c, r.tags),
  };
  if (value.people) value.people = Math.round(value.people);
  if (!category(value.dish.category)) c.fail('category', 'Scegli una categoria.');
  if (value.url && !(/^https?:\/\/\S+$/i.test(value.url) && URL.canParse(value.url))) c.fail('url', 'Questo link non è valido: copialo di nuovo dal browser.');
  if ([...value.ingredients, ...value.steps].some((x) => parts[x.part]?.source_id)) c.fail('ingredients', 'Gli ingredienti di una ricetta collegata si cambiano in quella ricetta.');
  value.cook = null; // prima riga del diario, solo quando salvi una ricetta già fatta
  if (r.cook) {
    const k = validateCook(r.cook);
    c.errors.push(...k.errors);
    value.cook = { id: String(r.cook.id), ...k.value };
  }
  return { value, errors: c.errors };
}

/** Voto ammesso: da 1 al massimo, a passi di RATING_STEP. */
export const isRating = (n) => Number.isFinite(n) && n >= 1 && n <= RATINGS.length && Number.isInteger(n / RATING_STEP);
/** Significato di un voto: 3 e 3,5 sono entrambi "Buona". */
export const ratingLabel = (n) => RATINGS[Math.floor(n) - 1];

/** Una volta nel diario. */
export function validateCook(raw) {
  const c = checker();
  const cooked_on = raw?.cooked_on || null, rating = raw?.rating || null;
  if (cooked_on && !(/^\d{4}-\d{2}-\d{2}$/.test(cooked_on) && !Number.isNaN(Date.parse(cooked_on)))) c.fail('cooked_on', 'Data non valida.');
  if (rating !== null && !isRating(rating)) c.fail('rating', `Il voto va da 1 a ${RATINGS.length}${RATING_STEP < 1 ? ', anche con i mezzi voti' : ''}.`);
  return { value: { cooked_on, rating, note: c.text('note', raw?.note, LIMITS.diary) }, errors: c.errors };
}

/** Quanto fare di una ricetta (1 = le sue dosi) e quanto comprare: stessi limiti. */
export function validateAmount(field, v) {
  const c = checker();
  return { value: c.number(field, v ?? NaN, { over: 0, max: LIMITS.grams, message: 'Quantità non valida.' }), errors: c.errors };
}
export function validateExtra(raw) {
  const c = checker();
  return { value: { name: c.text('name', raw?.name, LIMITS.name, 'Scrivi cosa comprare.'), checked: raw?.checked ? 1 : 0 }, errors: c.errors };
}

/** Codice EAN/UPC: solo cifre e ultima cifra di controllo giusta, così una lettura sbagliata non passa. */
export function validBarcode(code) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = [...code].map(Number), check = digits.pop();
  const sum = digits.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export function validateTag(raw) {
  const c = checker();
  return { value: oneTag(c, 'name', raw), errors: c.errors };
}
export function validateTags(raw) {
  const c = checker();
  return { value: tagList(c, raw), errors: c.errors };
}
