// Masis Mobilya masaüstü uygulaması.
// Canlı siteyi açar; site güncellenince uygulamayı yeniden kurmak gerekmez.
// "İstasyon ekle" denirse seçim bu bilgisayarda saklanır: uygulama Windows ile birlikte gizli başlar,
// pencere kapatılsa da saatin yanında çalışır ve gelen fişleri pencere sormadan yazdırır.
const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, powerSaveBlocker, shell } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Site yeni alan adına taşınırsa burası değişir ve kurulum dosyası yeniden oluşturulur.
const SITE = (!app.isPackaged && process.env.MASIS_URL) || 'https://yusufemretek.github.io/masis-mobilya/';
const ORIGIN = new URL(SITE).origin;
const HIDDEN_ARG = '--gizli';
const RETRY_MS = 10_000;
const REFRESH_MS = 12 * 3600_000;

let win = null;
let tray = null;
let quitting = false;
let blocker = null;
let lastLoad = 0;
let lastPrint = 0;
let retryTimer = null;

// ---------- Kayıtlı istasyon ----------
const stationFile = () => path.join(app.getPath('userData'), 'istasyon.json');
let station = null; // { printer } — printer boşsa Windows'un varsayılan yazıcısı

function loadStation() {
  try {
    const s = JSON.parse(fs.readFileSync(stationFile(), 'utf8'));
    station = { printer: String(s.printer || '') };
  } catch { station = null; }
}

function saveStation(next) {
  if (next) {
    // Elektrik kesilirse yarım dosya kalmasın: önce yan dosyaya yaz, sonra yerine koy
    fs.writeFileSync(`${stationFile()}.yeni`, JSON.stringify(next));
    fs.renameSync(`${stationFile()}.yeni`, stationFile());
  } else fs.rmSync(stationFile(), { force: true });
  station = next;
  applyStation();
}

function applyStation() {
  if (app.isPackaged && process.platform === 'win32') {
    app.setLoginItemSettings({ openAtLogin: !!station, args: [HIDDEN_ARG] });
  }
  // İstasyonken bilgisayar kendiliğinden uykuya geçmesin (ekran kapanabilir)
  if (station && blocker === null) blocker = powerSaveBlocker.start('prevent-app-suspension');
  if (!station && blocker !== null) { powerSaveBlocker.stop(blocker); blocker = null; }
  if (station && !tray) {
    tray = new Tray(path.join(__dirname, 'tray.png'));
    tray.setToolTip('Masis Mobilya — yazıcı istasyonu');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Masis Mobilya\'yı aç', click: showWindow },
      { type: 'separator' },
      { label: 'Çıkış (fişler yazdırılmaz)', click: () => { quitting = true; app.quit(); } },
    ]));
    tray.on('click', showWindow);
  }
  if (!station && tray) { tray.destroy(); tray = null; }
}

// ---------- Pencere ----------
function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

const isSite = (url) => { try { return new URL(url).origin === ORIGIN; } catch { return false; } };
function openOutside(url) {
  if (/^(https?|tel|mailto):/i.test(url)) shell.openExternal(url).catch(() => {});
}

function loadSite() {
  clearTimeout(retryTimer);
  win?.loadURL(SITE).catch(() => {}); // hata did-fail-load içinde ele alınır
}

function createWindow(hidden) {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 380, minHeight: 500,
    show: !hidden,
    title: 'Masis Mobilya',
    icon: path.join(__dirname, 'tray.png'),
    backgroundColor: '#f7f3ee',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false, // gizliyken de fiş kuyruğu zamanında kontrol edilsin
    },
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; }); // WhatsApp vb. tarayıcıda açılır
  wc.on('will-navigate', (e) => { if (!isSite(e.url)) { e.preventDefault(); openOutside(e.url); } });
  wc.on('did-finish-load', () => { if (isSite(wc.getURL())) lastLoad = Date.now(); });
  wc.on('did-fail-load', (_e, code, _desc, _url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3: yeni yükleme eskisini iptal etti
    win.loadFile(path.join(__dirname, 'baglanti.html')).catch(() => {});
    clearTimeout(retryTimer);
    retryTimer = setTimeout(loadSite, RETRY_MS);
  });
  wc.on('render-process-gone', () => { if (!quitting) setTimeout(loadSite, 1000); });
  win.on('close', (e) => {
    if (quitting || !station) return;
    e.preventDefault();
    win.hide();
  });
  win.on('closed', () => {
    win = null;
    if (station && !quitting) setImmediate(() => createWindow(true)); // istasyon penceresiz kalmasın
  });
  loadSite();
}

// Uygulama haftalarca açık kalabilir: gizliyken ara sıra siteyi yenile ki güncellemeler gelsin
setInterval(() => {
  if (!win || win.isVisible() || !lastLoad) return;
  if (Date.now() - lastLoad > REFRESH_MS && Date.now() - lastPrint > 60_000) loadSite();
}, 10 * 60_000);

// ---------- Yazdırma ----------
async function printHtml(html) {
  lastPrint = Date.now();
  const printer = station?.printer || '';
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true, partition: 'yazdirma' } });
  try {
    if (printer) {
      const list = await w.webContents.getPrintersAsync();
      if (!list.some((p) => p.name === printer)) return `Yazıcı bulunamadı: ${printer}`;
    }
    await w.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    return await new Promise((resolve) => {
      const timer = setTimeout(() => resolve('Yazıcı yanıt vermedi.'), 60_000);
      w.webContents.print({ silent: true, deviceName: printer || undefined, pageSize: 'A4' }, (ok, reason) => {
        clearTimeout(timer);
        resolve(ok ? '' : `Yazdırılamadı (${reason || 'bilinmeyen hata'}).`);
      });
    });
  } catch (err) {
    return `Yazdırılamadı (${err.message}).`;
  } finally {
    lastPrint = Date.now();
    w.destroy();
  }
}

// ---------- Siteden gelen istekler ----------
function handle(channel, fn) {
  ipcMain.handle(channel, (e, ...args) => {
    if (!win || e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame || !isSite(e.senderFrame.url)) {
      throw new Error('İzin yok.');
    }
    return fn(...args);
  });
}
const info = () => ({ computer: os.hostname(), station });

handle('station:info', info);
handle('station:printers', async () => (await win.webContents.getPrintersAsync())
  .map((p) => ({ name: p.name, label: p.displayName || p.name })));
handle('station:save', (printer) => { saveStation({ printer: String(printer || '') }); return info(); });
handle('station:remove', () => { saveStation(null); return info(); });
handle('station:print', (html) => printHtml(String(html)));
handle('station:need-login', () => { if (station) showWindow(); });

// ---------- Başlangıç ----------
app.setAppUserModelId('com.masismobilya.masaustu');
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => { if (!argv.includes(HIDDEN_ARG)) showWindow(); });
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => { if (!station) app.quit(); });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    loadStation();
    applyStation();
    createWindow(!!station && process.argv.includes(HIDDEN_ARG));
  }).catch((err) => { dialog.showErrorBox('Masis Mobilya', err.message); app.quit(); });
}
