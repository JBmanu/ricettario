/** Parti di una ricetta: raggruppare per mostrarle, riordinare nel modulo (test in /test). */

/** Ricetta salvata → gruppi da mostrare. Senza parti c'è un solo gruppo senza nome. `n` è il numero nell'elenco completo. */
export function partsOf(r) {
  const own = (list, i) => list.map((x, n) => ({ ...x, n })).filter((x) => (x.part || 0) === i);
  return (r.parts.length ? r.parts : [{ name: '' }]).map((p, i) => ({ name: p.name, ingredients: own(r.ingredients, i), steps: own(r.steps, i) }));
}

/* ---------- Nel modulo: parts = [{ id, name }], ogni riga ha part = id ---------- */
export const partLabel = (parts, i) => parts[i].name.trim() || `Parte ${i + 1}`;
export const partOf = (parts, row) => Math.max(0, parts.findIndex((p) => p.id === row.part));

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

/** Toglie una parte: quello che conteneva passa alla precedente (o alla successiva). Con una sola parte rimasta la ricetta torna unica. */
export function dropPart(parts, i, ...lists) {
  const heir = parts[i ? i - 1 : 1]?.id, gone = parts[i].id;
  for (const rows of lists) for (const x of rows) if (x.part === gone) x.part = heir;
  parts.splice(i, 1);
  if (parts.length === 1) parts.length = 0;
}
