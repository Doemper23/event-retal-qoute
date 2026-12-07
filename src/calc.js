// Kapacitás- és árkalkuláció
import { LAYOUT_LABELS, UNIT_LABELS } from './data/defaults.js';

export const isRentable = (s) => s.type !== 'service';
export const isSeatingHall = (s) => s.type === 'hall' || s.type === 'gallery';

export function seatCount(space, seatTypes) {
  if (!space.seatMap) return 0;
  const counting = new Set(seatTypes.filter((t) => t.counts).map((t) => t.code));
  let n = 0;
  for (const row of space.seatMap) for (const ch of row) if (counting.has(ch)) n++;
  return n;
}

export function capacities(space, seatTypes) {
  const c = {};
  if (isSeatingHall(space)) c.theater = seatCount(space, seatTypes);
  if (space.standing > 0) c.standing = Number(space.standing);
  if (space.seated > 0) c.seated = Number(space.seated);
  return c;
}

export function layoutsFor(space, seatTypes) {
  return Object.keys(capacities(space, seatTypes)).map((k) => ({ id: k, label: LAYOUT_LABELS[k] || k }));
}

export function defaultLayout(space, seatTypes) {
  const l = layoutsFor(space, seatTypes);
  if (space.type === 'restaurant') return l.find((x) => x.id === 'seated')?.id || l[0]?.id;
  return l[0]?.id;
}

/** A kiválasztott terek (packageId + egyedi választás) azonosítói. */
export function selectedSpaceIds(data, quote) {
  return data.spaces.filter((s) => quote.spaces[s.id]).map((s) => s.id);
}

export function applyPackage(data, quote, packageId) {
  quote.packageId = packageId;
  if (!packageId) return;
  const pkg = data.packages.find((p) => p.id === packageId);
  if (!pkg) return;
  const prev = quote.spaces;
  quote.spaces = {};
  for (const id of pkg.spaceIds) quote.spaces[id] = prev[id] || { layout: null, guests: null };
}

/** A vendégek automatikus elosztása a kiválasztott terek között. */
export function allocateGuests(data, quote) {
  const N = Math.max(0, Number(quote.event.guests) || 0);
  const res = {};
  const halls = [];
  for (const s of data.spaces) {
    const sel = quote.spaces[s.id];
    if (!sel) continue;
    const layout = sel.layout || defaultLayout(s, data.seatTypes);
    const cap = capacities(s, data.seatTypes)[layout] || 0;
    res[s.id] = { layout, capacity: cap, guests: 0, auto: sel.guests == null || sel.guests === '' };
    if (!res[s.id].auto) res[s.id].guests = Math.max(0, Number(sel.guests) || 0);
    else if (layout === 'theater') halls.push(s.id);
    else res[s.id].guests = Math.min(N, cap); // nyitott tér: mindenki megfordul benne
  }
  // termek: arányos elosztás az ülőhelyek szerint
  const manualHallGuests = Object.entries(res)
    .filter(([id, r]) => !r.auto && r.layout === 'theater')
    .reduce((a, [, r]) => a + r.guests, 0);
  const remaining = Math.max(0, N - manualHallGuests);
  const capSum = halls.reduce((a, id) => a + res[id].capacity, 0);
  if (capSum > 0) {
    let left = remaining;
    halls.forEach((id, i) => {
      const r = res[id];
      let g = i === halls.length - 1 ? left : Math.round((remaining * r.capacity) / capSum);
      g = Math.max(0, Math.min(g, r.capacity, left));
      r.guests = g;
      left -= g;
    });
    // ha a kerekítés miatt maradt, töltsük fel ahol van hely
    for (const id of halls) {
      if (left <= 0) break;
      const r = res[id];
      const add = Math.min(left, r.capacity - r.guests);
      r.guests += add;
      left -= add;
    }
  }
  return res;
}

export function spaceBasePrice(space, hours, setupHours, settings) {
  const p = space.pricing || {};
  const hourly = Number(p.hourly) || 0;
  const billable = Math.max(Number(hours) || 0, Number(p.minHours) || 0);
  let amount = billable * hourly;
  if (Number(p.dayRate) > 0 && hours >= settings.dayThresholdHours) {
    amount = Math.min(amount, Number(p.dayRate) * Math.max(1, Math.ceil(hours / 24)));
  }
  const prep = (Number(setupHours) || 0) * hourly * ((Number(settings.prepRatePct) || 0) / 100);
  return { billable, hourly, rent: amount, prep, total: amount + prep };
}

export function extraDefaultQty(extra, quote) {
  const g = Number(quote.event.guests) || 0;
  const h = Number(quote.event.hours) || 0;
  switch (extra.unit) {
    case 'per_person':
      return g;
    case 'per_person_hour':
      return g * h;
    case 'per_hour':
      return h;
    default:
      return 1;
  }
}

export function calcQuote(data, quote) {
  const { settings } = data;
  const alloc = allocateGuests(data, quote);
  const hours = Number(quote.event.hours) || 0;
  const setupHours = Number(quote.event.setupHours) || 0;
  const warnings = [];
  const infos = [];
  const pkg = data.packages.find((p) => p.id === quote.packageId);
  const pkgSet = new Set(pkg ? pkg.spaceIds : []);
  const rented = new Set(Object.keys(alloc));

  const spaceLines = [];
  let pkgListSum = 0;
  for (const s of data.spaces) {
    const a = alloc[s.id];
    if (!a) continue;
    const price = spaceBasePrice(s, hours, setupHours, settings);
    const inPkg = pkgSet.has(s.id);
    if (inPkg) pkgListSum += price.total;
    const level = settings.levels.find((l) => l.id === s.level);
    spaceLines.push({
      id: s.id,
      name: s.name,
      level: s.spansLevels > 1 ? 'Comfort + Premium' : level?.short || s.level,
      type: s.type,
      area: s.area,
      layout: a.layout,
      layoutLabel: LAYOUT_LABELS[a.layout] || a.layout,
      capacity: a.capacity,
      guests: a.guests,
      inPkg,
      ...price,
    });
    if (a.guests > a.capacity) warnings.push(`${s.name}: a létszám (${a.guests} fő) meghaladja a kapacitást (${a.capacity} fő).`);
    if (s.type === 'restaurant' && a.layout === 'standing' && s.standingMin && a.guests > s.standingMin)
      infos.push(`${s.name}: ${s.standingMin} fő felett a könyöklős elrendezés már szűkösebb (max. ${s.standing} fő).`);
    if (hours < (s.pricing?.minHours || 0))
      infos.push(`${s.name}: minimum bérleti idő ${s.pricing.minHours} óra – ennyi kerül elszámolásra.`);
    // megközelíthetőség
    if (s.doors?.length && !s.doors.some((d) => rented.has(d.to))) {
      const via = [...new Set(s.doors.map((d) => data.spaces.find((x) => x.id === d.to)?.name || d.to))].join(' / ');
      warnings.push(`${s.name}: csak nem bérelt területen át közelíthető meg (${via}) – elkülönítés/vendégirányítás szükséges.`);
    }
    if (s.type === 'gallery' && s.parent && !rented.has(s.parent)) {
      const p = data.spaces.find((x) => x.id === s.parent);
      infos.push(`${s.name}: közös vásznat használ a(z) ${p?.name || s.parent} teremmel – az alsó rész egyidejű külön értékesítése egyeztetendő.`);
    }
  }
  for (const s of data.spaces) {
    if (s.type === 'gallery' && rented.has(s.parent) && !rented.has(s.id)) {
      const p = data.spaces.find((x) => x.id === s.parent);
      infos.push(`${p?.name}: a galéria (${s.name}) nem része az ajánlatnak.`);
    }
  }

  // csomagár
  let pkgLine = null;
  if (pkg) {
    let pkgPrice = pkgListSum;
    if (pkg.pricingMode === 'discount') pkgPrice = pkgListSum * (1 - (Number(pkg.value) || 0) / 100);
    else if (pkg.pricingMode === 'hourly') pkgPrice = Math.max(hours, 1) * (Number(pkg.value) || 0);
    else if (pkg.pricingMode === 'fixed') pkgPrice = Number(pkg.value) || 0;
    pkgLine = {
      name: pkg.name,
      mode: pkg.pricingMode,
      value: pkg.value,
      listSum: pkgListSum,
      price: pkgPrice,
      adjustment: pkgPrice - pkgListSum,
    };
  }

  const spacesTotal = spaceLines.reduce((a, l) => a + l.total, 0) + (pkgLine ? pkgLine.adjustment : 0);

  // szolgáltatások
  const extraLines = [];
  for (const x of data.extras) {
    const sel = quote.extras[x.id];
    if (!sel || !sel.on) continue;
    const qty = sel.qty == null || sel.qty === '' ? extraDefaultQty(x, quote) : Number(sel.qty) || 0;
    const mult = Number(sel.mult) || 1;
    extraLines.push({
      id: x.id,
      category: x.category,
      name: x.name,
      unit: x.unit,
      unitLabel: UNIT_LABELS[x.unit] || '',
      price: Number(x.price) || 0,
      qty,
      mult,
      total: (Number(x.price) || 0) * qty * mult,
    });
  }
  const extrasTotal = extraLines.reduce((a, l) => a + l.total, 0);

  const customLines = (quote.customLines || [])
    .filter((c) => c.name)
    .map((c) => ({ ...c, total: (Number(c.qty) || 0) * (Number(c.price) || 0) }));
  const customTotal = customLines.reduce((a, l) => a + l.total, 0);

  const subtotal = spacesTotal + extrasTotal + customTotal;
  const discountPct = Number(quote.discountPct) || 0;
  const discount = subtotal * (discountPct / 100);
  const net = subtotal - discount;
  const vat = net * ((Number(settings.vatPct) || 0) / 100);
  const gross = net + vat;

  const totalGuests = Number(quote.event.guests) || 0;
  const theaterCap = spaceLines.filter((l) => l.layout === 'theater').reduce((a, l) => a + l.capacity, 0);
  const theaterGuests = spaceLines.filter((l) => l.layout === 'theater').reduce((a, l) => a + l.guests, 0);
  if (theaterCap > 0 && theaterCap < totalGuests)
    warnings.push(`A kiválasztott termek összes ülőhelye (${theaterCap}) kevesebb, mint a létszám (${totalGuests} fő).`);
  const openCap = Math.max(0, ...spaceLines.filter((l) => l.layout !== 'theater').map((l) => l.capacity));
  if (spaceLines.length && theaterCap === 0 && openCap < totalGuests)
    warnings.push(`A kiválasztott terek befogadóképessége (${openCap} fő) kevesebb, mint a létszám (${totalGuests} fő).`);

  const openLines = spaceLines.filter((l) => l.layout !== 'theater');
  const openSum = openLines.reduce((a, l) => a + l.capacity, 0);
  if (theaterCap > 0 && openLines.length && openSum < totalGuests)
    infos.push(`A közösségi terek (előtér, étterem) együttes befogadóképessége ${openSum} fő – a ${totalGuests} fős létszám egyszerre csak a termekkel együtt fér el (pl. fogadás szakaszolva vagy a termekben).`);

  return {
    alloc,
    spaceLines,
    pkgLine,
    spacesTotal,
    extraLines,
    extrasTotal,
    customLines,
    customTotal,
    subtotal,
    discountPct,
    discount,
    net,
    vat,
    gross,
    theaterCap,
    theaterGuests,
    warnings,
    infos,
  };
}

export function fmtMoney(v, currency = 'Ft') {
  return `${Math.round(v).toLocaleString('hu-HU')} ${currency}`;
}
export const fmtNum = (v, d = 0) =>
  Number(v || 0).toLocaleString('hu-HU', { minimumFractionDigits: d, maximumFractionDigits: d });
