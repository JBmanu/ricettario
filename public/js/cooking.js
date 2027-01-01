/** Modalità cucina: sessione in corso e ingredienti nominati in un passaggio (test in /test). */
import { norm } from './domain.js';

const VAGUE = new Set(['fresco', 'fresca', 'freschi', 'intero', 'intera', 'intere', 'secco', 'secca', 'secchi', 'secche', 'crudo', 'cruda', 'cotto', 'cotta', 'bianco', 'bianca', 'liquida', 'bevanda', 'polvere', 'comune', 'extravergine', 'vaccina', 'magra', 'senza', 'pelle', 'lessati', 'sgocciolato', 'naturale', 'semi', 'sott', 'amaro', 'parzialmente', 'scremato', 'integrale', 'fino', 'birra']);

/** Ingredienti citati nel testo: confronta le parole senza badare a singolare e plurale. */
export function mentioned(step, foods) {
  const text = ` ${norm(step).replace(/[^a-z0-9]+/g, ' ')} `;
  return foods.filter((f) => norm(f.name).split(/[^a-z]+/).some((w) => w.length > 3 && !VAGUE.has(w) && new RegExp(` ${w.slice(0, -1)}[a-z]{0,2} `).test(text)));
}

/** Divide un testo in passaggi, uno per riga, togliendo numeri ed elenchi puntati. keepLast: tiene l'ultima riga anche se vuota. */
export function splitSteps(text, { keepLast } = {}) {
  const lines = String(text).split(/\r?\n/).map((s) => s.replace(/^\s*(?:\d{1,2}[.)]\s+|[-•*]\s+)/, '').trim());
  const out = lines.filter((s, i) => s || (keepLast && i === lines.length - 1 && lines.some(Boolean)));
  return out.length ? out : [''];
}

/** Campi del modulo → passaggio; `read` traduce i numeri. */
export const toStep = (s, read) => ({ text: s.text.trim(), method_id: s.method_id || null, part: s.part, temp: read(s.temp), minutes: read(s.minutes) });

/** 90 → "1 h 30 min", 2.5 → "2 min 30 s" */
export function duration(minutes) {
  const s = Math.round(minutes * 60), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return [h && `${h} h`, m && `${m} min`, !h && s % 60 && `${s % 60} s`].filter(Boolean).join(' ');
}
/** "Forno, 180 °C, 35 min", con quello che c'è. */
export const stepInfo = (s, tagById) => [tagById.get(s.method_id)?.name, s.temp && `${String(s.temp).replace('.', ',')} °C`, s.minutes && duration(s.minutes)].filter(Boolean).join(', ');
