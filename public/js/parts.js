/** Parti di una ricetta: raggruppare per mostrarle, riordinare nel modulo (test in /test). */

/** Ricetta salvata → gruppi da mostrare. Senza parti c'è un solo gruppo senza nome. `n` è il numero nell'elenco completo. */
export function partsOf(r) {
  const own = (list, i) => list.map((x, n) => ({ ...x, n })).filter((x) => (x.part || 0) === i);
  return (r.parts.length ? r.parts : [{ name: '' }]).map((p, i) => ({ ...p, ingredients: own(r.ingredients, i), steps: own(r.steps, i) }));
}

/* ---------- Nel modulo: parts = [{ id, name, source_id?, grams? }], ogni riga ha part = id ----------
   Una parte con source_id è una ricetta collegata: non contiene righe sue. */
const own = (p) => !p.source_id;
/** Numero della prima parte che può contenere righe, -1 se non c'è. */
export const firstOwn = (parts) => parts.findIndex(own);
export const partLabel = (parts, i) => parts[i].name.trim() || `Parte ${i + 1}`;
export const partOf = (parts, row) => { const i = parts.findIndex((p) => p.id === row.part); return i >= 0 ? i : Math.max(0, firstOwn(parts)); };

/** Tiene le righe nell'ordine delle parti, senza toccare l'ordine interno. */
export function sortByPart(parts, rows) {
  rows.splice(0, rows.length, ...rows.map((x, n) => [x, n]).sort(([a, i], [b, j]) => partOf(parts, a) - partOf(parts, b) || i - j).map(([x]) => x));
}

/** Nuovo ordine dopo un trascinamento: order = [{ i: riga di prima, part: numero della parte }]. */
export function reorder(parts, rows, order) {
  const next = order.map(({ i, part }) => { if (parts.length) rows[i].part = parts[part].id; return rows[i]; });
  rows.splice(0, rows.length, ...next);
}

/** Sposta una riga su o giù dentro la sua parte, oppure in fondo a un'altra (to = numero). Restituisce la nuova posizione. */
export function moveRow(parts, rows, i, { dir, to }) {
  const row = rows[i];
  if (to != null) { row.part = parts[to].id; rows.push(...rows.splice(i, 1)); sortByPart(parts, rows); } else if (canMove(parts, rows, i, dir)) rows.splice(i + dir, 0, ...rows.splice(i, 1));
  return rows.indexOf(row);
}
export const canMove = (parts, rows, i, dir) => !!rows[i + dir] && partOf(parts, rows[i + dir]) === partOf(parts, rows[i]);

/** Toglie una parte: quello che conteneva passa alla più vicina che può tenerlo. Con una sola parte rimasta la ricetta torna unica. */
export function dropPart(parts, i, ...lists) {
  const gone = parts[i].id, heir = (parts.slice(0, i).findLast(own) || parts.slice(i + 1).find(own))?.id;
  for (const rows of lists) for (const x of rows) if (x.part === gone) x.part = heir;
  parts.splice(i, 1);
  if (parts.length === 1 && own(parts[0])) parts.length = 0;
}

/** Falso se togliendola si perderebbero righe: nessun'altra parte può tenerle. */
export const canDrop = (parts, i, ...lists) => !own(parts[i]) || parts.some((p, k) => k !== i && own(p)) || !lists.some((rows) => rows.some((x) => partOf(parts, x) === i && (x.food_id || x.text?.trim())));
