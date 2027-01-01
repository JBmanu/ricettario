/** I passaggi nel modulo: testo più, se serve, metodo di cottura, gradi e minuti. */
import { TAG_KINDS, LIMITS } from './config.js';
import { parseNum } from './domain.js';
import { splitSteps, stepInfo, duration, toStep } from './cooking.js';
import { store, actions } from './store.js';
import { html, icon, decimal, newId, sheet, busy } from './ui.js';
import { findTag, tagsOf } from './tags.js';

const METHODS = TAG_KINDS.find((k) => k.fromSteps);
const blank = () => ({ text: '', method_id: '', temp: '', minutes: '' });
/** Dal passaggio salvato ai campi del modulo. */
export const editable = (s) => ({ text: s.text, method_id: s.method_id || '', temp: decimal(s.temp), minutes: decimal(s.minutes) });
const empty = (s) => !s.text.trim() && !s.method_id && !s.temp.trim() && !s.minutes.trim();

function newMethod() {
  return new Promise((resolve) => {
    let id = null;
    const d = sheet('Nuovo metodo', html`<form novalidate><label class="field"><span>Nome</span><input id="nm" maxlength="${LIMITS.tag}" placeholder="es. Montare, Affumicatura" autocomplete="off"></label><p class="error" id="nm-err" role="alert"></p>
      <div class="actions"><button type="button" class="btn" data-close>Annulla</button><button class="btn primary" data-busy="Salvo…">Aggiungi</button></div></form>`, { onClose: () => resolve(id) });
    const input = d.querySelector('#nm');
    input.focus();
    d.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) { d.querySelector('#nm-err').textContent = 'Scrivi il nome del metodo.'; return input.focus(); }
      busy(d.querySelector('.primary'), async () => {
        const known = findTag(METHODS.id, name), fresh = known?.id || newId();
        if (!known) await actions.saveTag(fresh, { kind: METHODS.id, name });
        id = fresh;
        d.close();
      });
    };
  });
}

/** Disegna l'editor in `box`. `steps` viene modificato sul posto: è lo stesso elenco della bozza. */
export function stepsEditor(box, steps, onChange) {
  const open = new Set(); // passaggi con i campi della cottura aperti
  if (!steps.length) steps.push(blank());
  const at = (attr, i) => box.querySelector(`[data-${attr}="${i}"]`);
  const grow = (t) => { if (!CSS.supports('field-sizing', 'content')) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 3}px`; } };
  const label = (s) => stepInfo(toStep(s, parseNum), store.tagById) || 'Cottura e tempo';
  const hint = (s) => { const m = parseNum(s.minutes); return m >= 60 ? `= ${duration(m)}` : ''; };

  const paint = () => {
    box.innerHTML = html`<ol class="edit-steps">${steps.map((s, i) => html`<li>
      <span class="n" aria-hidden="true">${i + 1}</span><textarea data-st="${i}" rows="2" maxlength="${LIMITS.step}" aria-label="Passaggio ${i + 1}" aria-describedby="steps-err" placeholder="${i ? '' : 'es. Rosola il guanciale'}">${s.text}</textarea>
      <div class="tools"><button type="button" class="chip ${label(s) === 'Cottura e tempo' ? '' : 'on'}" data-heat="${i}" aria-expanded="${String(open.has(s))}">${icon(label(s) === 'Cottura e tempo' ? 'plus' : 'timer')}<span>${label(s)}</span></button>
        ${steps.length > 1 && html`<button type="button" class="icon-btn" data-up="${i}" aria-label="Sposta su il passaggio ${i + 1}" ${i ? '' : 'disabled'}>${icon('arrow-up')}</button><button type="button" class="icon-btn" data-down="${i}" aria-label="Sposta giù il passaggio ${i + 1}" ${i < steps.length - 1 ? '' : 'disabled'}>${icon('arrow-down')}</button><button type="button" class="icon-btn" data-drop="${i}" aria-label="Togli il passaggio ${i + 1}">${icon('x')}</button>`}</div>
      ${open.has(s) && html`<div class="heat-edit"><label class="field"><span>Metodo</span><select data-method="${i}"><option value="">Nessuno</option>${tagsOf(METHODS).map((t) => html`<option value="${t.id}" ${t.id === s.method_id ? 'selected' : ''}>${t.name}</option>`)}<option value="+">Nuovo metodo…</option></select></label>
        <label class="field"><span>Gradi</span><span class="unit"><input inputmode="decimal" data-temp="${i}" value="${s.temp}" autocomplete="off"><em>°C</em></span></label>
        <label class="field"><span>Minuti</span><span class="unit"><input inputmode="decimal" data-minutes="${i}" value="${s.minutes}" autocomplete="off"><em>min</em></span></label><p class="help">${hint(s)}</p></div>`}</li>`)}</ol>
      <button type="button" class="btn" data-addstep>${icon('plus')} Aggiungi passaggio</button>`;
    box.querySelectorAll('textarea').forEach(grow);
  };
  const focus = (i, pos) => { const t = at('st', i); t.focus(); t.setSelectionRange(pos ?? t.value.length, pos ?? t.value.length); };
  const relabel = (i) => {
    const b = at('heat', i), text = label(steps[i]), set = text !== 'Cottura e tempo';
    b.classList.toggle('on', set);
    b.innerHTML = html`${icon(set ? 'timer' : 'plus')}<span>${text}</span>`;
    const h = b.closest('li').querySelector('.heat-edit .help');
    if (h) h.textContent = hint(steps[i]);
  };

  box.addEventListener('input', (e) => {
    const { st, temp, minutes } = e.target.dataset;
    if (st) {
      const i = +st;
      steps[i].text = e.target.value;
      if (e.target.value.includes('\n')) { // Invio, o testo incollato su più righe: diventano altri passaggi
        const parts = splitSteps(e.target.value, { keepLast: true });
        steps[i].text = parts[0];
        steps.splice(i + 1, 0, ...parts.slice(1).map((text) => ({ ...blank(), text })));
        paint();
        focus(i + parts.length - 1, parts.length === 2 ? 0 : undefined);
      } else grow(e.target);
    } else if (temp || minutes) { steps[+(temp ?? minutes)][temp ? 'temp' : 'minutes'] = e.target.value; relabel(+(temp ?? minutes)); }
    onChange();
  });
  box.addEventListener('change', async (e) => {
    const i = e.target.dataset.method;
    if (!i) return;
    const s = steps[+i];
    if (e.target.value === '+') { e.target.value = s.method_id; const id = await newMethod(); if (!id) return; s.method_id = id; paint(); at('method', steps.indexOf(s)).focus(); } else { s.method_id = e.target.value; relabel(+i); }
    onChange();
  });
  box.addEventListener('keydown', (e) => {
    const i = Number(e.target.dataset.st);
    if (e.key !== 'Backspace' || !(i > 0) || e.target.value || !empty(steps[i])) return;
    e.preventDefault(); // cancellare in un passaggio vuoto torna al precedente
    steps.splice(i, 1); paint(); focus(i - 1); onChange();
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { heat, up, down, drop } = b.dataset;
    if ('addstep' in b.dataset) { steps.push(blank()); paint(); focus(steps.length - 1); }
    else if (heat) { const s = steps[+heat]; open.has(s) ? open.delete(s) : open.add(s); paint(); (at('method', heat) || at('heat', heat)).focus(); return; }
    else if (up || down) {
      const i = +(up ?? down), to = i + (up ? -1 : 1);
      steps.splice(to, 0, ...steps.splice(i, 1)); paint();
      const again = at(up ? 'up' : 'down', to); (again.disabled ? at(up ? 'down' : 'up', to) : again).focus();
    } else if (drop) { box.dispatchEvent(new CustomEvent('step-removed', { detail: { i: +drop, step: steps.splice(+drop, 1)[0], undo: (x) => { steps.splice(x.i, 0, x.step); paint(); onChange(); } } })); paint(); } else return;
    onChange();
  });
  paint();
  return {
    /** Toglie i passaggi lasciati vuoti e restituisce gli altri, pronti per le regole di domain.js. */
    value(read) {
      const keep = steps.filter((s) => !empty(s));
      if (keep.length !== steps.length) { steps.splice(0, steps.length, ...(keep.length ? keep : [blank()])); paint(); }
      return keep.map((s) => toStep(s, read));
    },
    /** Apre i campi della cottura del passaggio i, per mostrare un errore. */
    reveal(i) { open.add(steps[i]); paint(); },
  };
}
