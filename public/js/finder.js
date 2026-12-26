/** Trovare un ingrediente senza scriverne i valori: codice a barre o ricerca online. */
import { CATALOG, LIMITS } from './config.js';
import { store, catalog } from './store.js';
import { html, icon, num, sheet, toast } from './ui.js';
import { foodSheet } from './food-sheet.js';
import { scanSheet } from './scanner.js';

export const finderButtons = () => html`<div class="finder"><button type="button" class="btn" data-scan>${icon('scan-barcode')} Codice a barre</button><button type="button" class="btn" data-online>${icon('globe')} Cerca online</button></div>`;

/** Collega i due pulsanti. query() dà il testo già scritto, done(id) riceve l'ingrediente scelto o creato. */
export function onFinder(el, query, done) {
  el.addEventListener('click', async (e) => {
    const make = e.target.closest('[data-scan]') ? findByBarcode : e.target.closest('[data-online]') ? () => findOnline(query()) : null;
    const id = make && (await make());
    if (id && id !== 'deleted') done(id);
  });
}

const known = (code) => store.foods.find((f) => f.barcode === code);

/** Apre la scheda già compilata: si salva solo dopo che l'hai controllata. */
function review(p) {
  return foodSheet({
    name: p.name, per100: p.per100, barcode: p.barcode, source: CATALOG.name, warnings: p.warnings,
    intro: `Valori presi da ${CATALOG.name}, un catalogo compilato da volontari. Confrontali con l’etichetta prima di salvare.`,
  });
}

async function findByBarcode() {
  const code = await scanSheet();
  if (!code) return null;
  if (known(code)) { toast('È già tra i tuoi ingredienti'); return known(code).id; }
  const wait = sheet('Cerco il prodotto', html`<p role="status">Cerco il codice ${code}…</p>`);
  let closed = false;
  wait.addEventListener('close', () => { closed = true; });
  try {
    const p = await catalog.byBarcode(code);
    if (closed) return null;
    wait.close();
    if (p) return review(p);
    return foodSheet({ barcode: code, intro: 'Questo prodotto non è nel catalogo. Copia i valori dall’etichetta: la prossima volta basterà il codice.' });
  } catch (e) {
    if (closed) return null;
    wait.close();
    toast(e.message, { error: true });
    return foodSheet({ barcode: code, intro: 'Non sono riuscito a cercare il prodotto. Puoi copiare i valori dall’etichetta.' });
  }
}

function findOnline(q) {
  return new Promise((resolve) => {
    let picked = null;
    const d = sheet('Cerca online', html`<form role="search"><div class="searchrow"><label class="search">${icon('search')}<span class="sr">Nome del prodotto</span><input type="search" id="oq" value="${q}" placeholder="es. latte di cocco" maxlength="${LIMITS.name}" enterkeyhint="search" autocomplete="off"></label><button class="btn primary">Cerca</button></div></form>
      <p class="muted small">Prodotti confezionati da ${CATALOG.name}. Per frutta, verdura e carne fresca usa gli ingredienti che hai già.</p><div id="found" aria-live="polite"></div>`,
    { onClose: async () => resolve(picked && (known(picked.barcode)?.id ?? (await review(picked)))) });
    const box = d.querySelector('#found'), input = d.querySelector('#oq');
    let products = [], turn = 0;
    const run = async () => {
      const text = input.value.trim(), mine = ++turn;
      if (!text) return input.focus();
      input.blur();
      box.innerHTML = html`<p class="muted">Cerco “${text}”…</p>`;
      try {
        const found = await catalog.search(text);
        if (mine !== turn) return;
        products = found;
        box.innerHTML = products.length ? html`<ul class="foods">${products.map((p, i) => html`<li><button type="button" data-p="${i}"><span class="what"><strong>${p.name}</strong><span class="vars">${[p.quantity, known(p.barcode) ? 'già tra i tuoi' : !p.complete ? 'dati incompleti' : p.warnings.length ? 'da controllare' : ''].filter(Boolean).join(', ')}</span></span>${p.per100.kcal != null && html`<span class="kcal"><b>${num(p.per100.kcal)}</b><small>kcal/100 g</small></span>`}</button></li>`)}</ul>`
          : html`<p>Nessun prodotto trovato. Prova con meno parole o con la marca.</p>`;
      } catch (e) { if (mine === turn) box.innerHTML = html`<p class="error">${e.message}</p>`; }
    };
    d.querySelector('form').onsubmit = (e) => { e.preventDefault(); run(); };
    box.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) { picked = products[+b.dataset.p]; d.close(); } };
    if (q) run(); else input.focus();
  });
}
