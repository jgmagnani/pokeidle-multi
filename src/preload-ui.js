// Ponte segura entre a interface (index.html) e o processo principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pim', {
  estado: () => ipcRenderer.invoke('estado'),
  novaConta: () => ipcRenderer.invoke('nova-conta'),
  layout: (l) => ipcRenderer.send('layout', l),
  conta: (id, acao, valor) => ipcRenderer.send('conta', { id, acao, valor }),
  todas: (acao) => ipcRenderer.send('todas', acao),
  config: (parcial) => ipcRenderer.send('config', parcial),
  guia: (acao) => ipcRenderer.send('guia', acao),
  menuExtensoes: () => ipcRenderer.send('menu-extensoes'),
  aoEstado: (fn) => ipcRenderer.on('estado', (_e, d) => fn(d)),
  aoStatus: (fn) => ipcRenderer.on('status', (_e, d) => fn(d)),
  aoAtalho: (fn) => ipcRenderer.on('atalho', (_e, d) => fn(d)),
});
