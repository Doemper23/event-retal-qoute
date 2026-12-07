import { DEFAULT_DATA, SPACE_STYLE } from './data/defaults.js';

const DATA_KEY = 'etele-quote:data:v1';
const QUOTES_KEY = 'etele-quote:quotes:v1';
const DRAFT_KEY = 'etele-quote:draft:v1';

export const clone = (o) => JSON.parse(JSON.stringify(o));

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('Mentés sikertelen', e);
  }
}

export function loadData() {
  const d = read(DATA_KEY, null);
  if (!d || !d.version) return clone(DEFAULT_DATA);
  if (d.version < DEFAULT_DATA.version) return migrate(d);
  return d;
}

/** Régebbi mentés: az új (alaprajz szerinti) geometria, a felhasználó árai, kapacitásai, csomagjai megmaradnak. */
function migrate(old) {
  if (old.version >= 2) {
    // v2/v3 -> v4: új, teljes alaprajzi geometria és falszerkezet; a felhasználó adatai maradnak
    const n = clone(DEFAULT_DATA);
    n.settings = { ...n.settings, ...old.settings, levels: n.settings.levels };
    for (const k of ['packages', 'extras', 'seatTypes', 'markers']) if (old[k]) n[k] = old[k];
    const byId = Object.fromEntries((old.spaces || []).map((s) => [s.id, s]));
    const KEEP = ['name', 'pricing', 'seatMap', 'screen', 'rake', 'seated', 'standing', 'standingMin', 'seatsPerTable', 'theme', 'officialSeats', 'badge', 'notes', 'hidden', 'height'];
    for (const s of n.spaces) {
      const o = byId[s.id];
      if (!o) continue;
      for (const k of KEEP) if (o[k] !== undefined) s[k] = clone(o[k]);
    }
    // a felhasználó által létrehozott terek megmaradnak
    const known = new Set(n.spaces.map((s) => s.id));
    for (const o of old.spaces || []) if (!known.has(o.id) && !DEFAULT_IDS_V3.has(o.id)) n.spaces.push(o);
    saveData(n);
    return n;
  }
  if (old.version === 2) {
    // v2 -> v3: a felhasználó adatai maradnak; új színvilág, hivatalos férőhely, bútorréteg
    const n = clone(old);
    for (const s of n.spaces) {
      const st = SPACE_STYLE[s.id];
      if (!st) continue;
      for (const [k, v] of Object.entries(st)) if (s[k] === undefined) s[k] = clone(v);
    }
    n.furniture = clone(DEFAULT_DATA.furniture);
    n.version = DEFAULT_DATA.version;
    saveData(n);
    return n;
  }
  const n = clone(DEFAULT_DATA);
  n.settings = { ...n.settings, ...old.settings, levels: n.settings.levels };
  if (old.packages) n.packages = old.packages;
  if (old.extras) n.extras = old.extras;
  if (old.seatTypes) n.seatTypes = old.seatTypes;
  const byId = Object.fromEntries((old.spaces || []).map((s) => [s.id, s]));
  for (const s of n.spaces) {
    const o = byId[s.id];
    if (!o) continue;
    for (const k of ['name', 'pricing', 'seatMap', 'screen', 'rake', 'seated', 'seatsPerTable', 'standingMin']) if (o[k] !== undefined) s[k] = o[k];
    if (s.id !== 'p-foyer' && s.id !== 'restaurant' && o.standing !== undefined) s.standing = o.standing;
  }
  saveData(n);
  return n;
}
const DEFAULT_IDS_V3 = new Set(['c-foyer','h1','h2','h3','h4','h5','h6','h7','h8','h9','c-wc','c-corr','c-misc','p-foyer','restaurant','kitchen','p-buffet','p-wc','p-misc','h11','h12','h13','h16','h17','h18','h19']);
export const saveData = (d) => write(DATA_KEY, d);
export const resetData = () => {
  localStorage.removeItem(DATA_KEY);
  return clone(DEFAULT_DATA);
};

export const loadQuotes = () => read(QUOTES_KEY, []);
export const saveQuotes = (q) => write(QUOTES_KEY, q);
export const loadDraft = () => read(DRAFT_KEY, null);
export const saveDraft = (q) => write(DRAFT_KEY, q);

export function newQuote(data, quotes) {
  const year = new Date().getFullYear();
  const prefix = `${data.settings.quotePrefix}-${year}-`;
  const seq =
    quotes
      .map((q) => q.number)
      .filter((n) => n && n.startsWith(prefix))
      .map((n) => parseInt(n.slice(prefix.length), 10) || 0)
      .reduce((a, b) => Math.max(a, b), 0) + 1;
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    number: prefix + String(seq).padStart(4, '0'),
    status: 'draft',
    createdAt: today,
    client: { name: '', company: '', email: '', phone: '', address: '', taxNumber: '' },
    event: {
      title: '',
      type: 'Céges rendezvény',
      date: '',
      start: '18:00',
      hours: 4,
      setupHours: data.settings.defaultSetupHours ?? 2,
      guests: 150,
      notes: '',
    },
    packageId: '',
    spaces: {},
    extras: {},
    customLines: [],
    discountPct: 0,
    notes: '',
  };
}

export function downloadJSON(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
