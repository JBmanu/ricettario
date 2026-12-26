/** Modalità cucina: sessione in corso e ingredienti nominati in un passaggio (test in /test). */
import { norm } from './domain.js';

const VAGUE = new Set(['fresco', 'fresca', 'freschi', 'intero', 'intera', 'intere', 'secco', 'secca', 'secchi', 'secche', 'crudo', 'cruda', 'cotto', 'cotta', 'bianco', 'bianca', 'liquida', 'bevanda', 'polvere', 'comune', 'extravergine', 'vaccina', 'magra', 'senza', 'pelle', 'lessati', 'sgocciolato', 'naturale', 'semi', 'sott', 'amaro', 'parzialmente', 'scremato', 'integrale', 'fino', 'birra']);

/** Ingredienti citati nel testo: confronta le parole senza badare a singolare e plurale. */
export function mentioned(step, foods) {
  const text = ` ${norm(step).replace(/[^a-z0-9]+/g, ' ')} `;
  return foods.filter((f) => norm(f.name).split(/[^a-z]+/).some((w) => w.length > 3 && !VAGUE.has(w) && new RegExp(` ${w.slice(0, -1)}[a-z]{0,2} `).test(text)));
}

export const stepsOf = (r) => r.steps.split('\n').map((s) => s.trim()).filter(Boolean);
