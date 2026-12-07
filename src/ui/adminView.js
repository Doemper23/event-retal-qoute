import { esc, $, $$, toast, setPath, getPath } from './util.js';
import { TYPE_LABELS, UNIT_LABELS } from '../data/defaults.js';
import { seatCount, capacities } from '../calc.js';
import { downloadJSON, resetData, clone } from '../store.js';
import { polysOf, bboxOf, labelPoint } from '../three/venue3d.js';

const TABS = [
  ['general', 'Általános'],
  ['spaces', 'Terek és termek'],
  ['packages', 'Csomagok'],
  ['extras', 'Szolgáltatások'],
  ['seats', 'Ülőhely-típusok'],
  ['links', 'Átjárók, kordonok'],
  ['io', 'Mentés / betöltés'],
];

let tab = 'general';
let selSpace = null;

export function renderAdminView(app) {
  const root = $('#view-admin');
  root.innerHTML = `
    <div class="admin">
      <nav class="admin-tabs">${TABS.map(([id, l]) => `<button data-tab="${id}" class="${tab === id ? 'on' : ''}">${l}</button>`).join('')}</nav>
      <div class="admin-body" id="admin-body"></div>
    </div>`;
  root.querySelector('.admin-tabs').onclick = (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    tab = b.dataset.tab;
    renderAdminView(app);
  };
  const body = $('#admin-body');
  ({ general, spaces, packages, extras, seats, links, io })[tab](app, body);
}

// ---------------------------------------------------------------- Általános
function general(app, body) {
  const s = app.data.settings;
  const f = (label, key, type = 'text', extra = '') =>
    `<label>${label}<input type="${type}" data-set="${key}" value="${esc(s[key] ?? '')}" ${extra}></label>`;
  body.innerHTML = `
    <section class="card">
      <h3>Cég és helyszín</h3>
      <div class="grid2">
        ${f('Cégnév (ajánlat fejléce)', 'companyName')}
        ${f('Helyszín neve', 'venueName')}
        ${f('Cím', 'address')}
        ${f('Kapcsolattartó', 'contactName')}
        ${f('E-mail', 'email')}
        ${f('Telefon', 'phone')}
        ${f('Weboldal', 'website')}
      </div>
    </section>
    <section class="card">
      <h3>Árazás és ajánlat</h3>
      <div class="grid3">
        ${f('Pénznem', 'currency')}
        ${f('ÁFA (%)', 'vatPct', 'number', 'step="0.1"')}
        ${f('Ajánlatszám előtag', 'quotePrefix')}
        ${f('Érvényesség (nap)', 'validityDays', 'number')}
        ${f('Napidíj alkalmazása ennyi órától', 'dayThresholdHours', 'number', 'step="0.5"')}
        ${f('Épülés/bontás óradíj (% a bérleti óradíjból)', 'prepRatePct', 'number')}
        ${f('Alapértelmezett épülés + bontás (óra)', 'defaultSetupHours', 'number', 'step="0.5"')}
      </div>
      <label>Figyelmeztetés az ajánlatkészítő tetején (üresen hagyva nem jelenik meg)
        <input data-set="priceNote" value="${esc(s.priceNote || '')}"></label>
      <label>Feltételek (az ajánlat alján)
        <textarea data-set="terms" rows="6">${esc(s.terms || '')}</textarea></label>
    </section>
    <section class="card">
      <h3>Szintek</h3>
      <table class="edit">
        <thead><tr><th>Azonosító</th><th>Név</th><th>Rövid név</th><th>Padlószint (m)</th><th>Belmagasság (m)</th></tr></thead>
        <tbody>${s.levels
          .map(
            (l, i) => `<tr><td><code>${esc(l.id)}</code></td>
          <td><input data-lvl="${i}.name" value="${esc(l.name)}"></td>
          <td><input data-lvl="${i}.short" value="${esc(l.short)}"></td>
          <td><input type="number" step="0.1" data-lvl="${i}.elevation" value="${l.elevation}"></td>
          <td><input type="number" step="0.1" data-lvl="${i}.height" value="${l.height}"></td></tr>`,
          )
          .join('')}</tbody>
      </table>
    </section>`;
  body.oninput = (e) => {
    const t = e.target;
    if (t.dataset.set) s[t.dataset.set] = t.type === 'number' ? Number(t.value) : t.value;
    if (t.dataset.lvl) {
      const [i, k] = t.dataset.lvl.split('.');
      s.levels[i][k] = t.type === 'number' ? Number(t.value) : t.value;
    }
    app.dataChanged();
  };
}

// ---------------------------------------------------------------- Terek
// sokszögek: soronként egy „x, y” pont, a sokszögeket üres sor választja el
const polysToText = (polys) => (polys || []).map((p) => p.map(([x, y]) => `${x}, ${y}`).join('\n')).join('\n\n');
const textToPolys = (txt) =>
  txt
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split('\n')
        .map((l) => l.split(/[,;\s]+/).filter(Boolean).map(Number))
        .filter((a) => a.length === 2 && a.every((n) => !isNaN(n))),
    )
    .filter((p) => p.length >= 3);
const doorsToText = (doors) => (doors || []).map((d) => `${d.level}, ${d.x}, ${d.y}, ${d.to}`).join('\n');
const textToDoors = (txt) =>
  txt
    .split('\n')
    .map((l) => l.split(/[,;]\s*/).map((x) => x.trim()))
    .filter((a) => a.length >= 4 && !isNaN(Number(a[1])) && !isNaN(Number(a[2])))
    .map(([level, x, y, to]) => ({ level, x: Number(x), y: Number(y), to }));

function spaces(app, body) {
  const d = app.data;
  if (!selSpace || !d.spaces.find((s) => s.id === selSpace)) selSpace = d.spaces[0]?.id;
  const s = d.spaces.find((x) => x.id === selSpace);
  const levels = d.settings.levels;
  body.innerHTML = `
    <div class="space-admin">
      <div class="space-list card">
        <div class="row-between"><h3>Terek</h3><button class="btn small" data-act="add">+ Új</button></div>
        ${levels
          .map(
            (L) => `<div class="muted small level-title">${esc(L.name)}</div>
          ${d.spaces
            .filter((x) => x.level === L.id)
            .map(
              (x) => `<button class="space-item ${x.id === selSpace ? 'on' : ''}" data-sel="${x.id}">
                <b>${esc(x.name)}</b><span>${esc(TYPE_LABELS[x.type] || x.type)} · ${Math.round(x.area || 0)} m²</span></button>`,
            )
            .join('')}`,
          )
          .join('')}
      </div>
      <div class="space-edit">${s ? spaceEditor(app, s) : '<div class="card">Nincs kiválasztott tér.</div>'}</div>
    </div>`;

  body.onclick = (e) => {
    const sel = e.target.closest('[data-sel]');
    if (sel) {
      selSpace = sel.dataset.sel;
      spaces(app, body);
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'add') {
      const id = 'sp' + Date.now().toString(36);
      d.spaces.push({ id, name: 'Új tér', type: 'hall', level: 'comfort', area: 100, polys: [[[0, 0], [10, 0], [10, 10], [0, 10]]], height: 4.2, standing: 0, seated: 0, screen: 'N', rake: 0.3, seatMap: ['SSSSSSSS'], doors: [], pricing: { hourly: 100000, dayRate: 0, minHours: 2 }, notes: '' });
      selSpace = id;
      app.dataChanged();
      spaces(app, body);
    }
    if (act === 'dup' && s) {
      const c = clone(s);
      c.id = s.id + '-' + Date.now().toString(36).slice(-3);
      c.name = s.name + ' (másolat)';
      d.spaces.push(c);
      selSpace = c.id;
      app.dataChanged();
      spaces(app, body);
    }
    if (act === 'del' && s && confirm(`Biztosan törli: ${s.name}?`)) {
      d.spaces = d.spaces.filter((x) => x.id !== s.id);
      d.packages.forEach((p) => (p.spaceIds = p.spaceIds.filter((x) => x !== s.id)));
      delete app.quote.spaces[s.id];
      selSpace = null;
      app.dataChanged();
      spaces(app, body);
    }
  };
  body.oninput = (e) => {
    const t = e.target;
    if (!s) return;
    const k = t.dataset.f;
    if (!k) return;
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.num != null) v = t.value === '' ? 0 : Number(t.value);
    if (k === 'polys' || k === 'upperPolys') v = textToPolys(t.value);
    if (k === 'doors') v = textToDoors(t.value);
    if (k === 'theme.seatsText') {
      s.theme = s.theme || {};
      s.theme.seats = t.value.split(',').map((x) => x.trim()).filter((x) => /^#[0-9a-f]{3,8}$/i.test(x));
      app.dataChanged();
      return;
    }
    if (k.startsWith('theme.') && !s.theme) s.theme = {};
    if (k === 'seatMap') v = t.value.split('\n').map((r) => r.replace(/\s+$/, '')).filter((r) => r.length);
    if (k === 'id') {
      const nv = t.value.trim();
      if (!nv || d.spaces.some((x) => x !== s && x.id === nv)) return;
      renameSpaceId(app, s.id, nv);
      selSpace = nv;
      app.dataChanged();
      return;
    }
    setPath(s, k, v);
    app.dataChanged();
    if (k === 'seatMap') $('#seat-preview').innerHTML = seatPreview(app, s);
    if (k === 'polys' || k === 'upperPolys' || k === 'doors') $('#plan-preview').innerHTML = planSvg(app, s);
    if (['name', 'type', 'level', 'area'].includes(k)) {
      const item = $(`[data-sel="${CSS.escape(s.id)}"]`);
      if (item) item.innerHTML = `<b>${esc(s.name)}</b><span>${esc(TYPE_LABELS[s.type] || s.type)} · ${Math.round(s.area || 0)} m²</span>`;
    }
  };
  body.onchange = (e) => {
    if (['type', 'level', 'spansLevels'].includes(e.target.dataset.f)) spaces(app, body);
  };
}

function renameSpaceId(app, oldId, newId) {
  const d = app.data;
  const s = d.spaces.find((x) => x.id === oldId);
  s.id = newId;
  for (const x of d.spaces) {
    if (x.parent === oldId) x.parent = newId;
    for (const door of x.doors || []) if (door.to === oldId) door.to = newId;
  }
  for (const p of d.packages) p.spaceIds = p.spaceIds.map((i) => (i === oldId ? newId : i));
  for (const c of d.connectors || []) {
    if (c.from === oldId) c.from = newId;
    if (c.to === oldId) c.to = newId;
  }
  for (const c of d.separators || []) {
    if (c.a === oldId) c.a = newId;
    if (c.b === oldId) c.b = newId;
  }
  if (app.quote.spaces[oldId]) {
    app.quote.spaces[newId] = app.quote.spaces[oldId];
    delete app.quote.spaces[oldId];
  }
}

function spaceEditor(app, s) {
  const d = app.data;
  const isHall = s.type === 'hall' || s.type === 'gallery';
  const num = (label, key, step = 1, help = '') =>
    `<label>${label}<input type="number" step="${step}" data-f="${key}" data-num value="${esc(getPath(s, key) ?? '')}">${help ? `<small class="muted">${help}</small>` : ''}</label>`;
  const txt = (label, key) => `<label>${label}<input data-f="${key}" value="${esc(getPath(s, key) ?? '')}"></label>`;
  const sel = (label, key, opts) =>
    `<label>${label}<select data-f="${key}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(getPath(s, key) ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const caps = capacities(s, d.seatTypes);
  const colorIn = (label, key, def) =>
    `<label>${label}<input type="color" data-f="${key}" value="${esc(getPath(s, key) || def)}"></label>`;
  return `
    <section class="card">
      <div class="row-between">
        <h3>${esc(s.name)}</h3>
        <span><button class="btn small" data-act="dup">Másolat</button> <button class="btn small danger" data-act="del">Törlés</button></span>
      </div>
      <div class="grid3">
        ${txt('Név', 'name')}
        <label>Azonosító (egyedi)<input data-f="id" value="${esc(s.id)}"></label>
        ${sel('Típus', 'type', Object.entries(TYPE_LABELS))}
        ${sel('Szint', 'level', d.settings.levels.map((l) => [l.id, l.name]))}
        ${sel('Hány szintet ér át', 'spansLevels', [['1', '1 szint'], ['2', '2 szint (galériás / mindkét szintről elérhető)']])}
        ${s.type === 'gallery' ? sel('Szülő terem (közös vászon)', 'parent', [['', '—'], ...d.spaces.filter((x) => x.type === 'hall').map((x) => [x.id, x.name])]) : ''}
        ${num('Alapterület (m²)', 'area', 0.1)}
        ${num('Belmagasság (m)', 'height', 0.1)}
        <label class="check"><input type="checkbox" data-f="hidden" ${s.hidden ? 'checked' : ''}> Rejtett a 3D-ben</label>
      </div>
    </section>
    <section class="card">
      <h3>Kapacitás és ár</h3>
      <div class="grid3">
        ${isHall ? `<label>Színházi kapacitás<input disabled value="${caps.theater || 0} fő (ülésrendből)"></label>` : ''}
        ${num('Állófogadás / könyöklős (fő)', 'standing')}
        ${s.type === 'restaurant' ? num('Könyöklős ajánlott felső határ (fő)', 'standingMin', 1, 'efölött figyelmeztet') : ''}
        ${num('Ültetett (fő)', 'seated')}
        ${s.type === 'restaurant' ? num('Fő / asztal (3D)', 'seatsPerTable') : ''}
        ${num(`Óradíj (${esc(d.settings.currency)}/óra, nettó)`, 'pricing.hourly', 1000)}
        ${num(`Napidíj (${esc(d.settings.currency)}, 0 = nincs)`, 'pricing.dayRate', 1000)}
        ${num('Minimum bérleti idő (óra)', 'pricing.minHours', 0.5)}
      </div>
      <label>Megjegyzés (az ajánlatkészítőben megjelenik)<textarea data-f="notes" rows="2">${esc(s.notes || '')}</textarea></label>
    </section>
    <section class="card">
      <h3>Elhelyezkedés a 3D modellben</h3>
      <div class="geo">
        <div>
          <label><span class="lbl">Körvonal (méter): soronként egy <code>x, y</code> pont; több sokszög esetén üres sor választja el őket</span>
            <textarea data-f="polys" rows="8" class="mono">${esc(polysToText(polysOf(s)))}</textarea></label>
          ${
            (s.spansLevels || 1) > 1
              ? `<label><span class="lbl">Felső (Premium szinti) körvonal – kétszintes teremnél</span>
            <textarea data-f="upperPolys" rows="5" class="mono">${esc(polysToText(s.upperPolys || []))}</textarea></label>`
              : ''
          }
          ${
            isHall || s.doors?.length
              ? `<label><span class="lbl">Ajtók: <code>szint, x, y, cél-tér-azonosító</code> – soronként egy</span>
            <textarea data-f="doors" rows="3" class="mono">${esc(doorsToText(s.doors))}</textarea>
            <small class="muted lbl">Szintek: ${d.settings.levels.map((l) => `<code>${l.id}</code>`).join(', ')}. Ha a cél-tér bérelt, de ez a terem nem, a 3D-ben kordon jelenik meg az ajtó előtt.</small></label>`
              : ''
          }
        </div>
        <div class="plan" id="plan-preview">${planSvg(app, s)}</div>
      </div>
    </section>
    <section class="card">
      <h3>Színvilág (3D)</h3>
      <div class="grid3">
        ${isHall ? colorIn('Falburkolat', 'theme.wall', '#7a7f8a') : ''}
        ${isHall ? colorIn('Alsó falsáv', 'theme.lower', '#2c2e34') : ''}
        ${isHall ? colorIn('Fénycsík (LED)', 'theme.led', '#ffffff') : ''}
        ${isHall ? colorIn('Padló', 'theme.floor', '#3e4048') : ''}
        ${sel('Padlóminta', 'theme.floorStyle', [['', '— egyszínű —'], ['granite', 'Sötét gránit (Comfort előtér)'], ['swirl', 'Mintás szőnyeg (Premium)'], ['triangles', 'Háromszög-minta (étterem)'], ['hexWarm', 'Hatszög szőnyeg, bézs'], ['hexSage', 'Hatszög szőnyeg, zsálya'], ['pixel', 'PIXEL csempe'], ['kids', 'KIDS pöttyös']])}
        ${isHall ? `<label>Ülésszínek (vesszővel, az első a domináns)<input data-f="theme.seatsText" value="${esc((s.theme?.seats || []).join(', '))}"></label>` : ''}
        ${isHall ? sel('Színkeverés', 'theme.mix', [['', 'Egy fő szín + árnyalatok'], ['random', 'Vegyes, sokszínű']]) : ''}
        ${isHall ? `<label class="check"><input type="checkbox" data-f="theme.recliner" ${s.theme?.recliner ? 'checked' : ''}> Motoros fotelek dió asztalkával</label>` : ''}
        ${isHall ? num('Hivatalos férőhely (összevetéshez)', 'officialSeats') : ''}
      </div>
      <small class="muted">Kiinduló értékek: az ETELE Cinema virtuális bejárásának fotói alapján.</small>
    </section>
    ${
      isHall
        ? `<section class="card">
      <h3>Ülésrend</h3>
      <div class="grid3">
        ${sel('Vászon helye', 'screen', [['N', 'Észak (felül)'], ['S', 'Dél (alul)'], ['W', 'Nyugat (balra)'], ['E', 'Kelet (jobbra)']])}
        ${num('Sorok emelkedése (m/sor)', 'rake', 0.01)}
      </div>
      <div class="seatmap-edit">
        <label><span class="lbl">Soronként egy karakter = egy hely. Jelölések: <code>.</code> üres, ${d.seatTypes.map((t) => `<code>${esc(t.code)}</code> ${esc(t.name.toLowerCase())}`).join(', ')}. Az első sor a vászonhoz legközelebbi.</span>
          <textarea data-f="seatMap" rows="${Math.max(6, (s.seatMap || []).length + 1)}" class="mono seatmap">${esc((s.seatMap || []).join('\n'))}</textarea></label>
        <div id="seat-preview">${seatPreview(app, s)}</div>
      </div>
    </section>`
        : ''
    }`;
}

function seatPreview(app, s) {
  const types = Object.fromEntries(app.data.seatTypes.map((t) => [t.code, t]));
  const map = s.seatMap || [];
  const n = seatCount(s, app.data.seatTypes);
  return `<div class="screen-bar">VÁSZON</div>
    <div class="seat-grid">${map
      .map(
        (row, i) => `<div class="seat-row"><span class="rn">${i + 1}</span>${[...row]
          .map((ch) => {
            const t = types[ch];
            return `<i style="background:${t ? t.color : 'transparent'};${ch === 'W' ? 'outline:1px solid #2563b0' : ''}" title="${esc(t?.name || '')}"></i>`;
          })
          .join('')}</div>`,
      )
      .join('')}</div>
    <div class="muted small">Értékesíthető ülőhelyek: <b>${n}</b></div>`;
}

function planSvg(app, cur) {
  const d = app.data;
  const b = bboxOf(d.spaces.flatMap((s) => [...polysOf(s), ...polysOf(s, true)]));
  const pad = 2;
  const vb = `${b.minX - pad} ${b.minY - pad} ${b.maxX - b.minX + 2 * pad} ${b.maxY - b.minY + 2 * pad}`;
  const lvl = cur.level;
  const sp = d.spaces.filter((s) => s.level === lvl || ((s.spansLevels || 1) > 1 && lvl === 'premium'));
  const color = (s) => (s.id === cur.id ? '#c8743a' : s.type === 'foyer' || s.type === 'restaurant' ? '#efe3cc' : s.type === 'service' ? '#ececea' : '#d9d9d9');
  const ptsAttr = (p) => p.map(([x, y]) => `${x},${y}`).join(' ');
  const shapes = (s) => (lvl === 'premium' && (s.spansLevels || 1) > 1 ? polysOf(s, true) : polysOf(s));
  return `<svg viewBox="${vb}" class="plan-svg">
    ${sp
      .map((s) =>
        shapes(s)
          .map((p) => `<polygon points="${ptsAttr(p)}" fill="${color(s)}" stroke="#777" stroke-width="0.12"><title>${esc(s.name)}</title></polygon>`)
          .join(''),
      )
      .join('')}
    ${(d.connectors || []).map((c) => `<line x1="${c.x}" y1="${c.y}" x2="${c.x + (c.dx || 0) * c.length}" y2="${c.y + (c.dy || 0) * c.length}" stroke="#2f8f5b" stroke-width="${c.width || 2.4}" opacity="0.6"><title>${esc(c.name)}</title></line>`).join('')}
    ${(cur.doors || []).map((dd) => `<circle cx="${dd.x}" cy="${dd.y}" r="0.7" fill="#1f6f4a"><title>Ajtó (${esc(dd.level)}) → ${esc(dd.to)}</title></circle>`).join('')}
    ${sp
      .filter((s) => s.type !== 'service')
      .map((s) => {
        const [x, y] = labelPoint(shapes(s));
        return `<text x="${x}" y="${y}" font-size="1.5" text-anchor="middle" fill="#333">${esc(s.number || s.name.split(' ')[0])}</text>`;
      })
      .join('')}
  </svg>
  <div class="muted small">Felülnézet: ${esc(d.settings.levels.find((l) => l.id === cur.level)?.name || '')}. Kiemelve: ${esc(cur.name)}; zöld pont = ajtó.</div>`;
}

// ---------------------------------------------------------------- Csomagok
function packages(app, body) {
  const d = app.data;
  const rentable = d.spaces.filter((s) => s.type !== 'service');
  body.innerHTML = `
    <div class="row-between"><h3>Csomagok</h3><button class="btn small" data-act="add">+ Új csomag</button></div>
    ${d.packages
      .map(
        (p, i) => `
      <section class="card">
        <div class="grid3">
          <label>Név<input data-p="${i}.name" value="${esc(p.name)}"></label>
          <label>Árazás<select data-p="${i}.pricingMode">
            ${[['discount', 'Kedvezmény a listaárból (%)'], ['hourly', 'Csomag óradíj'], ['fixed', 'Fix csomagár / alkalom']]
              .map(([v, l]) => `<option value="${v}" ${p.pricingMode === v ? 'selected' : ''}>${l}</option>`)
              .join('')}
          </select></label>
          <label>Érték<input type="number" data-p="${i}.value" data-num value="${esc(p.value)}"></label>
        </div>
        <label>Leírás<input data-p="${i}.description" value="${esc(p.description || '')}"></label>
        <label class="check"><input type="checkbox" data-p="${i}.popular" ${p.popular ? 'checked' : ''}> Népszerű (kiemelés)</label>
        <div class="chips">${rentable
          .map((s) => `<label class="chip ${p.spaceIds.includes(s.id) ? 'on' : ''}"><input type="checkbox" data-pkg-space="${i}" value="${s.id}" ${p.spaceIds.includes(s.id) ? 'checked' : ''}>${esc(s.name)}</label>`)
          .join('')}</div>
        <div class="row-between">
          <span class="muted small">${p.spaceIds.length} tér</span>
          <span><button class="btn small" data-act="up" data-i="${i}">↑</button> <button class="btn small danger" data-act="del" data-i="${i}">Törlés</button></span>
        </div>
      </section>`,
      )
      .join('')}`;
  body.oninput = (e) => {
    const t = e.target;
    if (t.dataset.p) {
      const [i, k] = t.dataset.p.split('.');
      d.packages[i][k] = t.type === 'checkbox' ? t.checked : t.dataset.num != null ? Number(t.value) : t.value;
      app.dataChanged();
    }
    if (t.dataset.pkgSpace != null) {
      const p = d.packages[t.dataset.pkgSpace];
      if (t.checked) p.spaceIds.push(t.value);
      else p.spaceIds = p.spaceIds.filter((x) => x !== t.value);
      t.closest('.chip').classList.toggle('on', t.checked);
      app.dataChanged();
    }
  };
  body.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const i = Number(b.dataset.i);
    if (b.dataset.act === 'add') d.packages.push({ id: 'pk' + Date.now().toString(36), name: 'Új csomag', description: '', spaceIds: [], pricingMode: 'discount', value: 10, popular: false });
    if (b.dataset.act === 'del' && confirm('Törli a csomagot?')) d.packages.splice(i, 1);
    if (b.dataset.act === 'up' && i > 0) [d.packages[i - 1], d.packages[i]] = [d.packages[i], d.packages[i - 1]];
    app.dataChanged();
    packages(app, body);
  };
}

// ---------------------------------------------------------------- Szolgáltatások
function extras(app, body) {
  const d = app.data;
  body.innerHTML = `
    <section class="card">
      <div class="row-between"><h3>Szolgáltatások, catering, technika</h3><button class="btn small" data-act="add">+ Új tétel</button></div>
      <table class="edit">
        <thead><tr><th>Kategória</th><th>Megnevezés</th><th>Egység</th><th>Nettó egységár</th><th></th></tr></thead>
        <tbody>${d.extras
          .map(
            (x, i) => `<tr>
          <td><input data-x="${i}.category" value="${esc(x.category)}" list="cats"></td>
          <td><input data-x="${i}.name" value="${esc(x.name)}"></td>
          <td><select data-x="${i}.unit">${Object.entries(UNIT_LABELS)
            .map(([v, l]) => `<option value="${v}" ${x.unit === v ? 'selected' : ''}>${l}</option>`)
            .join('')}</select></td>
          <td><input type="number" data-x="${i}.price" data-num value="${esc(x.price)}"></td>
          <td><button class="link danger" data-act="del" data-i="${i}">törlés</button></td></tr>`,
          )
          .join('')}</tbody>
      </table>
      <datalist id="cats">${[...new Set(d.extras.map((x) => x.category))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <p class="muted small">Ft/fő: a létszámmal szorzódik · Ft/fő/óra: létszám × időtartam · Ft/óra: időtartam × fő (pl. hostess) · Ft/db és Ft/alkalom: darabszám szerint.</p>
    </section>`;
  body.oninput = (e) => {
    const t = e.target;
    if (!t.dataset.x) return;
    const [i, k] = t.dataset.x.split('.');
    d.extras[i][k] = t.dataset.num != null ? Number(t.value) : t.value;
    app.dataChanged();
  };
  body.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'add') d.extras.push({ id: 'x' + Date.now().toString(36), category: 'Egyéb', name: 'Új tétel', unit: 'flat', price: 0 });
    if (b.dataset.act === 'del') {
      const x = d.extras.splice(Number(b.dataset.i), 1)[0];
      delete app.quote.extras[x.id];
    }
    app.dataChanged();
    extras(app, body);
  };
}

// ---------------------------------------------------------------- Ülőhely-típusok
function seats(app, body) {
  const d = app.data;
  body.innerHTML = `
    <section class="card">
      <div class="row-between"><h3>Ülőhely-típusok (ülésrend jelölések)</h3><button class="btn small" data-act="add">+ Új típus</button></div>
      <table class="edit">
        <thead><tr><th>Jel (1 karakter)</th><th>Név</th><th>Szín</th><th>Beleszámít a kapacitásba</th><th></th></tr></thead>
        <tbody>${d.seatTypes
          .map(
            (t, i) => `<tr>
          <td><input maxlength="1" class="s mono" data-t="${i}.code" value="${esc(t.code)}"></td>
          <td><input data-t="${i}.name" value="${esc(t.name)}"></td>
          <td><input type="color" data-t="${i}.color" value="${esc(t.color)}"></td>
          <td><input type="checkbox" data-t="${i}.counts" ${t.counts ? 'checked' : ''}></td>
          <td><button class="link danger" data-act="del" data-i="${i}">törlés</button></td></tr>`,
          )
          .join('')}</tbody>
      </table>
      <p class="muted small">A fekete (X) helyek a teremképeken a másik teremrészhez (pl. galériához) tartoztak vagy nem értékesíthetők – ezért alapból nem számítanak bele a kapacitásba.</p>
    </section>`;
  body.oninput = (e) => {
    const t = e.target;
    if (!t.dataset.t) return;
    const [i, k] = t.dataset.t.split('.');
    d.seatTypes[i][k] = t.type === 'checkbox' ? t.checked : t.value;
    app.dataChanged();
  };
  body.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'add') d.seatTypes.push({ code: '?', name: 'Új típus', color: '#888888', counts: true });
    if (b.dataset.act === 'del') d.seatTypes.splice(Number(b.dataset.i), 1);
    app.dataChanged();
    seats(app, body);
  };
}

// ---------------------------------------------------------------- Átjárók
function links(app, body) {
  const d = app.data;
  const block = (key, title, help) => `
    <section class="card">
      <h3>${title}</h3>
      <p class="muted small">${help}</p>
      <textarea class="mono" rows="8" data-json="${key}">${esc(JSON.stringify(d[key] || [], null, 2))}</textarea>
      <div class="json-status small" data-status="${key}"></div>
    </section>`;
  body.innerHTML =
    block('connectors', 'Szintek közötti átjárók (mozgólépcső, lépcső, lift)', 'Mezők: <code>from</code>/<code>to</code> = a két szint összekötött terének azonosítója; <code>x, y</code> = alsó kezdőpont (m); <code>dx, dy</code> = irány; <code>length</code>, <code>width</code> (m). Ha csak az egyik oldal bérelt, mindkét végén kordon jelenik meg.') +
    block('separators', 'Azonos szinten szomszédos terek határa', 'Mezők: <code>a</code>, <code>b</code> = a két tér azonosítója; <code>x1, y1, x2, y2</code> = a határvonal. Ha csak az egyik bérelt, kordon jelenik meg a vonalon.') +
    block('markers', 'Jelölések (pl. bejárat)', 'Mezők: <code>level</code>, <code>name</code>, <code>x</code>, <code>y</code>.');
  body.oninput = (e) => {
    const t = e.target;
    const key = t.dataset.json;
    if (!key) return;
    const st = $(`[data-status="${key}"]`);
    try {
      const v = JSON.parse(t.value);
      if (!Array.isArray(v)) throw new Error('Tömb szükséges');
      d[key] = v;
      st.textContent = '✓ érvényes';
      st.className = 'json-status small ok';
      app.dataChanged();
    } catch (err) {
      st.textContent = '✗ ' + err.message;
      st.className = 'json-status small err';
    }
  };
}

// ---------------------------------------------------------------- Mentés / betöltés
function io(app, body) {
  body.innerHTML = `
    <section class="card">
      <h3>Adatok exportálása / importálása</h3>
      <p>Az adatok és a mentett ajánlatok ebben a böngészőben (localStorage) tárolódnak. Más gépre vagy kollégának JSON fájlként vihetők át.</p>
      <div class="btn-row">
        <button class="btn" data-act="export-data">Helyszín- és áradatok exportálása</button>
        <button class="btn" data-act="export-all">Minden (adatok + ajánlatok) exportálása</button>
        <label class="btn">Importálás JSON-ból<input type="file" accept="application/json,.json" hidden data-import></label>
      </div>
    </section>
    <section class="card">
      <h3>Teljes adatkészlet (haladó szerkesztés)</h3>
      <textarea class="mono" rows="18" id="full-json">${esc(JSON.stringify(app.data, null, 2))}</textarea>
      <div class="btn-row"><button class="btn primary" data-act="apply-json">Alkalmazás</button><span class="json-status small" id="full-status"></span></div>
    </section>
    <section class="card danger-zone">
      <h3>Visszaállítás</h3>
      <p>Az alapértelmezett (kiinduló) helyszínadatok visszaállítása. A mentett ajánlatok megmaradnak.</p>
      <button class="btn danger" data-act="reset">Alapadatok visszaállítása</button>
    </section>`;
  body.onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'export-data') downloadJSON(app.data, `etele-adatok-${new Date().toISOString().slice(0, 10)}.json`);
    if (act === 'export-all') downloadJSON({ data: app.data, quotes: app.quotes }, `etele-teljes-${new Date().toISOString().slice(0, 10)}.json`);
    if (act === 'apply-json') {
      try {
        const v = JSON.parse($('#full-json').value);
        if (!v.spaces || !v.settings) throw new Error('Hiányzó „spaces” vagy „settings”');
        app.replaceData(v);
        toast('Adatok frissítve');
      } catch (err) {
        $('#full-status').textContent = '✗ ' + err.message;
      }
    }
    if (act === 'reset' && confirm('Biztosan visszaállítja az alapadatokat? A szerkesztett árak és terek elvesznek.')) {
      app.replaceData(resetData());
      toast('Alapadatok visszaállítva');
      renderAdminView(app);
    }
  };
  body.onchange = async (e) => {
    const inp = e.target.closest('[data-import]');
    if (!inp || !inp.files[0]) return;
    try {
      const v = JSON.parse(await inp.files[0].text());
      if (v.data && v.data.spaces) {
        app.replaceData(v.data);
        if (Array.isArray(v.quotes)) app.importQuotes(v.quotes);
      } else if (v.spaces && v.settings) app.replaceData(v);
      else throw new Error('Ismeretlen formátum');
      toast('Importálás kész');
      renderAdminView(app);
    } catch (err) {
      toast('Hibás fájl: ' + err.message, 'err');
    }
  };
}
