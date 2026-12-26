/** Lettore di codici a barre con la fotocamera. Le immagini restano sul telefono. */
import { validBarcode } from './domain.js';
import { html, icon, sheet } from './ui.js';

const FORMATS = ['ean_13', 'ean_8', 'upc_a'];
let detector;

/** Usa il lettore del telefono se c'è (Android), altrimenti ne carica uno incluso nell'app (iPhone). */
async function getDetector() {
  if (detector) return detector;
  if ('BarcodeDetector' in globalThis && (await globalThis.BarcodeDetector.getSupportedFormats().catch(() => [])).includes('ean_13')) {
    return (detector = new globalThis.BarcodeDetector({ formats: FORMATS }));
  }
  if (!globalThis.BarcodeDetectionAPI) {
    await new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = '/vendor/barcode-detector.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('lettore')); };
      document.head.append(s);
    });
  }
  const { BarcodeDetector, prepareZXingModule } = globalThis.BarcodeDetectionAPI;
  prepareZXingModule({ overrides: { locateFile: (file, prefix) => (file.endsWith('.wasm') ? `/vendor/${file}` : prefix + file) } });
  return (detector = new BarcodeDetector({ formats: FORMATS }));
}

/** Apre la fotocamera e restituisce il codice letto (o scritto a mano), oppure null. */
export function scanSheet() {
  return new Promise((resolve) => {
    let code = null, stream = null, open = true;
    const d = sheet('Inquadra il codice', html`<div class="camera"><video playsinline muted aria-label="Immagine della fotocamera"></video><div class="aim" aria-hidden="true"></div></div>
      <p class="hint" role="status">Accendo la fotocamera…</p>
      <form novalidate><label class="field"><span>Oppure scrivi il numero sotto le barre</span><input id="code" inputmode="numeric" maxlength="14" autocomplete="off" aria-describedby="code-err"></label><p class="error" id="code-err" role="alert"></p>
        <div class="actions"><button type="button" class="btn" data-torch hidden aria-pressed="false">${icon('flashlight')} Luce</button><button class="btn primary">Cerca il numero</button></div></form>`,
    { onClose: () => { open = false; stream?.getTracks().forEach((t) => t.stop()); resolve(code); } });
    const $ = (s) => d.querySelector(s), say = (t) => { $('.hint').textContent = t; };
    const found = (c) => { code = c; navigator.vibrate?.(60); d.close(); };

    $('form').onsubmit = (e) => {
      e.preventDefault();
      const c = $('#code').value.replace(/\D/g, '');
      if (validBarcode(c)) return found(c);
      $('#code').setAttribute('aria-invalid', 'true');
      $('#code-err').textContent = 'Il numero non torna: ricontrolla le cifre, di solito sono 13.';
      $('#code').focus();
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError');
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (!open) return stream.getTracks().forEach((t) => t.stop());
        const video = $('video'), [track] = stream.getVideoTracks();
        video.srcObject = stream;
        await video.play();
        if (track.getCapabilities?.().torch) {
          const b = $('[data-torch]');
          b.hidden = false;
          b.onclick = async () => { const on = b.getAttribute('aria-pressed') !== 'true'; await track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); b.setAttribute('aria-pressed', String(on)); };
        }
        const reader = await getDetector();
        say('Tieni il codice dentro il riquadro, a circa 15 cm.');
        while (open) {
          const hit = (await reader.detect(video).catch(() => [])).map((x) => x.rawValue).find(validBarcode);
          if (hit && open) return found(hit);
          await new Promise((ok) => { setTimeout(ok, 120); });
        }
      } catch (e) {
        if (!open) return;
        $('.camera').hidden = true;
        say(e.name === 'NotAllowedError' ? 'La fotocamera è bloccata. Permettila nelle impostazioni del browser per questo sito, oppure scrivi il numero.'
          : e.name === 'NotFoundError' || e.name === 'NotReadableError' ? 'Non riesco a usare la fotocamera. Scrivi il numero qui sotto.'
          : 'Il lettore non si è caricato: serve la rete la prima volta. Scrivi il numero qui sotto.');
      }
    })();
  });
}
