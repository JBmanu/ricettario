import { CATEGORIES, MACROS, DEFAULT_VARIANT, PART_NAMES, STATUS, LIMITS, PHOTO } from '../config.js';
import { validateRecipe, parseNum, readNum, norm, sameName, variantNames } from '../domain.js';
import { store, actions, local, ownTagList, photoUrl } from '../store.js';
import { recipeTotals } from '../nutrition.js';
import { html, icon, num, decimal, byName, newId, today, toast, sheet, busy, combobox, matcher, message, chip, macroDot } from '../ui.js';
import { go, back, canGoBack } from '../router.js';
import { ROUTE, paths } from '../paths.js';
import { tagPicker } from '../tags.js';
import { stepsEditor, editable } from '../steps-editor.js';
import { splitSteps } from '../cooking.js';
import { dragRows, moveSheet, grip } from '../drag.js';
import { partLabel, partOf, sortByPart, reorder, dropPart, firstOwn, canDrop } from '../parts.js';
import { portionOf, usedIn } from '../compose.js';
import { useRecipe, amountSheet, recipeName } from '../use-recipe.js';
import { ratingPicker } from '../rating.js';
import { foodSheet } from '../food-sheet.js';
import { piecesOf, gramsOf, stepPieces } from '../pieces.js';
import { finderButtons, onFinder } from '../finder.js';

/** Campi semplici: l'id nella pagina è anche il nome del dato e quello usato dalle regole in domain.js. */
const FIELDS = ['variant', 'category', 'cooked_on', 'people', 'final_g', 'notes', 'url'];
/** Errori sulle righe: attributo del campo e riquadro dove scrivere il messaggio. */
const ROWS = { parts: ['part', 'parts'], ingredients: ['g', 'ingredients'], steps: ['st', 'steps'], temp: ['temp', 'steps'], minutes: ['minutes', 'steps'] };

export default function form(el, { name, id, query }) {
  const edit = name === ROUTE.edit ? store.recipeById.get(id) : null;
  if (name === ROUTE.edit && !edit) return void (el.innerHTML = message('Questa ricetta non c’è più.', html`<a class="btn primary" href="${paths.list('done')}">Vai alle ricette</a>`));
  const from = !edit && store.recipeById.get(query.get('from'));
  const src = edit || from;
  const initial = () => {
    const parts = src ? src.own.parts.map(({ name: n, source_id, grams }) => ({ id: newId(), name: n, source_id, grams })) : [], part = (x) => parts[x.part || 0]?.id;
    return {
    parts,
    id: edit?.id || newId(),
    status: query.get('status') === 'todo' || from?.status === 'todo' ? 'todo' : 'done', cookId: newId(),
    dishId: src?.dish_id || null, dishName: src?.dish.name || '', category: src?.dish.category || query.get('cat') || '',
    variant: edit ? edit.variant : from ? '' : DEFAULT_VARIANT,
    cooked_on: today(), rating: null,
    ingredients: src ? src.own.ingredients.map((i) => ({ food_id: i.food_id, g: decimal(i.grams), part: part(i) })) : [],
    people: decimal(src?.people), final_g: decimal(src?.final_g), steps: src ? src.own.steps.map((x) => ({ ...editable(x), part: part(x) })) : [], notes: edit?.notes || '', url: edit?.url || '',
    tags: edit ? ownTagList(edit).map(({ kind, name: n }) => ({ kind, name: n })) : [],
    };
  };

  // Bozza: se esci o il telefono chiude l'app, ritrovi quello che avevi scritto.
  const key = `bozza:${edit ? edit.id : from ? `da-${from.id}` : 'nuova'}`;
  const draft = local.get(key);
  let f = draft || initial();
  f.people ??= f.parts ?? ''; f.cookId ??= newId(); // bozza scritta prima dell'ultimo aggiornamento
  if (!Array.isArray(f.parts)) f.parts = [];
  for (const p of f.parts) if (!store.recipeById.has(p.source_id)) p.source_id = p.grams = null; // eliminata nel frattempo
  if (typeof f.steps === 'string') f.steps = f.steps.trim() ? splitSteps(f.steps).map((text) => editable({ text })) : [];
  for (const x of f.steps) if (!store.tagById.has(x.method_id)) x.method_id = '';
  f.ingredients = f.ingredients.filter((i) => store.foodById.has(i.food_id));
  let photo = null; // { full, thumb } nuova, 'remove', oppure null se invariata
  let saved = false, timer;
  const keep = () => { clearTimeout(timer); timer = setTimeout(() => { if (!saved) local.set(key, f); }, 250); };

  el.innerHTML = html`<form novalidate id="rf">
    <header class="formbar"><button type="button" class="icon-btn" data-back aria-label="Indietro">${icon('chevron-left')}</button><h1>${edit ? 'Modifica ricetta' : from ? `Variante di ${from.dish.name}` : 'Nuova ricetta'}</h1></header>
    <div class="wrap">
      ${draft && html`<div class="draft"><p>Ho ripreso quello che avevi lasciato a metà.</p><button type="button" class="btn" data-restart>Ricomincia</button></div>`}
      ${edit && usedIn(edit.id, store.recipes).length > 0 && html`<p class="note">${icon('link')}<span>È collegata a ${usedIn(edit.id, store.recipes).map(recipeName).join('; ')}: quello che cambi qui cambia anche lì.</span></p>`}
      ${!edit && html`<fieldset class="seg"><legend class="sr">Stato</legend>
        ${Object.entries(STATUS).map(([k, v]) => html`<label><input type="radio" name="status" value="${k}" ${f.status === k ? 'checked' : ''}><span>${icon(k === 'done' ? 'check' : v.icon)} ${v.label}</span></label>`)}</fieldset>`}
      <div class="field"><label for="dish">Piatto</label><input id="dish" value="${f.dishName}" maxlength="${LIMITS.name}" placeholder="es. Tiramisù" aria-describedby="dish-help dish-err"><p class="help" id="dish-help"></p><p class="error" id="dish-err" role="alert"></p></div>
      <div class="field"><label for="variant">Variante</label><input id="variant" value="${f.variant}" maxlength="${LIMITS.name}" placeholder="es. Fit, Della nonna, Al pistacchio" autocomplete="off" aria-describedby="variant-help variant-err"><p class="help" id="variant-help">Scrivi il nome che vuoi o scegline uno. Quelli nuovi li ritrovi qui la prossima volta.</p><div class="chips" id="variants"></div><p class="error" id="variant-err" role="alert"></p></div>
      <div class="two"><div class="field"><label for="category">Categoria</label><select id="category" aria-describedby="category-err"><option value="">Scegli…</option>${CATEGORIES.map((c) => html`<option value="${c.id}" ${c.id === f.category ? 'selected' : ''}>${c.label}</option>`)}</select><p class="error" id="category-err" role="alert"></p></div>
        ${!edit && html`<div class="field" id="when-box"><label for="cooked_on">Fatta il</label><input type="date" id="cooked_on" value="${f.cooked_on}" max="${today()}"></div>`}</div>
      ${!edit && html`<div class="field" id="rating-box"><span>Voto <small>facoltativo</small></span><div id="rating"></div></div>`}

      <section aria-labelledby="fi"><h2 id="fi">Ingredienti</h2>
        <div class="field people"><label for="people">Dosi per quante persone? <small>facoltativo</small></label><input id="people" inputmode="numeric" value="${f.people}" placeholder="es. 4" autocomplete="off" aria-describedby="people-err"><p class="error" id="people-err" role="alert"></p></div>
        <ul class="edit-ings" id="ings"></ul><datalist id="part-names">${PART_NAMES.map((n) => html`<option value="${n}">`)}</datalist>
        <p class="error" id="parts-err" role="alert"></p><div id="part-tools"></div>
        <div class="field addfood"><label for="food" class="sr">Aggiungi un ingrediente</label>${icon('search')}<input id="food" placeholder="Aggiungi un ingrediente" enterkeyhint="done"></div>
        ${finderButtons()}
        <p class="error" id="ingredients-err" role="alert"></p>
        <div class="live" id="live" role="status"></div>
        <div class="field"><label for="final_g">Peso da cotto <small>facoltativo</small></label><span class="unit"><input id="final_g" inputmode="decimal" value="${f.final_g}" autocomplete="off" aria-describedby="final_g-help final_g-err"><em>g</em></span><p class="error" id="final_g-err" role="alert"></p></div>
        <p class="help" id="final_g-help">Pesala a fine cottura: evapora acqua, quindi 100 g di piatto pronto hanno più kcal di 100 g a crudo.</p></section>

      <section aria-labelledby="fs"><h2 id="fs">Procedimento</h2><p class="help">Vai a capo per il passaggio dopo. Puoi anche incollare tutto il testo: si divide da solo.</p><div id="steps"></div><p class="error" id="steps-err" role="alert"></p></section>
      <section><h2>Foto</h2><div id="photo"></div></section>
      <section><h2>Tag e provenienza</h2><div id="tags"></div>
        <div class="field"><label for="url">Link alla ricetta <small>facoltativo</small></label><input id="url" type="url" inputmode="url" value="${f.url}" placeholder="https://…" autocomplete="off" autocapitalize="off" aria-describedby="url-err"><p class="error" id="url-err" role="alert"></p></div></section>
      <section><h2><label for="notes">Note</label></h2><textarea id="notes" rows="3" placeholder="Cosa cambieresti la prossima volta?">${f.notes}</textarea></section>
    </div>
    <div class="savebar"><button class="btn primary" id="save" data-busy="Salvo…">${edit ? 'Salva le modifiche' : 'Salva ricetta'}</button></div></form>`;
  const $ = (s) => el.querySelector(s);

  /* ---------- Piatto e variante ---------- */
  /** Nomi proposti, tranne quelli che questo piatto ha già. */
  const paintVariants = () => {
    const taken = (store.dishById.get(f.dishId)?.recipes || []).filter((r) => r.id !== edit?.id);
    $('#variants').innerHTML = html`${variantNames(store.recipes).filter((v) => !taken.some((r) => sameName(r.variant, v))).slice(0, 12).map((v) => chip({ label: v, on: sameName(v, f.variant), attrs: html`data-var="${v}"` }))}`;
  };
  const dishHelp = () => {
    paintVariants();
    const d = store.dishById.get(f.dishId), h = $('#dish-help');
    const others = d?.recipes.filter((r) => r.id !== edit?.id) || [];
    if (edit && d && d.id === edit.dish_id) h.textContent = others.length ? `Nome e categoria valgono anche per: ${others.map((r) => r.variant).join(', ')}.` : 'Scegli un piatto dall’elenco per unire questa ricetta alle sue varianti.';
    else if (d) h.textContent = `Si aggiunge a “${d.name}”, che ha già: ${others.map((r) => r.variant).join(', ')}.`;
    else h.textContent = 'Il nome generale del piatto: le versioni diverse stanno insieme.';
  };
  const linkDish = (d) => {
    f.dishId = d.id; f.dishName = $('#dish').value = d.name; f.category = $('#category').value = d.category;
    if (!edit && d.recipes.some((r) => sameName(r.variant, f.variant))) { f.variant = $('#variant').value = ''; $('#variant').focus(); }
    for (const k of ['dish', 'category']) { $(`#${k}`).removeAttribute('aria-invalid'); $(`#${k}-err`).textContent = ''; }
    dishHelp(); keep();
  };
  combobox($('#dish'), {
    enterPicks: false,
    options: (q) => (q ? store.dishes.filter((d) => d.id !== f.dishId && matcher(q)(d.name)).sort(byName).slice(0, 5).map((d) => ({ label: d.name, hint: 'aggiungi come variante', value: d.id })) : []),
    pick: (o) => linkDish(store.dishById.get(o.value)),
  });
  $('#dish').addEventListener('input', (e) => {
    f.dishName = e.target.value;
    if (!edit || f.dishId !== edit.dish_id) f.dishId = null; // un nome diverso è un piatto diverso
    dishHelp();
  });
  $('#dish').addEventListener('change', () => {
    const same = store.dishes.find((d) => sameName(d.name, f.dishName) && d.id !== f.dishId);
    if (same) linkDish(store.dishById.get(same.id));
  });

  /* ---------- Ingredienti ---------- */
  const { parts } = f;
  const paintLive = () => {
    const used = parts.filter((p) => p.source_id).map((p) => portionOf(store.recipeById.get(p.source_id), p.grams));
    const t = recipeTotals({ final_g: parseNum(f.final_g), loss: used.reduce((a, u) => a + u.loss, 0), ingredients: [...f.ingredients.map((i) => ({ food_id: i.food_id, grams: parseNum(i.g) || 0 })), ...used.flatMap((u) => u.ingredients)] }, store.foodById);
    $('#live').innerHTML = t.raw > 0 ? html`<b>${num(t.sum.kcal)} kcal</b> in ${num(t.weight)} g<span>${MACROS.map((n) => html`<span>${macroDot(n)}${n.label} ${num(t.sum[n.key])} g</span>`)}</span>` : '';
  };
  const piecesText = (food, g) => (parseNum(g) ? num(piecesOf(food, parseNum(g)), 2) : '');
  /** Grammi e pezzi sono lo stesso dato: cambiato uno, aggiorna l'altro campo senza toccare quello in cui scrivi. */
  const linkAmounts = (n, from) => {
    const i = f.ingredients[n], food = store.foodById.get(i.food_id), g = $(`[data-g="${n}"]`), p = $(`[data-p="${n}"]`);
    if (from === 'p') { const v = parseNum(p.value); i.g = g.value = v == null ? '' : decimal(gramsOf(food, v)); } else i.g = g.value;
    if (p && from !== 'p') p.value = piecesText(food, i.g);
    paintLive();
  };
  let active = parts[firstOwn(parts)]?.id; // parte a cui si aggiungono gli ingredienti
  const activePart = () => partOf(parts, { part: active });
  const paintIngs = () => {
    sortByPart(parts, f.ingredients);
    const row = (i, n) => {
      const food = store.foodById.get(i.food_id);
      const gramsBox = html`<span class="unit"><input inputmode="decimal" data-g="${n}" value="${i.g}" aria-label="Grammi di ${food.name}" autocomplete="off" enterkeyhint="next"><em>g</em></span>`;
      return html`<li data-row="${n}" class="${food.piece_g ? 'by-piece' : ''}">${grip(n, food.name)}<button type="button" class="name" data-editfood="${n}" aria-label="Valori di ${food.name}">${food.name}<small>${num(food.per100.kcal)} kcal/100 g${food.piece_g && `, 1 pz = ${num(food.piece_g, 1)} g`}</small></button>
        ${!food.piece_g && gramsBox}
        <button type="button" class="icon-btn" data-rm="${n}" aria-label="Togli ${food.name}">${icon('x')}</button>
        ${food.piece_g && html`<div class="amounts"><div class="stepper" role="group" aria-label="Pezzi di ${food.name}"><button type="button" data-piece="${n}" data-dir="-1" aria-label="Un pezzo in meno">${icon('minus')}</button><span class="pcs"><input inputmode="decimal" data-p="${n}" value="${piecesText(food, i.g)}" placeholder="0" aria-label="Numero di pezzi" autocomplete="off" enterkeyhint="next"><em>pz</em></span><button type="button" data-piece="${n}" data-dir="1" aria-label="Un pezzo in più">${icon('plus')}</button></div><span aria-hidden="true">=</span>${gramsBox}</div>`}</li>`;
    };
    const rows = f.ingredients.map((i, n) => [i, row(i, n)]);
    $('#ings').innerHTML = parts.length ? html`${parts.map((p, k) => {
      const own = rows.filter(([i]) => partOf(parts, i) === k);
      const src = store.recipeById.get(p.source_id), u = src && portionOf(src, p.grams);
      return html`<li class="part-head" ${src ? html`data-locked` : html`data-head`}><input data-part="${k}" value="${p.name}" list="part-names" maxlength="${LIMITS.tag}" placeholder="es. ${PART_NAMES[k + 1] || PART_NAMES[0]}" aria-label="Nome della parte ${k + 1}" autocomplete="off" enterkeyhint="done"><button type="button" class="icon-btn" data-partmenu="${k}" aria-label="Azioni per ${partLabel(parts, k)}" aria-haspopup="dialog">${icon('ellipsis-vertical')}</button></li>
        ${src ? html`<li class="after linked">${icon('link')}<span><strong>${num(u.yield)} g di ${recipeName(src)}</strong>${u.ingredients.map((i) => `${store.foodById.get(i.food_id).name} ${num(i.grams, i.grams < 10 ? 1 : 0)} g`).join(', ')}</span></li>` : own.length ? own.map(([, x]) => x) : html`<li class="after muted small">Ancora vuota: aggiungi un ingrediente o trascinalo qui.</li>`}`;
    })}` : html`${rows.map(([, x]) => x)}`;
    paintTools();
    paintLive();
  };
  const paintTools = () => {
    const own = parts.map((p, k) => [p, k]).filter(([p]) => !p.source_id);
    $('#part-tools').innerHTML = html`<div class="chips">${parts.length ? html`<button type="button" class="btn" data-addpart>${icon('plus')} Aggiungi una parte</button>` : html`<button type="button" class="btn" data-split>${icon('layers')} Dividi in parti</button>`}<button type="button" class="btn" data-userecipe>${icon('link')} Usa una ricetta</button></div>
      ${parts.length ? '' : html`<p class="help">Per ricette fatte di più preparazioni, es. crema, biscotto e bagna. Se una l’hai già scritta, usala da qui.</p>`}
      ${own.length ? html`<div class="target" role="group" aria-label="Aggiungi gli ingredienti a"><span>Aggiungi a</span>${own.map(([, k]) => chip({ label: partLabel(parts, k), on: k === activePart(), attrs: html`data-target="${k}"` }))}</div>` : ''}`;
  };
  const paintRows = () => { paintIngs(); editor.paint(); keep(); };
  const addPart = () => { const p = { id: newId(), name: '' }; parts.push(p); active = p.id; return parts.length - 1; };
  /** Mette un'altra ricetta dentro questa: collegata, oppure copiata e modificabile. */
  async function addRecipe() {
    const pick = await useRecipe(f.id);
    if (!pick || !el.isConnected) return;
    const { source, grams, linked } = pick;
    const started = f.ingredients.length || f.steps.some((x) => x.text.trim());
    if (!linked && !started && !parts.length) { fill({}, source, grams); paintRows(); toast(`${recipeName(source)}: copiata`); return; } // ricetta ancora vuota: la copia è la ricetta
    if (!parts.length && started) { addPart(); for (const x of [...f.ingredients, ...f.steps]) x.part = parts[0].id; } // quello che c'era diventa una parte
    const p = { id: newId(), name: source.dish.name.slice(0, LIMITS.tag), source_id: linked ? source.id : null, grams: linked ? grams : null };
    parts.push(p);
    if (!linked) fill(p, source, grams);
    paintRows();
    toast(linked ? `${recipeName(source)}: collegata` : `${recipeName(source)}: copiata`);
    const unnamed = parts.findIndex((x) => !x.name.trim());
    if (unnamed >= 0) $(`[data-part="${unnamed}"]`).focus();
  }
  const fill = (p, source, grams) => {
    const u = portionOf(source, grams), written = f.steps.filter((x) => x.text.trim() || x.method_id || x.minutes || x.temp);
    f.steps.splice(0, f.steps.length, ...written);
    f.ingredients.push(...u.ingredients.map((i) => ({ food_id: i.food_id, g: decimal(Math.round(i.grams * 10) / 10), part: p.id })));
    f.steps.push(...u.steps.map((x) => ({ ...editable(x), part: p.id })));
    active = p.id;
  };
  function linkedMenu(k, d) {
    const p = parts[k], source = store.recipeById.get(p.source_id);
    d.querySelector('[data-amount]').onclick = async () => { d.close(); const a = await amountSheet(source, p.grams); if (a) { p.grams = a.grams; paintRows(); } };
    d.querySelector('[data-unlink]').onclick = () => {
      const was = p.grams;
      d.close();
      p.source_id = p.grams = null; fill(p, source, was); paintRows();
      toast('Scollegata: ora la modifichi solo qui', { action: 'Annulla', onAction: () => { for (const rows of [f.ingredients, f.steps]) rows.splice(0, rows.length, ...rows.filter((x) => x.part !== p.id)); p.source_id = source.id; p.grams = was; active = parts[firstOwn(parts)]?.id; paintRows(); } });
    };
  }
  function partMenu(k) {
    const name = partLabel(parts, k), src = store.recipeById.get(parts[k].source_id), free = canDrop(parts, k, f.ingredients, f.steps);
    const d = sheet(name, html`<div class="menu">${src && html`<button type="button" data-amount>${icon('scale')} Cambia quantità</button><button type="button" data-unlink>${icon('unlink')} Scollega e modifica solo qui</button>`}<button type="button" data-pm="-1" ${k ? '' : 'disabled'}>${icon('arrow-up')} Sposta prima</button><button type="button" data-pm="1" ${k < parts.length - 1 ? '' : 'disabled'}>${icon('arrow-down')} Sposta dopo</button><button type="button" data-pm="0" class="is-danger" ${free ? '' : 'disabled'}>${icon('trash-2')} Togli la parte</button></div><p class="muted small">${src ? `La ricetta ${recipeName(src)} resta dov’è.` : free ? 'Se la togli, ingredienti e passaggi non si perdono: passano alla parte vicina.' : 'Contiene gli unici ingredienti scritti qui: per toglierla svuotala prima.'}</p>`);
    if (src) linkedMenu(k, d);
    d.addEventListener('click', (e) => {
      const m = e.target.closest('[data-pm]')?.dataset.pm;
      if (m == null) return;
      d.close();
      if (+m) parts.splice(k + +m, 0, ...parts.splice(k, 1));
      else {
        const was = structuredClone({ parts, i: f.ingredients.map((x) => x.part), s: f.steps.map((x) => x.part) }), ings = [...f.ingredients], steps = [...f.steps];
        dropPart(parts, k, f.ingredients, f.steps);
        active = parts[firstOwn(parts)]?.id;
        toast(`${name}: parte tolta`, { action: 'Annulla', onAction: () => { parts.splice(0, parts.length, ...was.parts); ings.forEach((x, n) => { x.part = was.i[n]; }); steps.forEach((x, n) => { x.part = was.s[n]; }); paintRows(); } });
      }
      paintRows();
    });
  }
  dragRows($('#ings'), {
    onDrop: (order) => { if (order) { reorder(parts, f.ingredients, order); keep(); } paintIngs(); },
    onTap: (i) => moveSheet({ title: store.foodById.get(f.ingredients[i].food_id).name, parts, rows: f.ingredients, i, done: (to) => { paintIngs(); $(`#ings [data-grip="${to}"]`)?.focus(); keep(); } }),
  });
  const addFood = (foodId) => {
    if (parts.length && firstOwn(parts) < 0) addPart(); // ci sono solo ricette collegate: serve una parte tutta sua
    let n = f.ingredients.findIndex((i) => i.food_id === foodId && (!parts.length || partOf(parts, i) === activePart()));
    if (n >= 0) toast('Era già nell’elenco: puoi cambiarne la quantità');
    else { const row = { food_id: foodId, g: '', part: parts[activePart()]?.id }; f.ingredients.push(row); sortByPart(parts, f.ingredients); n = f.ingredients.indexOf(row); }
    if (parts.length) editor.paint();
    $('#food').value = '';
    $('#ingredients-err').textContent = '';
    paintIngs(); keep();
    ($(`[data-p="${n}"]`) || $(`[data-g="${n}"]`)).focus();
  };
  combobox($('#food'), {
    options: (q) => {
      const hit = matcher(q), used = new Set(f.ingredients.filter((i) => !parts.length || partOf(parts, i) === activePart()).map((i) => i.food_id));
      const use = (x) => store.foodUse.get(x.id) || 0;
      const starts = (x) => (q && norm(x.name).startsWith(norm(q)) ? 1 : 0);
      const found = store.foods.filter((x) => !used.has(x.id) && (q ? hit(x.name) : use(x) > 0))
        .sort((a, b) => starts(b) - starts(a) || use(b) - use(a) || byName(a, b)).slice(0, 8)
        .map((x) => ({ label: x.name, hint: `${num(x.per100.kcal)} kcal`, value: x.id }));
      if (q && !store.foods.some((x) => sameName(x.name, q))) found.push({ label: `Crea “${q}”`, create: true, value: q });
      return found;
    },
    pick: async (o) => {
      if (!o.create) return addFood(o.value);
      const made = await foodSheet({ name: o.value });
      if (made) addFood(made);
    },
  });

  onFinder(el, () => $('#food').value.trim(), (foodId) => addFood(foodId));

  if (!edit) ratingPicker($('#rating'), f.rating, (v) => { f.rating = v; keep(); });
  const editor = stepsEditor($('#steps'), f.steps, parts, keep);
  $('#steps').addEventListener('step-removed', (e) => toast('Passaggio tolto', { action: 'Annulla', onAction: () => e.detail.undo(e.detail) }));
  const picker = tagPicker($('#tags'), f.tags, (tags) => { f.tags = tags; keep(); });

  /* ---------- Foto ---------- */
  const paintPhoto = () => {
    const url = photo && photo !== 'remove' ? `data:image/jpeg;base64,${photo.full}` : photo !== 'remove' && edit?.photo ? photoUrl(edit) : null;
    $('#photo').innerHTML = html`${url && html`<img class="preview" src="${url}" alt="Foto della ricetta">`}
      <div class="chips"><label class="btn file">${icon('camera')} ${url ? 'Cambia foto' : 'Aggiungi una foto'}<input type="file" accept="image/*" id="file" class="sr"></label>${url && html`<button type="button" class="btn" data-nophoto>Togli</button>`}</div>`;
  };

  /* ---------- Eventi ---------- */
  const statusUI = () => {
    if (edit) return; // voto e date si cambiano dal diario
    $('#when-box').hidden = $('#rating-box').hidden = f.status !== 'done'; };
  el.addEventListener('input', (e) => {
    const t = e.target;
    if (FIELDS.includes(t.id)) f[t.id] = t.value;
    const row = t.dataset.g ?? t.dataset.p;
    if (row) linkAmounts(row, t.dataset.p ? 'p' : 'g');
    if (t.dataset.part) { parts[t.dataset.part].name = t.value; $('#parts-err').textContent = ''; t.removeAttribute('aria-invalid'); paintTools(); editor.paint(); }
    if (t.id === 'variant') paintVariants();
    if (t.name === 'status') { f.status = t.value; statusUI(); }
    if (t.id === 'final_g') paintLive();
    if (t.getAttribute('aria-invalid')) { t.removeAttribute('aria-invalid'); const er = $(`#${t.id || (t.closest('#steps') ? 'steps' : 'ingredients')}-err`); if (er) er.textContent = ''; }
    if (row) { $('#ingredients-err').textContent = ''; $(`[data-g="${row}"]`).removeAttribute('aria-invalid'); }
    if (!t.dataset.newtag && t.id !== 'food' && t.id !== 'file') keep();
  });
  el.addEventListener('change', async (e) => {
    if (e.target.id !== 'file' || !e.target.files[0]) return;
    try { photo = await shrink(e.target.files[0]); paintPhoto(); }
    catch { toast('Non riesco ad aprire questa immagine. Provane un’altra.', { error: true }); }
  });
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault(); // Invio non salva per sbaglio un modulo a metà
    if (e.target.dataset.g || e.target.dataset.p) $('#food').focus();
  });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const s = b.dataset;
    if ('back' in s) back(edit ? paths.dish(edit.dish_id, edit.id) : paths.list('done'));
    else if ('restart' in s) { local.del(key); f = null; saved = true; const fresh = el.cloneNode(false); el.replaceWith(fresh); form(fresh, { name, id, query }); }
    else if (s.var) { f.variant = $('#variant').value = s.var; $('#variant').removeAttribute('aria-invalid'); $('#variant-err').textContent = ''; paintVariants(); $(`[data-var="${CSS.escape(s.var)}"]`)?.focus(); keep(); }
    else if ('split' in s) { addPart(); addPart(); for (const x of [...f.ingredients, ...f.steps]) x.part = parts[0].id; active = parts[0].id; paintRows(); $('[data-part="0"]').focus(); }
    else if ('addpart' in s) { const k = addPart(); paintRows(); $(`[data-part="${k}"]`).focus(); }
    else if ('userecipe' in s) addRecipe();
    else if (s.partmenu) partMenu(+s.partmenu);
    else if (s.target) { active = parts[+s.target].id; paintTools(); $('#food').focus(); }
    else if (s.rm) {
      const n = +s.rm, [gone] = f.ingredients.splice(n, 1);
      paintIngs(); keep();
      toast(`${store.foodById.get(gone.food_id).name}: tolto`, { action: 'Annulla', onAction: () => { f.ingredients.splice(n, 0, gone); paintIngs(); keep(); } });
    } else if (s.piece) {
      const i = f.ingredients[s.piece];
      const food = store.foodById.get(i.food_id);
      $(`[data-g="${s.piece}"]`).value = decimal(gramsOf(food, stepPieces(piecesOf(food, parseNum(i.g) || 0), +s.dir)));
      $('#ingredients-err').textContent = ''; $(`[data-g="${s.piece}"]`).removeAttribute('aria-invalid');
      linkAmounts(s.piece); keep();
    } else if (s.editfood) {
      const i = f.ingredients[s.editfood];
      const r = await foodSheet(store.foodById.get(i.food_id));
      if (r === 'deleted') f.ingredients = f.ingredients.filter((x) => x !== i);
      if (r) { paintIngs(); keep(); }
    } else if ('nophoto' in s) { photo = edit?.photo ? 'remove' : null; paintPhoto(); }
  });

  /* ---------- Salvataggio ---------- */
  $('#rf').addEventListener('submit', (e) => {
    e.preventDefault();
    el.querySelectorAll('.error').forEach((x) => { x.textContent = ''; });
    el.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
    f.tags = picker.value();

    const { value, errors } = validateRecipe({
      dish: { id: f.dishId, name: f.dishName, category: f.category }, variant: f.variant,
      cook: !edit && f.status === 'done' ? { id: f.cookId, cooked_on: f.cooked_on, rating: f.rating } : null,
      people: readNum(f.people), final_g: readNum(f.final_g), parts: parts.map((p) => ({ name: p.name, source_id: p.source_id, grams: p.grams })), steps: editor.value(readNum), notes: f.notes, url: f.url, tags: f.tags,
      ingredients: f.ingredients.map((i) => ({ food_id: i.food_id, grams: readNum(i.g), part: partOf(parts, i) })),
    });
    let first = null;
    for (const { field } of errors) if (/^(temp|minutes)\./.test(field)) editor.reveal(+field.split('.')[1]);
    for (const { field, message: text } of errors) {
      const [name, row] = field.split('.'), [attr, group] = ROWS[name] || [];
      const input = row ? $(`[data-${attr}="${row}"]`) : $(`#${name}`), slot = $(`#${group || name}-err`);
      if (slot) slot.textContent ||= text; else toast(text, { error: true });
      input?.setAttribute('aria-invalid', 'true');
      if (input && (!first || input.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)) first = input;
    }
    if (errors.length) { first?.focus(); first?.scrollIntoView({ block: 'center' }); return; }

    busy($('#save'), async () => {
      const res = await actions.saveRecipe(f.id, value, photo);
      saved = true; clearTimeout(timer); local.del(key);
      if (edit && res.dish_id === edit.dish_id && canGoBack()) back(); else go(paths.dish(res.dish_id, res.id), { replace: true });
      if (res.photoFailed) toast('Ricetta salvata, ma la foto non si è caricata: riprova da Modifica.', { error: true });
      else toast(edit ? 'Modifiche salvate' : STATUS[f.status].saved);
    });
  });

  dishHelp(); paintIngs(); paintPhoto(); statusUI();
}

/** Rimpicciolisce la foto sul telefono: circa 150–250 KB più una miniatura. */
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const draw = (w, h, sx, sy, sw, sh, q) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.imageSmoothingQuality = 'high';
    x.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
    return c.toDataURL('image/jpeg', q).split(',')[1];
  };
  const { width: W, height: H } = bmp, m = Math.min(W, H);
  let k = Math.min(1, PHOTO.size / Math.max(W, H)), full;
  do { full = draw(Math.round(W * k), Math.round(H * k), 0, 0, W, H, 0.8); k *= 0.8; } while (full.length > PHOTO.maxFullChars);
  return { full, thumb: draw(PHOTO.thumb, PHOTO.thumb, (W - m) / 2, (H - m) / 2, m, m, 0.78) };
}
