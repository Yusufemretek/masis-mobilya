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
const TAKSIT = 'Elden Taksit'; // yalnızca satışta: kalan tutar aylık taksitlere bölünür
const SALE_METHODS = [...PAY_METHODS, TAKSIT];
const DELIVERY = ['Bekliyor', 'Hazırlanıyor', 'Teslim Edildi'];
const CATS = {
  gelir: ['Satış', 'Tahsilat', 'Taksit', 'Diğer Gelir'],
  gider: ['Ürün Alımı', 'Kira', 'Personel Maaşı', 'Nakliye', 'Elektrik/Su/Doğalgaz', 'Vergi/SGK', 'Reklam', 'Bakım/Onarım', 'Diğer Gider'],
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
  ['POST', '/api/installments/:id/pay', 'installment_pay'],
  ['POST', '/api/installments/:id/unpay', 'installment_unpay'],
  ['GET', '/api/transactions', 'transactions_list'],
  ['POST', '/api/transactions', 'transaction_create'],
  ['PUT', '/api/transactions/:id', 'transaction_update'],
  ['DELETE', '/api/transactions/:id', 'transaction_delete'],
  ['GET', '/api/report', 'report'],
  ['GET', '/api/categories', 'categories'],
  ['GET', '/api/payees', 'payees_list'],
  ['GET', '/api/payees/:id', 'payee_get'],
  ['POST', '/api/payees', 'payee_save'],
  ['PUT', '/api/payees/:id', 'payee_save'],
  ['DELETE', '/api/payees/:id', 'payee_delete'],
  ['POST', '/api/payees/:id/payments', 'payee_payment_add'],
  ['DELETE', '/api/payee-payments/:id', 'payee_payment_delete'],
  ['GET', '/api/messages', 'messages_list'],
  ['POST', '/api/messages/log', 'message_log_add'],
  ['GET', '/api/shop', 'shop_get'],
  ['PUT', '/api/shop', 'shop_save'],
  ['GET', '/api/print-jobs', 'print_list'],
  ['POST', '/api/print-jobs', 'print_enqueue'],
  ['POST', '/api/print-jobs/next', 'print_claim'],
  ['PUT', '/api/print-jobs/:id', 'print_done'],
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
  truck: ic('<path d="M2 6h11v10H2zM13 9h4l4 4v3h-8z"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'),
  chat: ic('<path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z"/><path d="M8.5 10h7M8.5 13.5h4.5"/>'),
  settings: ic('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
};

const NAV = [
  { path: '', label: 'Özet', icon: 'home' },
  { path: 'stok', label: 'Stok', icon: 'box' },
  { path: 'satislar', label: 'Satışlar', icon: 'sale' },
  { path: 'musteriler', label: 'Müşteriler', icon: 'users' },
  { path: 'kasa', label: 'Gelir-Gider', icon: 'wallet' },
];

// ---------- Yazdırma ----------
// #printArea doluyken yazıcıya yalnızca o gider (style.css @media print). Sayfa başlığı PDF'in dosya adı olur.
const APP_TITLE = document.title;
function setPrint(html, title) {
  $('#printArea').innerHTML = html;
  document.body.classList.add('has-print');
  document.title = title;
}
function clearPrint() {
  $('#printArea').innerHTML = '';
  document.body.classList.remove('has-print');
  document.title = APP_TITLE;
}

// ---------- Modal ----------
const modal = $('#modal');
let modalCtx = null;

function openModal({ title, body, foot, submitLabel = 'Kaydet', onSubmit, actions = {}, onMount }) {
  clearPrint();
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
modal.addEventListener('close', () => { modalCtx = null; clearPrint(); });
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
let pageCleanup = null; // sayfadan çıkarken çalışır (ör. yazıcı istasyonunun kuyruk kontrolünü durdurur)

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
  pageCleanup?.(); pageCleanup = null;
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
// Kredi kartıyla alınan müşteri ödemesi: kendi POS'umuz mu, yoksa gider yazdığımız bir yerin POS'u mu?
// O yerin POS'u seçilirse ödeme, o isme yazılı giderin kalan borcundan düşer.
const posField = (payees) => `
  <label class="field span-2 pos-field" hidden><span>Kart hangi yerin POS'undan çekildi?</span><select name="pos_payee_id">
    <option value="">Kendi POS'umuz</option>
    ${payees.filter((x) => x.balance > 0.004).map((x) => `<option value="${x.id}">${esc(x.name)} — kalan ${fmt(x.balance)}</option>`).join('')}
  </select></label>`;
// Ödeme yöntemi "Kredi Kartı" olunca POS seçimini göster.
// getMethod: asıl ödeme yöntemi (elden taksitte peşinatın yöntemi); sels değişince yeniden bakılır.
function bindPosField(root, sels, getMethod = () => sels[0].value) {
  const field = $('.pos-field', root);
  if (!field) return;
  const sync = () => {
    field.hidden = getMethod() !== 'Kredi Kartı';
    if (field.hidden) $('select', field).value = '';
  };
  sels.forEach((el) => el.addEventListener('change', sync)); sync();
}
const posPayee = (v) => (v.pos_payee_id ? Number(v.pos_payee_id) : null);
const options = (list, selected) => list.map((v) => `<option${v === selected ? ' selected' : ''}>${esc(v)}</option>`).join('');
// Koltuk takımları (ve renkli stoğu olan ürünler) için renk sorulur
const needsColor = (p) => /koltuk|kanepe|chester/.test(norm(`${p.category} ${p.name}`)) || (p.colors?.length ?? 0) > 0;
// "Gri 2 · Bej 1" — renk yazılmamış adet varsa sonuna eklenir
function colorSummary(p) {
  if (!p.colors?.length) return '';
  const rest = p.quantity - p.colors.reduce((a, c) => a + c.quantity, 0);
  return [...p.colors.filter((c) => c.quantity !== 0).map((c) => `${esc(c.color)} ${c.quantity}`), ...(rest ? [`renksiz ${rest}`] : [])].join(' · ');
}
const datalist = (id, list) => `<datalist id="${id}">${list.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`;

// ---------- Elden taksit ----------
// Kalan tutarı taksitlere böler (tam lira; kuruş farkı son taksitte) — veritabanındaki hesapla aynı
function splitInstallments(rest, n) {
  if (!(n >= 1) || !(rest > 0)) return [];
  const base = rest >= n ? Math.floor(rest / n) : round2(rest / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? round2(rest - base * (n - 1)) : base));
}
const addMonths = (dateStr, k) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const last = new Date(y, m - 1 + k + 1, 0).getDate();
  const t = new Date(y, m - 1 + k, Math.min(d, last));
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};
const daysFromToday = (dateStr) => Math.round((new Date(`${dateStr}T00:00`) - new Date(`${todayStr()}T00:00`)) / 864e5);
function dueBadge(i) {
  if (i.paid) return `<span class="badge ok">Ödendi ${fmtDate(i.paid_date)}</span>`;
  const n = daysFromToday(i.due_date);
  if (n < 0) return `<span class="badge bad">${-n} gün gecikti</span>`;
  if (n === 0) return '<span class="badge warn">Bugün</span>';
  return n <= 7 ? `<span class="badge warn">${n} gün kaldı</span>` : '';
}
// back: ödeme sonrası açılacak pencere ("customer:5", "sale:12")
function installmentRow(i, { back = '', showCustomer = false, showSale = false } = {}) {
  const label = `${i.no}/${i.count}. taksit`;
  return `
    <div class="row inst-row${i.paid ? ' inst-paid' : ''}">
      <div class="main">
        <div class="title" style="font-weight:500">${showCustomer ? `${esc(i.customer_name || 'Müşteri')} · ` : ''}${label}${showSale ? ` <a href="#" class="small" data-act="openSale" data-id="${i.sale_id}">Satış #${i.sale_id}</a>` : ''}</div>
        <div class="meta">Vade ${fmtDate(i.due_date)} ${dueBadge(i)}${i.paid && Math.abs(i.paid_amount - i.amount) > 0.004 ? ` · ödenen ${fmt(i.paid_amount)}` : ''}</div>
      </div>
      <strong class="num">${fmt(i.amount)}</strong>
      ${i.paid
        ? `<button type="button" class="btn small-btn" data-act="unpayInst" data-id="${i.id}" data-back="${back}" data-label="${esc(label)}">Geri al</button>`
        : `<button type="button" class="btn income-btn small-btn" data-act="payInst" data-id="${i.id}" data-back="${back}" data-label="${esc(label)}" data-amount="${i.amount}" data-who="${esc(i.customer_name || '')}">Ödendi</button>`}
    </div>`;
}
function reopen(back) {
  const [kind, id] = (back || '').split(':');
  if (kind === 'customer') return openCustomer(Number(id));
  if (kind === 'sale') return openSale(Number(id));
  closeModal();
  return undefined;
}
async function installmentPayForm(el) {
  const { id, back, label, amount, who } = el.dataset;
  const payees = await api('/api/payees');
  openModal({
    title: `${label} ödendi${who ? ` — ${who}` : ''}`,
    submitLabel: 'Ödendi olarak kaydet',
    body: `
      <div class="fields cols-2">
        <label class="field"><span>Alınan tutar (₺)</span><input name="amount" inputmode="decimal" value="${moneyInput(Number(amount))}"></label>
        <label class="field"><span>Tarih</span><input name="date" type="date" value="${todayStr()}"></label>
        <label class="field span-2"><span>Ödeme yöntemi</span><select name="method">${options(PAY_METHODS, 'Nakit')}</select></label>
        ${posField(payees)}
      </div>
      <p class="hint">Gelir-Gider'e “Taksit” geliri olarak yazılır ve müşterinin kalan borcundan düşer.</p>`,
    onMount: (b) => bindPosField(b, [$('[name=method]', b)]),
    actions: { close: () => reopen(back) },
    onSubmit: async (v) => {
      await api(`/api/installments/${id}/pay`, { method: 'POST', body: { amount: parseMoney(v.amount, 'Tutar'), date: v.date, method: v.method, pos_payee_id: posPayee(v) } });
      toast(`${label} ödendi olarak kaydedildi`);
      refresh(); reopen(back); return false;
    },
  });
}

// ---------- Ortak işlemler (her yerden çağrılabilir) ----------
const common = {
  close: closeModal,
  openSale: (el) => openSale(Number(el.dataset.id)),
  openCustomer: (el) => openCustomer(Number(el.dataset.id)),
  openProduct: (el) => openProduct(Number(el.dataset.id)),
  openPayee: (el) => openPayee(Number(el.dataset.id)),
  newSale: (el) => saleForm({ customerId: el?.dataset?.customer ? Number(el.dataset.customer) : null }),
  newIncome: () => txForm({ type: 'gelir' }),
  newExpense: () => txForm({ type: 'gider' }),
  newProduct: () => productForm(),
  newCustomer: () => customerForm(),
  payInst: (el) => installmentPayForm(el),
  unpayInst: async (el) => {
    if (!confirm(`${el.dataset.label} ödemesi geri alınsın mı? Tahsilat kaydı silinir.`)) return;
    await api(`/api/installments/${el.dataset.id}/unpay`, { method: 'POST' });
    toast('Taksit ödemesi geri alındı'); refresh(); reopen(el.dataset.back);
  },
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
      ${d.dueInstallments?.length ? `<section class="card">
        <div class="card-head"><h2>Taksitler</h2><span class="muted small">Geciken ve 7 gün içinde gelenler</span></div>
        <div class="list">${d.dueInstallments.map((i) => installmentRow(i, { showCustomer: true })).join('')}</div>
      </section>` : ''}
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
        <div class="card-head"><h2>Ödenmemiş giderler${d.payable ? ` <span class="expense">${fmt(d.payable)}</span>` : ''}</h2><a href="#/kasa" class="small">Gelir-Gider →</a></div>
        <div class="list">${d.unpaid.map((x) => `
          <button type="button" class="row" data-act="openPayee" data-id="${x.id}">
            <div class="main"><div class="title">${esc(x.name)}</div></div>
            <span class="badge bad">Kalan ${fmt(x.balance)}</span>
          </button>`).join('') || '<div class="empty">Ödenmemiş gider yok.</div>'}</div>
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
      <div class="actions"><a class="btn" href="#/toptancilar">Toptancılar</a><button class="btn primary" data-act="newProduct">+ Ürün ekle</button></div>
    </div>
    <div class="toolbar"><input class="search" type="search" id="stockSearch" placeholder="Ürün adı, kod, kategori veya renk ara…" value="${esc(stockState.q)}"></div>
    <div class="chips" style="margin-bottom:12px">
      ${['', ...cats, '__low'].map((c) => `<button class="chip${stockState.cat === c ? ' active' : ''}" data-act="cat" data-cat="${esc(c)}">${c === '' ? 'Tümü' : c === '__low' ? 'Kritik stok' : esc(c)}</button>`).join('')}
    </div>
    <section class="card"><div class="list" id="stockList"></div></section>`;
  const renderList = () => {
    const q = norm(stockState.q);
    const items = productsCache.filter((p) =>
      (!q || norm(`${p.name} ${p.code} ${p.category} ${(p.colors || []).map((c) => c.color).join(' ')}`).includes(q)) &&
      (stockState.cat === '' || (stockState.cat === '__low' ? p.quantity <= p.min_quantity : p.category === stockState.cat)));
    items.sort((a, b) => trSort(a.name, b.name));
    $('#stockList').innerHTML = items.map((p) => `
      <button type="button" class="row" data-act="openProduct" data-id="${p.id}">
        <div class="main">
          <div class="title">${esc(p.name)}</div>
          <div class="meta">${[p.category, p.code].filter(Boolean).map(esc).join(' · ') || '—'}</div>
          ${p.colors?.length ? `<div class="meta">Renkler: ${colorSummary(p)}</div>` : ''}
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
        ${p ? '' : '<label class="field span-2 color-field" hidden><span>Başlangıç stoğunun rengi</span><input name="color" placeholder="Örn. Antrasit, Krem"></label>'}
        <label class="field span-2"><span>Not</span><textarea name="notes" placeholder="Ölçü, kumaş, tedarikçi…">${esc(p?.notes)}</textarea></label>
      </div>
      ${p ? '' : '<p class="hint color-hint" hidden>Farklı renkler varsa ürünü bir renkle ekleyin, diğer renkleri ürün detayındaki “Stok girişi” ile girin.</p>'}
      ${p ? '<p class="hint">Mal girişi veya çıkışı için ürün detayındaki “Stok girişi / çıkışı” butonlarını kullanın. Buradaki adet değişikliği “sayım düzeltmesi” olarak kaydedilir.</p>' : ''}`,
    onMount: (b) => {
      if (p) return;
      const upd = () => {
        const show = needsColor({ name: $('[name=name]', b).value, category: $('[name=category]', b).value });
        $('.color-field', b).hidden = !show; $('.color-hint', b).hidden = !show;
      };
      b.addEventListener('input', upd); upd();
    },
    onSubmit: async (v) => {
      const body = {
        name: v.name, category: v.category, code: v.code, notes: v.notes, color: v.color?.trim() || '',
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
  p.colors ??= [];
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
      ${p.colors.length ? `<div class="section-title" style="margin-top:0">Renklere göre stok</div>
      <div class="chips" style="margin-bottom:12px">${p.colors.map((c) => `<span class="chip">${esc(c.color)} <strong>${c.quantity}</strong></span>`).join('')}${(() => {
        const rest = p.quantity - p.colors.reduce((a, c) => a + c.quantity, 0);
        return rest ? `<span class="chip">Renk yazılmamış <strong>${rest}</strong></span>` : '';
      })()}</div>` : ''}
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
          <div class="main"><div class="title" style="font-weight:500">${esc(m.reason)}${m.color ? ` <span class="badge">${esc(m.color)}</span>` : ''}</div><div class="meta">${fmtDate(m.date)}</div></div>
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

// Gider formlarında ortak: kime + ödendi mi
function payeeFields(payees, t = {}, { wholesale = false } = {}) {
  const paid = t.paid_at_entry ?? t.amount;
  const status = !t.id ? 'tam' : paid >= t.amount - 0.004 ? 'tam' : paid > 0.004 ? 'kismen' : 'yok';
  // Stok girişinde önce toptancılar önerilir
  const names = wholesale ? [...payees.filter((x) => x.wholesaler), ...payees.filter((x) => !x.wholesaler)].map((x) => x.name) : payees.map((x) => x.name);
  return `
    <label class="field span-2"><span>${wholesale ? 'Hangi toptancıdan alındı?' : 'Kime ödendi / ödenecek? (şirket veya şahıs adı)'}</span>
      <input name="payee" list="payeeList" value="${esc(t.payee)}" placeholder="${wholesale ? 'Örn. Bellona Bayi, Yıldız Toptan' : 'Örn. Bellona Bayi, Hasan Bey'}" autocomplete="off">${datalist('payeeList', names)}</label>
    <label class="field"><span>Tamamı ödendi mi?</span><select name="pay_status">
      <option value="tam"${status === 'tam' ? ' selected' : ''}>Evet, tamamı ödendi</option>
      <option value="kismen"${status === 'kismen' ? ' selected' : ''}>Bir kısmı ödendi</option>
      <option value="yok"${status === 'yok' ? ' selected' : ''}>Hayır, ödenmedi (borç)</option>
    </select></label>
    <label class="field paid-wrap" hidden><span>Şimdi ödenen (₺)</span><input name="paid_amount" inputmode="decimal" value="${status === 'kismen' ? moneyInput(paid) : ''}"></label>
    <p class="hint span-2 payee-hint" hidden></p>`;
}
// Gider tutarı (fonksiyonla alınır) ve seçilen duruma göre ipucu
function bindPayeeFields(b, payees, getAmount, editing = null) {
  const upd = () => {
    const st = $('[name=pay_status]', b).value;
    $('.paid-wrap', b).hidden = st !== 'kismen';
    const name = $('[name=payee]', b).value.trim();
    const known = payees.find((x) => norm(x.name) === norm(name));
    let amount = 0; let paid = 0;
    try { amount = getAmount(); } catch { /* */ }
    try { paid = st === 'tam' ? amount : st === 'yok' ? 0 : parseMoney($('[name=paid_amount]', b).value); } catch { /* */ }
    const unpaid = Math.max(0, round2(amount - paid));
    const hint = $('.payee-hint', b);
    const before = known ? round2(known.balance - (editing && editing.supplier_id === known.id ? editing.amount - (editing.paid_at_entry ?? editing.amount) : 0)) : 0;
    hint.hidden = !(unpaid > 0.004 || (known && before > 0.004));
    hint.innerHTML = unpaid > 0.004
      ? (name ? `<strong>${esc(name)}</strong> adına <strong>${fmt(unpaid)}</strong> ödenmemiş gider kalacak${known && before > 0.004 ? ` (toplam kalan ${fmt(before + unpaid)})` : ''}. Müşteri kartını bu yerin POS'undan çektiğinizde buradan düşer.`
        : 'Ödenmeyen kısım için kime ödeneceğini yazın.')
      : known ? `${esc(known.name)} için şu anki kalan: ${fmt(before)}` : '';
  };
  b.addEventListener('input', upd); b.addEventListener('change', upd); upd();
}
function payeeBody(v, amount) {
  const paid = v.pay_status === 'tam' ? amount : v.pay_status === 'yok' ? 0 : parseMoney(v.paid_amount, 'Ödenen tutar');
  if (paid < 0 || paid > amount + 0.004) throw new Error('Ödenen tutar 0 ile gider tutarı arasında olmalı.');
  if (paid < amount - 0.004 && !v.payee?.trim()) throw new Error('Ödenmeyen kısım için kime ödeneceğini yazın.');
  return { payee: v.payee?.trim() || '', paid_amount: paid };
}

async function stockForm(p, dir) {
  const isIn = dir > 0;
  const payees = isIn ? await api('/api/payees') : [];
  openModal({
    title: `${isIn ? 'Stok girişi' : 'Stok çıkışı'} — ${p.name}`,
    body: `
      <div class="fields cols-2">
        <label class="field"><span>Adet *</span><input name="qty" type="number" min="1" step="1" inputmode="numeric" required value="1"></label>
        <label class="field"><span>Tarih</span><input name="date" type="date" value="${todayStr()}"></label>
        ${needsColor(p) ? (isIn || !p.colors.length
          ? `<label class="field span-2"><span>Renk</span><input name="color" list="colorList" placeholder="Örn. Antrasit, Krem, Gri" autocomplete="off">${datalist('colorList', p.colors.map((c) => c.color))}</label>`
          : `<label class="field span-2"><span>Renk</span><select name="color"><option value="">— Renk yazılmamış —</option>${p.colors.map((c) => `<option value="${esc(c.color)}">${esc(c.color)} (stok ${c.quantity})</option>`).join('')}</select></label>`) : ''}
        <label class="field span-2"><span>Açıklama</span><input name="reason" placeholder="${isIn ? 'Örn. Fatura no' : 'Örn. Hasarlı ürün, sergi'}"></label>
        ${isIn ? `
        <label class="check span-2"><input type="checkbox" name="add_expense" id="addExp" checked> Alım tutarını gider olarak yaz</label>
        <div class="fields cols-2 span-2" id="expWrap">
          <label class="field"><span>Birim alış fiyatı (₺)</span><input name="unit_cost" inputmode="decimal" value="${moneyInput(p.cost_price)}"></label>
          <label class="field"><span>Ödeme yöntemi</span><select name="method">${options(PAY_METHODS)}</select></label>
          ${payeeFields(payees, {}, { wholesale: true })}
          <p class="hint span-2" id="expTotal"></p>
        </div>` : '<p class="hint span-2">Satışlar stoktan otomatik düşer; burayı sadece satış dışı çıkışlar için kullanın.</p>'}
      </div>`,
    onMount: (b) => {
      if (!isIn) return;
      const total = () => parseMoney($('[name=unit_cost]', b).value) * Number($('[name=qty]', b).value || 0);
      const upd = () => {
        $('#expWrap', b).hidden = !$('#addExp', b).checked;
        try { $('#expTotal', b).innerHTML = `Gider tutarı: <strong>${fmt(total())}</strong>`; } catch { /* yazım sürüyor */ }
      };
      b.addEventListener('input', upd); b.addEventListener('change', upd); upd();
      bindPayeeFields(b, payees, total);
    },
    onSubmit: async (v) => {
      const qty = Number(v.qty);
      if (!Number.isInteger(qty) || qty <= 0) throw new Error('Adet 1 veya daha büyük olmalı.');
      let body = { change: qty * dir, date: v.date, reason: v.reason, color: v.color?.trim() || '' };
      if (isIn && v.add_expense) {
        const unit = parseMoney(v.unit_cost, 'Birim alış fiyatı');
        body = { ...body, add_expense: true, unit_cost: unit, method: v.method, ...payeeBody(v, round2(unit * qty)) };
      }
      await api(`/api/products/${p.id}/stock`, { method: 'POST', body });
      toast(isIn ? 'Stok girişi kaydedildi' : 'Stok çıkışı kaydedildi');
      refresh(); openProduct(p.id); return false;
    },
  });
}

// =====================================================================
// MÜŞTERİLER
// =====================================================================
const customerState = { q: '', filter: '' };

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
      ${[['', 'Tümü'], ['debt', 'Borcu olanlar'], ['inst', 'Taksitli']].map(([v, l]) => `<button class="chip${customerState.filter === v ? ' active' : ''}" data-act="debt" data-v="${v}">${l}</button>`).join('')}
    </div>
    <section class="card"><div class="list" id="custList"></div></section>`;
  const renderList = () => {
    const q = norm(customerState.q);
    const items = list.filter((c) =>
      (!q || norm(`${c.name} ${c.phone} ${c.address} ${c.email}`).includes(q)) &&
      (customerState.filter !== 'debt' || c.total_sales - c.total_paid > 0.004) &&
      (customerState.filter !== 'inst' || c.next_installment));
    if (customerState.filter === 'inst') items.sort((a, b) => a.next_installment.localeCompare(b.next_installment));
    $('#custList').innerHTML = items.map((c) => {
      const debt = round2(c.total_sales - c.total_paid);
      return `<button type="button" class="row" data-act="openCustomer" data-id="${c.id}">
        <div class="avatar">${esc(initials(c.name))}</div>
        <div class="main"><div class="title">${esc(c.name)}</div><div class="meta">${esc(c.phone) || '—'}${c.address ? ` · ${esc(c.address)}` : ''}</div></div>
        <div class="end">
          ${debt > 0.004 ? `<span class="badge bad">Borç ${fmt(debt)}</span>` : `<span class="meta">${c.sale_count} satış</span>`}
          ${c.overdue_installments > 0 ? `<div class="meta"><span class="badge bad">${c.overdue_installments} taksit gecikti</span></div>`
            : c.next_installment ? `<div class="meta">Taksit ${fmtDate(c.next_installment)}</div>` : ''}
        </div>
      </button>`;
    }).join('') || `<div class="empty">${list.length ? 'Aramaya uygun müşteri yok.' : 'Henüz müşteri yok.'}</div>`;
  };
  renderList();
  $('#custSearch').addEventListener('input', (e) => { customerState.q = e.target.value; renderList(); });
  viewActions.debt = (el) => {
    customerState.filter = el.dataset.v;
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
      ${(() => {
        const open = c.installments.filter((i) => !i.paid);
        if (!c.installments.length) return '';
        const paidN = c.installments.length - open.length;
        return `<div class="section-title">Taksitler <span class="muted small">(${paidN}/${c.installments.length} ödendi · kalan ${fmt(open.reduce((a, i) => a + i.amount, 0))})</span></div>
          <div class="mini-list list">${c.installments.map((i) => installmentRow(i, { back: `customer:${c.id}`, showSale: new Set(c.installments.map((x) => x.sale_id)).size > 1 })).join('')}</div>`;
      })()}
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
  const [products, customers, payees] = await Promise.all([api('/api/products'), api('/api/customers'), api('/api/payees')]);
  products.sort((a, b) => trSort(a.name, b.name));
  customers.sort((a, b) => trSort(a.name, b.name));
  const productOpts = `<option value="">— Ürün seçin —</option>${products.map((p) =>
    `<option value="${p.id}">${esc(p.name)} (stok: ${p.quantity})</option>`).join('')}<option value="custom">+ Listede olmayan ürün / özel sipariş</option>`;
  let rowSeq = 0;
  const itemRow = () => `
    <div class="item-row" data-n="${++rowSeq}">
      <div class="item-head"><span class="item-no"></span><span class="item-line num"></span>
        <button type="button" class="icon-btn item-remove" data-act="removeItem" aria-label="Ürünü çıkar">✕</button></div>
      <label class="field item-product"><span>Ürün</span><select class="it-product">${productOpts}</select>
        <input class="it-name" placeholder="Ürün adı" hidden></label>
      <label class="field span-2 it-color-wrap" hidden><span>Renk</span><input class="it-color" autocomplete="off" placeholder="Örn. Gri"><datalist></datalist></label>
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
        <label class="field"><span>Ödeme şekli</span><select name="payment_method">${options(SALE_METHODS)}</select></label>
        ${posField(payees)}
        <div class="fields cols-2 span-2 taksit-box" id="taksitBox" hidden>
          <label class="field"><span>Taksit sayısı *</span><input name="inst_count" type="number" min="1" max="60" step="1" inputmode="numeric" placeholder="Örn. 6"></label>
          <label class="field"><span>İlk taksit tarihi</span><input name="inst_first" type="date"></label>
          <label class="field span-2"><span>Peşinat nasıl alındı?</span><select name="pesinat_method">${options(PAY_METHODS, 'Nakit')}</select></label>
          <div class="span-2 taksit-plan" id="taksitPlan"></div>
        </div>
        <label class="check span-2" id="paidFullWrap"><input type="checkbox" id="paidFull"> Tamamı ödendi</label>
        <div class="totals span-2" id="totals"></div>
        <label class="field span-2"><span>Not</span><textarea name="notes" rows="2" placeholder="Ölçü, montaj notu…"></textarea></label>
      </div>`,
    onMount: (b) => {
      const isTaksit = () => $('[name=payment_method]', b).value === TAKSIT;
      // Elden taksitte peşinat kartla alındıysa da POS sorulur
      bindPosField(b, [$('[name=payment_method]', b), $('[name=pesinat_method]', b)],
        () => (isTaksit() ? $('[name=pesinat_method]', b).value : $('[name=payment_method]', b).value));
      let firstTouched = false;
      $('[name=inst_first]', b).addEventListener('input', () => { firstTouched = true; });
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
        const taksit = isTaksit();
        $('#taksitBox', b).hidden = !taksit;
        $('#paidFullWrap', b).hidden = taksit;
        $('[name=paid_amount]', b).closest('label').querySelector('span').textContent = taksit ? 'Peşinat (₺)' : 'Şimdi alınan ödeme (₺)';
        if (taksit) $('#paidFull', b).checked = false;
        if ($('#paidFull', b).checked) $('[name=paid_amount]', b).value = moneyInput(total);
        try { paid = parseMoney($('[name=paid_amount]', b).value); } catch { /* */ }
        if (taksit) {
          const saleDate = $('[name=date]', b).value || todayStr();
          if (!firstTouched || !$('[name=inst_first]', b).value) $('[name=inst_first]', b).value = addMonths(saleDate, 1);
          const n = Number($('[name=inst_count]', b).value || 0);
          const parts = splitInstallments(round2(total - paid), n);
          const first = $('[name=inst_first]', b).value;
          $('#taksitPlan', b).innerHTML = !parts.length ? '<p class="hint" style="margin:0">Taksit sayısını yazın; aylık ödeme burada hesaplanır.</p>'
            : `<div class="taksit-monthly">Aylık <strong>${fmt(parts[0])}</strong> × ${n} ay</div>
               <div class="taksit-list">${parts.map((a, i) => `<div><span>${i + 1}. taksit · ${fmtDate(addMonths(first, i))}</span><span class="num">${fmt(a)}</span></div>`).join('')}</div>`;
        }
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
          // Koltuk takımında renk sorulur; stoktaki renkler önerilir
          const wrap = $('.it-color-wrap', row);
          const dl = $('datalist', wrap);
          dl.id = `colors-${row.dataset.n}`; $('.it-color', row).setAttribute('list', dl.id);
          dl.innerHTML = (p?.colors || []).map((c) => `<option value="${esc(c.color)}">${esc(c.color)} — stok ${c.quantity}</option>`).join('');
          wrap.hidden = !(sel.value === 'custom' || (p && needsColor(p)));
          if (wrap.hidden) $('.it-color', row).value = '';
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
          color: $('.it-color', r).value.trim(),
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
      let installments = null;
      let method = v.payment_method;
      if (method === TAKSIT) {
        const n = Number(v.inst_count);
        if (!Number.isInteger(n) || n < 1 || n > 60) throw new Error('Taksit sayısını yazın (1–60).');
        installments = { count: n, first_date: v.inst_first };
        method = v.pesinat_method;
      }
      const body = {
        installments,
        customer_id: customerSel !== 'new' ? Number(customerSel) : null,
        new_customer: customerSel === 'new' ? { name: v.nc_name, phone: v.nc_phone, email: v.nc_email, address: v.nc_address } : null,
        date: v.date, delivery_status: v.delivery_status, delivery_date: v.delivery_date,
        discount: parseMoney(v.discount, 'İndirim'), paid_amount: parseMoney(v.paid_amount, 'Alınan ödeme'),
        payment_method: method, pos_payee_id: posPayee(v), notes: v.notes, items,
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
            <div class="meta">${it.color ? `${esc(it.color)} · ` : ''}${it.quantity} × ${fmt(it.unit_price)}</div></div>
          <strong class="num">${fmt(it.quantity * it.unit_price)}</strong>
        </div>`).join('')}</div>
      <div class="totals" style="margin-top:12px">
        ${s.discount ? `<div><span>Ara toplam</span><span class="num">${fmt(s.subtotal)}</span></div><div><span>İndirim</span><span class="num">−${fmt(s.discount)}</span></div>` : ''}
        <div class="grand"><span>Toplam</span><span class="num">${fmt(s.total)}</span></div>
        <div><span>Ödenen</span><span class="num income">${fmt(s.paid)}</span></div>
        <div><span>Kalan</span><span class="num ${s.remaining > 0.004 ? 'expense' : ''}">${fmt(Math.max(0, s.remaining))}</span></div>
      </div>
      ${s.installments.length ? `<div class="section-title">Taksitler <span class="muted small">(${s.installments.filter((i) => i.paid).length}/${s.installments.length} ödendi)</span></div>
      <div class="mini-list list">${s.installments.map((i) => installmentRow(i, { back: `sale:${s.id}` })).join('')}</div>` : ''}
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
           <button type="button" class="btn" data-act="slip">Sipariş fişi</button>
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
      slip: () => openSlip(s.id),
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

// Müşteriye verilen sipariş fişi. Kartın hangi POS'tan çekildiği gibi iç bilgiler fişe yazılmaz.
function slipHtml(s, c, shop) {
  const m = (n) => fmt2.format(n || 0);
  const line = (label, value) => (value ? `<div><span>${label}</span><strong>${esc(value)}</strong></div>` : '');
  return `
    <article class="slip">
      <header class="slip-head">
        <div>
          <div class="slip-shop">${esc(shop.name || 'Masis Mobilya')}</div>
          ${shop.address ? `<div class="slip-pre">${esc(shop.address)}</div>` : ''}
          ${shop.phone ? `<div>Tel: ${esc(shop.phone)}</div>` : ''}
        </div>
        <div class="slip-no"><div class="slip-title">SİPARİŞ FİŞİ</div><div>No: <strong>${s.id}</strong></div><div>Tarih: <strong>${fmtDate(s.date)}</strong></div></div>
      </header>
      <section class="slip-info">
        ${line('Müşteri', c.name || s.customer_name || 'Perakende')}
        ${line('Telefon', c.phone || s.customer_phone)}
        ${line('Adres', c.address)}
        ${line('Teslim tarihi', s.delivery_date ? fmtDate(s.delivery_date) : '')}
      </section>
      <table class="slip-items">
        <thead><tr><th>Ürün</th><th>Adet</th><th>Birim fiyat</th><th>Tutar</th></tr></thead>
        <tbody>${s.items.map((it) => `<tr><td>${esc(it.name)}${it.color ? ` — ${esc(it.color)}` : ''}</td><td>${it.quantity}</td><td>${m(it.unit_price)}</td><td>${m(it.quantity * it.unit_price)}</td></tr>`).join('')}</tbody>
      </table>
      <section class="slip-totals">
        ${s.discount ? `<div><span>Ara toplam</span><span>${m(s.subtotal)}</span></div><div><span>İndirim</span><span>−${m(s.discount)}</span></div>` : ''}
        <div class="slip-grand"><span>Toplam</span><span>${m(s.total)}</span></div>
        ${s.payments.map((p) => `<div><span>Ödeme ${fmtDate(p.date)}${p.method ? ` (${esc(p.method)})` : ''}</span><span>${m(p.amount)}</span></div>`).join('')}
        <div class="slip-grand"><span>Kalan</span><span>${m(Math.max(0, s.remaining))}</span></div>
      </section>
      ${s.installments?.length ? `<section class="slip-note"><strong>Taksit planı (elden)</strong>
        <table class="slip-items"><thead><tr><th>Taksit</th><th>Vade</th><th>Tutar</th><th>Durum</th></tr></thead>
        <tbody>${s.installments.map((i) => `<tr><td>${i.no}/${i.count}</td><td>${fmtDate(i.due_date)}</td><td>${m(i.amount)}</td><td>${i.paid ? `Ödendi ${fmtDate(i.paid_date)}` : ''}</td></tr>`).join('')}</tbody></table>
      </section>` : ''}
      ${s.notes ? `<section class="slip-note"><strong>Not</strong><div class="slip-pre">${esc(s.notes)}</div></section>` : ''}
      ${shop.slip_note ? `<section class="slip-note slip-pre">${esc(shop.slip_note)}</section>` : ''}
      <footer class="slip-foot">
        <div class="slip-signs"><div>Müşteri imza</div><div>Mağaza yetkilisi imza</div></div>
        <p>Bu belge sipariş fişidir, fatura yerine geçmez.</p>
      </footer>
    </article>`;
}

async function loadSlip(id) {
  const s = await api(`/api/sales/${id}`);
  const [c, shop] = await Promise.all([
    s.customer_id ? api(`/api/customers/${s.customer_id}`) : {},
    api('/api/shop').catch(() => ({})), // mağaza bilgisi alınamazsa fiş yalnızca mağaza adıyla çıkar
  ]);
  return { s, c, shop, html: slipHtml(s, c, shop), title: `Siparis-Fisi-${s.id}${c.name ? `-${c.name.trim().replace(/[\s/\\:*?"<>|]+/g, '-')}` : ''}` };
}

// Fişi dükkandaki yazıcı istasyonunun kuyruğuna gönderir (telefondan, evden vb.)
async function sendToShop(saleId) {
  const r = await api('/api/print-jobs', { method: 'POST', body: { sale_id: saleId } });
  if (r.station.online) toast('Fiş dükkandaki yazıcıya gönderildi');
  else modalError('Fiş sıraya alındı, ama dükkandaki yazıcı istasyonu şu an kapalı görünüyor. Açıldığında (1 gün içinde) yazdırılır.');
}

async function openSlip(id) {
  const { s, shop, html, title } = await loadSlip(id);
  openModal({
    title: `Sipariş fişi #${s.id}`,
    body: `${shop.phone || shop.address ? '' : '<p class="hint" style="margin-top:0">Fişte mağaza adresi ve telefonu çıksın isterseniz Ayarlar → Mağaza bilgileri bölümünü doldurun.</p>'}${html}`,
    foot: `<button type="button" class="btn" data-act="back">Satışa dön</button><span class="spacer"></span>
           <button type="button" class="btn" data-act="shop">Dükkanda yazdır</button>
           <button type="button" class="btn primary" data-act="print">Yazdır / PDF</button>`,
    onMount: () => setPrint(html, title),
    actions: { print: () => window.print(), shop: () => sendToShop(s.id), back: () => openSale(s.id) },
  });
}

async function paymentForm(s) {
  const payees = await api('/api/payees');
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
        ${posField(payees)}
      </div>`,
    onMount: (b) => bindPosField(b, [$('[name=method]', b)]),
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
  const [r, list, payees] = await Promise.all([api(`/api/report?month=${ym}`), api(`/api/transactions?month=${ym}`), api('/api/payees')]);
  const unpaid = payees.filter((x) => x.balance > 0.004);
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
    ${unpaid.length ? `<section class="card" style="margin-bottom:16px">
      <div class="card-head"><h2>Ödenmemiş giderler</h2><span class="muted small">Toplam kalan <strong class="expense">${fmt(unpaid.reduce((a, x) => a + x.balance, 0))}</strong></span></div>
      <div class="list">${unpaid.map((x) => `
        <button type="button" class="row" data-act="openPayee" data-id="${x.id}">
          <div class="main"><div class="title">${esc(x.name)}</div><div class="meta">Gider ${fmt(x.total_expense)} · Ödenen ${fmt(x.total_paid)}</div></div>
          <span class="badge bad">Kalan ${fmt(x.balance)}</span>
        </button>`).join('')}</div>
    </section>` : ''}
    <section class="card">
      <div class="card-head"><h2>Hareketler</h2><span class="muted small">${list.length} kayıt</span></div>
      <div class="list">${list.map((t) => `
        <button type="button" class="row" data-act="editTx" data-id="${t.id}">
          <div class="main">
            <div class="title">${esc(t.category)}${t.customer_name ? ` <span class="muted small">· ${esc(t.customer_name)}</span>` : ''}${t.payee ? ` <span class="muted small">· ${esc(t.payee)}</span>` : ''}</div>
            <div class="meta">${fmtDate(t.date)}${t.method ? ` · ${esc(t.method)}` : ''}${t.description ? ` · ${esc(t.description)}` : ''}${t.type === 'gider' && t.paid_at_entry < t.amount - 0.004 ? ` · <span class="badge warn">${t.paid_at_entry > 0.004 ? 'Kısmen ödendi' : 'Ödenmedi'}</span>` : ''}</div>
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
  const [used, payees] = await Promise.all([api('/api/categories'), type === 'gider' ? api('/api/payees') : []]);
  const cats = [...new Set([...CATS[type], ...used[type]])];
  const defaultDate = !existing && kasaState.month !== thisMonth() && currentPath() === 'kasa' ? `${kasaState.month}-01` : todayStr();
  const done = () => { refresh(); if (after) { after(); return false; } return undefined; };
  openModal({
    title: `${existing ? 'Kaydı düzenle' : type === 'gelir' ? 'Yeni gelir' : 'Yeni gider'}`,
    body: `
      ${t.sale_id ? `<p class="hint" style="margin-top:0">Bu kayıt <a href="#" data-act="openSale" data-id="${t.sale_id}">Satış #${t.sale_id}</a> ödemesidir.${t.pos_supplier ? ` Kart <strong>${esc(t.pos_supplier)}</strong> POS'undan çekildi; tutar değişirse oranın kalanı da güncellenir.` : ''}</p>` : ''}
      <div class="fields cols-2">
        <label class="field"><span>Tutar (₺) *</span><input name="amount" inputmode="decimal" value="${moneyInput(t.amount)}" placeholder="0"></label>
        <label class="field"><span>Tarih</span><input name="date" type="date" value="${esc(t.date || defaultDate)}"></label>
        ${type === 'gider' ? payeeFields(payees, t) : ''}
        <label class="field"><span>Kategori</span><input name="category" list="txCats" value="${esc(t.category || cats[0])}">${datalist('txCats', cats)}</label>
        <label class="field"><span>Ödeme yöntemi</span><select name="method"><option value="">—</option>${options(PAY_METHODS, t.method)}</select></label>
        <label class="field span-2"><span>Açıklama</span><input name="description" value="${esc(t.description)}" placeholder="${type === 'gider' ? 'Örn. Kasım kirası, fatura no' : 'Örn. Eski ürün satışı'}"></label>
      </div>`,
    foot: `${existing ? '<button type="button" class="btn danger" data-act="del">Sil</button><span class="spacer"></span>' : ''}
           <button type="button" class="btn" data-act="close">Vazgeç</button><button type="submit" class="btn primary">Kaydet</button>`,
    onMount: (b) => { if (type === 'gider') bindPayeeFields(b, payees, () => parseMoney($('[name=amount]', b).value), existing ? t : null); },
    actions: {
      del: async () => {
        if (!confirm('Bu kayıt silinsin mi?')) return;
        await api(`/api/transactions/${t.id}`, { method: 'DELETE' });
        closeModal(); toast('Kayıt silindi'); done();
      },
    },
    onSubmit: async (v) => {
      const amount = parseMoney(v.amount);
      const body = { type, amount, date: v.date, category: v.category, method: v.method, description: v.description };
      if (type === 'gider') Object.assign(body, payeeBody(v, amount));
      if (existing) await api(`/api/transactions/${t.id}`, { method: 'PUT', body });
      else await api('/api/transactions', { method: 'POST', body });
      toast(existing ? 'Kayıt güncellendi' : type === 'gelir' ? 'Gelir eklendi' : 'Gider eklendi');
      return done();
    },
  });
}

// Bir isme (şirket / şahıs) yazılan giderler ve kalan borca yapılan ödemeler
async function openPayee(id) {
  const x = await api(`/api/payees/${id}`);
  openModal({
    title: x.name,
    body: `
      <div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:12px">
        ${stat('Toplam gider', fmt(x.total_expense))}
        ${stat('Ödenen', fmt(x.total_paid), 'income')}
        ${stat('Kalan', fmt(Math.max(0, x.balance)), x.balance > 0.004 ? 'expense' : '')}
      </div>
      ${x.phone || x.address || x.notes ? `<div class="detail-grid" style="margin-bottom:4px">
        ${x.phone ? `<div><div class="label">Telefon</div><div class="val"><a href="tel:${esc(x.phone.replace(/[^\d+]/g, ''))}">${esc(x.phone)}</a>${waNumber(x.phone) ? ` · <a href="https://wa.me/${waNumber(x.phone)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div></div>` : ''}
        ${x.address ? `<div><div class="label">Adres</div><div class="val" style="font-weight:400">${esc(x.address)}</div></div>` : ''}
        ${x.notes ? `<div style="grid-column:1/-1"><div class="label">Not</div><div class="val" style="white-space:pre-wrap;font-weight:400">${esc(x.notes)}</div></div>` : ''}
      </div>` : ''}
      <div class="section-title">${x.wholesaler ? 'Alımlar ve giderler' : 'Giderler'}</div>
      <div class="mini-list list">${x.expenses.map((e) => `
        <button type="button" class="row" data-act="editTx" data-id="${e.id}">
          <div class="main"><div class="title" style="font-weight:500">${esc(e.description || e.category)}</div>
            <div class="meta">${fmtDate(e.date)}${e.description ? ` · ${esc(e.category)}` : ''}${e.paid_at_entry < e.amount - 0.004 ? ` · girişte ödenen ${fmt(e.paid_at_entry)}` : ''}</div></div>
          <strong class="num expense">${fmt(e.amount)}</strong>
        </button>`).join('') || '<div class="empty">Gider yok.</div>'}</div>
      <div class="section-title">Sonradan yapılan ödemeler</div>
      <div class="mini-list list">${x.payments.map((pp) => `
        <div class="row">
          <div class="main"><div class="title" style="font-weight:500">${pp.gelir_id ? 'Müşteri kartı (bu yerin POS\'u)' : 'Ödeme'}${pp.method ? ` · ${esc(pp.method)}` : ''}</div>
            <div class="meta">${fmtDate(pp.date)}${pp.description ? ` · ${esc(pp.description)}` : ''}</div></div>
          <strong class="num income">−${fmt(pp.amount)}</strong>
          ${pp.sale_id ? `<button type="button" class="icon-btn" data-act="openSale" data-id="${pp.sale_id}" aria-label="Satışı aç">›</button>`
            : `<button type="button" class="icon-btn" data-act="delPay" data-id="${pp.id}" aria-label="Ödemeyi sil">✕</button>`}
        </div>`).join('') || '<div class="empty">Henüz ödeme yok.</div>'}</div>`,
    foot: `<button type="button" class="btn" data-act="editPayee">Düzenle</button><span class="spacer"></span>
           ${x.wholesaler ? '<button type="button" class="btn expense-btn" data-act="buy">+ Alım ekle</button>' : ''}
           ${x.balance > 0.004 ? '<button type="button" class="btn income-btn" data-act="pay">Kalan borca ödeme yap</button>' : ''}
           <button type="button" class="btn primary" data-act="close">Kapat</button>`,
    actions: {
      editTx: (el) => txForm(x.expenses.find((e) => e.id === Number(el.dataset.id)), { after: () => openPayee(x.id) }),
      pay: () => payeePayForm(x),
      editPayee: () => payeeForm(x),
      buy: () => purchaseForm({ payee: x.name, after: () => openPayee(x.id) }),
      delPay: async (el) => {
        if (!confirm('Bu ödeme kaydı silinsin mi?')) return;
        await api(`/api/payee-payments/${el.dataset.id}`, { method: 'DELETE' });
        toast('Ödeme silindi'); refresh(); openPayee(x.id);
      },
    },
  });
}

function payeePayForm(x) {
  openModal({
    title: `Ödeme yap — ${x.name}`,
    submitLabel: 'Ödemeyi kaydet',
    body: `<p class="muted" style="margin-top:0">Kalan: <strong>${fmt(x.balance)}</strong>. Gider zaten yazıldığı için bu ödeme ayrıca gider sayılmaz, sadece kalanı düşürür.</p>
      <div class="fields cols-2">
        <label class="field"><span>Tutar (₺) *</span><input name="amount" inputmode="decimal" value="${moneyInput(x.balance)}"></label>
        <label class="field"><span>Tarih</span><input name="date" type="date" value="${todayStr()}"></label>
        <label class="field"><span>Ödeme yöntemi</span><select name="method">${options(PAY_METHODS)}</select></label>
        <label class="field"><span>Açıklama</span><input name="description" placeholder="Örn. Dekont no"></label>
      </div>`,
    actions: { close: () => openPayee(x.id) },
    onSubmit: async (v) => {
      await api(`/api/payees/${x.id}/payments`, { method: 'POST', body: { ...v, amount: parseMoney(v.amount) } });
      toast('Ödeme kaydedildi'); refresh(); openPayee(x.id); return false;
    },
  });
}

// =====================================================================
// TOPTANCILAR
// =====================================================================
const wholesaleState = { q: '', debtOnly: false };

async function pageWholesalers() {
  const all = await api('/api/payees');
  const list = all.filter((x) => x.wholesaler).sort((a, b) => trSort(a.name, b.name));
  const debt = list.reduce((a, x) => a + Math.max(0, x.balance), 0);
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Toptancılar</h1><div class="muted small">${list.length} toptancı · Toplam borcumuz <strong class="${debt > 0.004 ? 'expense' : ''}">${fmt(debt)}</strong></div></div>
      <div class="actions"><button class="btn expense-btn" data-act="newPurchase">+ Alım ekle</button></div>
    </div>
    <div class="toolbar"><input class="search" type="search" id="wsSearch" placeholder="Toptancı adı, telefon ara…" value="${esc(wholesaleState.q)}"></div>
    <div class="chips" style="margin-bottom:12px">
      <button class="chip${!wholesaleState.debtOnly ? ' active' : ''}" data-act="debt" data-v="0">Tümü</button>
      <button class="chip${wholesaleState.debtOnly ? ' active' : ''}" data-act="debt" data-v="1">Borcumuz olanlar</button>
    </div>
    <section class="card"><div class="list" id="wsList"></div></section>
    <p class="hint">“Alım ekle” ile toptancıdan ne aldığınızı ve kaça aldığınızı yazın; Gelir-Gider'e “Ürün Alımı” gideri olarak geçer. Ödenmeyen kısım o toptancıya olan borca yazılır. Stok girişinde yazılan toptancılar da buraya eklenir.</p>`;
  const renderList = () => {
    const q = norm(wholesaleState.q);
    const items = list.filter((x) => (!q || norm(`${x.name} ${x.phone} ${x.address}`).includes(q)) && (!wholesaleState.debtOnly || x.balance > 0.004));
    $('#wsList').innerHTML = items.map((x) => `
      <button type="button" class="row" data-act="openPayee" data-id="${x.id}">
        <div class="avatar">${esc(initials(x.name))}</div>
        <div class="main"><div class="title">${esc(x.name)}</div>
          <div class="meta">${x.phone ? `${esc(x.phone)} · ` : ''}Alım ${fmt(x.total_purchase)}${x.last_date ? ` · Son ${fmtDate(x.last_date)}` : ''}</div></div>
        <div class="end">${x.balance > 0.004 ? `<span class="badge bad">Borç ${fmt(x.balance)}</span>` : '<span class="badge ok">Borç yok</span>'}</div>
      </button>`).join('') || `<div class="empty">${list.length ? 'Aramaya uygun toptancı yok.' : 'Henüz toptancı yok. “Alım ekle” ile ilk alımı yazdığınızda toptancı buraya eklenir.'}</div>`;
  };
  renderList();
  $('#wsSearch').addEventListener('input', (e) => { wholesaleState.q = e.target.value; renderList(); });
  viewActions.newPurchase = () => purchaseForm();
  viewActions.debt = (el) => {
    wholesaleState.debtOnly = el.dataset.v === '1';
    $$('.chip', view).forEach((c) => c.classList.toggle('active', c === el));
    renderList();
  };
}

// Toptancıdan alım: ne alındı, kaça alındı → "Ürün Alımı" gideri
async function purchaseForm({ payee = '', after = null } = {}) {
  const payees = await api('/api/payees');
  openModal({
    title: payee ? `Alım ekle — ${payee}` : 'Toptancıdan alım',
    submitLabel: 'Alımı kaydet',
    body: `
      <div class="fields cols-2">
        ${payeeFields(payees, { payee }, { wholesale: true })}
        <label class="field span-2"><span>Ne alındı? *</span><input name="description" required placeholder="Örn. 2 takım Chester koltuk, 1 yatak odası"></label>
        <label class="field"><span>Tutar (₺) *</span><input name="amount" inputmode="decimal" placeholder="0"></label>
        <label class="field"><span>Tarih</span><input name="date" type="date" value="${todayStr()}"></label>
        <label class="field"><span>Ödeme yöntemi</span><select name="method">${options(PAY_METHODS)}</select></label>
      </div>
      <p class="hint">Gider olarak yazılır. Ürünlerin stoğa girmesi için Stok sayfasından “Stok girişi” yapın.</p>`,
    onMount: (b) => {
      bindPayeeFields(b, payees, () => parseMoney($('[name=amount]', b).value));
      // Sıra: toptancı, ne alındı, tutar… ödeme durumu en sonda
      for (const el of [$('[name=pay_status]', b).closest('label'), $('.paid-wrap', b), $('.payee-hint', b)]) el.style.order = 1;
      if (!payee) $('[name=payee]', b).focus();
    },
    onSubmit: async (v) => {
      if (!v.payee?.trim()) throw new Error('Toptancının adını yazın.');
      if (!v.description?.trim()) throw new Error('Ne alındığını yazın.');
      const amount = parseMoney(v.amount, 'Tutar');
      if (amount <= 0) throw new Error('Tutarı yazın.');
      await api('/api/transactions', { method: 'POST', body: {
        type: 'gider', category: 'Ürün Alımı', wholesaler: true, amount, date: v.date, method: v.method,
        description: v.description.trim(), ...payeeBody(v, amount),
      } });
      toast('Alım gider olarak kaydedildi');
      refresh();
      if (after) { after(); return false; }
      return undefined;
    },
  });
}

// Toptancı / gider ismi ekle-düzenle
function payeeForm(x = null) {
  openModal({
    title: x ? `Düzenle — ${x.name}` : 'Yeni toptancı',
    body: `
      <div class="fields cols-2">
        <label class="field span-2"><span>Firma / kişi adı *</span><input name="name" required value="${esc(x?.name)}" placeholder="Örn. Yıldız Toptan Mobilya"></label>
        <label class="field"><span>Telefon</span><input name="phone" type="tel" inputmode="tel" value="${esc(x?.phone)}"></label>
        <label class="field"><span>Adres</span><input name="address" value="${esc(x?.address)}" placeholder="Örn. İnegöl"></label>
        <label class="field span-2"><span>Not</span><textarea name="notes" rows="2" placeholder="Yetkili kişi, IBAN, ödeme vadesi…">${esc(x?.notes)}</textarea></label>
        ${x ? `<label class="check span-2"><input type="checkbox" name="wholesaler"${x.wholesaler ? ' checked' : ''}> Toptancılar listesinde göster</label>` : ''}
      </div>`,
    foot: `${x ? '<button type="button" class="btn danger" data-act="del">Sil</button><span class="spacer"></span>' : ''}
           <button type="button" class="btn" data-act="${x ? 'back' : 'close'}">Vazgeç</button><button type="submit" class="btn primary">Kaydet</button>`,
    actions: {
      back: () => openPayee(x.id),
      del: async () => {
        if (!confirm(`"${x.name}" silinsin mi?`)) return;
        await api(`/api/payees/${x.id}`, { method: 'DELETE' });
        closeModal(); toast('Silindi'); refresh();
      },
    },
    onSubmit: async (v) => {
      const body = { name: v.name, phone: v.phone, address: v.address, notes: v.notes };
      if (x) body.wholesaler = !!v.wholesaler;
      const r = x ? await api(`/api/payees/${x.id}`, { method: 'PUT', body }) : await api('/api/payees', { method: 'POST', body });
      toast(x ? 'Kaydedildi' : 'Toptancı eklendi');
      refresh(); openPayee(r.id); return false;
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
        <a class="btn primary block wa-send" id="waSendLink" href="${esc(waLink(cur.phone, cur.text))}" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3z"/></svg>
          WhatsApp'ta aç ve sıradakine geç
        </a>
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
  // Gerçek bağlantı: telefon tarayıcıları window.open'ı açılır pencere sayıp engelleyebiliyor,
  // bağlantıya dokunmayı engellemez. Bağlantı açıldıktan sonra sıradakine geçilir.
  $('#waSendLink')?.addEventListener('click', () => {
    cur.status = 'sent';
    api('/api/messages/log', { method: 'POST', body: { customer_id: cur.id, message: cur.text } }).catch(() => {});
    setTimeout(() => go(waState.index + 1), 300);
  });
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
  let shop = null, shopError = '', station = null;
  try { shop = await api('/api/shop'); } catch (err) { if (err instanceof AuthError) throw err; shopError = err.message; }
  try { station = (await api('/api/print-jobs')).station; } catch (err) { if (err instanceof AuthError) throw err; }
  view.innerHTML = `
    <div class="page-head"><h1>Ayarlar</h1></div>
    <div class="two-col">
      <section class="card card-pad">
        <h2 style="margin-bottom:8px">Mağaza bilgileri</h2>
        <p class="muted" style="margin-top:0">Sipariş fişinde görünür.</p>
        <form id="shopForm" class="fields">
          <label class="field"><span>Mağaza adı</span><input name="name" maxlength="120" value="${esc(shop?.name || 'Masis Mobilya')}"></label>
          <label class="field"><span>Telefon</span><input name="phone" type="tel" maxlength="60" value="${esc(shop?.phone)}"></label>
          <label class="field"><span>Adres</span><textarea name="address" rows="2" maxlength="300">${esc(shop?.address)}</textarea></label>
          <label class="field"><span>Fişin altına yazılacak not</span><textarea name="slip_note" rows="2" maxlength="1000" placeholder="Örn. teslimat veya iade koşulları">${esc(shop?.slip_note)}</textarea></label>
          ${shopError ? `<p class="form-error" style="margin:0">${esc(shopError)}</p>` : ''}
          <button class="btn primary" type="submit"${shop ? '' : ' disabled'}>Kaydet</button>
        </form>
      </section>
      ${stationCard(station)}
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
  $('#shopForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/shop', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) });
      toast('Mağaza bilgileri kaydedildi');
    } catch (err) { toast(err.message, true); }
  });
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const v = Object.fromEntries(new FormData(e.target));
      if (v.password.length < 6) throw new Error('Yeni şifre en az 6 karakter olmalı.');
      await auth.changePassword(v.current, v.password);
      e.target.reset(); toast('Şifre güncellendi');
    } catch (err) { toast(err.message, true); }
  });
  Object.assign(viewActions, stationActions);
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

// =====================================================================
// YAZICI İSTASYONU (dükkandaki bilgisayarda açık durur)
// =====================================================================
// Kuyruğu birkaç saniyede bir kontrol eder, gelen fişi yazdırır. Masaüstü uygulamasında (desktop/) ve
// Chrome --kiosk-printing ile yazdırma penceresi çıkmaz.
const DESKTOP_DOWNLOAD = 'https://github.com/Yusufemretek/masis-mobilya/releases/latest/download/Masis-Mobilya-Kurulum.exe';
const PRINT_STATUS = {
  bekliyor: ['Sırada', ''], yazdiriliyor: ['Yazdırılıyor', 'warn'], yazdirildi: ['Yazdırıldı', 'ok'],
  hata: ['Hata', 'bad'], iptal: ['Süresi geçti', ''],
};
const timeOf = (ts) => (ts ? new Date(ts).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

function printJobRow(j) {
  const [label, cls] = PRINT_STATUS[j.status] || [j.status, ''];
  return `<div class="row">
    <div class="main"><div class="title">${esc(j.customer_name || 'Perakende')} <span class="muted small">Satış #${j.sale_id}</span></div>
      <div class="meta">${timeOf(j.created_at)}${j.requested_by ? ` · ${esc(j.requested_by)}` : ''}${j.error ? ` · ${esc(j.error)}` : ''}</div></div>
    <span class="badge ${cls}">${label}</span>
    ${j.status === 'yazdirildi' || j.status === 'hata' || j.status === 'iptal' ? `<button type="button" class="btn small" data-act="reprint" data-sale="${j.sale_id}">Tekrar</button>` : ''}
  </div>`;
}

// Kuyruğu kontrol eden döngü. print(html, title) fişi yazdırır, olmazsa hata fırlatır.
function createStation({ name = '', print }) {
  let stopped = false, busy = false, timer = null;
  const st = {
    html: 'Başlatılıyor…', cls: '',
    onChange: null, // sayfa açıkken: durum değişince çağrılır
    onJobs: null,   // sayfa açıkken: son fişler yenilenince çağrılır
    stop() { stopped = true; clearTimeout(timer); },
    poke() { clearTimeout(timer); tick(); },
  };
  const state = (html, cls = '') => { st.html = html; st.cls = cls; st.onChange?.(); };

  async function printJob(job) {
    let error = '';
    try {
      const { html, title } = await loadSlip(job.sale_id);
      state(`Yazdırılıyor: Satış #${job.sale_id}…`, 'busy');
      await print(html, title);
    } catch (err) {
      if (err instanceof AuthError) throw err;
      error = err.message;
    }
    await api(`/api/print-jobs/${job.id}`, { method: 'PUT', body: error ? { ok: false, error } : { ok: true } });
  }

  async function tick() {
    if (stopped || busy) return;
    busy = true;
    try {
      let job;
      while (!stopped && (job = await api('/api/print-jobs/next', { method: 'POST', body: { station: name } }))) await printJob(job);
      if (stopped) return;
      if (st.onJobs) {
        const d = await api('/api/print-jobs');
        if (!stopped) st.onJobs?.(d.jobs);
      }
      state(`<span class="dot ok"></span> Çalışıyor — son kontrol ${new Date().toLocaleTimeString('tr-TR')}`, 'ok');
    } catch (err) {
      if (err instanceof AuthError) { st.stop(); return; } // giriş ekranı açıldı; tekrar girilince istasyon yeniden başlar
      state(`<span class="dot bad"></span> ${esc(err.message)} Tekrar denenecek…`, 'bad');
    } finally {
      busy = false;
      if (!stopped) timer = setTimeout(tick, 5000);
    }
  }
  tick();
  return st;
}

// ---------- Masaüstü uygulaması (desktop/) ----------
// "İstasyon ekle" seçimi o bilgisayarda saklanır; istasyon her açılışta kendiliğinden başlar
// ve hangi sayfa açık olursa olsun arka planda yazdırır.
const desktop = window.masisDesktop || null;
let desktopInfo = null;    // { computer, station: { printer } | null }
let desktopStation = null; // çalışan döngü

async function desktopPrint(html, title) {
  const css = [...document.styleSheets].flatMap((sh) => [...sh.cssRules]).map((r) => r.cssText).join('\n');
  const error = await desktop.print(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body class="has-print"><div class="print-area">${html}</div></body></html>`);
  if (error) throw new Error(error);
}
function stopDesktopStation() { desktopStation?.stop(); desktopStation = null; }
async function startDesktopStation() {
  if (!desktop) return;
  desktopInfo = await desktop.info();
  stopDesktopStation();
  if (desktopInfo.station && auth.signedIn) desktopStation = createStation({ name: desktopInfo.computer, print: desktopPrint });
}
const printerLabel = () => desktopInfo.station.printer || 'Windows varsayılan yazıcısı';

async function stationForm() {
  const printers = await desktop.printers();
  const cur = desktopInfo.station?.printer || '';
  openModal({
    title: desktopInfo.station ? 'Yazıcıyı değiştir' : 'İstasyon ekle',
    submitLabel: desktopInfo.station ? 'Kaydet' : 'İstasyon ekle',
    body: `
      <p style="margin-top:0">Bu bilgisayar: <strong>${esc(desktopInfo.computer)}</strong></p>
      <label class="field"><span>Fişler hangi yazıcıdan çıksın?</span><select name="printer">
        <option value="">Windows varsayılan yazıcısı</option>
        ${printers.map((x) => `<option value="${esc(x.name)}"${x.name === cur ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}
      </select></label>
      ${printers.length ? '' : '<p class="form-error">Bu bilgisayarda kurulu yazıcı bulunamadı.</p>'}
      <p class="hint">Bir kez eklemeniz yeterli. Uygulama bilgisayar açılınca kendiliğinden başlar, pencereyi kapatsanız da saatin yanında çalışmaya devam eder.</p>`,
    onSubmit: async (v) => {
      await desktop.save(v.printer);
      await startDesktopStation();
      toast('Bu bilgisayar yazıcı istasyonu olarak kaydedildi');
      refresh();
    },
  });
}
const stationActions = {
  stationAdd: stationForm,
  stationRemove: async () => {
    if (!confirm('Bu bilgisayar artık yazıcı istasyonu olmasın mı? Uzaktan gönderilen fişler buradan çıkmaz.')) return;
    await desktop.remove();
    await startDesktopStation();
    toast('İstasyon kaldırıldı'); refresh();
  },
  stationTest: async () => {
    const now = new Date().toLocaleString('tr-TR');
    await desktopPrint(`<article class="slip"><div class="slip-shop">Masis Mobilya</div><p>Deneme sayfası — ${esc(desktopInfo.computer)}, ${now}</p><p>Bu sayfa çıktıysa yazıcı istasyonu hazır: ğ ü ş ı ö ç İ ₺</p></article>`, 'Masis-Deneme');
    toast('Deneme sayfası yazıcıya gönderildi');
  },
};

// Ayarlar sayfasındaki kart
function stationCard(station) {
  const remote = station
    ? (station.online ? `<span class="badge ok">İstasyon açık</span>${station.name ? ` <strong>${esc(station.name)}</strong>` : ''}`
      : `<span class="badge">İstasyon kapalı</span>${station.name ? ` ${esc(station.name)}` : ''}${station.last_seen ? ` <span class="muted small">son görülme ${timeOf(station.last_seen)}</span>` : ''}`)
    : '<span class="badge">Kurulmadı</span>';
  let body;
  if (desktopInfo?.station) body = `
    <p style="margin-top:0"><span class="badge ok">Bu bilgisayar istasyon</span> <strong>${esc(desktopInfo.computer)}</strong><br><span class="muted small">Yazıcı: ${esc(printerLabel())}</span></p>
    <div class="station-actions">
      <button type="button" class="btn" data-act="stationTest">Deneme sayfası yazdır</button>
      <button type="button" class="btn" data-act="stationAdd">Yazıcıyı değiştir</button>
      <a class="btn" href="#/yazici">Son fişler</a>
      <button type="button" class="btn danger" data-act="stationRemove">İstasyonu kaldır</button>
    </div>`;
  else if (desktop) body = `
    <p style="margin-top:0">${remote}</p>
    <p class="muted small">Bu bilgisayar: <strong>${esc(desktopInfo?.computer)}</strong></p>
    <button type="button" class="btn primary" data-act="stationAdd">İstasyon ekle</button>`;
  else body = `
    <p style="margin-top:0">${remote}</p>
    <details class="small">
      <summary>Dükkan bilgisayarına kurulum (bir kez)</summary>
      <ol style="padding-left:18px">
        <li>Dükkandaki Windows bilgisayarda uygulamayı indirip kurun. Windows uyarı gösterirse <strong>Ek bilgi → Yine de çalıştır</strong> deyin.</li>
        <li>Masaüstündeki <strong>Masis Mobilya</strong> simgesini açıp giriş yapın.</li>
        <li><strong>Ayarlar → Dükkandaki yazıcı → İstasyon ekle</strong> deyip yazıcıyı seçin.</li>
      </ol>
      <a class="btn" href="${DESKTOP_DOWNLOAD}">Windows uygulamasını indir</a>
    </details>`;
  return `<section class="card card-pad">
    <h2 style="margin-bottom:8px">Dükkandaki yazıcı</h2>
    <p class="muted" style="margin-top:0">Telefondan "Dükkanda yazdır" denen sipariş fişleri dükkandaki istasyondan çıkar.</p>
    ${body}
  </section>`;
}

async function pageStation() {
  Object.assign(viewActions, stationActions);
  if (desktop && !desktopInfo?.station) {
    view.innerHTML = `<div class="page-head"><h1>Yazıcı istasyonu</h1></div><div class="two-col">${stationCard(null)}</div>`;
    return;
  }
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Yazıcı istasyonu</h1><div class="muted small">${desktop
        ? `${esc(desktopInfo.computer)} · ${esc(printerLabel())}`
        : 'Bu pencere açık kaldıkça uzaktan gönderilen sipariş fişleri buradaki yazıcıdan çıkar.'}</div></div>
    </div>
    <div class="two-col">
      <section class="card card-pad">
        <div id="stState" class="station-state"></div>
        <p class="muted small" style="margin-bottom:0">${desktop
          ? 'Bilgisayar kapalıysa fişler sırada bekler, açılınca yazdırılır (1 gün içinde).'
          : 'Bilgisayar uyku moduna geçerse veya bu pencere kapanırsa fişler sırada bekler, pencere tekrar açılınca yazdırılır (1 gün içinde).'}</p>
      </section>
      <section class="card">
        <div class="card-head"><h2>Son gönderilen fişler</h2></div>
        <div class="list" id="stJobs"><div class="empty">Yükleniyor…</div></div>
      </section>
    </div>`;

  // Masaüstünde istasyon zaten arka planda çalışır, sayfa yalnızca onu gösterir.
  // Tarayıcıda (Chrome --kiosk-printing) istasyon bu sayfa açık olduğu sürece çalışır.
  const st = desktopStation || createStation({
    print: async (html, title) => {
      setPrint(html, title);
      try {
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)));
        window.print(); // --kiosk-printing ile pencere açmadan varsayılan yazıcıya gönderir
      } finally { clearPrint(); }
    },
  });
  const show = () => { const el = $('#stState'); if (el) { el.className = `station-state ${st.cls}`; el.innerHTML = st.html; } };
  st.onChange = show;
  st.onJobs = (jobs) => { const el = $('#stJobs'); if (el) el.innerHTML = jobs.map(printJobRow).join('') || '<div class="empty">Henüz fiş gönderilmedi.</div>'; };
  show();
  viewActions.reprint = async (el) => { await api('/api/print-jobs', { method: 'POST', body: { sale_id: Number(el.dataset.sale) } }); st.poke(); };

  if (desktopStation) {
    pageCleanup = () => { st.onChange = null; st.onJobs = null; };
    st.poke();
    return;
  }
  let wake = null, left = false;
  const keepAwake = async () => {
    try { if (!left && document.visibilityState === 'visible' && !wake) { wake = await navigator.wakeLock?.request('screen'); wake?.addEventListener('release', () => { wake = null; }); } } catch { /* desteklenmiyor */ }
  };
  document.addEventListener('visibilitychange', keepAwake);
  keepAwake();
  pageCleanup = () => {
    left = true;
    st.stop();
    document.removeEventListener('visibilitychange', keepAwake);
    wake?.release().catch(() => {});
  };
}

const PAGES = { '': pageDashboard, stok: pageStock, satislar: pageSales, musteriler: pageCustomers, toptancilar: pageWholesalers, kasa: pageKasa, mesaj: pageMessages, ayarlar: pageSettings, yazici: pageStation };

// =====================================================================
// GİRİŞ
// =====================================================================
function showAuth(message = '') {
  closeModal();
  pageCleanup?.(); pageCleanup = null;
  stopDesktopStation();
  desktop?.needLogin(); // istasyon gizli çalışırken oturum kapandıysa pencere öne gelsin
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
  await startDesktopStation();
  showApp();
}

function showApp() {
  $('#auth').hidden = true;
  $('#shell').hidden = false;
  const link = (n) => `<a href="#/${n.path}" data-path="${n.path}">${ICONS[n.icon]}<span>${n.label}</span></a>`;
  const side = [...NAV];
  side.splice(side.findIndex((n) => n.path === 'musteriler') + 1, 0, { path: 'toptancilar', label: 'Toptancılar', icon: 'truck' });
  $('#nav').innerHTML = [...side, { path: 'mesaj', label: 'WhatsApp', icon: 'chat' }, { path: 'ayarlar', label: 'Ayarlar', icon: 'settings' }].map(link).join('');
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
  // Bilgisayar yeni açıldıysa internet gecikebilir: oturum duruyorsa giriş istemeden tekrar dene
  for (;;) {
    try { return await enter(); }
    catch (err) {
      if (err instanceof AuthError || !auth.signedIn) return showAuth(err.message);
      $('#auth').hidden = false;
      $('#auth').innerHTML = `<div class="card auth-card"><h1>Masis Mobilya</h1><p class="muted">${esc(err.message)}</p><p class="muted">Tekrar deneniyor…</p><button type="button" class="btn block" id="bootLogin">Yeniden giriş yap</button></div>`;
      const giveUp = await new Promise((r) => { $('#bootLogin').onclick = () => r(true); setTimeout(() => r(false), 5000); });
      if (giveUp) return showAuth();
    }
  }
})();
