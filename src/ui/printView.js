import { esc, fmtDate, addDays, $ } from './util.js';
import { calcQuote, fmtMoney, fmtNum } from '../calc.js';

export function openPrint(app) {
  const { data, quote } = app;
  const c = calcQuote(data, quote);
  const s = data.settings;
  const cur = s.currency;
  let img = '';
  try {
    img = app.viewer ? app.viewer.snapshot(1600, 950) : '';
  } catch (e) {
    console.warn(e);
  }
  let img2 = '';
  try {
    if (app.viewer && app.viewer.levelMode !== 'exploded') img2 = app.viewer.snapshotPreset('exploded', 1600, 950);
  } catch (e) {
    console.warn(e);
  }
  const validUntil = addDays(quote.createdAt, s.validityDays);
  const end = (() => {
    if (!quote.event.start) return '';
    const [h, m] = quote.event.start.split(':').map(Number);
    const mins = h * 60 + m + Math.round((Number(quote.event.hours) || 0) * 60);
    return `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  })();

  const root = $('#print-root');
  root.innerHTML = `
  <div class="print-toolbar no-print">
    <button class="btn" data-close>← Vissza</button>
    <span class="muted">Tipp: a nyomtatási ablakban „Mentés PDF-ként” választható. Előtte a 3D nézetet tetszőlegesen beállíthatja – az ajánlatba az aktuális nézet kerül.</span>
    <button class="btn accent" data-print>Nyomtatás / PDF</button>
  </div>
  <article class="doc">
    <header class="doc-head">
      <div>
        <div class="doc-brand">${esc(s.companyName)}</div>
        <div class="small">${esc(s.address)}</div>
        <div class="small">${[s.contactName, s.email, s.phone, s.website].filter(Boolean).map(esc).join(' · ')}</div>
      </div>
      <div class="doc-meta">
        <h1>ÁRAJÁNLAT</h1>
        <div><span>Szám:</span> <b>${esc(quote.number)}</b></div>
        <div><span>Kelt:</span> ${esc(fmtDate(quote.createdAt))}</div>
        <div><span>Érvényes:</span> ${esc(fmtDate(validUntil))}-ig</div>
      </div>
    </header>

    <section class="doc-two">
      <div>
        <h4>Ajánlatkérő</h4>
        <div><b>${esc(quote.client.company || quote.client.name || '—')}</b></div>
        ${quote.client.company && quote.client.name ? `<div>${esc(quote.client.name)}</div>` : ''}
        ${quote.client.address ? `<div>${esc(quote.client.address)}</div>` : ''}
        ${quote.client.taxNumber ? `<div>Adószám: ${esc(quote.client.taxNumber)}</div>` : ''}
        <div>${[quote.client.email, quote.client.phone].filter(Boolean).map(esc).join(' · ')}</div>
      </div>
      <div>
        <h4>Rendezvény</h4>
        <div><b>${esc(quote.event.title || quote.event.type)}</b></div>
        <div>${esc(quote.event.type)}</div>
        <div>${esc(fmtDate(quote.event.date) || 'Dátum egyeztetés alatt')}${quote.event.start ? `, ${esc(quote.event.start)}–${end}` : ''} (${fmtNum(quote.event.hours, 1)} óra)</div>
        <div>Létszám: <b>${fmtNum(quote.event.guests)} fő</b>${Number(quote.event.setupHours) ? ` · Épülés/bontás: ${fmtNum(quote.event.setupHours, 1)} óra` : ''}</div>
      </div>
    </section>

    ${quote.event.notes ? `<p class="doc-note">${esc(quote.event.notes)}</p>` : ''}

    ${img ? `<figure class="doc-fig"><img src="${img}" alt="3D helyszínterv"><figcaption>A kiválasztott terek és elrendezések 3D látványterve (sematikus, nem méretarányos).</figcaption></figure>` : ''}

    <h3>Helyszínek</h3>
    <table class="doc-table">
      <thead><tr><th>Tér</th><th>Szint</th><th>Elrendezés</th><th class="r">m²</th><th class="r">Kapacitás</th><th class="r">Létszám</th><th class="r">Óra</th><th class="r">Nettó ár</th></tr></thead>
      <tbody>
        ${c.spaceLines
          .map(
            (l) => `<tr>
          <td>${esc(l.name)}</td><td>${esc(l.level)}</td><td>${esc(l.layoutLabel)}</td>
          <td class="r">${fmtNum(l.area)}</td><td class="r">${fmtNum(l.capacity)}</td><td class="r">${fmtNum(l.guests)}</td>
          <td class="r">${fmtNum(l.billable, 1)}</td>
          <td class="r nowrap">${fmtMoney(l.total, cur)}</td></tr>`,
          )
          .join('')}
        ${
          c.pkgLine
            ? `<tr class="neg"><td colspan="7">Csomag: ${esc(c.pkgLine.name)}${c.pkgLine.mode === 'discount' ? ` (−${fmtNum(c.pkgLine.value)}%)` : ''}</td><td class="r nowrap">${fmtMoney(c.pkgLine.adjustment, cur)}</td></tr>`
            : ''
        }
        ${Number(quote.event.setupHours) ? `<tr><td colspan="8" class="tiny">Az árak tartalmazzák ${fmtNum(quote.event.setupHours, 1)} óra épülés/bontás díját (a bérleti óradíj ${fmtNum(s.prepRatePct)}%-a).</td></tr>` : ''}
        <tr class="sub"><td colspan="7">Helyszínek összesen</td><td class="r nowrap">${fmtMoney(c.spacesTotal, cur)}</td></tr>
      </tbody>
    </table>

    ${
      c.extraLines.length || c.customLines.length
        ? `<h3>Szolgáltatások</h3>
    <table class="doc-table">
      <thead><tr><th>Tétel</th><th>Kategória</th><th class="r">Egységár</th><th class="r">Mennyiség</th><th class="r">Nettó ár</th></tr></thead>
      <tbody>
        ${c.extraLines
          .map(
            (l) => `<tr><td>${esc(l.name)}</td><td>${esc(l.category)}</td><td class="r">${fmtNum(l.price)} ${esc(l.unitLabel)}</td>
            <td class="r">${fmtNum(l.qty, l.qty % 1 ? 1 : 0)}${l.mult > 1 ? ` × ${l.mult}` : ''}</td><td class="r">${fmtMoney(l.total, cur)}</td></tr>`,
          )
          .join('')}
        ${c.customLines
          .map(
            (l) => `<tr><td>${esc(l.name)}</td><td>Egyedi</td><td class="r">${fmtNum(l.price)} ${esc(cur)}/${esc(l.unit)}</td>
            <td class="r">${fmtNum(l.qty, l.qty % 1 ? 1 : 0)}</td><td class="r">${fmtMoney(l.total, cur)}</td></tr>`,
          )
          .join('')}
        <tr class="sub"><td colspan="4">Szolgáltatások összesen</td><td class="r">${fmtMoney(c.extrasTotal + c.customTotal, cur)}</td></tr>
      </tbody>
    </table>`
        : ''
    }

    <table class="doc-totals">
      <tr><td>Részösszeg</td><td class="r">${fmtMoney(c.subtotal, cur)}</td></tr>
      ${c.discount ? `<tr><td>Kedvezmény (${fmtNum(c.discountPct, 1)}%)</td><td class="r">${fmtMoney(-c.discount, cur)}</td></tr>` : ''}
      <tr class="strong"><td>Nettó összesen</td><td class="r">${fmtMoney(c.net, cur)}</td></tr>
      <tr><td>ÁFA (${fmtNum(s.vatPct)}%)</td><td class="r">${fmtMoney(c.vat, cur)}</td></tr>
      <tr class="total"><td>Bruttó összesen</td><td class="r">${fmtMoney(c.gross, cur)}</td></tr>
    </table>

    ${c.warnings.length || c.infos.length ? `<div class="doc-notes"><h4>Megjegyzések a helyszínhez</h4><ul>${[...c.warnings, ...c.infos].map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
    ${quote.notes ? `<div class="doc-notes"><h4>Megjegyzés</h4><p>${esc(quote.notes).replace(/\n/g, '<br>')}</p></div>` : ''}
    ${img2 ? `<figure class="doc-fig page-break"><img src="${img2}" alt="3D áttekintő"><figcaption>Áttekintő: a Comfort (alsó) és a Premium (felső, kiemelt) szint.</figcaption></figure>` : ''}

    <div class="doc-terms">
      <h4>Feltételek</h4>
      <p>${esc(s.terms).replace(/\n/g, '<br>')}</p>
    </div>

    <div class="doc-sign">
      <div><span></span>${esc(s.companyName)}</div>
      <div><span></span>Ajánlatkérő</div>
    </div>
  </article>`;
  root.hidden = false;
  document.body.classList.add('printing');
  root.onclick = (e) => {
    if (e.target.closest('[data-close]')) closePrint();
    if (e.target.closest('[data-print]')) window.print();
  };
  window.scrollTo(0, 0);
}

export function closePrint() {
  const root = $('#print-root');
  root.hidden = true;
  root.innerHTML = '';
  document.body.classList.remove('printing');
}
