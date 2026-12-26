/** Quantità di una ricetta: la stessa logica per pagina, spesa e cucina. `factor` 1 = le dosi scritte nella ricetta. */
import { LIMITS } from './config.js';
import { count } from './domain.js';
import { html, icon, num } from './ui.js';

const DOSES = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 8, 10]; // solo per le ricette senza numero di persone

export const servingsLabel = (r, factor) => (r.people ? count(Math.round(factor * r.people), 'persona', 'persone') : `dosi ×${num(factor, 2)}`);

export function stepFactor(r, factor, dir) {
  if (r.people) return Math.max(1, Math.min(LIMITS.parts, Math.round(factor * r.people) + dir)) / r.people;
  const i = DOSES.findIndex((d) => d >= factor - 0.001);
  return DOSES[Math.max(0, Math.min(DOSES.length - 1, (i < 0 ? DOSES.length - 1 : i) + dir))];
}

/** Pulsanti − e +; chi lo usa ascolta [data-serve="-1|1"]. */
export const servingsStepper = (r, factor, attrs) => html`<div class="stepper wide" role="group" aria-label="Per quante persone" ${attrs}>
  <button type="button" data-serve="-1" aria-label="Di meno">${icon('minus')}</button><output aria-live="polite">${servingsLabel(r, factor)}</output><button type="button" data-serve="1" aria-label="Di più">${icon('plus')}</button></div>`;
