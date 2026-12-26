/** Open Food Facts: catalogo aperto dei prodotti confezionati (licenza ODbL, dati inseriti da volontari). */
import { APP, NUTRIENTS, LIMITS } from '../public/js/config.js';
import { kcalMismatch } from '../public/js/nutrition.js';

const PRODUCT_FIELDS = 'code,product_name,product_name_it,brands,quantity,product_quantity_unit,nutriments,data_quality_errors_tags';
const SEARCH_FIELDS = 'code,product_name,product_name_it,brands,quantity,product_quantity_unit,nutriments';

export class LookupError extends Error {}

async function get(url, host) {
  let r;
  try {
    r = await fetch(url, {
      headers: { 'user-agent': `${APP.name}/1.0 (uso personale; https://${host})`, accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
      cf: { cacheTtl: 86400, cacheEverything: true }, // stesso prodotto, una sola richiesta al giorno
    });
  } catch { throw new LookupError('Il catalogo online non risponde. Riprova tra poco o scrivi i valori a mano.'); }
  if (r.status === 404) return null;
  if (r.status === 429 || r.status === 503) throw new LookupError('Il catalogo online è occupato. Aspetta un minuto e riprova.');
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw new LookupError('Il catalogo online ha avuto un problema. Riprova tra poco o scrivi i valori a mano.');
  return data;
}

/** Dal prodotto del catalogo al nostro ingrediente, con l'elenco di ciò che non torna. */
export function fromProduct(p) {
  const n = p.nutriments || {};
  const brand = [].concat(p.brands ?? []).join(',').split(',')[0].replace(/^[a-z]{2}:/, '').trim();
  const title = (p.product_name_it || p.product_name || '').trim();
  const name = (title && brand && !title.toLowerCase().includes(brand.toLowerCase()) ? `${title} ${brand}` : title || brand).slice(0, LIMITS.name);
  const per100 = {}, warnings = [];
  for (const { key, off, offScale = 1, max } of NUTRIENTS) {
    let v = Number.parseFloat(n[off]);
    if (key === 'kcal' && !(v >= 0)) v = Number.parseFloat(n.energy_100g) / 4.184; // solo kJ sull'etichetta
    v = Math.round(v * offScale * 100) / 100;
    if (v >= 0 && v <= max) per100[key] = v;
    else if (v > max) warnings.push('Un valore era impossibile e l’ho lasciato vuoto.');
  }
  const missing = NUTRIENTS.filter((x) => x.required && per100[x.key] == null).map((x) => x.label.toLowerCase());
  if (missing.length) warnings.push(`Nel catalogo mancano: ${missing.join(', ')}.`);
  if (kcalMismatch(per100) != null) warnings.push('Le kcal non tornano con i macro.');
  if (p.data_quality_errors_tags?.length) warnings.push('Il catalogo stesso segnala un errore su questo prodotto.');
  if (/^(ml|cl|l)$/i.test(p.product_quantity_unit || '')) warnings.push('È un liquido: i valori possono essere per 100 ml invece che per 100 g.');
  return { barcode: String(p.code), name, quantity: p.quantity || '', per100, complete: !missing.length, warnings: [...new Set(warnings)] };
}

export async function lookupBarcode(code, env, host) {
  const base = env.OFF_ORIGIN || 'https://world.openfoodfacts.org';
  const d = await get(`${base}/api/v3/product/${code}?lc=it&fields=${PRODUCT_FIELDS}`, host);
  return d?.product && (d.product.product_name || d.product.product_name_it || d.product.nutriments) ? fromProduct(d.product) : null;
}

/** Ricerca per nome: prima i prodotti venduti in Italia, poi tutti; davanti quelli con i dati completi. */
export async function searchProducts(q, env, host) {
  const words = q.replace(/[^\p{L}\p{N} ]+/gu, ' ').trim(); // niente simboli del linguaggio di ricerca
  if (!words) return [];
  const base = env.OFF_ORIGIN || 'https://search.openfoodfacts.org';
  const run = async (query) => (await get(`${base}/search?q=${encodeURIComponent(query)}&langs=it&page_size=20&fields=${SEARCH_FIELDS}`, host))?.hits ?? [];
  let hits = await run(`${words} countries:"en:italy"`);
  if (!hits.length) hits = await run(words);
  const list = hits.map(fromProduct).filter((p) => p.name);
  return [...list.filter((p) => p.complete), ...list.filter((p) => !p.complete)];
}
