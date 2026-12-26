import { APP, TAG_KINDS, LIMITS, CATALOG } from '../config.js';
import { paths } from '../paths.js';
import { count } from '../domain.js';
import { store, actions, backup } from '../store.js';
import { html, icon, newId, today, sheet, confirmDelete, toast, busy, chip } from '../ui.js';
import { tagGroup, tagsOf, findTag, onNewTag } from '../tags.js';

let installEvent = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; document.dispatchEvent(new Event('installable')); });

export default function settings(el) {
  const { Theme } = globalThis;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  el.innerHTML = html`<header class="paper"><h1>Altro</h1></header><div class="wrap">
    <nav class="menu" aria-label="Altre pagine"><a href="${paths.foods()}">${icon('apple')}<span class="what"><strong>Ingredienti</strong><span class="vars">${count(store.foods.length, 'ingrediente', 'ingredienti')} con i loro valori</span></span>${icon('chevron-right')}</a></nav>
    ${!standalone ? html`<section><h2>Mettila sul telefono</h2>${ios ? html`<p>In Safari tocca Condividi, poi “Aggiungi alla schermata Home”.</p>` : html`<p>Così si apre come un’app, a schermo intero.</p><button type="button" class="btn" data-install ${installEvent ? '' : 'hidden'}>${icon('download')} Installa ${APP.name}</button><p class="muted small" id="inst-help" ${installEvent ? 'hidden' : ''}>Dal menu del browser scegli “Installa app” o “Aggiungi a schermata Home”.</p>`}</section>` : ''}
    <section><h2>Tema</h2><fieldset class="seg three"><legend class="sr">Tema</legend>${Theme.options.map(([v, l]) => html`<label><input type="radio" name="theme" value="${v}" ${Theme.get() === v ? 'checked' : ''}><span>${l}</span></label>`)}</fieldset></section>
    <section><h2>Tag</h2><p class="muted small">Scrivi un nome per aggiungere un tag. Toccane uno per rinominarlo o eliminarlo.</p><div id="taglist"></div></section>
    <section><h2>Copia dei dati</h2><p>Scarica ricette, diario, ingredienti, tag e spesa in un file. Le foto non sono incluse.</p><button type="button" class="btn" data-export>${icon('download')} Scarica una copia</button></section>
    <p class="muted small">I valori degli ingredienti già presenti sono indicativi: fa fede l’etichetta del prodotto. I dati dei codici a barre e della ricerca online vengono da <a href="${CATALOG.url}" target="_blank" rel="noopener noreferrer">${CATALOG.name}</a> (licenza ODbL).</p></div>`;

  const uses = (id) => store.tagUse.get(id) || 0;
  const paint = () => {
    el.querySelector('#taglist').innerHTML = html`${TAG_KINDS.map((k) => tagGroup(k, tagsOf(k), (t) => chip({ label: t.name, small: uses(t.id), attrs: html`data-tag="${t.id}"` })))}`;
  };
  paint();
  onNewTag(el.querySelector('#taglist'), async (kind, name) => {
    if (findTag(kind, name)) return toast(`“${name}” c’è già`);
    try { await actions.saveTag(newId(), { kind, name }); paint(); toast('Tag aggiunto'); } catch (e) { toast(e.message, { error: true }); }
  });

  el.addEventListener('change', (e) => {
    if (e.target.name === 'theme') Theme.set(e.target.value);
  });
  const onInstallable = () => { const b = el.querySelector('[data-install]'); if (b) { b.hidden = false; el.querySelector('#inst-help').hidden = true; } };
  document.addEventListener('installable', onInstallable, { once: true });

  el.addEventListener('click', async (e) => {
    const tag = e.target.closest('[data-tag]');
    if (tag) editTag(store.tagById.get(tag.dataset.tag));
    else if (e.target.closest('[data-export]')) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(backup(), null, 2)], { type: 'application/json' }));
      a.download = `ricettario-${today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } else if (e.target.closest('[data-install]') && installEvent) { installEvent.prompt(); installEvent = null; e.target.closest('[data-install]').hidden = true; }
  });

  function editTag(t) {
    const n = uses(t.id);
    const d = sheet('Modifica tag', html`<form><label class="field"><span>Nome</span><input id="tn" value="${t.name}" maxlength="${LIMITS.tag}" required autocomplete="off"></label><div class="actions"><button type="button" class="btn is-danger" data-del>${icon('trash-2')} Elimina</button><button class="btn primary" data-busy="Salvo…">Salva tag</button></div></form>`, { guard: true });
    d.querySelector('form').onsubmit = (e) => { e.preventDefault(); busy(d.querySelector('.primary'), async () => { await actions.saveTag(t.id, { kind: t.kind, name: d.querySelector('#tn').value }); d.close(); paint(); toast('Tag salvato'); }); };
    d.querySelector('[data-del]').onclick = async () => {
      const text = n ? `“${t.name}” sparirà da ${count(n, 'ricetta', 'ricette')}. Le ricette restano.` : `“${t.name}” verrà eliminato.`;
      if (await confirmDelete({ title: 'Eliminare il tag?', message: text, run: () => actions.deleteTag(t.id), done: 'Tag eliminato' })) { d.close(); paint(); }
    };
  }
}
