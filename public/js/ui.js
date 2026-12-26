import { APP } from './config.js';
import { norm } from './domain.js';
import { swipeToClose } from './swipe.js';

/* ---------- HTML sicuro: html`` protegge da solo ogni valore inserito ---------- */
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const out = (v) => v == null || v === false || v === true ? '' : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(out).join('') : String(v).replace(/[&<>"']/g, (c) => ESC[c]);
export const html = (s, ...v) => new Safe(s.reduce((a, p, i) => a + out(v[i - 1]) + p));
export const icon = (name, cls = '') => html`<svg class="i ${cls}" aria-hidden="true"><use href="/icons/sprite.svg#${name}"/></svg>`;

/* ---------- Pezzi di pagina riusati ---------- */
export const searchBar = ({ id, label, placeholder, value = '', button }) => html`<div class="searchbar">
  <label class="search">${icon('search')}<span class="sr">${label}</span><input type="search" id="${id}" placeholder="${placeholder}" value="${value}" enterkeyhint="search" autocomplete="off"></label>${button}</div>`;
export function onSearch(input, fn) {
  input.addEventListener('input', () => fn(input.value));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); }); // chiude la tastiera
}
/** Filtro di ricerca: tutte le parole, in qualsiasi ordine, senza badare agli accenti. */
export const matcher = (q) => { const words = norm(q).split(' '); return (text) => words.every((w) => norm(text).includes(w)); };
export const message = (text, action) => html`<div class="boot"><img src="/icons/icon-192.png" alt="" width="96" height="96"><p>${text}</p>${action}</div>`;
export const chip = ({ label, small, on, attrs, disabled }) => html`<button type="button" class="chip ${on ? 'on' : ''}" ${attrs} ${on == null ? '' : html`aria-pressed="${String(!!on)}"`} ${disabled ? 'disabled' : ''}>${label}${small != null ? html` <small>${small}</small>` : ''}</button>`;
export const chipGroup = (legend, chips, extra) => html`<fieldset class="group"><legend>${legend}</legend><div class="chips">${chips}${extra}</div></fieldset>`;
/** Segno di spunta grande, facile da toccare con le mani occupate. */
export const checkRow = ({ attrs, checked, label, small, value }) => html`<li><label class="check"><input type="checkbox" ${attrs} ${checked ? 'checked' : ''}><span class="what"><span>${label}</span>${small && html`<small>${small}</small>`}</span>${value && html`<b>${value}</b>`}</label></li>`;
export const macroDot = (n) => html`<i class="dot m-${n.key}"></i>`;

/* ---------- Testi e numeri ---------- */
const fmts = {};
export const num = (v, dec = 0) => (fmts[dec] ??= new Intl.NumberFormat(APP.locale, { maximumFractionDigits: dec })).format(v);
/** 1250 → "1,25 kg", 300 → "300 g" */
export const weight = (g) => (g >= 1000 ? `${num(g / 1000, 2)} kg` : `${num(g, g < 10 ? 1 : 0)} g`);
/** Numero da mettere in un campo: 12.5 → "12,5", assente → "". */
export const decimal = (v) => (v == null ? '' : String(v).replace('.', ','));
export const byName = (a, b) => a.name.localeCompare(b.name, APP.lang);
export const pieces = (food, g) => (food.piece_g ? Math.round((g / food.piece_g) * 2) / 2 : 0);
export const longDate = (d) => new Date(`${d}T12:00`).toLocaleDateString(APP.locale, { day: 'numeric', month: 'long', year: 'numeric' });
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');

/* ---------- Avvisi ---------- */
let toastTimer;
export function toast(message, { action, onAction, error } = {}) {
  const el = document.getElementById('toast');
  el.innerHTML = html`<div class="toast ${error ? 'is-error' : ''}"><span>${message}</span>${action && html`<button type="button">${action}</button>`}</div>`;
  // Dentro una finestra aperta l'avviso deve stare in primo piano.
  if (el.showPopover) { el.popover = 'manual'; try { el.hidePopover(); } catch { /* già chiuso */ } el.showPopover(); }
  clearTimeout(toastTimer);
  const close = () => { el.innerHTML = ''; try { el.hidePopover?.(); } catch { /* già chiuso */ } };
  el.querySelector('button')?.addEventListener('click', () => { close(); onAction(); });
  toastTimer = setTimeout(close, action || error ? 7000 : 3500);
}

/* ---------- Finestre dal basso ---------- */
/**
 * Si chiude con la X, toccando fuori, con Esc o trascinandola giù. `guard: true` per le schede dove si scrive:
 * se hai cambiato qualcosa chiede prima di buttarlo via. "Annulla" ([data-close]) invece chiude subito, perché è una scelta esplicita.
 */
export function sheet(title, body, { onClose, guard } = {}) {
  const d = document.createElement('dialog');
  d.className = 'sheet';
  d.setAttribute('aria-label', title);
  d.innerHTML = html`<header><h2>${title}</h2><button type="button" class="icon-btn" data-x aria-label="Chiudi">${icon('x')}</button></header><div class="sheet-body">${body}</div>`;
  document.body.append(d);
  let changed = false, asking = false;
  if (guard) {
    const touched = () => { changed = true; };
    for (const ev of ['input', 'change']) d.addEventListener(ev, touched, true);
    d.addEventListener('click', (e) => { if (e.target.closest('[aria-pressed], [data-unrate]')) touched(); }, true);
  }
  /** true se si può chiudere */
  const leave = async ({ before } = {}) => {
    if (!changed) return true;
    if (asking) return false;
    asking = true;
    await before?.();
    const yes = await confirmSheet('Uscire senza salvare?', 'Quello che hai cambiato qui andrà perso.', 'Esci', 'Continua');
    asking = false;
    return yes;
  };
  const close = async () => { if (await leave()) d.close(); };
  d.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) d.close(); else if (e.target === d || e.target.closest('[data-x]')) close(); });
  d.addEventListener('cancel', (e) => { if (changed && e.target === d) { e.preventDefault(); close(); } });
  swipeToClose(d, leave);
  d.addEventListener('close', () => { d.remove(); onClose?.(); });
  d.showModal();
  return d;
}
export const closeSheets = () => document.querySelectorAll('dialog[open]').forEach((d) => d.close());

export function confirmSheet(title, message, action, cancel = 'Annulla') {
  return new Promise((resolve) => {
    let yes = false;
    const d = sheet(title, html`<p>${message}</p><div class="actions"><button type="button" class="btn" data-close>${cancel}</button><button type="button" class="btn danger" data-yes>${action}</button></div>`, { onClose: () => resolve(yes) });
    d.querySelector('[data-yes]').onclick = () => { yes = true; d.close(); };
  });
}

/** Chiede conferma, elimina e avvisa: stesso comportamento per ricette, ingredienti e tag. */
export async function confirmDelete({ title, message: text, run, done }) {
  if (!(await confirmSheet(title, text, 'Elimina'))) return false;
  try { await run(); toast(done); return true; } catch (e) { toast(e.message, { error: true }); return false; }
}

/** Esegue un salvataggio bloccando il pulsante, così non parte due volte. */
export async function busy(btn, fn) {
  if (btn.disabled) return;
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  if (btn.dataset.busy) btn.textContent = btn.dataset.busy;
  try { return await fn(); }
  catch (e) { toast(e.message, { error: true }); }
  finally { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = label; }
}

/**
 * Campo con suggerimenti (tastiera compresa).
 * options(testo) → [{ label, hint, create?, value }], pick(opzione).
 */
export function combobox(input, { options, pick, enterPicks = true }) {
  const list = document.createElement('ul');
  list.className = 'suggest';
  list.id = `${input.id}-list`;
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  input.after(list);
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': list.id, 'aria-expanded': 'false', autocomplete: 'off' })) input.setAttribute(k, v);
  let items = [], active = -1;
  const mark = (i) => {
    active = i;
    [...list.children].forEach((li, n) => li.setAttribute('aria-selected', n === i));
    if (i >= 0) { input.setAttribute('aria-activedescendant', list.children[i].id); list.children[i].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  };
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); mark(-1); };
  const open = () => {
    items = options(input.value.trim());
    list.innerHTML = html`${items.map((o, i) => html`<li role="option" id="${list.id}-${i}" data-i="${i}" class="${o.create ? 'create' : ''}">${o.create && icon('plus')}<span>${o.label}</span>${o.hint && html`<small>${o.hint}</small>`}</li>`)}`;
    list.hidden = !items.length;
    input.setAttribute('aria-expanded', String(!!items.length));
    // Su schermi piccoli l'elenco finirebbe sotto la tastiera: porta il campo in alto.
    if (items.length && list.getBoundingClientRect().bottom > (visualViewport?.height ?? innerHeight) - 90) input.scrollIntoView({ block: 'start' });
    mark(enterPicks && input.value.trim() && items.length ? 0 : -1);
  };
  const choose = (i) => { const o = items[i]; close(); if (o) pick(o); };
  input.addEventListener('focus', open);
  input.addEventListener('input', open);
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) close(); }, 120));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) return open();
      const n = items.length;
      if (n) mark((active + (e.key === 'ArrowDown' ? 1 : active < 0 ? 0 : -1) + n) % n);
    } else if (e.key === 'Enter') { e.preventDefault(); if (!list.hidden && active >= 0) choose(active); }
    else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
  });
  list.addEventListener('pointerdown', (e) => e.preventDefault()); // non perdere il focus prima del click
  list.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) choose(+li.dataset.i); });
}
