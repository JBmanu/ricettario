/** Tutto quello che riguarda scegliere e creare tag: lo usano il modulo, la pagina della ricetta e "Altro". */
import { TAG_KINDS, LIMITS } from './config.js';
import { norm, sameName } from './domain.js';
import { store } from './store.js';
import { html, icon, byName, chip, chipGroup } from './ui.js';

const same = (t, kind, name) => t.kind === kind && sameName(t.name, name);
export const findTag = (kind, name) => store.tags.find((t) => same(t, kind, name));

/** Un gruppo di tag con in fondo il campo per crearne uno nuovo. `toChip` disegna il singolo tag. */
export const tagGroup = (kind, tags, toChip) => chipGroup(kind.label, tags.map(toChip), html`<span class="newtag">
  <input data-newtag="${kind.id}" placeholder="${kind.add}" aria-label="${kind.label}: ${kind.add}" maxlength="${LIMITS.tag}" autocomplete="off" enterkeyhint="done">
  <button type="button" class="icon-btn" data-addtag="${kind.id}" aria-label="Aggiungi a ${kind.label}">${icon('plus')}</button></span>`);

export const tagsOf = (kind) => store.tags.filter((t) => t.kind === kind.id).sort(byName);

/** Collega Invio e "+" dei campi "nuovo tag": chiama add(gruppo, nome) e rimette il cursore nel campo. */
export function onNewTag(box, add) {
  const submit = async (kind) => {
    const name = box.querySelector(`[data-newtag="${kind}"]`).value.trim();
    if (name) await add(kind, name);
    box.querySelector(`[data-newtag="${kind}"]`)?.focus();
  };
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.newtag) { e.preventDefault(); submit(e.target.dataset.newtag); } });
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-addtag]'); if (b) submit(b.dataset.addtag); });
}

/** Selettore completo dentro `box`. Restituisce { value() } con i tag scelti come [{ kind, name }]. */
export function tagPicker(box, initial, onChange = () => {}) {
  let chosen = [...initial];
  const has = (kind, name) => chosen.some((t) => same(t, kind, name));
  const add = (kind, name) => { if (!has(kind, name)) { chosen.push({ kind, name: findTag(kind, name)?.name || name }); onChange(chosen); } };
  const paint = () => {
    box.innerHTML = html`${TAG_KINDS.filter((k) => !k.fromSteps).map((k) => {
      const known = tagsOf(k), fresh = chosen.filter((t) => t.kind === k.id && !findTag(k.id, t.name));
      return tagGroup(k, [...known, ...fresh], (t) => chip({ label: t.name, on: has(k.id, t.name), attrs: html`data-tk="${k.id}" data-tn="${t.name}"` }));
    })}`;
  };
  onNewTag(box, (kind, name) => { add(kind, name); paint(); });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tk]');
    if (!b) return;
    const { tk, tn } = b.dataset;
    if (has(tk, tn)) { chosen = chosen.filter((t) => !same(t, tk, tn)); onChange(chosen); } else add(tk, tn);
    b.classList.toggle('on', has(tk, tn));
    b.setAttribute('aria-pressed', String(has(tk, tn)));
  });
  paint();
  return {
    value() {
      // Un tag scritto ma non confermato conta lo stesso.
      box.querySelectorAll('[data-newtag]').forEach((i) => { if (norm(i.value)) add(i.dataset.newtag, i.value.trim()); });
      return chosen;
    },
  };
}
