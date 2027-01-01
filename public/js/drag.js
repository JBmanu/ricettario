/**
 * Trascinare le righe di un elenco dalla maniglia. Serve a ingredienti e passaggi.
 * Nell'elenco: [data-row] si sposta, [data-head] è il titolo di una parte, [data-locked] quello di una ricetta collegata (non accetta righe), .after resta in fondo alla sua parte.
 * La maniglia è un pulsante [data-grip]: toccata o premuta da tastiera apre le stesse mosse senza trascinare.
 */
import { partLabel, partOf, moveRow, canMove } from './parts.js';
import { html, icon, sheet } from './ui.js';

const START = 6; // px prima di considerarlo un trascinamento e non un tocco
const EDGE = { top: 130, bottom: 170, speed: 14 }; // vicino ai bordi la pagina scorre da sola

export const grip = (i, name) => html`<button type="button" class="grip" data-grip="${i}" aria-label="Sposta ${name}" aria-haspopup="dialog">${icon('grip-vertical')}</button>`;

/** onDrop(order | null): nuovo ordine [{ i, part }], null se annullato. onTap(i): maniglia toccata. */
export function dragRows(box, { onDrop, onTap }) {
  let dragged = false;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  box.addEventListener('click', (e) => {
    const g = e.target.closest('[data-grip]');
    if (g && !dragged) onTap(+g.dataset.grip);
    dragged = false;
  });

  box.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('[data-grip]');
    if (!handle || e.button) return;
    dragged = false;
    const row = handle.closest('[data-row]'), list = row.parentElement;
    const pageTop = () => list.getBoundingClientRect().top + scrollY;
    const grab = e.clientY + scrollY - pageTop() - row.offsetTop;
    let y = e.clientY, frame = 0, on = false;

    const swap = (nodes, put) => { // le altre righe scorrono al nuovo posto
      const before = nodes.map((n) => n.offsetTop);
      put();
      if (!calm.matches) nodes.forEach((n, k) => n.animate([{ transform: `translateY(${before[k] - n.offsetTop}px)` }, { transform: 'none' }], { duration: 140, easing: 'ease-out' }));
    };
    /** Si spostano sempre le altre, mai la riga in mano: toglierla dalla pagina interromperebbe il gesto. */
    const place = () => {
      const top = y + scrollY - pageTop() - grab, bottom = top + row.offsetHeight;
      for (;;) {
        const down = []; let n = row.nextElementSibling;
        while (n && !n.matches('[data-row], [data-head]')) { down.push(n); n = n.nextElementSibling; }
        if (n && bottom > n.offsetTop + n.offsetHeight / 2 && top > row.offsetTop) { swap([...down, n], () => row.before(...down, n)); continue; }
        const up = []; let p = row.previousElementSibling;
        while (p && !p.matches('[data-row], [data-head]')) { up.unshift(p); p = p.previousElementSibling; }
        if (p?.matches('[data-head]')) { // oltre il titolo: in fondo alla parte precedente, prima della sua riga finale
          up.unshift(p); let q = p.previousElementSibling;
          if (!q) p = null;
          else { while (q?.matches('.after, [data-locked]')) { up.unshift(q); q = q.previousElementSibling; } if (!q) p = null; } // le ricette collegate si saltano
        } else if (p) up.unshift(p);
        const edge = p && (p.matches('[data-head]') ? p.offsetTop + p.offsetHeight / 2 : p.offsetTop + p.offsetHeight / 2);
        if (p && top < edge && top < row.offsetTop) { swap(up, () => row.after(...up)); continue; }
        break;
      }
      row.style.transform = `translateY(${top - row.offsetTop}px)`;
    };
    const loop = () => {
      const v = y < EDGE.top ? -(EDGE.top - y) / EDGE.top : y > innerHeight - EDGE.bottom ? (y - innerHeight + EDGE.bottom) / EDGE.bottom : 0;
      if (v) scrollBy(0, Math.max(-1, Math.min(1, v)) * EDGE.speed);
      place();
      frame = requestAnimationFrame(loop);
    };
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      y = ev.clientY;
      if (on || Math.abs(y - e.clientY) < START) return;
      on = dragged = true;
      document.activeElement?.blur();
      row.classList.add('held'); list.classList.add('dragging');
      navigator.vibrate?.(15);
      loop();
    };
    const end = async (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (!on) return;
      cancelAnimationFrame(frame);
      const from = row.style.transform;
      row.style.transform = '';
      if (!calm.matches) await row.animate([{ transform: from }, { transform: 'none' }], { duration: 120, easing: 'ease-out' }).finished.catch(() => {});
      row.classList.remove('held'); list.classList.remove('dragging');
      if (ev.type === 'pointercancel') return onDrop(null);
      let part = -1;
      const order = [];
      for (const n of list.children) { if (n.matches('[data-head], [data-locked]')) part++; else if (n.matches('[data-row]')) order.push({ i: +n.dataset.row, part: Math.max(0, part) }); }
      onDrop(order);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    handle.setPointerCapture?.(e.pointerId);
  });
}

/** Le stesse mosse senza trascinare. done(i) riceve la nuova posizione. */
export function moveSheet({ title, parts, rows, i, done }) {
  const others = parts.map((_, k) => k).filter((k) => !parts[k].source_id && k !== partOf(parts, rows[i]));
  const d = sheet(title, html`<div class="menu"><button type="button" data-dir="-1" ${canMove(parts, rows, i, -1) ? '' : 'disabled'}>${icon('arrow-up')} Sposta su</button><button type="button" data-dir="1" ${canMove(parts, rows, i, 1) ? '' : 'disabled'}>${icon('arrow-down')} Sposta giù</button>
    ${others.map((k) => html`<button type="button" data-to="${k}">${icon('corner-down-right')} Metti in “${partLabel(parts, k)}”</button>`)}</div><p class="muted small">Puoi anche tenere premuta la maniglia e trascinare.</p>`);
  d.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dir], [data-to]');
    if (!b) return;
    const { dir, to } = b.dataset;
    d.close();
    done(moveRow(parts, rows, i, to != null ? { to: +to } : { dir: +dir }));
  });
}
