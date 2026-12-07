import { DEFAULT_DATA } from './data/defaults.js';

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
  return d && d.version ? d : clone(DEFAULT_DATA);
}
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
