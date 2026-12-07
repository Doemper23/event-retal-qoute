import { esc, $, $$, debounce, toast, setPath } from './util.js';
import {
  calcQuote,
  capacities,
  layoutsFor,
  defaultLayout,
  applyPackage,
  isRentable,
  extraDefaultQty,
  spaceBasePrice,
  fmtMoney,
  fmtNum,
} from '../calc.js';
import { UNIT_LABELS, TYPE_LABELS } from '../data/defaults.js';

const EVENT_TYPES = ['Céges rendezvény', 'Konferencia', 'Termékbemutató', 'Premier / vetítés', 'Gála / díjátadó', 'Csapatépítő', 'Karácsonyi parti', 'Magánrendezvény', 'Egyéb'];

export function renderQuoteView(app) {
  const root = $('#view-quote');
  root.innerHTML = `
    <div class="quote-layout">
      <form class="quote-form" id="quote-form" autocomplete="off" onsubmit="return false"></form>
      <aside class="quote-side">
        <div class="viewer-card" id="viewer-card">
          <div class="viewer-toolbar">
            <div class="seg" data-group="view">
              <button type="button" data-view="bird" class="on">Madártávlat</button>
              <button type="button" data-view="top">Felülnézet</button>
              <button type="button" data-view="walk">Bejárás</button>
            </div>
            <div class="seg" data-group="level">
              <button type="button" data-level="exploded" class="on" title="Robbantott ábra: a Premium szint a Comfort fölé emelve">Szétnyitva</button>
              <button type="button" data-level="comfort" title="Csak a Comfort szint (a Premium felemelkedik)">Comfort</button>
              <button type="button" data-level="premium" title="A Premium szint ráereszkedik a Comfortra">Premium</button>
            </div>
            <div class="seg walk-only" data-group="walk" hidden>
              <button type="button" data-walk="comfort" class="on">Comfort</button>
              <button type="button" data-walk="premium">Premium</button>
            </div>
            <span class="spacer"></span>
            <button type="button" class="btn small" data-act="list" title="Terek listája">☰ Terek</button>
            <button type="button" class="icon" data-act="zin" title="Közelítés">＋</button>
            <button type="button" class="icon" data-act="zout" title="Távolítás">－</button>
            <button type="button" class="icon" data-act="reset" title="Nézet alaphelyzetbe">⟲</button>
            <button type="button" class="icon" data-act="full" title="Teljes képernyő">⛶</button>
          </div>
          <div class="viewer-wrap">
            <div class="viewer" id="viewer"></div>
            <div class="space-list-panel" id="space-list-panel"></div>
          </div>
          <div class="viewer-help" id="viewer-help">Forgatás: bal egérgomb · Mozgatás: jobb egérgomb · Nagyítás: görgő · Címkére kattintva a tér az ajánlathoz adható / elvehető</div>
          <div class="legend">
            <span><i style="background:#c8743a"></i>Bérelt terem</span>
            <span><i style="background:#f3d9b0"></i>Bérelt közösségi tér</span>
            <span><i style="background:#cfcfcf"></i>Nem bérelt</span>
            <span><i style="background:#d9342b"></i>Kordon / szeparálás</span>
            <span><i style="background:#2f8f5b"></i>Mozgólépcső nyitva</span>
            <span><i style="background:#ffc21a"></i>Kijelölt tér</span>
          </div>
        </div>
        <div class="summary-card" id="summary"></div>
      </aside>
    </div>
    <div class="space-info" id="space-info" hidden></div>`;

  // 3D
  app.mountViewer($('#viewer'));
  wireViewerToolbar(app);
  renderForm(app);
  refresh(app);
}

function wireViewerToolbar(app) {
  const card = $('#viewer-card');
  card.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const v = app.viewer;
    if (b.dataset.view) {
      setSeg(card, 'view', b);
      v.setView(b.dataset.view);
      const walk = b.dataset.view === 'walk';
      $('.walk-only', card).hidden = !walk;
      $('[data-group="level"]', card).hidden = walk;
      $('#viewer-help').textContent = walk
        ? 'Bejárás: W/A/S/D vagy nyilak = mozgás · Q/E = fordulás · Shift = gyorsabb · egérrel húzva körülnézés · görgő = előre/hátra'
        : 'Forgatás: bal egérgomb · Mozgatás: jobb egérgomb · Nagyítás: görgő · Címkére kattintva a tér az ajánlathoz adható / elvehető';
      if (walk) v.renderer.domElement.focus();
    }
    if (b.dataset.level) {
      setSeg(card, 'level', b);
      v.setLevelMode(b.dataset.level);
    }
    if (b.dataset.walk) {
      setSeg(card, 'walk', b);
      v.setWalkLevel(b.dataset.walk);
    }
    if (b.dataset.act === 'zin') v.zoom(0.8);
    if (b.dataset.act === 'zout') v.zoom(1.25);
    if (b.dataset.act === 'reset') v.resetCamera();
    if (b.dataset.act === 'list') {
      const p = $('#space-list-panel');
      p.classList.toggle('open');
      b.classList.toggle('on', p.classList.contains('open'));
      renderSpaceListPanel(app);
      setTimeout(() => v.resize(), 30);
    }
    if (b.dataset.act === 'full') {
      card.classList.toggle('fullscreen');
      document.body.classList.toggle('noscroll', card.classList.contains('fullscreen'));
      setTimeout(() => v.resize(), 50);
    }
  });
}

function setSeg(card, group, btn) {
  $$(`[data-group="${group}"] button`, card).forEach((x) => x.classList.toggle('on', x === btn));
}

// --------------------------------------------------------------------------- űrlap
export function renderForm(app) {
  const { data, quote } = app;
  const f = $('#quote-form');
  const pk = data.packages;
  f.innerHTML = `
    <div class="form-head">
      <div>
        <div class="muted small">Ajánlatszám</div>
        <input class="qnum" data-path="number" value="${esc(quote.number)}">
      </div>
      <div class="form-actions">
        <select data-path="status" title="Státusz">
          ${[['draft', 'Piszkozat'], ['sent', 'Elküldve'], ['accepted', 'Elfogadva'], ['rejected', 'Elutasítva']]
            .map(([v, l]) => `<option value="${v}" ${quote.status === v ? 'selected' : ''}>${l}</option>`)
            .join('')}
        </select>
        <button type="button" class="btn" data-act="new">Új ajánlat</button>
        <button type="button" class="btn" data-act="dup">Másolat</button>
        <button type="button" class="btn primary" data-act="save">Mentés</button>
        <button type="button" class="btn accent" data-act="print">Ajánlat előnézet / PDF</button>
      </div>
    </div>
    ${data.settings.priceNote ? `<div class="note warn">${esc(data.settings.priceNote)}</div>` : ''}

    <section class="card">
      <h3>Ügyfél</h3>
      <div class="grid2">
        ${inp('Kapcsolattartó neve', 'client.name', quote.client.name)}
        ${inp('Cég', 'client.company', quote.client.company)}
        ${inp('E-mail', 'client.email', quote.client.email, 'email')}
        ${inp('Telefon', 'client.phone', quote.client.phone, 'tel')}
        ${inp('Számlázási cím', 'client.address', quote.client.address)}
        ${inp('Adószám', 'client.taxNumber', quote.client.taxNumber)}
      </div>
    </section>

    <section class="card">
      <h3>Rendezvény</h3>
      <div class="grid2">
        ${inp('Rendezvény megnevezése (a vásznakon is megjelenik)', 'event.title', quote.event.title)}
        <label>Típus
          <input list="event-types" data-path="event.type" value="${esc(quote.event.type)}">
          <datalist id="event-types">${EVENT_TYPES.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
        </label>
      </div>
      <div class="grid5">
        ${inp('Dátum', 'event.date', quote.event.date, 'date')}
        ${inp('Kezdés', 'event.start', quote.event.start, 'time')}
        ${inp('Időtartam (óra)', 'event.hours', quote.event.hours, 'number', 'min="0.5" step="0.5"')}
        ${inp('Épülés + bontás (óra)', 'event.setupHours', quote.event.setupHours, 'number', 'min="0" step="0.5"')}
        ${inp('Létszám (fő)', 'event.guests', quote.event.guests, 'number', 'min="0" step="1"')}
      </div>
      <label>Megjegyzés / igények
        <textarea data-path="event.notes" rows="2">${esc(quote.event.notes)}</textarea>
      </label>
    </section>

    <section class="card">
      <h3>Csomag</h3>
      <div class="packages">
        <label class="pkg ${!quote.packageId ? 'on' : ''}">
          <input type="radio" name="pkg" value="" ${!quote.packageId ? 'checked' : ''}>
          <b>Egyedi összeállítás</b><span>Termek, szintek, előterek tetszőleges kombinációja.</span>
        </label>
        ${pk
          .map(
            (p) => `
          <label class="pkg ${quote.packageId === p.id ? 'on' : ''}">
            <input type="radio" name="pkg" value="${esc(p.id)}" ${quote.packageId === p.id ? 'checked' : ''}>
            <b>${esc(p.name)} ${p.popular ? '<em class="badge">népszerű</em>' : ''}</b>
            <span>${esc(p.description || '')}</span>
            <small>${pkgPriceLabel(p, data)}</small>
          </label>`,
          )
          .join('')}
      </div>
    </section>

    <section class="card">
      <h3>Helyszínek <span class="muted small" id="spaces-sum"></span></h3>
      <div id="spaces-list"></div>
    </section>

    <section class="card">
      <h3>Szolgáltatások</h3>
      <div id="extras-list"></div>
    </section>

    <section class="card">
      <h3>Egyedi tételek</h3>
      <div id="custom-list"></div>
      <button type="button" class="btn small" data-act="add-custom">+ Tétel hozzáadása</button>
    </section>

    <section class="card">
      <h3>Kedvezmény és megjegyzés</h3>
      <div class="grid2">
        ${inp('Kedvezmény a teljes összegből (%)', 'discountPct', quote.discountPct, 'number', 'min="0" max="100" step="0.5"')}
        <span></span>
      </div>
      <label>Megjegyzés az ajánlaton
        <textarea data-path="notes" rows="3">${esc(quote.notes)}</textarea>
      </label>
    </section>`;

  renderSpaces(app);
  renderExtras(app);
  renderCustom(app);

  // események
  f.oninput = (e) => {
    const t = e.target;
    if (t.dataset.path) {
      let v = t.value;
      if (t.type === 'number') v = v === '' ? '' : Number(v);
      setPath(app.quote, t.dataset.path, v);
      app.touch();
      refresh(app, { soft: true, scene: t.dataset.path === 'event.guests' || t.dataset.path === 'event.title' });
    }
    if (t.dataset.space) onSpaceInput(app, t);
    if (t.dataset.extra) onExtraInput(app, t);
    if (t.dataset.custom != null) onCustomInput(app, t);
  };
  f.onchange = (e) => {
    const t = e.target;
    if (t.name === 'pkg') {
      applyPackage(app.data, app.quote, t.value);
      app.touch();
      $$('.pkg', f).forEach((l) => l.classList.toggle('on', l.contains(t)));
      renderSpaces(app);
      refresh(app);
    }
    if (t.dataset.toggleSpace) {
      const id = t.dataset.toggleSpace;
      toggleSpace(app, id, t.checked);
    }
    if (t.dataset.toggleExtra) {
      const id = t.dataset.toggleExtra;
      if (t.checked) app.quote.extras[id] = { on: true, qty: null, mult: 1 };
      else delete app.quote.extras[id];
      app.touch();
      renderExtras(app);
      refresh(app, { soft: true });
    }
    if (t.dataset.path === 'status') app.touch();
  };
  f.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'save') app.saveQuote();
    if (act === 'new') app.newQuote();
    if (act === 'dup') app.duplicateQuote();
    if (act === 'print') app.openPrint();
    if (act === 'add-custom') {
      app.quote.customLines.push({ name: '', qty: 1, unit: 'db', price: 0 });
      app.touch();
      renderCustom(app);
    }
    if (act === 'del-custom') {
      app.quote.customLines.splice(Number(b.dataset.idx), 1);
      app.touch();
      renderCustom(app);
      refresh(app, { soft: true });
    }
    if (act === 'clear-guests') {
      app.quote.spaces[b.dataset.id].guests = null;
      app.touch();
      renderSpaces(app);
      refresh(app);
    }
  };
}

function pkgPriceLabel(p, data) {
  if (p.pricingMode === 'discount') return `${fmtNum(p.value)}% csomagkedvezmény a listaárból`;
  if (p.pricingMode === 'hourly') return `${fmtMoney(p.value, data.settings.currency)} / óra`;
  if (p.pricingMode === 'fixed') return `${fmtMoney(p.value, data.settings.currency)} / alkalom`;
  return '';
}

function inp(label, path, value, type = 'text', extra = '') {
  return `<label>${esc(label)}<input type="${type}" data-path="${path}" value="${esc(value ?? '')}" ${extra}></label>`;
}

export function toggleSpace(app, id, on) {
  const q = app.quote;
  if (on) q.spaces[id] = q.spaces[id] || { layout: null, guests: null };
  else delete q.spaces[id];
  // ha a választás már nem egyezik a csomaggal, egyedi összeállítás lesz belőle
  if (q.packageId) {
    const p = app.data.packages.find((x) => x.id === q.packageId);
    const same = p && p.spaceIds.length === Object.keys(q.spaces).length && p.spaceIds.every((s) => q.spaces[s]);
    if (!same) {
      q.packageId = '';
      $$('input[name="pkg"]').forEach((r) => {
        r.checked = r.value === '';
        r.closest('.pkg').classList.toggle('on', r.value === '');
      });
    }
  }
  app.touch();
  renderSpaces(app);
  refresh(app);
}

function renderSpaces(app) {
  const { data, quote } = app;
  const el = $('#spaces-list');
  if (!el) return;
  const c = app.calc || calcQuote(data, quote);
  const cur = data.settings.currency;
  const groups = data.settings.levels.map((L) => ({
    L,
    items: data.spaces.filter((s) => isRentable(s) && s.level === L.id),
  }));
  el.innerHTML = groups
    .map(
      ({ L, items }) => `
      <div class="level-group">
        <div class="level-head">
          <b>${esc(L.name)}</b>
          <span>
            <button type="button" class="link" data-level-all="${L.id}">mind</button> ·
            <button type="button" class="link" data-level-none="${L.id}">egyik sem</button>
          </span>
        </div>
        <table class="spaces">
          <thead><tr><th></th><th>Tér</th><th class="r">m²</th><th>Elrendezés</th><th class="r">Kapacitás</th><th class="r">Létszám</th><th class="r">Ár (nettó)</th></tr></thead>
          <tbody>
          ${items
            .map((s) => {
              const sel = quote.spaces[s.id];
              const a = c.alloc[s.id];
              const caps = capacities(s, data.seatTypes);
              const layouts = layoutsFor(s, data.seatTypes);
              const line = c.spaceLines.find((l) => l.id === s.id);
              const listPrice = spaceBasePrice(s, Number(quote.event.hours) || 0, Number(quote.event.setupHours) || 0, data.settings).total;
              const capTxt = sel && a ? `${fmtNum(a.capacity)} fő` : Object.entries(caps).map(([k, v]) => `${v}${k === 'theater' ? ' ülőhely' : k === 'seated' ? ' ültetve' : ' állva'}`).join(' / ');
              const over = a && a.guests > a.capacity;
              const tags = [
                (s.spansLevels || 1) > 1 ? '<em class="tag">mindkét szintről</em>' : '',
                s.type === 'gallery' ? '<em class="tag">galéria</em>' : '',
                s.type !== 'hall' && s.type !== 'gallery' ? `<em class="tag">${esc(TYPE_LABELS[s.type] || s.type)}</em>` : '',
              ].join('');
              return `<tr class="${sel ? 'on' : ''} ${over ? 'over' : ''}">
                <td><input type="checkbox" data-toggle-space="${s.id}" ${sel ? 'checked' : ''}></td>
                <td><b>${esc(s.name)}</b> ${tags}${s.notes ? `<div class="muted small">${esc(s.notes)}</div>` : ''}</td>
                <td class="r">${fmtNum(s.area, 0)}</td>
                <td>${
                  sel && layouts.length > 1
                    ? `<select data-space="${s.id}" data-field="layout">${layouts
                        .map((l) => `<option value="${l.id}" ${(sel.layout || defaultLayout(s, data.seatTypes)) === l.id ? 'selected' : ''}>${esc(l.label)}</option>`)
                        .join('')}</select>`
                    : `<span class="muted small">${esc(layouts[0]?.label || '–')}</span>`
                }</td>
                <td class="r cap" data-cap="${s.id}">${capTxt}</td>
                <td class="r">${
                  sel
                    ? `<input type="number" min="0" class="num" data-space="${s.id}" data-field="guests" value="${sel.guests ?? ''}" placeholder="${a ? a.guests : ''}" title="Üresen hagyva automatikus elosztás">`
                    : ''
                }</td>
                <td class="r" data-price="${s.id}">${sel && line ? fmtMoney(line.total, cur) : `<span class="muted">${fmtMoney(listPrice, cur)}</span>`}</td>
              </tr>`;
            })
            .join('')}
          </tbody>
        </table>
      </div>`,
    )
    .join('');
  el.onclick = (e) => {
    const all = e.target.dataset.levelAll;
    const none = e.target.dataset.levelNone;
    if (!all && !none) return;
    const lvl = all || none;
    for (const s of data.spaces.filter((x) => isRentable(x) && x.level === lvl)) {
      if (all) quote.spaces[s.id] = quote.spaces[s.id] || { layout: null, guests: null };
      else delete quote.spaces[s.id];
    }
    quote.packageId = '';
    $$('input[name="pkg"]').forEach((r) => {
      r.checked = r.value === '';
      r.closest('.pkg').classList.toggle('on', r.value === '');
    });
    app.touch();
    renderSpaces(app);
    refresh(app);
  };
}

function onSpaceInput(app, t) {
  const sel = app.quote.spaces[t.dataset.space];
  if (!sel) return;
  if (t.dataset.field === 'layout') sel.layout = t.value;
  if (t.dataset.field === 'guests') sel.guests = t.value === '' ? null : Number(t.value);
  app.touch();
  if (t.dataset.field === 'layout') {
    renderSpaces(app);
    refresh(app);
  } else refresh(app, { soft: true, scene: true });
}

function renderExtras(app) {
  const { data, quote } = app;
  const el = $('#extras-list');
  const cur = data.settings.currency;
  const cats = [...new Set(data.extras.map((x) => x.category || 'Egyéb'))];
  el.innerHTML = cats
    .map(
      (cat) => `
    <div class="extra-cat"><b>${esc(cat)}</b></div>
    <table class="extras"><tbody>
    ${data.extras
      .filter((x) => (x.category || 'Egyéb') === cat)
      .map((x) => {
        const sel = quote.extras[x.id];
        const auto = extraDefaultQty(x, quote);
        const qtyLabel = { per_person: 'fő', per_person_hour: 'fő×óra', per_hour: 'óra', flat: 'alkalom', piece: 'db' }[x.unit] || '';
        const multLabel = x.unit === 'per_hour' ? 'fő' : '×';
        return `<tr class="${sel ? 'on' : ''}">
          <td><input type="checkbox" data-toggle-extra="${x.id}" ${sel ? 'checked' : ''}></td>
          <td>${esc(x.name)}</td>
          <td class="r muted small">${fmtNum(x.price)} ${esc(UNIT_LABELS[x.unit] || '')}</td>
          <td class="r">${
            sel
              ? `<input type="number" class="num" min="0" step="0.5" data-extra="${x.id}" data-field="qty" value="${sel.qty ?? ''}" placeholder="${auto}"> <span class="muted small">${qtyLabel}</span>`
              : ''
          }</td>
          <td class="r">${
            sel && (x.unit === 'per_hour' || x.unit === 'piece' || x.unit === 'flat')
              ? `<input type="number" class="num s" min="1" step="1" data-extra="${x.id}" data-field="mult" value="${sel.mult ?? 1}"> <span class="muted small">${multLabel}</span>`
              : ''
          }</td>
          <td class="r" data-extra-total="${x.id}"></td>
        </tr>`;
      })
      .join('')}
    </tbody></table>`,
    )
    .join('');
  updateExtraTotals(app);
}

function updateExtraTotals(app) {
  const c = app.calc;
  if (!c) return;
  $$('[data-extra-total]').forEach((td) => {
    const l = c.extraLines.find((x) => x.id === td.dataset.extraTotal);
    td.textContent = l ? fmtMoney(l.total, app.data.settings.currency) : '';
  });
}

function onExtraInput(app, t) {
  const sel = app.quote.extras[t.dataset.extra];
  if (!sel) return;
  const v = t.value === '' ? null : Number(t.value);
  sel[t.dataset.field] = t.dataset.field === 'mult' ? v || 1 : v;
  app.touch();
  refresh(app, { soft: true });
}

function renderCustom(app) {
  const el = $('#custom-list');
  const lines = app.quote.customLines;
  el.innerHTML = lines.length
    ? `<table class="custom"><thead><tr><th>Megnevezés</th><th class="r">Menny.</th><th>Egység</th><th class="r">Egységár</th><th></th></tr></thead><tbody>
      ${lines
        .map(
          (l, i) => `<tr>
          <td><input data-custom="${i}" data-field="name" value="${esc(l.name)}" placeholder="pl. Dekoráció"></td>
          <td class="r"><input type="number" class="num" data-custom="${i}" data-field="qty" value="${esc(l.qty)}"></td>
          <td><input class="s" data-custom="${i}" data-field="unit" value="${esc(l.unit)}"></td>
          <td class="r"><input type="number" class="num" data-custom="${i}" data-field="price" value="${esc(l.price)}"></td>
          <td><button type="button" class="link danger" data-act="del-custom" data-idx="${i}">törlés</button></td>
        </tr>`,
        )
        .join('')}
      </tbody></table>`
    : '<div class="muted small">Nincs egyedi tétel.</div>';
}

function onCustomInput(app, t) {
  const l = app.quote.customLines[Number(t.dataset.custom)];
  const f = t.dataset.field;
  l[f] = f === 'qty' || f === 'price' ? Number(t.value) || 0 : t.value;
  app.touch();
  refresh(app, { soft: true });
}

// --------------------------------------------------------------------------- összesítő + 3D frissítés
const sceneUpdate = debounce((app) => app.viewer?.update(app.data, app.quote, app.calc.alloc), 120);

export function refresh(app, { soft = false, scene = !soft } = {}) {
  app.calc = calcQuote(app.data, app.quote);
  const c = app.calc;
  const cur = app.data.settings.currency;

  // táblázat-cellák frissítése újrarajzolás nélkül
  for (const l of c.spaceLines) {
    const cap = $(`[data-cap="${l.id}"]`);
    if (cap) cap.textContent = `${fmtNum(l.capacity)} fő`;
    const pr = $(`[data-price="${l.id}"]`);
    if (pr) pr.textContent = fmtMoney(l.total, cur);
    const g = $(`input[data-space="${l.id}"][data-field="guests"]`);
    if (g) {
      g.placeholder = l.guests;
      g.closest('tr').classList.toggle('over', l.guests > l.capacity);
    }
  }
  const sum = $('#spaces-sum');
  if (sum) {
    const n = c.spaceLines.length;
    sum.textContent = n ? `— ${n} tér kiválasztva · ${fmtNum(c.spaceLines.reduce((a, l) => a + (l.area || 0), 0))} m² · ${fmtNum(c.theaterCap)} ülőhely` : '';
  }
  updateExtraTotals(app);
  renderSummary(app);
  renderSpaceListPanel(app);
  if (scene) sceneUpdate(app);
}

function renderSummary(app) {
  const c = app.calc;
  const cur = app.data.settings.currency;
  const el = $('#summary');
  if (!el) return;
  const row = (l, v, cls = '') => `<div class="sum-row ${cls}"><span>${l}</span><b>${v}</b></div>`;
  el.innerHTML = `
    <h3>Összesítő <span class="muted small">${esc(app.quote.number)}</span></h3>
    ${row(`Helyszínek (${c.spaceLines.length})`, fmtMoney(c.spaceLines.reduce((a, l) => a + l.total, 0), cur))}
    ${c.pkgLine ? row(`Csomag: ${esc(c.pkgLine.name)}`, fmtMoney(c.pkgLine.adjustment, cur), 'neg') : ''}
    ${row(`Szolgáltatások (${c.extraLines.length})`, fmtMoney(c.extrasTotal, cur))}
    ${c.customLines.length ? row('Egyedi tételek', fmtMoney(c.customTotal, cur)) : ''}
    ${c.discount ? row(`Kedvezmény (${fmtNum(c.discountPct, 1)}%)`, fmtMoney(-c.discount, cur), 'neg') : ''}
    <hr>
    ${row('Nettó összesen', fmtMoney(c.net, cur), 'strong')}
    ${row(`ÁFA (${fmtNum(app.data.settings.vatPct)}%)`, fmtMoney(c.vat, cur))}
    ${row('Bruttó összesen', fmtMoney(c.gross, cur), 'total')}
    <div class="stats">
      <span><b>${fmtNum(app.quote.event.guests)}</b> fő</span>
      <span><b>${fmtNum(c.theaterGuests)}/${fmtNum(c.theaterCap)}</b> ülőhely foglalt</span>
      <span><b>${fmtNum(app.quote.event.hours, 1)}</b> óra</span>
    </div>
    ${c.warnings.map((w) => `<div class="note err">⚠ ${esc(w)}</div>`).join('')}
    ${c.infos.map((w) => `<div class="note info">ℹ ${esc(w)}</div>`).join('')}`;
}

/** Az összes tér listája a 3D nézet mellett; kattintásra kijelöli a teret. */
export function renderSpaceListPanel(app) {
  const el = $('#space-list-panel');
  if (!el || !el.classList.contains('open')) return;
  const sel = app.viewer?.selectedId;
  const groups = app.data.settings.levels.map((L) => ({ L, items: app.data.spaces.filter((s) => s.level === L.id && !s.hidden) }));
  el.innerHTML = `
    <div class="slp-head"><b>Terek</b><button type="button" class="link" data-clear>kijelölés törlése</button></div>
    ${groups
      .map(
        ({ L, items }) => `<div class="slp-level">${esc(L.short || L.name)}</div>
      ${[items.filter(isRentable), items.filter((s) => !isRentable(s))]
        .map((list, gi) => {
          const html = list.map((s) => {
          const caps = capacities(s, app.data.seatTypes);
          const cap = caps.theater ? `${caps.theater} hely` : caps.seated && caps.standing ? `${caps.seated}/${caps.standing} fő` : caps.standing ? `${caps.standing} fő` : '';
          const on = !!app.quote.spaces[s.id];
          return `<button type="button" class="slp-item ${s.id === sel ? 'sel' : ''} ${on ? 'on' : ''} ${isRentable(s) ? '' : 'svc'}" data-sel="${esc(s.id)}">
            <i></i><span>${esc(s.name)}</span><small>${cap || (s.area ? fmtNum(s.area) + ' m²' : '')}</small></button>`;
          }).join('');
          if (!gi || !list.length) return html;
          return `<details class="slp-svc" ${list.some((s) => s.id === sel) ? 'open' : ''}><summary>Kiszolgáló helyiségek (${list.length})</summary>${html}</details>`;
        })
        .join('')}`,
      )
      .join('')}`;
  el.onclick = (e) => {
    if (e.target.closest('[data-clear]')) {
      app.viewer.clearSelection();
      $('#space-info').hidden = true;
      renderSpaceListPanel(app);
      return;
    }
    const b = e.target.closest('[data-sel]');
    if (b) app.selectSpace(b.dataset.sel);
  };
}

/** Tér-infó buborék (3D padlóra kattintáskor) */
export function showSpaceInfo(app, id) {
  const s = app.data.spaces.find((x) => x.id === id);
  const box = $('#space-info');
  if (!s || !box) return;
  const caps = capacities(s, app.data.seatTypes);
  const on = !!app.quote.spaces[id];
  box.innerHTML = `
    <button type="button" class="close" data-x>×</button>
    <h4>${esc(s.name)}</h4>
    <div class="muted small">${esc(TYPE_LABELS[s.type] || s.type)} · ${fmtNum(s.area)} m²</div>
    <ul>${Object.entries(caps)
      .map(([k, v]) => `<li>${k === 'theater' ? 'Színházi' : k === 'seated' ? 'Ültetve' : 'Állva'}: <b>${v} fő</b></li>`)
      .join('')}</ul>
    ${s.officialSeats ? `<p class="small muted">Hivatalos férőhely (ETELE bejárás): ${s.officialSeats}${caps.theater && caps.theater !== s.officialSeats ? ` – az ülésrend ${caps.theater} helyet ad, egyeztetendő` : ''}</p>` : ''}
    ${s.notes ? `<p class="small">${esc(s.notes)}</p>` : ''}
    ${isRentable(s) ? `<button type="button" class="btn ${on ? '' : 'primary'}" data-t>${on ? 'Eltávolítás az ajánlatból' : 'Hozzáadás az ajánlathoz'}</button>` : '<div class="muted small">Nem bérelhető.</div>'}`;
  box.hidden = false;
  box.onclick = (e) => {
    if (e.target.closest('[data-x]')) {
      box.hidden = true;
      app.viewer?.clearSelection();
      renderSpaceListPanel(app);
    }
    if (e.target.closest('[data-t]')) {
      toggleSpace(app, id, !on);
      showSpaceInfo(app, id);
      toast(on ? `${s.name} eltávolítva` : `${s.name} hozzáadva`);
    }
  };
}
