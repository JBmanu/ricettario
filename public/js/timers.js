/** Timer di cucina: anche più di uno insieme. Si salva l'ora di fine, quindi restano giusti anche se ricarichi o cambi app. */
import { TIMER } from './config.js';
import { local } from './store.js';
import { html, newId, sheet } from './ui.js';

const KEY = 'timer';
const all = () => local.get(KEY) || [];
const save = (list) => { local.set(KEY, list); document.dispatchEvent(new Event('timers-changed')); watch(); };

export const timersFor = (recipeId) => all().filter((t) => t.recipe_id === recipeId).sort((a, b) => a.end - b.end);
export const secondsLeft = (t) => Math.max(0, Math.ceil((t.end - Date.now()) / 1000));
/** 75 → "1:15", 3675 → "1:01:15" */
export const clock = (s) => [...(s >= 3600 ? [Math.floor(s / 3600), String(Math.floor((s % 3600) / 60)).padStart(2, '0')] : [Math.floor(s / 60)]), String(s % 60).padStart(2, '0')].join(':');

/** t: { recipe_id, step, label, dish, minutes } */
export function startTimer({ minutes, ...t }) {
  unlockSound(); // il browser permette il suono solo se parte da un tocco
  save([...all().filter((x) => !(x.recipe_id === t.recipe_id && x.step === t.step)), { ...t, id: newId(), end: Date.now() + minutes * 60000 }]);
}
export const stopTimer = (id) => save(all().filter((t) => t.id !== id));
export const stopTimersOf = (recipeId) => save(all().filter((t) => t.recipe_id !== recipeId));

/* ---------- Suono: generato dal telefono, nessun file da scaricare ---------- */
let audio = null;
function unlockSound() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iPhone: suona anche con la levetta su silenzioso
    audio ??= new AudioContext();
    audio.resume();
  } catch { /* senza suono resta l'avviso a schermo */ }
}
function beep() {
  navigator.vibrate?.([200, 100, 200]);
  if (audio?.state !== 'running') return;
  for (const at of [0, 0.25, 0.5]) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + 0.22);
  }
}

function alarm(t) {
  let again = false;
  const late = Math.floor((Date.now() - t.end) / 60000);
  beep();
  const loop = setInterval(beep, 1500), quiet = setTimeout(() => clearInterval(loop), TIMER.ring * 1000);
  const d = sheet('Tempo scaduto', html`<p class="alarm"><strong>${t.label}</strong><br>${t.dish}, passaggio ${t.step + 1}${late ? `. Scaduto da ${late} min` : ''}</p>
    <div class="actions"><button type="button" class="btn" data-more>Altri ${TIMER.more} min</button><button type="button" class="btn primary" data-close>Ferma</button></div>`,
  { onClose: () => { clearInterval(loop); clearTimeout(quiet); if (again) startTimer({ recipe_id: t.recipe_id, step: t.step, label: t.label, dish: t.dish, minutes: TIMER.more }); } });
  d.querySelector('[data-more]').onclick = () => { again = true; d.close(); };
}

let ticking = null;
/** Controlla i timer solo finché ce n'è almeno uno. */
export function watch() {
  const tick = () => {
    const list = all(), over = list.filter((t) => t.end <= Date.now());
    if (over.length) { save(list.filter((t) => t.end > Date.now())); over.forEach(alarm); }
    document.dispatchEvent(new Event('timers-tick'));
  };
  if (all().length && !ticking) ticking = setInterval(tick, 500);
  else if (!all().length && ticking) { clearInterval(ticking); ticking = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) audio?.resume().catch(() => {}); });
