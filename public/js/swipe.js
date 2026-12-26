/** Trascinare una scheda verso il basso per chiuderla. La usa sheet() in ui.js, quindi vale per tutte. */
const FAR = 0.3;   // quota dell'altezza oltre cui si chiude lasciando
const FAST = 0.35; // px al millisecondo: un colpo veloce basta anche se è corto
const MIN = 24;    // sotto questi px è un tremolio, non uno swipe

/** onClose() può essere asincrona e restituisce false per tenere aperta la scheda. */
export function swipeToClose(d, onClose) {
  let from = null, dragging = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const bottomSheet = matchMedia('(max-width: 599px)'); // su schermi larghi è una finestra al centro: niente swipe
  const move = (y) => { d.style.transform = y ? `translateY(${y}px)` : ''; d.style.setProperty('--pull', Math.min(1, y / d.offsetHeight)); };
  const glide = async (y) => {
    if (!still.matches) await d.animate({ transform: [d.style.transform || 'none', `translateY(${y}px)`] }, { duration: 180, easing: 'cubic-bezier(.2, .8, .2, 1)' }).finished.catch(() => {});
    move(y);
  };

  d.addEventListener('touchstart', (e) => {
    from = null;
    if (e.touches.length > 1 || !bottomSheet.matches || e.target.closest('textarea, select, input[type=range]')) return;
    const t = e.touches[0];
    from = { x: t.clientX, y: t.clientY, dy: 0, path: [], bar: !!e.target.closest('.sheet > header') };
  }, { passive: true });

  d.addEventListener('touchmove', (e) => {
    if (!from) return;
    const t = e.touches[0], dy = t.clientY - from.y, dx = t.clientX - from.x;
    if (!dragging) {
      // Dal corpo si trascina solo se è già in cima: altrimenti il dito sta scorrendo il contenuto.
      if (e.touches.length > 1 || dy <= Math.abs(dx) || !(from.bar || d.scrollTop <= 0) || !e.cancelable) { if (dy || dx) from = null; return; }
      dragging = true;
    }
    e.preventDefault();
    move(Math.max(0, dy));
    from.dy = dy;
    from.path = [...from.path.filter((p) => e.timeStamp - p.at < 100), { dy, at: e.timeStamp }]; // ultimi istanti: contano per la velocità
  }, { passive: false });

  const release = async (e) => {
    if (!dragging) return;
    const { dy, path } = from, [a, z] = [path[0], path.at(-1)];
    const speed = e.timeStamp - z.at < 100 && z.at > a.at ? (z.dy - a.dy) / (z.at - a.at) : 0; // fermarsi prima di lasciare annulla lo slancio
    dragging = false; from = null;
    const go = e.type === 'touchend' && dy > MIN && (dy > d.offsetHeight * FAR || speed > FAST);
    if (!go) return glide(0);
    if (await onClose({ before: () => glide(0) }) === false) return;
    await glide(d.offsetHeight);
    d.close();
  };
  d.addEventListener('touchend', release);
  d.addEventListener('touchcancel', release);
}
