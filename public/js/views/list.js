import { CATEGORIES, TAG_KINDS, STATUS, DEFAULT_VARIANT } from '../config.js';
import { category, count, sameName } from '../domain.js';
import { store, kcal100, photoUrl } from '../store.js';
import { html, icon, num, byName, sheet, searchBar, onSearch, matcher, chip, chipGroup } from '../ui.js';
import { paths } from '../paths.js';
import { ratingText } from '../rating.js';
import { resumeBanner, endCooking } from './cook.js';
import { silent } from '../router.js';

const SORTS = { recenti: 'Più recenti', voto: 'Voto più alto', nome: 'Dalla A alla Z', kcal: 'Meno kcal', proteine: 'Più proteine' };

export default function list(el, { query }, status) {
  const f = {
    cat: query.get('cat') || '', q: query.get('q') || '', sort: SORTS[query.get('sort')] ? query.get('sort') : 'recenti',
    tags: new Set((query.get('tag') || '').split(',').filter((t) => store.tagById.has(t))),
  };
  const all = store.recipes.filter((r) => r.status === status);
  for (const r of all) r.search ??= [r.dish.name, r.variant, ...r.tagList.map((t) => t.name), ...r.ingredients.map((i) => store.foodById.get(i.food_id).name)].join(' ');

  const match = (r, skip) => {
    if (skip !== 'cat' && f.cat && r.dish.category !== f.cat) return false;
    for (const t of f.tags) if (!r.tags.includes(t)) return false;
    return hit(r.search);
  };
  let hit = matcher(f.q);

  el.innerHTML = html`
    <header class="paper">
      <h1>${STATUS[status].title}</h1>
      ${searchBar({ id: 'q', label: 'Cerca per nome, ingrediente o tag', placeholder: 'Piatto, ingrediente o tag', value: f.q,
        button: html`<button type="button" class="filter-btn" data-filter aria-haspopup="dialog">${icon('sliders-horizontal')}<span class="sr">Tag e ordine</span><b hidden></b></button>` })}
      <div class="cats" role="group" aria-label="Categorie"></div>
    </header>
    <div class="wrap">
      ${resumeBanner()}
      <div class="active" id="active"></div>
      <p class="count" id="count" role="status"></p>
      <ul class="dishes" id="results"></ul>
    </div>`;
  const $ = (s) => el.querySelector(s);

  const sync = () => {
    hit = matcher(f.q);
    silent(paths.list(status, { cat: f.cat, q: f.q, tag: [...f.tags].join(','), sort: f.sort !== 'recenti' && f.sort }));
  };

  function groups() {
    const g = new Map();
    for (const r of all) if (match(r)) (g.get(r.dish_id) || g.set(r.dish_id, []).get(r.dish_id)).push(r);
    const rows = [...g.values()].map((rs) => ({ dish: rs[0].dish, rs }));
    const best = (rs, fn, d) => Math.min(...rs.map((r) => fn(r) ?? d));
    const order = {
      nome: (a, b) => byName(a.dish, b.dish),
      recenti: (a, b) => last(b.rs).localeCompare(last(a.rs)) || byName(a.dish, b.dish),
      voto: (a, b) => best(a.rs, (r) => -r.rating, 0) - best(b.rs, (r) => -r.rating, 0) || byName(a.dish, b.dish),
      kcal: (a, b) => best(a.rs, kcal100, 1e9) - best(b.rs, kcal100, 1e9) || byName(a.dish, b.dish),
      proteine: (a, b) => best(a.rs, prot, 1e9) - best(b.rs, prot, 1e9) || byName(a.dish, b.dish),
    }[f.sort];
    return rows.sort(order);
  }
  const last = (rs) => rs.map((r) => r.cooked_on || r.created_at.slice(0, 10)).sort().at(-1);
  const prot = (r) => (r.totals.weight > 0 ? -(r.totals.sum.protein / r.totals.weight) : null);

  function draw() {
    const counts = {};
    for (const id of new Set(all.filter((r) => match(r, 'cat')).map((r) => r.dish_id))) { const c = store.dishById.get(id).category; counts[c] = (counts[c] || 0) + 1; }
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const cats = $('.cats'), x = cats.scrollLeft;
    cats.innerHTML = html`${[{ id: '', label: 'Tutte', icon: 'wheat' }, ...CATEGORIES].map((c) => {
      const n = c.id ? counts[c.id] || 0 : total;
      return html`<button type="button" data-cat="${c.id}" aria-pressed="${String(f.cat === c.id)}" class="${n ? '' : 'none'}">${icon(c.icon)}<span>${c.label}</span><small>${n}</small></button>`;
    })}`;
    cats.scrollLeft = x;

    const badge = $('.filter-btn b');
    badge.hidden = !f.tags.size;
    badge.textContent = f.tags.size;
    $('#active').innerHTML = html`${[...f.tags].map((t) => html`<button type="button" class="chip on" data-untag="${t}" aria-label="Togli il filtro ${store.tagById.get(t).name}">${store.tagById.get(t).name}${icon('x')}</button>`)}`;

    const rows = groups();
    $('#count').textContent = rows.length ? `${count(rows.length, 'piatto', 'piatti')}, ${SORTS[f.sort].toLowerCase()}` : '';
    $('#results').innerHTML = rows.length ? html`${rows.map(row)}` : empty();
  }

  function row({ dish, rs }) {
    const pic = rs.find((r) => r.photo);
    const k = rs.map(kcal100).filter((v) => v != null).map(Math.round);
    const [lo, hi] = [Math.min(...k), Math.max(...k)];
    const cat = category(dish.category);
    const named = rs.length > 1 || !sameName(rs[0].variant, DEFAULT_VARIANT);
    return html`<li><a href="${paths.dish(dish.id, rs[0].id)}">
      <span class="thumb">${pic ? html`<img src="${photoUrl(pic, 'thumb')}" alt="" width="76" height="76" loading="lazy">` : icon(cat?.icon || 'utensils')}</span>
      <span class="what"><strong>${dish.name}</strong><span class="vars">${rs.map((r) => `${named ? r.variant : cat?.label} ${ratingText(r)}`.trim()).join(', ')}</span></span>
      ${k.length ? html`<span class="kcal"><b>${lo === hi ? num(lo) : `${num(lo)}–${num(hi)}`}</b><small>kcal/100 g</small></span>` : ''}
    </a></li>`;
  }

  function empty() {
    if (f.q || f.tags.size) return html`<li class="empty"><p>Nessuna ricetta corrisponde a questi filtri.</p><button type="button" class="btn" data-reset>Togli i filtri</button></li>`;
    const cat = category(f.cat), s = STATUS[status];
    return html`<li class="empty"><p>${cat ? `Ancora niente in “${cat.label}”.` : s.empty}</p><a class="btn primary" href="${paths.create({ cat: f.cat, status: status !== 'done' && status })}">${icon('plus')} ${s.add}</a></li>`;
  }

  function openFilters() {
    const d = sheet('Tag e ordine', html`<div id="fbody"></div><div class="actions sticky"><button type="button" class="btn" data-clear>Togli i tag</button><button type="button" class="btn primary" data-close id="fshow"></button></div>`);
    const body = d.querySelector('#fbody');
    const paint = () => {
      const base = all.filter((r) => match(r));
      body.innerHTML = html`<label class="field"><span>Ordina</span><select id="fsort">${Object.entries(SORTS).filter(([k]) => k !== 'voto' || status === 'done').map(([k, v]) => html`<option value="${k}" ${k === f.sort ? 'selected' : ''}>${v}</option>`)}</select></label>
        ${TAG_KINDS.map((k) => {
          const tags = store.tags.filter((t) => t.kind === k.id && all.some((r) => r.tags.includes(t.id))).sort(byName);
          return tags.length ? chipGroup(k.label, tags.map((t) => {
            const n = new Set(base.filter((r) => r.tags.includes(t.id)).map((r) => r.dish_id)).size, on = f.tags.has(t.id);
            return chip({ label: t.name, small: n, on, disabled: !n && !on, attrs: html`data-tag="${t.id}"` });
          })) : '';
        })}
        ${all.some((r) => r.tags.length) ? '' : html`<p class="muted">Quando aggiungi dei tag alle ricette, li trovi qui per filtrarle.</p>`}`;
      const n = groups().length;
      d.querySelector('#fshow').textContent = `Mostra ${count(n, 'piatto', 'piatti')}`;
      d.querySelector('[data-clear]').disabled = !f.tags.size;
    };
    const change = () => { sync(); draw(); paint(); };
    d.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tag]');
      if (t) { const id = t.dataset.tag; f.tags.has(id) ? f.tags.delete(id) : f.tags.add(id); change(); body.querySelector(`[data-tag="${id}"]`)?.focus(); }
      if (e.target.closest('[data-clear]')) { f.tags.clear(); change(); }
    });
    d.addEventListener('change', (e) => { if (e.target.id === 'fsort') { f.sort = e.target.value; change(); } });
    paint();
  }

  onSearch($('#q'), (q) => { f.q = q; sync(); draw(); });
  el.addEventListener('click', (e) => {
    const cat = e.target.closest('[data-cat]'), un = e.target.closest('[data-untag]');
    if (cat) { f.cat = f.cat === cat.dataset.cat ? '' : cat.dataset.cat; sync(); draw(); el.querySelector(`[data-cat="${cat.dataset.cat}"]`).focus(); }
    else if (un) { f.tags.delete(un.dataset.untag); sync(); draw(); }
    else if (e.target.closest('[data-filter]')) openFilters();
    else if (e.target.closest('[data-endcook]')) { endCooking(); e.target.closest('.resume').remove(); }
    else if (e.target.closest('[data-reset]')) { f.q = ''; f.tags.clear(); $('#q').value = ''; sync(); draw(); }
  });
  draw();
  el.querySelector('.cats [aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
