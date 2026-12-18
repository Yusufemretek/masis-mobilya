// Siteye açılan dar köprü. Site bunu window.masisDesktop olarak görür (public/app.js).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('masisDesktop', {
  info: () => ipcRenderer.invoke('station:info'),              // { computer, station: { printer } | null }
  printers: () => ipcRenderer.invoke('station:printers'),      // [{ name, label }]
  save: (printer) => ipcRenderer.invoke('station:save', printer),
  remove: () => ipcRenderer.invoke('station:remove'),
  print: (html) => ipcRenderer.invoke('station:print', html),  // '' = yazdırıldı, dolu = hata metni
  needLogin: () => ipcRenderer.invoke('station:need-login'),   // oturum kapandıysa gizli pencereyi öne getirir
});
