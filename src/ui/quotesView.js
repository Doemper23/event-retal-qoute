import { esc, $, fmtDate } from './util.js';
import { calcQuote, fmtMoney } from '../calc.js';

const STATUS = { draft: 'Piszkozat', sent: 'Elküldve', accepted: 'Elfogadva', rejected: 'Elutasítva' };

export function renderQuotesView(app) {
  const root = $('#view-quotes');
  const cur = app.data.settings.currency;
  const rows = [...app.quotes].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  root.innerHTML = `
    <section class="card">
      <div class="row-between">
        <h3>Mentett ajánlatok (${rows.length})</h3>
        <input type="search" id="q-search" placeholder="Keresés ügyfél, szám, rendezvény…">
      </div>
      ${
        rows.length
          ? `<table class="list">
        <thead><tr><th>Szám</th><th>Ügyfél</th><th>Rendezvény</th><th>Dátum</th><th class="r">Létszám</th><th class="r">Bruttó</th><th>Státusz</th><th></th></tr></thead>
        <tbody>${rows
          .map((q) => {
            let gross = 0;
            try {
              gross = calcQuote(app.data, q).gross;
            } catch {
              /* hiányzó adatok */
            }
            const hay = [q.number, q.client.company, q.client.name, q.event.title, q.event.type].join(' ').toLowerCase();
            return `<tr data-hay="${esc(hay)}">
            <td><b>${esc(q.number)}</b></td>
            <td>${esc(q.client.company || q.client.name || '—')}</td>
            <td>${esc(q.event.title || q.event.type)}</td>
            <td>${esc(fmtDate(q.event.date))}</td>
            <td class="r">${esc(q.event.guests)}</td>
            <td class="r">${fmtMoney(gross, cur)}</td>
            <td><span class="status ${esc(q.status)}">${esc(STATUS[q.status] || q.status)}</span></td>
            <td class="r nowrap">
              <button class="btn small primary" data-open="${q.id}">Megnyitás</button>
              <button class="btn small" data-copy="${q.id}">Másolat</button>
              <button class="btn small danger" data-del="${q.id}">Törlés</button>
            </td></tr>`;
          })
          .join('')}</tbody></table>`
          : '<p class="muted">Még nincs mentett ajánlat. Az „Ajánlat” fülön a „Mentés” gombbal menthet.</p>'
      }
    </section>`;
  root.onclick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.open) app.openQuote(t.dataset.open);
    if (t.dataset.copy) app.duplicateQuote(t.dataset.copy);
    if (t.dataset.del && confirm('Törli az ajánlatot?')) app.deleteQuote(t.dataset.del);
  };
  const s = $('#q-search');
  if (s)
    s.oninput = () => {
      const v = s.value.toLowerCase();
      root.querySelectorAll('tbody tr').forEach((tr) => (tr.hidden = v && !tr.dataset.hay.includes(v)));
    };
}
