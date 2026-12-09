// Masis Mobilya — arayüz
import { auth, rpc, AuthError } from './db.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const round2 = (n) => Math.round(n * 100) / 100;

const fmt0 = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });
const fmt2 = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt = (n) => (Number.isInteger(round2(n || 0)) ? fmt0 : fmt2).format(n || 0);
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

const pad = (n) => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const thisMonth = () => todayStr().slice(0, 7);
function fmtDate(s) {
  if (!s) return '';
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}
function monthLabel(ym) { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; }
function shortMonth(ym) { return MONTHS_SHORT[Number(ym.split('-')[1]) - 1]; }
function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
function parseMoney(v, label = 'Tutar') {
  let s = String(v ?? '').replace(/\s|₺|tl/gi, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error(`${label} geçerli bir sayı değil.`);
  return round2(n);
}
const moneyInput = (n) => (n ? String(n).replace('.', ',') : '');
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toLocaleUpperCase('tr')).join('');
const trSort = (a, b) => a.localeCompare(b, 'tr', { sensitivity: 'base' });
const norm = (s) => String(s ?? '').toLocaleLowerCase('tr');

const PAY_METHODS = ['Nakit', 'Kredi Kartı', 'Havale/EFT', 'Çek', 'Senet'];
const DELIVERY = ['Bekliyor', 'Hazırlanıyor', 'Teslim Edildi'];
const CATS = {
  gelir: ['Satış', 'Tahsilat', 'Diğer Gelir'],
  gider: ['Ürün Alımı', 'Tedarikçi Ödemesi', 'Kira', 'Personel Maaşı', 'Nakliye', 'Elektrik/Su/Doğalgaz', 'Vergi/SGK', 'Reklam', 'Bakım/Onarım', 'Diğer Gider'],
};

// ---------- API ----------
// Sayfalar eski REST adreslerini kullanır; burada Supabase'deki api_* fonksiyonlarına çevrilir.
const ROUTES = [
  ['GET', '/api/dashboard', 'dashboard'],
  ['GET', '/api/products', 'products_list'],
  ['POST', '/api/products', 'product_create'],
  ['GET', '/api/products/:id', 'product_get'],
  ['PUT', '/api/products/:id', 'product_update'],
  ['DELETE', '/api/products/:id', 'product_delete'],
  ['POST', '/api/products/:id/stock', 'product_stock'],
  ['GET', '/api/customers', 'customers_list'],
  ['POST', '/api/customers', 'customer_create'],
  ['GET', '/api/customers/:id', 'customer_get'],
  ['PUT', '/api/customers/:id', 'customer_update'],
  ['DELETE', '/api/customers/:id', 'customer_delete'],
  ['GET', '/api/sales', 'sales_list'],
  ['POST', '/api/sales', 'sale_create'],
  ['GET', '/api/sales/:id', 'sale_get'],
  ['PUT', '/api/sales/:id', 'sale_update'],
  ['DELETE', '/api/sales/:id', 'sale_delete'],
  ['POST', '/api/sales/:id/payments', 'sale_payment_add'],
  ['GET', '/api/transactions', 'transactions_list'],
  ['POST', '/api/transactions', 'transaction_create'],
  ['PUT', '/api/transactions/:id', 'transaction_update'],
  ['DELETE', '/api/transactions/:id', 'transaction_delete'],
  ['GET', '/api/report', 'report'],
  ['GET', '/api/categories', 'categories'],
  ['GET', '/api/suppliers', 'suppliers_list'],
  ['POST', '/api/suppliers', 'supplier_create'],
  ['GET', '/api/suppliers/:id', 'supplier_get'],
  ['PUT', '/api/suppliers/:id', 'supplier_update'],
  ['DELETE', '/api/suppliers/:id', 'supplier_delete'],
  ['POST', '/api/suppliers/:id/debts', 'supplier_debt_add'],
  ['DELETE', '/api/supplier-debts/:id', 'supplier_debt_delete'],
  ['GET', '/api/messages', 'messages_list'],
  ['POST', '/api/messages/log', 'message_log_add'],
  ['GET', '/api/backup', 'backup'],
].map(([m, pattern, fn]) => [m, new RegExp('^' + pattern.replace(':id', '(\\d+)') + '$'), fn]);

async function api(path, { method = 'GET', body } = {}) {
  const url = new URL(path, location.href);
  for (const [m, re, fn] of ROUTES) {
    const match = m === method && re.exec(url.pathname.replace(/^.*(?=\/api\/)/, ''));
    if (!match) continue;
    const p = { ...Object.fromEntries(url.searchParams), ...(body ?? {}) };
    if (match[1]) p.id = Number(match[1]);
    try { return await rpc(fn, p); }
    catch (err) {
      if (err instanceof AuthError) showAuth(err.message);
      throw err;
    }
  }
  throw new Error(`Bilinmeyen istek: ${method} ${path}`);
}

// ---------- Bildirim ----------
let toastTimer;
function toast(msg, isError = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.className = `toast show${isError ? ' error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 2600);
}

// ---------- Simgeler ----------
const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = {
  home: ic('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
  box: ic('<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
  sale: ic('<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>'),
  users: ic('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.5 3.3-5.5 6.5-5.5s5.8 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.9.8 3.1 2.6 3.5 5.2"/>'),
  wallet: ic('<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/><path d="M6 6V5a1 1 0 0 1 1-1h10"/>'),
  chat: ic('<path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z"/><path d="M8.5 10h7M8.5 13.5h4.5"/>'),
  truck: ic('<path d="M2 6h11v10H2zM13 9h4.5L21 12.5V16h-8z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/>'),
  settings: ic('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
};

const NAV = [
  { path: '', label: 'Özet', icon: 'home' },
  { path: 'stok', label: 'Stok', icon: 'box' },
  { path: 'satislar', label: 'Satışlar', icon: 'sale' },
  { path: 'musteriler', label: 'Müşteriler', icon: 'users' },
  { path: 'kasa', label: 'Gelir-Gider', icon: 'wallet' },
];

// ---------- Modal ----------
const modal = $('#modal');
let modalCtx = null;

function openModal({ title, body, foot, submitLabel = 'Kaydet', onSubmit, actions = {}, onMount }) {
  $('#modalTitle').textContent = title;
  // Gövdeyi yenisiyle değiştir: önceki formdan kalan olay dinleyicileri temizlenir
  const oldBody = $('#modalBody');
  const freshBody = oldBody.cloneNode(false);
  oldBody.replaceWith(freshBody);
  freshBody.innerHTML = body;
  $('#modalFoot').innerHTML = foot ?? `<button type="button" class="btn" data-act="close">Vazgeç</button><button type="submit" class="btn primary">${esc(submitLabel)}</button>`;
  $('#modalError').hidden = true;
  modalCtx = { onSubmit, actions };
  if (!modal.open) modal.showModal();
  $('#modalBody').scrollTop = 0;
  onMount?.($('#modalBody'));
  if (matchMedia('(min-width: 900px)').matches) $('#modalBody input:not([type=hidden]), #modalBody select')?.focus();
}
function closeModal() { if (modal.open) modal.close(); modalCtx = null; }
function modalError(msg) { const el = $('#modalError'); el.textContent = msg; el.hidden = false; }

$('#modalClose').addEventListener('click', closeModal);
modal.addEventListener('close', () => { modalCtx = null; });
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

$('#modalForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!modalCtx?.onSubmit) { closeModal(); return; }
  const btn = e.submitter;
  if (btn) btn.disabled = true;
  $('#modalError').hidden = true;
  try {
    const values = Object.fromEntries(new FormData(e.target));
    const keepOpen = (await modalCtx.onSubmit(values, e.target)) === false;
    if (!keepOpen) closeModal();
  } catch (err) {
    modalError(err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
});

$('#modalForm').addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = modalCtx?.actions?.[el.dataset.act] || common[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  try { await fn(el); } catch (err) { modalError(err.message); }
});

// ---------- Yönlendirme ----------
const view = $('#view');
let viewActions = {};

view.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = viewActions[el.dataset.act] || common[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  try { await fn(el); } catch (err) { toast(err.message, true); }
});

function currentPath() { return location.hash.replace(/^#\/?/, '').split('/')[0]; }

async function router() {
  const path = currentPath();
  const page = PAGES[path] ? path : '';
  for (const a of $$('#nav a, #tabbar a')) a.classList.toggle('active', a.dataset.path === page);
  viewActions = {};
  if (!view.children.length) view.innerHTML = '<div class="loading">Yükleniyor…</div>';
  try {
    await PAGES[page]();
  } catch (err) {
    view.innerHTML = `<div class="card empty">${esc(err.message)}</div>`;
  }
}
const refresh = () => router();
window.addEventListener('hashchange', () => { view.innerHTML = ''; router(); window.scrollTo(0, 0); });

// ---------- Ortak parçalar ----------
function stat(label, value, cls = '', sub = '') {
  return `<div class="card stat"><div class="label">${label}</div><div class="value ${cls}">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
}
function deliveryBadge(status) {
  const cls = status === 'Teslim Edildi' ? 'ok' : status === 'Hazırlanıyor' ? 'warn' : '';
  return `<span class="badge ${cls}">${esc(status)}</span>`;
}
function saleRow(s) {
  const remaining = round2(s.total - s.paid);
  return `<button type="button" class="row" data-act="openSale" data-id="${s.id}">
    <div class="main">
      <div class="title">${esc(s.customer_name || 'Perakende')} <span class="muted small">#${s.id}</span></div>
      <div class="meta">${fmtDate(s.date)} · ${esc(s.summary || '')}</div>
    </div>
    <div class="end">
      <div class="num"><strong>${fmt(s.total)}</strong></div>
      <div class="meta">${remaining > 0.004 ? `<span class="badge bad">Kalan ${fmt(remaining)}</span>` : deliveryBadge(s.delivery_status)}</div>
    </div>
  </button>`;
}
function barChart(series, current, clickable = false) {
  const max = Math.max(1, ...series.flatMap((s) => [s.income, s.expense]));
  return `<div class="bars">${series.map((s) => `
    <${clickable ? `button type="button" data-act="setMonth" data-month="${s.month}"` : 'div'} class="bar-col${s.month === current ? ' current' : ''}"
      title="${monthLabel(s.month)} — Gelir: ${fmt(s.income)}, Gider: ${fmt(s.expense)}">
      <div class="bar-pair">
        <div class="bar in" style="height:${(s.income / max) * 100}%"></div>
        <div class="bar out" style="height:${(s.expense / max) * 100}%"></div>
      </div>
      <div class="bar-label">${shortMonth(s.month)}</div>
    </${clickable ? 'button' : 'div'}>`).join('')}</div>
    <div class="legend"><span><i style="background:var(--income)"></i>Gelir</span><span><i style="background:var(--expense)"></i>Gider</span></div>`;
}
// Müşteri ödemesi: kasaya mı, yoksa bir tedarikçinin POS'una mı (o firmaya borcumuzdan düşer)
const posField = (suppliers, name = 'to_supplier_id') => (suppliers.length ? `
  <label class="field span-2"><span>Ödeme nereye alındı?</span><select name="${name}">
    <option value="">Kasamıza (nakit / kendi POS'umuz)</option>
    ${suppliers.map((x) => `<option value="${x.id}">${esc(x.name)} POS'u — borcumuzdan düşer${x.balance > 0.004 ? ` (borç ${fmt(x.balance)})` : ''}</option>`).join('')}
  </select></label>` : '');
const options = (list, selected) => list.map((v) => `<option${v === selected ? ' selected' : ''}>${esc(v)}</option>`).join('');
const datalist = (id, list) => `<datalist id="${id}">${list.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`;

// ---------- Ortak işlemler (her yerden çağrılabilir) ----------
const common = {
  close: closeModal,
  openSale: (el) => openSale(Number(el.dataset.id)),
  openCustomer: (el) => openCustomer(Number(el.dataset.id)),
  openProduct: (el) => openProduct(Number(el.dataset.id)),
  openSupplier: (el) => openSupplier(Number(el.dataset.id)),
  newSupplier: () => supplierForm(),
  newSale: (el) => saleForm({ customerId: el?.dataset?.customer ? Number(el.dataset.customer) : null }),
  newIncome: () => txForm({ type: 'gelir' }),
  newExpense: () => txForm({ type: 'gider' }),
  newProduct: () => productForm(),
  newCustomer: () => customerForm(),
};

// =====================================================================
// ÖZET
// =====================================================================
async function pageDashboard() {
  const d = await api('/api/dashboard');
  const r = d.report;
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Özet</h1><div class="muted small">${monthLabel(r.month)}</div></div>
      <div class="actions">
        <button class="btn primary" data-act="newSale">+ Yeni satış</button>
        <button class="btn expense-btn" data-act="newExpense">+ Gider</button>
      </div>
    </div>
    <div class="stats">
      ${stat('Bu ay gelir', fmt(r.income), 'income')}
      ${stat('Bu ay gider', fmt(r.expense), 'expense')}
      ${stat('Bu ay net', fmt(r.net), r.net >= 0 ? 'income' : 'expense')}
      ${stat('Toplam alacak', fmt(d.receivable), '', 'Müşterilerin kalan borcu')}
    </div>
    <div class="two-col">
      <section class="card">
        <div class="card-head"><h2>Son 12 ay</h2><a href="#/kasa" class="small">Detay →</a></div>
        <div class="card-pad" style="padding-top:0">${barChart(r.series, r.month)}</div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Teslimat bekleyenler</h2><a href="#/satislar" class="small" data-act="goUndelivered">Tümü →</a></div>
        <div class="list">${d.pendingDeliveries.map(saleRow).join('') || '<div class="empty">Bekleyen teslimat yok.</div>'}</div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Kritik stok</h2><span class="muted small">Stok değeri: ${fmt(d.stock.value)}</span></div>
        <div class="list">${d.lowStock.map((p) => `
          <button type="button" class="row" data-act="openProduct" data-id="${p.id}">
            <div class="main"><div class="title">${esc(p.name)}</div><div class="meta">Kritik seviye: ${p.min_quantity}</div></div>
            <span class="badge ${p.quantity <= 0 ? 'bad' : 'warn'}">${p.quantity} adet</span>
          </button>`).join('') || '<div class="empty">Kritik seviyede ürün yok.</div>'}</div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Son satışlar</h2><a href="#/satislar" class="small">Tümü →</a></div>
        <div class="list">${d.recentSales.map(saleRow).join('') || '<div class="empty">Henüz satış yok.</div>'}</div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Tedarikçilere borcumuz${d.payable ? ` <span class="expense">${fmt(d.payable)}</span>` : ''}</h2><a href="#/tedarikciler" class="small">Tümü →</a></div>
        <div class="list">${d.topSuppliers.map((x) => `
          <button type="button" class="row" data-act="openSupplier" data-id="${x.id}">
            <div class="main"><div class="title">${esc(x.name)}</div><div class="meta">${esc(x.kind)}</div></div>
            <span class="badge bad">${fmt(x.balance)}</span>
          </button>`).join('') || '<div class="empty">Tedarikçilere borç yok.</div>'}</div>
      </section>
    </div>`;
  viewActions.goUndelivered = () => { salesState.mode = 'undelivered'; location.hash = '#/satislar'; };
}

// =====================================================================
// STOK
// =====================================================================
const stockState = { q: '', cat: '' };
let productsCache = [];

async function pageStock() {
  productsCache = await api('/api/products');
  const cats = [...new Set(productsCache.map((p) => p.category).filter(Boolean))].sort(trSort);
  const units = productsCache.reduce((a, p) => a + Math.max(0, p.quantity), 0);
  const value = productsCache.reduce((a, p) => a + Math.max(0, p.quantity) * p.cost_price, 0);
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Stok</h1><div class="muted small">${productsCache.length} ürün · ${units} adet · Değer ${fmt(value)}</div></div>
      <div class="actions"><button class="btn primary" data-act="newProduct">+ Ürün ekle</button></div>
    </div>
    <div class="toolbar"><input class="search" type="search" id="stockSearch" placeholder="Ürün adı, kod veya kategori ara…" value="${esc(stockState.q)}"></div>
    <div class="chips" style="margin-bottom:12px">
      ${['', ...cats, '__low'].map((c) => `<button class="chip${stockState.cat === c ? ' active' : ''}" data-act="cat" data-cat="${esc(c)}">${c === '' ? 'Tümü' : c === '__low' ? 'Kritik stok' : esc(c)}</button>`).join('')}
    </div>
    <section class="card"><div class="list" id="stockList"></div></section>`;
  const renderList = () => {
    const q = norm(stockState.q);
    const items = productsCache.filter((p) =>
      (!q || norm(`${p.name} ${p.code} ${p.category}`).includes(q)) &&
      (stockState.cat === '' || (stockState.cat === '__low' ? p.quantity <= p.min_quantity : p.category === stockState.cat)));
    items.sort((a, b) => trSort(a.name, b.name));
    $('#stockList').innerHTML = items.map((p) => `
      <button type="button" class="row" data-act="openProduct" data-id="${p.id}">
        <div class="main">
          <div class="title">${esc(p.name)}</div>
          <div class="meta">${[p.category, p.code].filter(Boolean).map(esc).join(' · ') || '—'}</div>
        </div>
        <div class="end">
          <div class="num"><strong>${fmt(p.sale_price)}</strong></div>
          <div class="meta"><span class="badge ${p.quantity <= 0 ? 'bad' : p.quantity <= p.min_quantity ? 'warn' : 'ok'}">${p.quantity} adet</span></div>
        </div>
      </button>`).join('') || `<div class="empty">${productsCache.length ? 'Aramaya uygun ürün yok.' : 'Henüz ürün eklenmedi. “Ürün ekle” ile başlayın.'}</div>`;
  };
  renderList();
  $('#stockSearch').addEventListener('input', (e) => { stockState.q = e.target.value; renderList(); });
  viewActions.cat = (el) => {
    stockState.cat = el.dataset.cat;
    $$('.chip', view).forEach((c) => c.classList.toggle('active', c === el));
    renderList();
  };
}

async function productForm(p = null) {
  const cats = (await api('/api/categories')).product;
  openModal({
    title: p ? 'Ürünü düzenle' : 'Yeni ürün',
    body: `
      <div class="fields cols-2">
        <label class="field span-2"><span>Ürün adı *</span><input name="name" required value="${esc(p?.name)}" placeholder="Örn. Chester Koltuk Takımı"></label>
        <label class="field"><span>Kategori</span><input name="category" list="prodCats" value="${esc(p?.category)}" placeholder="Koltuk, Yatak…">${datalist('prodCats', cats)}</label>
        <label class="field"><span>Ürün kodu</span><input name="code" value="${esc(p?.code)}"></label>
        <label class="field"><span>Alış fiyatı (₺)</span><input name="cost_price" inputmode="decimal" value="${moneyInput(p?.cost_price)}"></label>
        <label class="field"><span>Satış fiyatı (₺)</span><input name="sale_price" inputmode="decimal" value="${moneyInput(p?.sale_price)}"></label>
        <label class="field"><span>${p ? 'Stok adedi (sayım)' : 'Başlangıç stoku'}</span><input name="quantity" type="number" step="1" inputmode="numeric" value="${p?.quantity ?? 0}"></label>
        <label class="field"><span>Kritik stok seviyesi</span><input name="min_quantity" type="number" step="1" min="0" inputmode="numeric" value="${p?.min_quantity ?? 1}"></label>
        <label class="field span-2"><span>Not</span><textarea name="notes" placeholder="Renk, ölçü, tedarikçi…">${esc(p?.notes)}</textarea></label>
      </div>
      ${p ? '<p class="hint">Mal girişi veya çıkışı için ürün detayındaki “Stok girişi / çıkışı” butonlarını kullanın. Buradaki adet değişikliği “sayım düzeltmesi” olarak kaydedilir.</p>' : ''}`,
    onSubmit: async (v) => {
      const body = {
        name: v.name, category: v.category, code: v.code, notes: v.notes,
        cost_price: parseMoney(v.cost_price, 'Alış fiyatı'), sale_price: parseMoney(v.sale_price, 'Satış fiyatı'),
        quantity: Number(v.quantity || 0), min_quantity: Number(v.min_quantity || 0),
      };
      if (p) await api(`/api/products/${p.id}`, { method: 'PUT', body });
      else await api('/api/products', { method: 'POST', body });
      toast(p ? 'Ürün güncellendi' : 'Ürün eklendi');
      refresh();
      if (p) { openProduct(p.id); return false; }
    },
  });
}

async function openProduct(id) {
  const p = await api(`/api/products/${id}`);
  const margin = p.sale_price && p.cost_price ? Math.round(((p.sale_price - p.cost_price) / p.sale_price) * 100) : null;
  openModal({
    title: p.name,
    body: `
      <div class="stats" style="margin-bottom:12px">
        ${stat('Stok', `${p.quantity} adet`, p.quantity <= 0 ? 'expense' : '')}
        ${stat('Satış fiyatı', fmt(p.sale_price))}
        ${stat('Alış fiyatı', fmt(p.cost_price))}
        ${stat('Kâr marjı', margin === null ? '—' : `%${margin}`)}
      </div>
      <div class="detail-grid">
        <div><div class="label">Kategori</div><div class="val">${esc(p.category) || '—'}</div></div>
        <div><div class="label">Kod</div><div class="val">${esc(p.code) || '—'}</div></div>
        <div><div class="label">Kritik seviye</div><div class="val">${p.min_quantity}</div></div>
        <div><div class="label">Eklenme</div><div class="val">${fmtDate(p.created_at)}</div></div>
        ${p.notes ? `<div class="span-2" style="grid-column:1/-1"><div class="label">Not</div><div class="val" style="white-space:pre-wrap;font-weight:400">${esc(p.notes)}</div></div>` : ''}
      </div>
      <div style="display:flex;gap:8px;margin-top:16px">
        <button type="button" class="btn income-btn" style="flex:1" data-act="stockIn">+ Stok girişi</button>
        <button type="button" class="btn expense-btn" style="flex:1" data-act="stockOut">− Stok çıkışı</button>
      </div>
      <div class="section-title">Stok hareketleri</div>
      <div class="mini-list">${p.movements.map((m) => `
        <div class="row">
          <div class="main"><div class="title" style="font-weight:500">${esc(m.reason)}</div><div class="meta">${fmtDate(m.date)}</div></div>
          <strong class="num ${m.change > 0 ? 'income' : 'expense'}">${m.change > 0 ? '+' : ''}${m.change}</strong>
        </div>`).join('') || '<div class="empty">Hareket yok.</div>'}</div>`,
    foot: `<button type="button" class="btn danger" data-act="del">Sil</button><span class="spacer"></span>
           <button type="button" class="btn" data-act="edit">Düzenle</button>
           <button type="button" class="btn primary" data-act="close">Kapat</button>`,
    actions: {
      edit: () => productForm(p),
      stockIn: () => stockForm(p, 1),
      stockOut: () => stockForm(p, -1),
      del: async () => {
        if (!confirm(`"${p.name}" silinsin mi? Geçmiş satışlardaki kayıtlar korunur.`)) return;
        await api(`/api/products/${p.id}`, { method: 'DELETE' });
        closeModal(); toast('Ürün silindi'); refresh();
      },
    },
  });
}

async function stockForm(p, dir) {
  const isIn = dir > 0;
  const suppliers = isIn ? await api('/api/suppliers') : [];
  openModal({
    title: `${isIn ? 'Stok girişi' : 'Stok çıkışı'} — ${p.name}`,
    body: `
      <div class="fields cols-2">
        <label class="field"><span>Adet *</span><input name="qty" type="number" min="1" step="1" inputmode="numeric" required value="1"></label>
        <label class="field"><span>Tarih</span><input name="date" type="date" value="${todayStr()}"></label>
        <label class="field span-2"><span>Açıklama</span><input name="reason" placeholder="${isIn ? 'Örn. Fatura no' : 'Örn. Hasarlı ürün, sergi'}"></label>
        ${isIn ? `
        <label class="field span-2"><span>Alım şekli</span><select name="purchase" id="purchase">
          <option value="pesin">Peşin ödendi — gider olarak yazılsın</option>
          <option value="veresiye">Veresiye — tedarikçiye borç yazılsın</option>
          <option value="yok">Para kaydı tutma (sadece stok)</option>
        </select></label>
        <label class="field span-2" id="supWrap"><span id="supLabel">Tedarikçi (firma / kişi)</span>
          <input name="supplier_name" list="supList" placeholder="Listeden seçin ya da yeni ad yazın" autocomplete="off">${datalist('supList', suppliers.map((x) => x.name))}</label>
        <label class="field span-2" id="kindWrap" hidden><span>Yeni tedarikçi — türü</span><select name="supplier_kind"><option>Şirket</option><option>Şahıs</option></select></label>
        <label class="field" id="unitWrap"><span>Birim alış fiyatı (₺)</span><input name="unit_cost" inputmode="decimal" value="${moneyInput(p.cost_price)}"></label>
        <label class="field" id="methodWrap"><span>Ödeme yöntemi</span><select name="method">${options(PAY_METHODS)}</select></label>
        <p class="hint span-2" id="expTotal"></p>` : '<p class="hint span-2">Satışlar stoktan otomatik düşer; burayı sadece satış dışı çıkışlar için kullanın.</p>'}
      </div>`,
    onMount: (b) => {
      if (!isIn) return;
      const upd = () => {
        const mode = $('#purchase', b).value;
        const name = $('[name=supplier_name]', b).value.trim();
        const known = suppliers.find((x) => norm(x.name) === norm(name));
        $('#supWrap', b).hidden = mode === 'yok';
        $('#supLabel', b).textContent = mode === 'veresiye' ? 'Tedarikçi (firma / kişi) *' : 'Tedarikçi (firma / kişi) — isteğe bağlı';
        $('#kindWrap', b).hidden = mode === 'yok' || !name || !!known;
        $('#unitWrap', b).hidden = mode === 'yok';
        $('#methodWrap', b).hidden = mode !== 'pesin';
        $('#expTotal', b).hidden = mode === 'yok';
        let total = 0;
        try { total = parseMoney($('[name=unit_cost]', b).value) * Number($('[name=qty]', b).value || 0); } catch { /* yazım sürüyor */ }
        $('#expTotal', b).innerHTML = mode === 'veresiye'
          ? `${esc(name || 'Tedarikçi')} hesabına <strong>${fmt(total)}</strong> borç yazılacak${known ? ` (şu anki borç ${fmt(known.balance)})` : name ? ' — yeni tedarikçi olarak eklenecek' : ''}.`
          : `Gider tutarı: <strong>${fmt(total)}</strong>`;
      };
      b.addEventListener('input', upd); b.addEventListener('change', upd); upd();
    },
    onSubmit: async (v) => {
      const qty = Number(v.qty);
      if (!Number.isInteger(qty) || qty <= 0) throw new Error('Adet 1 veya daha büyük olmalı.');
      if (isIn && v.purchase === 'veresiye' && !v.supplier_name?.trim()) throw new Error('Veresiye alım için tedarikçiyi yazın.');
      await api(`/api/products/${p.id}/stock`, {
        method: 'POST',
        body: isIn && v.purchase !== 'yok'
          ? { change: qty, date: v.date, reason: v.reason, purchase: v.purchase, unit_cost: parseMoney(v.unit_cost, 'Birim alış fiyatı'),
              method: v.purchase === 'pesin' ? v.method : '', supplier_name: v.supplier_name, supplier_kind: v.supplier_kind }
          : { change: qty * dir, date: v.date, reason: v.reason, purchase: 'yok' },
      });
      toast(isIn ? (v.purchase === 'veresiye' ? 'Stok girişi kaydedildi, tedarikçiye borç yazıldı' : 'Stok girişi kaydedildi') : 'Stok çıkışı kaydedildi');
      refresh(); openProduct(p.id); return false;
    },
  });
}

// =====================================================================
// MÜŞTERİLER
// =====================================================================
const customerState = { q: '', debtOnly: false };

async function pageCustomers() {
  const list = await api('/api/customers');
  list.sort((a, b) => trSort(a.name, b.name));
  const totalDebt = list.reduce((a, c) => a + Math.max(0, c.total_sales - c.total_paid), 0);
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Müşteriler</h1><div class="muted small">${list.length} müşteri · Toplam alacak ${fmt(totalDebt)}</div></div>
      <div class="actions"><a class="btn" href="#/mesaj">Toplu WhatsApp</a><button class="btn primary" data-act="newCustomer">+ Müşteri ekle</button></div>
    </div>
    <div class="toolbar"><input class="search" type="search" id="custSearch" placeholder="İsim, telefon veya adres ara…" value="${esc(customerState.q)}"></div>
    <div class="chips" style="margin-bottom:12px">
      <button class="chip${!customerState.debtOnly ? ' active' : ''}" data-act="debt" data-v="0">Tümü</button>
      <button class="chip${customerState.debtOnly ? ' active' : ''}" data-act="debt" data-v="1">Borcu olanlar</button>
    </div>
    <section class="card"><div class="list" id="custList"></div></section>`;
  const renderList = () => {
    const q = norm(customerState.q);
    const items = list.filter((c) =>
      (!q || norm(`${c.name} ${c.phone} ${c.address} ${c.email}`).includes(q)) &&
      (!customerState.debtOnly || c.total_sales - c.total_paid > 0.004));
    $('#custList').innerHTML = items.map((c) => {
      const debt = round2(c.total_sales - c.total_paid);
      return `<button type="button" class="row" data-act="openCustomer" data-id="${c.id}">
        <div class="avatar">${esc(initials(c.name))}</div>
        <div class="main"><div class="title">${esc(c.name)}</div><div class="meta">${esc(c.phone) || '—'}${c.address ? ` · ${esc(c.address)}` : ''}</div></div>
        <div class="end">
          ${debt > 0.004 ? `<span class="badge bad">Borç ${fmt(debt)}</span>` : `<span class="meta">${c.sale_count} satış</span>`}
        </div>
      </button>`;
    }).join('') || `<div class="empty">${list.length ? 'Aramaya uygun müşteri yok.' : 'Henüz müşteri yok.'}</div>`;
  };
  renderList();
  $('#custSearch').addEventListener('input', (e) => { customerState.q = e.target.value; renderList(); });
  viewActions.debt = (el) => {
    customerState.debtOnly = el.dataset.v === '1';
    $$('.chip', view).forEach((c) => c.classList.toggle('active', c === el));
    renderList();
  };
}

function customerFields(c = null, prefix = '', phoneRequired = false) {
  return `
    <label class="field span-2"><span>Ad soyad *</span><input name="${prefix}name" value="${esc(c?.name)}" autocomplete="off"></label>
    <label class="field"><span>Telefon${phoneRequired ? ' *' : ''}</span><input name="${prefix}phone" type="tel" inputmode="tel" value="${esc(c?.phone)}" placeholder="05xx xxx xx xx"></label>
    <label class="field"><span>E-posta</span><input name="${prefix}email" type="email" value="${esc(c?.email)}"></label>
    <label class="field span-2"><span>Adres</span><textarea name="${prefix}address" rows="2">${esc(c?.address)}</textarea></label>`;
}

function customerForm(c = null) {
  openModal({
    title: c ? 'Müşteriyi düzenle' : 'Yeni müşteri',
    body: `<div class="fields cols-2">${customerFields(c)}
      <label class="field span-2"><span>Not</span><textarea name="notes" rows="2">${esc(c?.notes)}</textarea></label></div>`,
    onSubmit: async (v) => {
      if (c) await api(`/api/customers/${c.id}`, { method: 'PUT', body: v });
      else await api('/api/customers', { method: 'POST', body: v });
      toast(c ? 'Müşteri güncellendi' : 'Müşteri eklendi');
      refresh();
      if (c) { openCustomer(c.id); return false; }
    },
  });
}

async function openCustomer(id) {
  const c = await api(`/api/customers/${id}`);
  const debt = round2(c.total_sales - c.total_paid);
  const tel = c.phone.replace(/[^\d+]/g, '');
  const wa = waNumber(c.phone);
  openModal({
    title: c.name,
    body: `
      <div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:12px">
        ${stat('Alışveriş', fmt(c.total_sales))}
        ${stat('Ödenen', fmt(c.total_paid), 'income')}
        ${stat('Kalan borç', fmt(debt), debt > 0.004 ? 'expense' : '')}
      </div>
      <div class="detail-grid">
        <div><div class="label">Telefon</div><div class="val">${c.phone ? `<a href="tel:${esc(tel)}">${esc(c.phone)}</a>` : '—'}</div></div>
        <div><div class="label">E-posta</div><div class="val">${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '—'}</div></div>
        <div style="grid-column:1/-1"><div class="label">Adres</div><div class="val" style="white-space:pre-wrap">${esc(c.address) || '—'}</div></div>
        ${c.notes ? `<div style="grid-column:1/-1"><div class="label">Not</div><div class="val" style="white-space:pre-wrap;font-weight:400">${esc(c.notes)}</div></div>` : ''}
      </div>
      ${tel ? `<div style="display:flex;gap:8px;margin-top:14px">
        <a class="btn" style="flex:1" href="tel:${esc(tel)}">Ara</a>
        ${wa ? `<a class="btn" style="flex:1" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      </div>` : ''}
      <div class="section-title">Satışlar (${c.sales.length})</div>
      <div class="mini-list list">${c.sales.map(saleRow).join('') || '<div class="empty">Bu müşteriye ait satış yok.</div>'}</div>`,
    foot: `<button type="button" class="btn danger" data-act="del">Sil</button><span class="spacer"></span>
           <button type="button" class="btn" data-act="edit">Düzenle</button>
           <button type="button" class="btn primary" data-act="newSale" data-customer="${c.id}">+ Satış</button>`,
    actions: {
      edit: () => customerForm(c),
      del: async () => {
        if (!confirm(`"${c.name}" silinsin mi?`)) return;
        await api(`/api/customers/${c.id}`, { method: 'DELETE' });
        closeModal(); toast('Müşteri silindi'); refresh();
      },
    },
  });
}

// =====================================================================
// SATIŞLAR
// =====================================================================
const salesState = { mode: 'month', month: thisMonth() };

async function pageSales() {
  const q = salesState.mode === 'month' ? `month=${salesState.month}` : `filter=${salesState.mode === 'unpaid' ? 'unpaid' : 'undelivered'}`;
  const list = await api(`/api/sales?${q}`);
  const total = list.reduce((a, s) => a + s.total, 0);
  const remaining = list.reduce((a, s) => a + Math.max(0, s.total - s.paid), 0);
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Satışlar</h1><div class="muted small">${list.length} satış · ${fmt(total)}${remaining > 0.004 ? ` · Kalan ${fmt(remaining)}` : ''}</div></div>
      <div class="actions"><button class="btn primary" data-act="newSale">+ Yeni satış</button></div>
    </div>
    <div class="toolbar" style="align-items:center;justify-content:space-between">
      <div class="chips">
        <button class="chip${salesState.mode === 'month' ? ' active' : ''}" data-act="mode" data-v="month">Aylık</button>
        <button class="chip${salesState.mode === 'unpaid' ? ' active' : ''}" data-act="mode" data-v="unpaid">Ödemesi kalan</button>
        <button class="chip${salesState.mode === 'undelivered' ? ' active' : ''}" data-act="mode" data-v="undelivered">Teslim edilmedi</button>
      </div>
      ${salesState.mode === 'month' ? `<div class="month-nav">
        <button class="icon-btn" data-act="prev" aria-label="Önceki ay">‹</button>
        <strong>${monthLabel(salesState.month)}</strong>
        <button class="icon-btn" data-act="next" aria-label="Sonraki ay">›</button>
      </div>` : ''}
    </div>
    <section class="card"><div class="list">${list.map(saleRow).join('') || '<div class="empty">Bu görünümde satış yok.</div>'}</div></section>`;
  viewActions.mode = (el) => { salesState.mode = el.dataset.v; refresh(); };
  viewActions.prev = () => { salesState.month = shiftMonth(salesState.month, -1); refresh(); };
  viewActions.next = () => { salesState.month = shiftMonth(salesState.month, 1); refresh(); };
}

async function saleForm({ customerId = null } = {}) {
  const [products, customers, suppliers] = await Promise.all([api('/api/products'), api('/api/customers'), api('/api/suppliers')]);
  products.sort((a, b) => trSort(a.name, b.name));
  customers.sort((a, b) => trSort(a.name, b.name));
  const productOpts = `<option value="">— Ürün seçin —</option>${products.map((p) =>
    `<option value="${p.id}">${esc(p.name)} (stok: ${p.quantity})</option>`).join('')}<option value="custom">+ Listede olmayan ürün / özel sipariş</option>`;
  const itemRow = () => `
    <div class="item-row">
      <div class="item-head"><span class="item-no"></span><span class="item-line num"></span>
        <button type="button" class="icon-btn item-remove" data-act="removeItem" aria-label="Ürünü çıkar">✕</button></div>
      <label class="field item-product"><span>Ürün</span><select class="it-product">${productOpts}</select>
        <input class="it-name" placeholder="Ürün adı" hidden></label>
      <label class="field"><span>Adet</span><input class="it-qty" type="number" min="1" step="1" inputmode="numeric" value="1"></label>
      <label class="field"><span>Birim fiyat (₺)</span><input class="it-price" inputmode="decimal"></label>
    </div>`;

  openModal({
    title: 'Yeni satış',
    submitLabel: 'Satışı kaydet',
    body: `
      <div class="fields cols-2">
        <label class="field span-2"><span>Müşteri *</span>
          <select name="customer_id" id="custSel">
            <option value="new"${customerId ? '' : ' selected'}>+ Yeni müşteri (bilgilerini aşağıya yazın)</option>
            ${customers.length ? `<optgroup label="Kayıtlı müşteriler">${customers.map((c) => `<option value="${c.id}"${c.id === customerId ? ' selected' : ''}>${esc(c.name)}${c.phone ? ` — ${esc(c.phone)}` : ''}</option>`).join('')}</optgroup>` : ''}
          </select>
        </label>
        <div class="fields cols-2 span-2 new-cust" id="newCust" hidden>${customerFields(null, 'nc_', true)}</div>
        <label class="field"><span>Satış tarihi</span><input name="date" type="date" value="${todayStr()}"></label>
        <label class="field"><span>Teslimat durumu</span><select name="delivery_status">${options(DELIVERY, 'Bekliyor')}</select></label>
      </div>
      <div class="section-title">Ürünler <span class="item-count" id="itemCount"></span></div>
      <div class="items" id="items">${itemRow()}</div>
      <button type="button" class="btn block add-item" data-act="addItem">+ Başka ürün ekle</button>
      <div class="section-title">Ödeme</div>
      <div class="fields cols-2">
        <label class="field"><span>İndirim (₺)</span><input name="discount" inputmode="decimal" placeholder="0"></label>
        <label class="field"><span>Planlanan teslim tarihi</span><input name="delivery_date" type="date"></label>
        <label class="field"><span>Şimdi alınan ödeme (₺)</span><input name="paid_amount" inputmode="decimal" placeholder="Kapora / peşinat"></label>
        <label class="field"><span>Ödeme yöntemi</span><select name="payment_method">${options(PAY_METHODS)}</select></label>
        ${posField(suppliers)}
        <label class="check span-2"><input type="checkbox" id="paidFull"> Tamamı ödendi</label>
        <div class="totals span-2" id="totals"></div>
        <label class="field span-2"><span>Not</span><textarea name="notes" rows="2" placeholder="Renk, ölçü, montaj notu…"></textarea></label>
      </div>`,
    onMount: (b) => {
      const custSel = $('#custSel', b);
      const syncCust = () => { $('#newCust', b).hidden = custSel.value !== 'new'; };
      custSel.addEventListener('change', syncCust); syncCust();

      const calc = () => {
        let sub = 0;
        const rows = $$('.item-row', b);
        rows.forEach((r, i) => {
          let line = 0;
          try { line = Number($('.it-qty', r).value || 0) * parseMoney($('.it-price', r).value); } catch { /* */ }
          sub += line;
          $('.item-no', r).textContent = `${i + 1}. ürün`;
          $('.item-line', r).textContent = line ? fmt(line) : '';
          $('.item-remove', r).hidden = rows.length === 1;
        });
        const filled = rows.filter((r) => $('.it-product', r).value).length;
        $('#itemCount', b).textContent = filled > 1 ? `(${filled} ürün)` : '';
        let disc = 0; let paid = 0;
        try { disc = parseMoney($('[name=discount]', b).value); } catch { /* */ }
        const total = round2(sub - disc);
        if ($('#paidFull', b).checked) $('[name=paid_amount]', b).value = moneyInput(total);
        try { paid = parseMoney($('[name=paid_amount]', b).value); } catch { /* */ }
        $('#totals', b).innerHTML = `
          <div><span>Ara toplam</span><span class="num">${fmt(sub)}</span></div>
          ${disc ? `<div><span>İndirim</span><span class="num">−${fmt(disc)}</span></div>` : ''}
          <div class="grand"><span>Toplam</span><span class="num">${fmt(total)}</span></div>
          <div><span>Kalan borç</span><span class="num ${total - paid > 0.004 ? 'expense' : 'income'}">${fmt(Math.max(0, total - paid))}</span></div>`;
      };
      b.addEventListener('change', (e) => {
        const sel = e.target.closest('.it-product');
        if (sel) {
          const row = sel.closest('.item-row');
          const nameInput = $('.it-name', row);
          nameInput.hidden = sel.value !== 'custom';
          if (sel.value === 'custom') nameInput.focus();
          const p = products.find((x) => String(x.id) === sel.value);
          if (p) $('.it-price', row).value = moneyInput(p.sale_price);
        }
        calc();
      });
      b.addEventListener('input', calc);
      calc();
      modalCtx.actions.addItem = () => {
        $('#items', b).insertAdjacentHTML('beforeend', itemRow());
        calc();
        const last = $$('.item-row', b).at(-1);
        last.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        $('.it-product', last).focus();
      };
      modalCtx.actions.removeItem = (el) => {
        if ($$('.item-row', b).length > 1) el.closest('.item-row').remove();
        calc();
      };
    },
    onSubmit: async (v, form) => {
      const rows = $$('.item-row', form);
      const items = [];
      for (const [i, r] of rows.entries()) {
        const sel = $('.it-product', r).value;
        const name = $('.it-name', r).value.trim();
        if (!sel || (sel === 'custom' && !name)) {
          if (rows.length > 1 && !sel) continue; // boş ek satırı atla
          throw new Error(`${i + 1}. satırda ürün seçin.`);
        }
        items.push({
          product_id: sel === 'custom' ? null : Number(sel),
          name: sel === 'custom' ? name : '',
          quantity: Number($('.it-qty', r).value),
          unit_price: parseMoney($('.it-price', r).value, 'Birim fiyat'),
        });
      }
      const short = items.filter((it) => it.product_id).map((it) => {
        const p = products.find((x) => x.id === it.product_id);
        return p && p.quantity < it.quantity ? `${p.name} (stok ${p.quantity})` : null;
      }).filter(Boolean);
      if (short.length && !confirm(`Stokta yeterli olmayan ürünler var:\n${short.join('\n')}\n\nYine de satış kaydedilsin mi? (Stok eksiye düşer)`)) return false;

      let customerSel = v.customer_id;
      if (customerSel === 'new') {
        if (!v.nc_name?.trim()) throw new Error('Müşterinin adını yazın.');
        if (!v.nc_phone?.trim()) throw new Error('Müşterinin telefonunu yazın.');
        // Aynı telefonla kayıtlı müşteri varsa ona yaz (mükerrer kayıt olmasın)
        const digits = (t) => String(t || '').replace(/\D/g, '').slice(-10);
        const same = customers.find((c) => digits(c.phone) && digits(c.phone) === digits(v.nc_phone));
        if (same && confirm(`Bu telefonla kayıtlı müşteri var: ${same.name}.\n\nSatış bu müşteriye yazılsın mı? (İptal: yeni müşteri olarak kaydedilir)`)) customerSel = String(same.id);
      }
      const body = {
        customer_id: customerSel !== 'new' ? Number(customerSel) : null,
        new_customer: customerSel === 'new' ? { name: v.nc_name, phone: v.nc_phone, email: v.nc_email, address: v.nc_address } : null,
        date: v.date, delivery_status: v.delivery_status, delivery_date: v.delivery_date,
        discount: parseMoney(v.discount, 'İndirim'), paid_amount: parseMoney(v.paid_amount, 'Alınan ödeme'),
        payment_method: v.payment_method, to_supplier_id: v.to_supplier_id ? Number(v.to_supplier_id) : null, notes: v.notes, items,
      };
      const r = await api('/api/sales', { method: 'POST', body });
      toast('Satış kaydedildi');
      refresh();
      openSale(r.id);
      return false;
    },
  });
}

async function openSale(id) {
  const s = await api(`/api/sales/${id}`);
  openModal({
    title: `Satış #${s.id}`,
    body: `
      <div class="detail-grid">
        <div><div class="label">Müşteri</div><div class="val">${s.customer_id ? `<a href="#" data-act="openCustomer" data-id="${s.customer_id}">${esc(s.customer_name)}</a>` : 'Perakende'}</div></div>
        <div><div class="label">Tarih</div><div class="val">${fmtDate(s.date)}</div></div>
        <label class="field"><span>Teslimat</span><select id="delStatus">${options(DELIVERY, s.delivery_status)}</select></label>
        <label class="field"><span>Teslim tarihi</span><input type="date" id="delDate" value="${esc(s.delivery_date)}"></label>
      </div>
      <div class="section-title">Ürünler</div>
      <div class="mini-list">${s.items.map((it) => `
        <div class="row">
          <div class="main"><div class="title" style="font-weight:500">${it.product_id ? `<a href="#" data-act="openProduct" data-id="${it.product_id}">${esc(it.name)}</a>` : esc(it.name)}</div>
            <div class="meta">${it.quantity} × ${fmt(it.unit_price)}</div></div>
          <strong class="num">${fmt(it.quantity * it.unit_price)}</strong>
        </div>`).join('')}</div>
      <div class="totals" style="margin-top:12px">
        ${s.discount ? `<div><span>Ara toplam</span><span class="num">${fmt(s.subtotal)}</span></div><div><span>İndirim</span><span class="num">−${fmt(s.discount)}</span></div>` : ''}
        <div class="grand"><span>Toplam</span><span class="num">${fmt(s.total)}</span></div>
        <div><span>Ödenen</span><span class="num income">${fmt(s.paid)}</span></div>
        <div><span>Kalan</span><span class="num ${s.remaining > 0.004 ? 'expense' : ''}">${fmt(Math.max(0, s.remaining))}</span></div>
      </div>
      <div class="section-title">Ödemeler</div>
      <div class="mini-list">${s.payments.map((p) => `
        <div class="row">
          <div class="main"><div class="title" style="font-weight:500">${esc(p.category)}${p.method ? ` · ${esc(p.method)}` : ''}</div>
            <div class="meta">${fmtDate(p.date)}${p.pos_supplier ? ` · <span class="badge warn">${esc(p.pos_supplier)} POS'u</span>` : ''}</div></div>
          <strong class="num income">${fmt(p.amount)}</strong>
          <button type="button" class="icon-btn" data-act="delPay" data-id="${p.id}" aria-label="Ödemeyi sil">✕</button>
        </div>`).join('') || '<div class="empty">Henüz ödeme alınmadı.</div>'}</div>
      ${s.notes ? `<div class="section-title">Not</div><div style="white-space:pre-wrap">${esc(s.notes)}</div>` : ''}`,
    foot: `<button type="button" class="btn danger" data-act="del">Satışı sil</button><span class="spacer"></span>
           ${s.remaining > 0.004 ? '<button type="button" class="btn primary" data-act="pay">Ödeme al</button>' : ''}
           <button type="button" class="btn" data-act="close">Kapat</button>`,
    onMount: (b) => {
      const save = async () => {
        try {
          await api(`/api/sales/${s.id}`, { method: 'PUT', body: { delivery_status: $('#delStatus', b).value, delivery_date: $('#delDate', b).value } });
          toast('Teslimat bilgisi güncellendi'); refresh();
        } catch (err) { modalError(err.message); }
      };
      $('#delStatus', b).addEventListener('change', () => {
        if ($('#delStatus', b).value === 'Teslim Edildi' && !$('#delDate', b).value) $('#delDate', b).value = todayStr();
        save();
      });
      $('#delDate', b).addEventListener('change', save);
    },
    actions: {
      pay: () => paymentForm(s),
      delPay: async (el) => {
        if (!confirm('Bu ödeme kaydı silinsin mi?')) return;
        await api(`/api/transactions/${el.dataset.id}`, { method: 'DELETE' });
        toast('Ödeme silindi'); refresh(); openSale(s.id);
      },
      del: async () => {
        if (!confirm(`Satış #${s.id} silinsin mi?\nÜrünler stoğa geri eklenir ve bu satışa ait ödemeler gelirden düşülür.`)) return;
        await api(`/api/sales/${s.id}`, { method: 'DELETE' });
        closeModal(); toast('Satış silindi'); refresh();
      },
    },
  });
}

async function paymentForm(s) {
  const suppliers = await api('/api/suppliers');
  openModal({
    title: `Ödeme al — Satış #${s.id}`,
    submitLabel: 'Ödemeyi kaydet',
    body: `
      <p class="muted" style="margin-top:0">${esc(s.customer_name || 'Perakende')} · Kalan borç <strong>${fmt(s.remaining)}</strong></p>
      <div class="fields cols-2">
        <label class="field"><span>Tutar (₺) *</span><input name="amount" inputmode="decimal" value="${moneyInput(s.remaining)}"></label>
        <label class="field"><span>Tarih</span><input name="date" type="date" value="${todayStr()}"></label>
        <label class="field"><span>Ödeme yöntemi</span><select name="method">${options(PAY_METHODS)}</select></label>
        <label class="field"><span>Açıklama</span><input name="description" placeholder="Örn. 2. taksit"></label>
        ${posField(suppliers)}
      </div>`,
    actions: { close: () => openSale(s.id) },
    onSubmit: async (v) => {
      await api(`/api/sales/${s.id}/payments`, { method: 'POST', body: { ...v, amount: parseMoney(v.amount) } });
      toast('Ödeme kaydedildi'); refresh(); openSale(s.id); return false;
    },
  });
}

// =====================================================================
// GELİR - GİDER
// =====================================================================
const kasaState = { month: thisMonth() };

async function pageKasa() {
  const ym = kasaState.month;
  const [r, list] = await Promise.all([api(`/api/report?month=${ym}`), api(`/api/transactions?month=${ym}`)]);
  const catBlock = (type) => {
    const rows = r.byCategory.filter((c) => c.type === type);
    const total = type === 'gelir' ? r.income : r.expense;
    const color = type === 'gelir' ? 'var(--income)' : 'var(--expense)';
    return rows.map((c) => `
      <div class="row" style="display:block">
        <div style="display:flex;justify-content:space-between;gap:8px"><span>${esc(c.category)} <span class="muted small">(${c.count})</span></span><strong class="num">${fmt(c.total)}</strong></div>
        <div class="cat-bar"><div style="width:${total ? (c.total / total) * 100 : 0}%;background:${color}"></div></div>
      </div>`).join('') || `<div class="empty">Bu ay ${type} yok.</div>`;
  };
  view.innerHTML = `
    <div class="page-head">
      <div class="month-nav">
        <button class="icon-btn" data-act="prev" aria-label="Önceki ay">‹</button>
        <h1 style="min-width:150px;text-align:center">${monthLabel(ym)}</h1>
        <button class="icon-btn" data-act="next" aria-label="Sonraki ay">›</button>
      </div>
      <div class="actions">
        <a class="btn" href="#/tedarikciler">Tedarikçiler</a>
        <button class="btn income-btn" data-act="newIncome">+ Gelir</button>
        <button class="btn expense-btn" data-act="newExpense">+ Gider</button>
      </div>
    </div>
    <div class="stats">
      ${stat('Gelir', fmt(r.income), 'income')}
      ${stat('Gider', fmt(r.expense), 'expense')}
      ${stat('Net kâr', fmt(r.net), r.net >= 0 ? 'income' : 'expense')}
      ${stat('Satışlar', fmt(r.sales.total), '', `${r.sales.count} satış (ödenen + kalan)`)}
    </div>
    <section class="card" style="margin-bottom:16px">
      <div class="card-head"><h2>Son 12 ay</h2><span class="muted small">Aya dokunarak seçin</span></div>
      <div class="card-pad" style="padding-top:0">${barChart(r.series, ym, true)}</div>
    </section>
    <div class="two-col" style="margin-bottom:16px">
      <section class="card"><div class="card-head"><h2>Gelir dağılımı</h2></div><div class="list">${catBlock('gelir')}</div></section>
      <section class="card"><div class="card-head"><h2>Gider dağılımı</h2></div><div class="list">${catBlock('gider')}</div></section>
    </div>
    <section class="card">
      <div class="card-head"><h2>Hareketler</h2><span class="muted small">${list.length} kayıt</span></div>
      <div class="list">${list.map((t) => `
        <button type="button" class="row" data-act="editTx" data-id="${t.id}">
          <div class="main">
            <div class="title">${esc(t.category)}${t.customer_name ? ` <span class="muted small">· ${esc(t.customer_name)}</span>` : ''}${t.payee ? ` <span class="muted small">· ${esc(t.payee)}</span>` : ''}</div>
            <div class="meta">${fmtDate(t.date)}${t.method ? ` · ${esc(t.method)}` : ''}${t.description ? ` · ${esc(t.description)}` : ''}</div>
          </div>
          <strong class="num ${t.type === 'gelir' ? 'income' : 'expense'}">${t.type === 'gelir' ? '+' : '−'}${fmt(t.amount)}</strong>
        </button>`).join('') || '<div class="empty">Bu ay kayıt yok.</div>'}</div>
    </section>`;
  viewActions.prev = () => { kasaState.month = shiftMonth(ym, -1); refresh(); };
  viewActions.next = () => { kasaState.month = shiftMonth(ym, 1); refresh(); };
  viewActions.setMonth = (el) => { kasaState.month = el.dataset.month; refresh(); };
  viewActions.editTx = (el) => txForm(list.find((t) => t.id === Number(el.dataset.id)));
}

async function txForm(t, { after } = {}) {
  const existing = !!t.id;
  const type = t.type;
  const [used, suppliers] = await Promise.all([api('/api/categories'), type === 'gider' ? api('/api/suppliers') : []]);
  const cats = [...new Set([...CATS[type], ...used[type]])];
  const defaultDate = !existing && kasaState.month !== thisMonth() && currentPath() === 'kasa' ? `${kasaState.month}-01` : todayStr();
  const done = () => { refresh(); if (after) { after(); return false; } return undefined; };
  if (t.linked_id) {
    openModal({
      title: 'Tedarikçi ödemesi (otomatik)',
      body: `<p style="margin-top:0">Müşteri ödemesi <strong>${esc(t.payee)}</strong> POS'undan çekildiği için otomatik oluşturuldu: <strong>${fmt(t.amount)}</strong>, ${fmtDate(t.date)}.</p>
        <p class="hint">${esc(t.description)}</p>
        <p class="hint">Değiştirmek ya da silmek için ilgili satıştaki ödemeyi düzenleyin; bu kayıt da birlikte değişir.</p>`,
      foot: '<button type="button" class="btn primary" data-act="close">Kapat</button>',
    });
    return;
  }
  openModal({
    title: `${existing ? 'Kaydı düzenle' : type === 'gelir' ? 'Yeni gelir' : 'Yeni gider'}`,
    body: `
      ${t.sale_id ? `<p class="hint" style="margin-top:0">Bu kayıt <a href="#" data-act="openSale" data-id="${t.sale_id}">Satış #${t.sale_id}</a> ödemesidir.</p>` : ''}
      <div class="fields cols-2">
        <label class="field"><span>Tutar (₺) *</span><input name="amount" inputmode="decimal" value="${moneyInput(t.amount)}" placeholder="0"></label>
        <label class="field"><span>Tarih</span><input name="date" type="date" value="${esc(t.date || defaultDate)}"></label>
        ${type === 'gider' ? `
        <label class="field span-2"><span>Kime ödendi? (şirket veya şahıs adı)</span>
          <input name="payee" list="payeeList" value="${esc(t.payee)}" placeholder="Örn. Bellona Bayi, Hasan Bey" autocomplete="off">${datalist('payeeList', suppliers.map((x) => x.name))}</label>
        <div class="span-2 supplier-box" id="supBox" hidden></div>` : ''}
        <label class="field"><span>Kategori</span><input name="category" list="txCats" value="${esc(t.category || cats[0])}">${datalist('txCats', cats)}</label>
        <label class="field"><span>Ödeme yöntemi</span><select name="method"><option value="">—</option>${options(PAY_METHODS, t.method)}</select></label>
        <label class="field span-2"><span>Açıklama</span><input name="description" value="${esc(t.description)}" placeholder="${type === 'gider' ? 'Örn. Kasım kirası, fatura no' : 'Örn. Eski ürün satışı'}"></label>
      </div>`,
    foot: `${existing ? '<button type="button" class="btn danger" data-act="del">Sil</button><span class="spacer"></span>' : ''}
           <button type="button" class="btn" data-act="close">Vazgeç</button><button type="submit" class="btn primary">Kaydet</button>`,
    onMount: (b) => {
      if (type !== 'gider') return;
      const box = $('#supBox', b);
      const payee = $('[name=payee]', b);
      let shownFor;
      const sync = () => {
        const name = payee.value.trim();
        const match = suppliers.find((x) => norm(x.name) === norm(name));
        const key = match ? `s${match.id}` : name ? 'new' : '';
        if (key === shownFor) return;
        shownFor = key;
        box.hidden = !key;
        if (match) {
          const checked = t.supplier_id === match.id ? t.debt_payment : match.balance > 0.004;
          box.innerHTML = `<label class="check"><input type="checkbox" name="debt_payment" id="debtPay"${checked ? ' checked' : ''}>
            <span><strong>${esc(match.name)}</strong> hesabındaki borcumuzdan düşülsün <span class="muted">(şu anki borç ${fmt(match.balance)})</span></span></label>
            <p class="hint" style="margin:4px 0 0">Peşin mal alımı ya da borçla ilgisi olmayan bir ödemeyse işareti kaldırın.</p>`;
          const syncCat = () => { if ($('#debtPay', b).checked && ['', ...CATS.gider.slice(0, 1)].includes($('[name=category]', b).value)) $('[name=category]', b).value = 'Tedarikçi Ödemesi'; };
          $('#debtPay', b).addEventListener('change', syncCat); syncCat();
        } else if (name) {
          box.innerHTML = `<p class="hint" style="margin:0">Tedarikçi listesinde yok; sadece ad olarak kaydedilir.
            Bu firmaya/kişiye borç takibi yapacaksanız: <button type="button" class="btn sm" data-act="addSup" data-kind="Şirket">Şirket olarak ekle</button>
            <button type="button" class="btn sm" data-act="addSup" data-kind="Şahıs">Şahıs olarak ekle</button></p>`;
        }
      };
      payee.addEventListener('input', sync); payee.addEventListener('change', sync); sync();
      modalCtx.actions.addSup = async (el) => {
        const name = payee.value.trim();
        const r = await api('/api/suppliers', { method: 'POST', body: { name, kind: el.dataset.kind } });
        suppliers.push({ id: r.id, name, kind: el.dataset.kind, balance: 0 });
        shownFor = undefined; sync();
        toast(`${name} tedarikçi olarak eklendi`);
      };
    },
    actions: {
      del: async () => {
        if (!confirm('Bu kayıt silinsin mi?')) return;
        await api(`/api/transactions/${t.id}`, { method: 'DELETE' });
        closeModal(); toast('Kayıt silindi'); done();
      },
    },
    onSubmit: async (v) => {
      const body = { ...v, type, amount: parseMoney(v.amount) };
      if (type === 'gider') {
        const match = suppliers.find((x) => norm(x.name) === norm(v.payee?.trim()));
        body.supplier_id = match?.id ?? null;
        body.debt_payment = !!(match && v.debt_payment);
      }
      if (existing) await api(`/api/transactions/${t.id}`, { method: 'PUT', body });
      else await api('/api/transactions', { method: 'POST', body });
      toast(existing ? 'Kayıt güncellendi' : type === 'gelir' ? 'Gelir eklendi' : 'Gider eklendi');
      return done();
    },
  });
}

// =====================================================================
// TEDARİKÇİLER (CARİ)
// =====================================================================
const supplierState = { q: '', debtOnly: false };

function balanceBadge(b) {
  if (b > 0.004) return `<span class="badge bad">Borç ${fmt(b)}</span>`;
  if (b < -0.004) return `<span class="badge ok">Fazla ödeme ${fmt(-b)}</span>`;
  return '<span class="meta">Borç yok</span>';
}

async function pageSuppliers() {
  const list = await api('/api/suppliers');
  const total = list.reduce((a, x) => a + Math.max(0, x.balance), 0);
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Tedarikçiler</h1><div class="muted small">${list.length} firma / kişi · Toplam borcumuz <strong class="expense">${fmt(total)}</strong></div></div>
      <div class="actions"><button class="btn primary" data-act="newSupplier">+ Tedarikçi ekle</button></div>
    </div>
    <div class="toolbar"><input class="search" type="search" id="supSearch" placeholder="Firma / kişi adı veya telefon ara…" value="${esc(supplierState.q)}"></div>
    <div class="chips" style="margin-bottom:12px">
      <button class="chip${!supplierState.debtOnly ? ' active' : ''}" data-act="debt" data-v="0">Tümü</button>
      <button class="chip${supplierState.debtOnly ? ' active' : ''}" data-act="debt" data-v="1">Borcumuz olanlar</button>
    </div>
    <section class="card"><div class="list" id="supList"></div></section>
    <p class="hint">Mal alırken stok girişinde <strong>Veresiye</strong> seçerseniz borç buraya yazılır. Ödemeler (gider, ya da müşteri kartının firmanın POS'undan çekilmesi) borçtan düşer.</p>`;
  const renderList = () => {
    const q = norm(supplierState.q);
    const items = list.filter((x) => (!q || norm(`${x.name} ${x.phone}`).includes(q)) && (!supplierState.debtOnly || x.balance > 0.004));
    $('#supList').innerHTML = items.map((x) => `
      <button type="button" class="row" data-act="openSupplier" data-id="${x.id}">
        <div class="avatar">${esc(initials(x.name))}</div>
        <div class="main"><div class="title">${esc(x.name)}</div><div class="meta">${esc(x.kind)}${x.phone ? ` · ${esc(x.phone)}` : ''}${x.last_date ? ` · Son işlem ${fmtDate(x.last_date)}` : ''}</div></div>
        <div class="end">${balanceBadge(x.balance)}</div>
      </button>`).join('') || `<div class="empty">${list.length ? 'Aramaya uygun kayıt yok.' : 'Henüz tedarikçi yok. Mal aldığınız firmaları ve kişileri ekleyin.'}</div>`;
  };
  renderList();
  $('#supSearch').addEventListener('input', (e) => { supplierState.q = e.target.value; renderList(); });
  viewActions.debt = (el) => {
    supplierState.debtOnly = el.dataset.v === '1';
    $$('.chip', view).forEach((c) => c.classList.toggle('active', c === el));
    renderList();
  };
}

async function openSupplier(id) {
  const x = await api(`/api/suppliers/${id}`);
  const tel = x.phone.replace(/[^\d+]/g, '');
  const row = (h) => {
    if (h.kind === 'borc') {
      return `<div class="row">
        <div class="main"><div class="title" style="font-weight:500">Veresiye alım</div><div class="meta">${fmtDate(h.date)}${h.description ? ` · ${esc(h.description)}` : ''}</div></div>
        <strong class="num expense">+${fmt(h.amount)}</strong>
        <button type="button" class="icon-btn" data-act="delDebt" data-id="${h.id}" aria-label="Borç kaydını sil">✕</button>
      </div>`;
    }
    const pos = h.linked_id ? 'Müşteri kartı (POS)' : h.kind === 'odeme' ? 'Ödeme' : 'Peşin alım';
    return `<button type="button" class="row" data-act="editTx" data-id="${h.id}">
      <div class="main"><div class="title" style="font-weight:500">${pos}${h.method ? ` · ${esc(h.method)}` : ''}</div>
        <div class="meta">${fmtDate(h.date)}${h.description ? ` · ${esc(h.description)}` : ''}${h.kind === 'pesin' ? ' · borcu etkilemez' : ''}</div></div>
      <strong class="num ${h.kind === 'odeme' ? 'income' : 'muted'}">${h.kind === 'odeme' ? '−' : ''}${fmt(h.amount)}</strong>
    </button>`;
  };
  openModal({
    title: x.name,
    body: `
      <div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:12px">
        ${stat('Veresiye alım', fmt(x.total_debt))}
        ${stat('Ödenen', fmt(x.total_paid), 'income')}
        ${stat(x.balance < -0.004 ? 'Fazla ödeme' : 'Kalan borç', fmt(Math.abs(x.balance)), x.balance > 0.004 ? 'expense' : '')}
      </div>
      <div class="detail-grid">
        <div><div class="label">Tür</div><div class="val">${esc(x.kind)}</div></div>
        <div><div class="label">Telefon</div><div class="val">${x.phone ? `<a href="tel:${esc(tel)}">${esc(x.phone)}</a>` : '—'}</div></div>
        ${x.notes ? `<div style="grid-column:1/-1"><div class="label">Not</div><div class="val" style="white-space:pre-wrap;font-weight:400">${esc(x.notes)}</div></div>` : ''}
      </div>
      <div style="display:flex;gap:8px;margin-top:14px">
        <button type="button" class="btn expense-btn" style="flex:1" data-act="addDebt">+ Veresiye alım / borç</button>
        <button type="button" class="btn income-btn" style="flex:1" data-act="pay">Ödeme yap</button>
      </div>
      <div class="section-title">Hesap hareketleri</div>
      <div class="mini-list list">${x.history.map(row).join('') || '<div class="empty">Henüz hareket yok.</div>'}</div>`,
    foot: `<button type="button" class="btn danger" data-act="del">Sil</button><span class="spacer"></span>
           <button type="button" class="btn" data-act="edit">Düzenle</button>
           <button type="button" class="btn primary" data-act="close">Kapat</button>`,
    actions: {
      edit: () => supplierForm(x),
      addDebt: () => supplierDebtForm(x),
      pay: () => txForm({ type: 'gider', payee: x.name, supplier_id: x.id, debt_payment: true, category: 'Tedarikçi Ödemesi',
        amount: x.balance > 0.004 ? x.balance : undefined }, { after: () => openSupplier(x.id) }),
      editTx: (el) => txForm(x.history.find((h) => h.kind !== 'borc' && h.id === Number(el.dataset.id)), { after: () => openSupplier(x.id) }),
      delDebt: async (el) => {
        if (!confirm('Bu borç kaydı silinsin mi?')) return;
        await api(`/api/supplier-debts/${el.dataset.id}`, { method: 'DELETE' });
        toast('Borç kaydı silindi'); refresh(); openSupplier(x.id);
      },
      del: async () => {
        if (!confirm(`"${x.name}" silinsin mi?`)) return;
        await api(`/api/suppliers/${x.id}`, { method: 'DELETE' });
        closeModal(); toast('Tedarikçi silindi'); refresh();
      },
    },
  });
}

function supplierForm(x = null) {
  openModal({
    title: x ? 'Tedarikçiyi düzenle' : 'Yeni tedarikçi',
    body: `<div class="fields cols-2">
      <label class="field span-2"><span>Firma / kişi adı *</span><input name="name" value="${esc(x?.name)}" autocomplete="off" placeholder="Örn. Bellona Bayi, Ahmet Usta"></label>
      <label class="field"><span>Tür</span><select name="kind">${options(['Şirket', 'Şahıs'], x?.kind || 'Şirket')}</select></label>
      <label class="field"><span>Telefon</span><input name="phone" type="tel" inputmode="tel" value="${esc(x?.phone)}"></label>
      <label class="field span-2"><span>Not</span><textarea name="notes" rows="2" placeholder="IBAN, vergi no, yetkili kişi…">${esc(x?.notes)}</textarea></label>
    </div>`,
    actions: x ? { close: () => openSupplier(x.id) } : {},
    onSubmit: async (v) => {
      if (!v.name.trim()) throw new Error('Firma / kişi adını yazın.');
      if (x) await api(`/api/suppliers/${x.id}`, { method: 'PUT', body: v });
      const id = x ? x.id : (await api('/api/suppliers', { method: 'POST', body: v })).id;
      toast(x ? 'Tedarikçi güncellendi' : 'Tedarikçi eklendi');
      refresh(); openSupplier(id); return false;
    },
  });
}

function supplierDebtForm(x) {
  openModal({
    title: `Veresiye alım — ${x.name}`,
    submitLabel: 'Borç yaz',
    body: `<p class="muted" style="margin-top:0">Stok girişi yapmadan borç yazmak için (fatura, eski borç vb.). Ürün aldıysanız stok girişinde "Veresiye" seçmeniz yeterli.</p>
      <div class="fields cols-2">
        <label class="field"><span>Tutar (₺) *</span><input name="amount" inputmode="decimal"></label>
        <label class="field"><span>Tarih</span><input name="date" type="date" value="${todayStr()}"></label>
        <label class="field span-2"><span>Açıklama</span><input name="description" placeholder="Örn. Fatura no, alınan ürünler"></label>
      </div>`,
    actions: { close: () => openSupplier(x.id) },
    onSubmit: async (v) => {
      await api(`/api/suppliers/${x.id}/debts`, { method: 'POST', body: { ...v, amount: parseMoney(v.amount) } });
      toast('Borç yazıldı'); refresh(); openSupplier(x.id); return false;
    },
  });
}

// =====================================================================
// WHATSAPP TOPLU MESAJ
// =====================================================================
// Türkiye numaralarını wa.me biçimine çevirir (905xxxxxxxxx). Geçersizse null.
function waNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = `9${d}`;
  else if (d.length === 10 && d.startsWith('5')) d = `90${d}`;
  if (/^90\d{10}$/.test(d)) return d;
  return d.length >= 11 && !d.startsWith('0') ? d : null; // yabancı numara (ülke kodlu)
}
const waLink = (phone, text) => `https://wa.me/${waNumber(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

const WA_TEMPLATES = [
  { name: 'Yeni sezon', text: 'Merhaba {ad}, Masis Mobilya\'da yeni sezon ürünlerimiz mağazamıza geldi! Koltuk takımlarından yatak odalarına en yeni modelleri görmek için sizi mağazamıza bekliyoruz.' },
  { name: 'İndirim kampanyası', text: 'Merhaba {ad}, Masis Mobilya\'da bu aya özel seçili koltuk, yemek odası ve yatak odası takımlarında büyük indirim başladı! Kampanya stoklarla sınırlıdır, mağazamıza bekleriz.' },
  { name: 'Yeni ürün', text: 'Merhaba {ad}, yeni modellerimiz Masis Mobilya\'da sizi bekliyor! Ürünlerimizi yakından görmek ve size özel fiyat almak için mağazamıza uğrayabilirsiniz.' },
  { name: 'Bayram tebriği', text: 'Merhaba {ad}, Masis Mobilya ailesi olarak bayramınızı en içten dileklerimizle kutlar, sevdiklerinizle birlikte mutlu ve sağlıklı günler dileriz.' },
];
const WA_KEY = 'masis-wa-v2';
const WA_FILTERS = { all: 'Tümü', notRecent: '30 gündür mesaj atılmayanlar' };

function waLoad() {
  try { return JSON.parse(localStorage.getItem(WA_KEY)) || null; } catch { return null; }
}
function waSave(st) { try { localStorage.setItem(WA_KEY, JSON.stringify(st)); } catch { /* gizli sekme vb. */ } }
let waState = waLoad() || { step: 'compose', message: WA_TEMPLATES[0].text, filter: 'all', selected: null, queue: [], index: 0, q: '' };
if (!WA_FILTERS[waState.filter]) waState.filter = 'all';

function waRender(text, c) {
  return text
    .replace(/\{ad\}/gi, c.name.trim().split(/\s+/)[0])
    .replace(/\{tam_ad\}/gi, c.name.trim());
}
function waMatches(c, filter) {
  if (filter === 'notRecent') {
    if (!c.last_message_at) return true;
    return (Date.now() - new Date(c.last_message_at.replace(' ', 'T')).getTime()) > 30 * 864e5;
  }
  return true;
}

async function pageMessages() {
  if (waState.step === 'send') return waSendView();
  const customers = (await api('/api/customers')).sort((a, b) => trSort(a.name, b.name));
  const valid = (c) => !!waNumber(c.phone);
  if (!Array.isArray(waState.selected)) waState.selected = customers.filter((c) => valid(c) && waMatches(c, waState.filter)).map((c) => c.id);
  const sel = new Set(waState.selected.filter((id) => customers.some((c) => c.id === id && valid(c))));

  view.innerHTML = `
    <div class="page-head">
      <div><h1>WhatsApp mesajı</h1><div class="muted small">Seçtiğiniz müşterilere sırayla, kişiye özel mesaj gönderin.</div></div>
      <div class="actions"><button class="btn" data-act="history">Gönderim geçmişi</button></div>
    </div>
    <div class="two-col wa-grid">
      <section class="card card-pad">
        <h2 style="margin-bottom:10px">1. Mesaj</h2>
        <div class="chips" style="margin-bottom:10px;flex-wrap:wrap">
          ${WA_TEMPLATES.map((t, i) => `<button class="chip" data-act="tpl" data-i="${i}">${esc(t.name)}</button>`).join('')}
        </div>
        <textarea id="waText" rows="6" maxlength="3000">${esc(waState.message)}</textarea>
        <div class="hint" style="margin:8px 0 4px">Müşterinin adını eklemek için dokunun (her kişiye kendi adıyla gider):</div>
        <div class="chips" style="flex-wrap:wrap">
          <button class="chip" data-act="ins" data-v="{ad}">{ad} → Ayşe</button>
          <button class="chip" data-act="ins" data-v="{tam_ad}">{tam_ad} → Ayşe Yılmaz</button>
        </div>
        <div class="section-title">Önizleme</div>
        <div class="wa-bubble" id="waPreview"></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>2. Alıcılar</h2><span class="muted small" id="waCount"></span></div>
        <div style="padding:0 16px 10px">
          <div class="chips" style="margin-bottom:10px;flex-wrap:wrap">
            ${Object.entries(WA_FILTERS).map(([k, v]) => `<button class="chip${waState.filter === k ? ' active' : ''}" data-act="filter" data-v="${k}">${v}</button>`).join('')}
          </div>
          <div style="display:flex;gap:8px">
            <input type="search" id="waSearch" placeholder="Müşteri ara…" value="${esc(waState.q)}" style="flex:1">
            <button class="btn sm" data-act="all" style="min-height:42px">Tümü</button>
            <button class="btn sm" data-act="none" style="min-height:42px">Hiçbiri</button>
          </div>
        </div>
        <div class="list wa-list" id="waList"></div>
      </section>
    </div>
    <div class="wa-bar">
      <span id="waBarText"></span>
      <button class="btn primary" data-act="start" id="waStart">Gönderime başla</button>
    </div>`;

  const ta = $('#waText');
  const visible = () => {
    const q = norm(waState.q);
    return customers.filter((c) => waMatches(c, waState.filter) && (!q || norm(`${c.name} ${c.phone}`).includes(q)));
  };
  const persist = () => { waState.selected = [...sel]; waSave(waState); };
  const preview = () => {
    const first = customers.find((c) => sel.has(c.id)) || { name: 'Ayşe Yılmaz' };
    $('#waPreview').textContent = waRender(ta.value, first) || '…';
  };
  const counts = () => {
    $('#waCount').textContent = `${sel.size} seçili`;
    $('#waBarText').innerHTML = `<strong>${sel.size}</strong> kişiye gönderilecek`;
    $('#waStart').disabled = !sel.size || !ta.value.trim();
  };
  const renderList = () => {
    const list = visible();
    $('#waList').innerHTML = list.map((c) => {
      const ok = valid(c);
      const meta = [c.phone || 'Telefon yok', c.last_message_at ? `Son mesaj ${fmtDate(c.last_message_at)}` : ''].filter(Boolean).join(' · ');
      return `<label class="row wa-row${ok ? '' : ' disabled'}">
        <input type="checkbox" data-id="${c.id}" ${sel.has(c.id) ? 'checked' : ''} ${ok ? '' : 'disabled'}>
        <div class="main"><div class="title">${esc(c.name)}</div><div class="meta">${esc(meta)}</div></div>
        ${ok ? '' : '<span class="badge bad">Numara geçersiz</span>'}
      </label>`;
    }).join('') || `<div class="empty">${customers.length ? 'Bu filtrede müşteri yok.' : 'Önce müşteri ekleyin.'}</div>`;
    counts(); preview();
  };
  renderList();

  ta.addEventListener('input', () => { waState.message = ta.value; persist(); preview(); counts(); });
  $('#waSearch').addEventListener('input', (e) => { waState.q = e.target.value; renderList(); });
  $('#waList').addEventListener('change', (e) => {
    const id = Number(e.target.dataset.id);
    if (e.target.checked) sel.add(id); else sel.delete(id);
    persist(); counts(); preview();
  });
  const setFilter = (f) => {
    waState.filter = f;
    sel.clear();
    customers.filter((c) => valid(c) && waMatches(c, f)).forEach((c) => sel.add(c.id));
    persist(); pageMessages();
  };
  viewActions.filter = (el) => setFilter(el.dataset.v);
  viewActions.tpl = (el) => {
    const t = WA_TEMPLATES[Number(el.dataset.i)];
    waState.message = t.text;
    persist(); pageMessages();
  };
  viewActions.ins = (el) => {
    const v = el.dataset.v; const s = ta.selectionStart ?? ta.value.length;
    ta.value = ta.value.slice(0, s) + v + ta.value.slice(ta.selectionEnd ?? s);
    ta.focus(); ta.selectionStart = ta.selectionEnd = s + v.length;
    ta.dispatchEvent(new Event('input'));
  };
  viewActions.all = () => { visible().filter(valid).forEach((c) => sel.add(c.id)); persist(); renderList(); };
  viewActions.none = () => { visible().forEach((c) => sel.delete(c.id)); persist(); renderList(); };
  viewActions.history = waHistory;
  viewActions.start = () => {
    const text = ta.value.trim();
    if (!text) return toast('Mesaj boş olamaz.', true);
    const chosen = customers.filter((c) => sel.has(c.id));
    waState.queue = chosen.map((c) => ({ id: c.id, name: c.name, phone: c.phone, text: waRender(text, c), status: '' }));
    waState.index = 0;
    waState.step = 'send';
    waSave(waState);
    window.scrollTo(0, 0);
    waSendView();
  };
}

function waSendView() {
  const qu = waState.queue;
  const doneCount = qu.filter((x) => x.status).length;
  const sent = qu.filter((x) => x.status === 'sent').length;
  const cur = qu[waState.index];
  const finished = !cur;
  view.innerHTML = `
    <div class="page-head">
      <div><h1>WhatsApp gönderimi</h1><div class="muted small">${sent} gönderildi · ${doneCount - sent} atlandı · ${qu.length - doneCount} kaldı</div></div>
      <div class="actions"><button class="btn" data-act="stop">${finished ? 'Yeni mesaj' : 'Gönderimi bitir'}</button></div>
    </div>
    <div class="wa-progress"><div style="width:${qu.length ? (doneCount / qu.length) * 100 : 0}%"></div></div>
    ${finished ? `
      <section class="card card-pad" style="text-align:center;margin-bottom:16px">
        <h2 style="margin-bottom:6px">Gönderim tamamlandı</h2>
        <p class="muted" style="margin:0 0 14px">${sent} kişiye mesaj gönderildi${doneCount - sent ? `, ${doneCount - sent} kişi atlandı` : ''}.</p>
        <button class="btn primary" data-act="stop">Yeni mesaj yaz</button>
      </section>` : `
      <section class="card card-pad" style="margin-bottom:16px">
        <div class="muted small">${waState.index + 1} / ${qu.length}</div>
        <h2 style="font-size:20px;margin:2px 0">${esc(cur.name)}</h2>
        <div class="muted">${esc(cur.phone)}</div>
        <div class="wa-bubble" style="margin:14px 0">${esc(cur.text)}</div>
        <button class="btn primary block wa-send" data-act="send">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3z"/></svg>
          WhatsApp'ta aç ve sıradakine geç
        </button>
        <div style="display:flex;gap:8px;margin-top:8px">
          <button class="btn" style="flex:1" data-act="back" ${waState.index === 0 ? 'disabled' : ''}>‹ Geri</button>
          <button class="btn" style="flex:1" data-act="skip">Atla ›</button>
        </div>
        <p class="hint" style="margin:10px 0 0">WhatsApp açılınca mesaj hazır gelir; sadece gönder tuşuna basıp bu sayfaya geri dönün.</p>
      </section>`}
    <section class="card">
      <div class="card-head"><h2>Sıra</h2></div>
      <div class="list">${qu.map((x, i) => `
        <button type="button" class="row${i === waState.index ? ' wa-current' : ''}" data-act="jump" data-i="${i}">
          <div class="main"><div class="title">${i + 1}. ${esc(x.name)}</div><div class="meta">${esc(x.phone)}</div></div>
          ${x.status === 'sent' ? '<span class="badge ok">Gönderildi</span>' : x.status === 'skipped' ? '<span class="badge">Atlandı</span>' : i === waState.index ? '<span class="badge warn">Sırada</span>' : ''}
        </button>`).join('')}</div>
    </section>`;

  const go = (i) => { waState.index = i; waSave(waState); waSendView(); };
  viewActions.send = () => {
    window.open(waLink(cur.phone, cur.text), '_blank', 'noopener');
    cur.status = 'sent';
    api('/api/messages/log', { method: 'POST', body: { customer_id: cur.id, message: cur.text } }).catch(() => {});
    go(waState.index + 1);
  };
  viewActions.skip = () => { cur.status = cur.status || 'skipped'; go(waState.index + 1); };
  viewActions.back = () => go(Math.max(0, waState.index - 1));
  viewActions.jump = (el) => go(Number(el.dataset.i));
  viewActions.stop = () => {
    if (!finished && qu.length - doneCount > 0 && !confirm(`${qu.length - doneCount} kişiye henüz gönderilmedi. Gönderim bitirilsin mi?`)) return;
    waState = { ...waState, step: 'compose', queue: [], index: 0, selected: null };
    waSave(waState);
    pageMessages();
  };
}

async function waHistory() {
  const list = await api('/api/messages');
  openModal({
    title: 'Gönderim geçmişi',
    body: `<p class="hint" style="margin-top:0">WhatsApp'ta açılan mesajlar (son 200).</p>
      <div class="mini-list">${list.map((m) => `
        <div class="row" style="align-items:flex-start">
          <div class="main"><div class="title">${esc(m.customer_name || 'Silinmiş müşteri')}</div>
            <div class="meta" style="white-space:normal">${esc(m.message)}</div></div>
          <span class="meta small" style="white-space:nowrap">${fmtDate(m.sent_at)}</span>
        </div>`).join('') || '<div class="empty">Henüz mesaj gönderilmedi.</div>'}</div>`,
    foot: '<button type="button" class="btn primary" data-act="close">Kapat</button>',
  });
}

// =====================================================================
// AYARLAR
// =====================================================================
async function pageSettings() {
  view.innerHTML = `
    <div class="page-head"><h1>Ayarlar</h1></div>
    <div class="two-col">
      <section class="card card-pad">
        <h2 style="margin-bottom:12px">Şifre değiştir</h2>
        <form id="pwForm" class="fields">
          <label class="field"><span>Mevcut şifre</span><input type="password" name="current" autocomplete="current-password" required></label>
          <label class="field"><span>Yeni şifre (en az 6 karakter)</span><input type="password" name="password" autocomplete="new-password" minlength="6" required></label>
          <button class="btn primary" type="submit">Şifreyi güncelle</button>
        </form>
      </section>
      <section class="card card-pad">
        <h2 style="margin-bottom:8px">Yedekleme</h2>
        <p class="muted" style="margin-top:0">Tüm ürün, müşteri, satış ve gelir-gider kayıtlarını tek dosya olarak indirir. Ayda en az bir kez yedek almanız önerilir.</p>
        <button type="button" class="btn" data-act="backup">Yedeği indir (.json)</button>
      </section>
      <section class="card card-pad">
        <h2 style="margin-bottom:8px">Telefona uygulama gibi ekle</h2>
        <p class="muted" style="margin:0">Telefonda tarayıcı menüsünden <strong>“Ana ekrana ekle”</strong> seçeneğine dokunun. Masis simgesi ana ekrana gelir ve uygulama gibi açılır.</p>
      </section>
      <section class="card card-pad">
        <h2 style="margin-bottom:8px">Oturum</h2>
        <p class="muted" style="margin-top:0">Giriş yapan: <strong>${esc(auth.email)}</strong></p>
        <button class="btn danger" data-act="logout">Çıkış yap</button>
      </section>
    </div>`;
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const v = Object.fromEntries(new FormData(e.target));
      if (v.password.length < 6) throw new Error('Yeni şifre en az 6 karakter olmalı.');
      await auth.changePassword(v.current, v.password);
      e.target.reset(); toast('Şifre güncellendi');
    } catch (err) { toast(err.message, true); }
  });
  viewActions.logout = logout;
  viewActions.backup = async () => {
    try {
      const data = await api('/api/backup');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      a.download = `masis-yedek-${todayStr()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (err) { toast(err.message, true); }
  };
}

const PAGES = { '': pageDashboard, tedarikciler: pageSuppliers, stok: pageStock, satislar: pageSales, musteriler: pageCustomers, kasa: pageKasa, mesaj: pageMessages, ayarlar: pageSettings };

// =====================================================================
// GİRİŞ
// =====================================================================
function showAuth(message = '') {
  closeModal();
  $('#shell').hidden = true;
  const el = $('#auth');
  el.hidden = false;
  el.innerHTML = `
    <div class="card auth-card">
      <div class="brand"><img src="icon.svg" alt="" width="44" height="44"></div>
      <h1>Masis Mobilya</h1>
      <p class="muted">Devam etmek için giriş yapın.</p>
      <form id="authForm">
        <label class="field"><span>E-posta</span>
          <input type="email" name="email" autocomplete="username" value="${esc(auth.email)}" required></label>
        <label class="field"><span>Şifre</span>
          <input type="password" name="password" autocomplete="current-password" required></label>
        <p class="form-error" id="authError" ${message ? '' : 'hidden'}>${esc(message)}</p>
        <button class="btn primary block" type="submit">Giriş yap</button>
      </form>
    </div>`;
  $(auth.email ? '[name=password]' : '[name=email]', el).focus();
  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const err = $('#authError');
    const btn = $('button[type=submit]', e.target);
    err.hidden = true;
    btn.disabled = true;
    try {
      await auth.signIn(v.email.trim(), v.password);
      await enter();
    } catch (ex) { err.textContent = ex.message; err.hidden = false; }
    finally { btn.disabled = false; }
  });
}

// Giriş yapılmış oturumla uygulamaya geç (ilk giren hesap yönetici olur)
async function enter() {
  const me = await rpc('me');
  if (!me.admin) {
    await auth.signOut();
    throw new Error('Bu hesabın uygulamaya erişim yetkisi yok.');
  }
  showApp();
}

function showApp() {
  $('#auth').hidden = true;
  $('#shell').hidden = false;
  const link = (n) => `<a href="#/${n.path}" data-path="${n.path}">${ICONS[n.icon]}<span>${n.label}</span></a>`;
  $('#nav').innerHTML = [...NAV, { path: 'tedarikciler', label: 'Tedarikçiler', icon: 'truck' }, { path: 'mesaj', label: 'WhatsApp', icon: 'chat' }, { path: 'ayarlar', label: 'Ayarlar', icon: 'settings' }].map(link).join('');
  $('#tabbar').innerHTML = NAV.map(link).join('');
  view.innerHTML = '';
  router();
}

async function logout() {
  await auth.signOut();
  showAuth();
}
$('#logoutBtn').addEventListener('click', logout);

(async function boot() {
  if (!auth.signedIn) return showAuth();
  try { await enter(); }
  catch (err) { showAuth(err.message); }
})();
