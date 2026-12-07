import './style.css';
import { loadData, saveData, loadQuotes, saveQuotes, loadDraft, saveDraft, newQuote, clone } from './store.js';
import { Venue3D } from './three/venue3d.js';
import { renderQuoteView, renderForm, refresh, toggleSpace, showSpaceInfo, renderSpaceListPanel } from './ui/quoteView.js';
import { renderQuotesView } from './ui/quotesView.js';
import { renderAdminView } from './ui/adminView.js';
import { openPrint, closePrint } from './ui/printView.js';
import { $, $$, debounce, toast } from './ui/util.js';

const app = {
  data: loadData(),
  quotes: loadQuotes(),
  quote: null,
  calc: null,
  viewer: null,
  view: 'quote',
  dirty: false,

  mountViewer(el) {
    if (this.viewer) {
      el.appendChild(this.viewer.renderer.domElement);
      el.appendChild(this.viewer.labelRenderer.domElement);
      this.viewer.container = el;
      this.viewer.ro.disconnect();
      this.viewer.ro.observe(el);
      return;
    }
    this.viewer = new Venue3D(el, {
      onSpaceClick: (id, opts) => {
        if (opts?.info) this.selectSpace(id);
        else {
          const s = this.data.spaces.find((x) => x.id === id);
          const on = !this.quote.spaces[id];
          toggleSpace(this, id, on);
          toast(`${s?.name}: ${on ? 'hozzáadva' : 'eltávolítva'}`);
        }
      },
    });
  },

  selectSpace(id) {
    this.viewer?.select(id);
    showSpaceInfo(this, id);
    renderSpaceListPanel(this);
    syncLevelButtons();
  },

  touch() {
    this.dirty = true;
    saveDraftDebounced(this.quote);
    updateDirty();
  },

  dataChanged() {
    saveDataDebounced(this.data);
    this.calc = null;
    refreshSceneDebounced();
  },

  replaceData(d) {
    this.data = d;
    saveData(d);
    if (this.view === 'quote') renderQuoteView(this);
    else this.viewer?.update(this.data, this.quote, this.calc?.alloc);
  },

  importQuotes(list) {
    const ids = new Set(this.quotes.map((q) => q.id));
    for (const q of list) if (!ids.has(q.id)) this.quotes.push(q);
    saveQuotes(this.quotes);
  },

  saveQuote() {
    const q = clone(this.quote);
    q.updatedAt = new Date().toISOString();
    this.quote.updatedAt = q.updatedAt;
    const i = this.quotes.findIndex((x) => x.id === q.id);
    if (i >= 0) this.quotes[i] = q;
    else this.quotes.push(q);
    saveQuotes(this.quotes);
    this.dirty = false;
    updateDirty();
    toast(`Ajánlat mentve: ${q.number}`);
  },

  newQuote() {
    if (this.dirty && !confirm('A jelenlegi ajánlat nem mentett módosításokat tartalmaz. Új ajánlatot kezd?')) return;
    this.quote = newQuote(this.data, this.quotes);
    this.dirty = false;
    saveDraft(this.quote);
    showView('quote', true);
  },

  duplicateQuote(id) {
    const src = id ? this.quotes.find((q) => q.id === id) : this.quote;
    const fresh = newQuote(this.data, this.quotes.concat(this.quote ? [this.quote] : []));
    const q = clone(src);
    q.id = fresh.id;
    q.number = fresh.number;
    q.createdAt = fresh.createdAt;
    q.status = 'draft';
    delete q.updatedAt;
    this.quote = q;
    this.dirty = true;
    saveDraft(q);
    showView('quote', true);
    toast(`Másolat készült: ${q.number}`);
  },

  openQuote(id) {
    const q = this.quotes.find((x) => x.id === id);
    if (!q) return;
    if (this.dirty && this.quote?.id !== id && !confirm('A jelenlegi ajánlat nem mentett módosításokat tartalmaz. Megnyitja a másikat?')) return;
    this.quote = clone(q);
    this.dirty = false;
    saveDraft(this.quote);
    showView('quote', true);
  },

  deleteQuote(id) {
    this.quotes = this.quotes.filter((q) => q.id !== id);
    saveQuotes(this.quotes);
    renderQuotesView(this);
  },

  openPrint() {
    openPrint(this);
  },
};

const saveDraftDebounced = debounce((q) => saveDraft(q), 300);
const saveDataDebounced = debounce((d) => saveData(d), 300);
const refreshSceneDebounced = debounce(() => {
  if (app.view === 'quote') refresh(app);
}, 250);

function syncLevelButtons() {
  const m = app.viewer?.levelMode;
  $$('[data-group="level"] button').forEach((b) => b.classList.toggle('on', b.dataset.level === m));
}

function updateDirty() {
  const el = $('#dirty');
  if (el) el.hidden = !app.dirty;
}

function showView(view, rerender = false) {
  if (app.view === 'quote' && view !== 'quote') $('#space-info')?.setAttribute('hidden', '');
  const changed = app.view !== view;
  app.view = view;
  $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  $$('.view').forEach((v) => (v.hidden = v.id !== `view-${view}`));
  if (view === 'quote') {
    if (rerender || changed || !$('#quote-form')) {
      if ($('#viewer')) {
        renderForm(app);
        refresh(app);
      } else renderQuoteView(app);
    }
    setTimeout(() => app.viewer?.resize(), 30);
  }
  if (view === 'quotes') renderQuotesView(app);
  if (view === 'admin') renderAdminView(app);
}

// indulás
app.quote = loadDraft() || newQuote(app.data, app.quotes);
if (!app.quote.customLines) app.quote.customLines = [];
document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]');
  if (b) showView(b.dataset.view);
});
window.addEventListener('afterprint', () => {});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('#print-root').hidden) closePrint();
    const fs = $('.viewer-card.fullscreen');
    if (fs) {
      fs.classList.remove('fullscreen');
      document.body.classList.remove('noscroll');
      setTimeout(() => app.viewer?.resize(), 50);
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 's' && app.view === 'quote') {
    e.preventDefault();
    app.saveQuote();
  }
});
showView('quote', true);
window.__app = app; // hibakereséshez
