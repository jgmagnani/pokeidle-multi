// PokeIdle Multi — várias contas do PokeIdle numa janela, cada uma num navegador isolado.
const {
  app, BrowserWindow, WebContentsView, ipcMain, session, powerSaveBlocker, shell, Menu, dialog,
} = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const extensoes = require('./extensoes');

// Não deixar o Chromium desacelerar contas fora de vista/minimizadas: pararia o farm.
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-features', 'IntensiveWakeUpThrottling,CalculateNativeWinOcclusion');

const DIAG = !!process.env.POKEIDLEMULTI_DIAG;
if (process.env.POKEIDLEMULTI_PASTA) app.setPath('userData', path.resolve(process.env.POKEIDLEMULTI_PASTA));

// Uma instância só: duas cópias na mesma pasta de dados brigariam pelos perfis.
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const PASTA = () => app.getPath('userData');
const ARQ_CONFIG = () => path.join(PASTA(), 'config.json');
const PASTA_EXT = () => path.join(PASTA(), 'extensoes');

const PADRAO = {
  url: 'https://pokeidle.io/app',
  contas: [],
  modoGrade: true,
  focada: null,
  manterAcordado: true,
  recarregarMin: 0,
  guiaUrl: 'https://pokeidleguide.io/#hunt',
  guiaAberto: false,
  guiaLargura: 520,
};

let cfg;
let win;
const contas = new Map(); // id -> { conta, view, status }
let guiaView = null;
let topoAtual = null;
let bloqueioSono = null;
let timerRecarga = null;

// ---------- configuração ----------

function carregarConfig() {
  try {
    return { ...PADRAO, ...JSON.parse(fs.readFileSync(ARQ_CONFIG(), 'utf8')) };
  } catch {
    return { ...PADRAO, ...importarDaVersaoWindowsAntiga() };
  }
}

// Primeira abertura no Windows: reaproveita nomes/zoom das contas da versão antiga (C#).
// Os logins não dá para trazer — é só entrar de novo em cada conta.
function importarDaVersaoWindowsAntiga() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return {};
  try {
    const velha = JSON.parse(
      fs.readFileSync(path.join(process.env.LOCALAPPDATA, 'PokeIdleMulti', 'config.json'), 'utf8').replace(/^﻿/, ''),
    );
    return {
      url: velha.Url || PADRAO.url,
      contas: (velha.Contas || []).map((c) => ({ id: c.Id, nome: c.Nome, zoom: c.Zoom || 1, mudo: c.Mudo ?? true })),
      modoGrade: velha.ModoGrade ?? true,
      manterAcordado: velha.ManterAcordado ?? true,
      recarregarMin: velha.RecarregarMin || 0,
      guiaUrl: velha.GuiaUrl || PADRAO.guiaUrl,
      guiaAberto: !!velha.GuiaAberto,
      guiaLargura: velha.GuiaLargura || PADRAO.guiaLargura,
    };
  } catch {
    return {};
  }
}

let timerSalvar;
function salvar() {
  clearTimeout(timerSalvar);
  timerSalvar = setTimeout(salvarAgora, 300);
}
function salvarAgora() {
  clearTimeout(timerSalvar);
  try {
    fs.mkdirSync(PASTA(), { recursive: true });
    fs.writeFileSync(ARQ_CONFIG(), JSON.stringify(cfg, null, 2));
  } catch (e) {
    registrar(e);
  }
}

function registrar(err) {
  try {
    fs.mkdirSync(PASTA(), { recursive: true });
    fs.appendFileSync(path.join(PASTA(), 'erros.log'), `[${new Date().toISOString()}] ${err?.stack || err}\n\n`);
  } catch { /* sem log */ }
}
process.on('uncaughtException', registrar);
process.on('unhandledRejection', registrar);

const normalizarUrl = (u) => {
  u = String(u || '').trim();
  if (!u) return '';
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
};

// ---------- UI ----------

const enviar = (canal, dados) => win && !win.isDestroyed() && win.webContents.send(canal, dados);

function estadoParaUI() {
  return {
    cfg,
    status: Object.fromEntries([...contas].map(([id, c]) => [id, c.status])),
    plataforma: process.platform,
    versao: app.getVersion(),
  };
}
const atualizarUI = () => enviar('estado', estadoParaUI());

function definirStatus(id, estado, dica) {
  const c = contas.get(id);
  if (!c) return;
  c.status = { estado, dica };
  enviar('status', { id, estado, dica });
}

// ---------- contas ----------

const sessoesComExtensao = new WeakSet();
async function prepararSessao(ses) {
  if (sessoesComExtensao.has(ses)) return [];
  sessoesComExtensao.add(ses);
  return extensoes.carregarNaSessao(ses, PASTA_EXT());
}

async function abrirConta(conta) {
  const particao = `persist:conta_${conta.id}`;
  const ses = session.fromPartition(particao);
  let errosExt = [];
  try {
    errosExt = await prepararSessao(ses);
  } catch (e) {
    errosExt = [e.message];
  }
  if (errosExt.length) registrar(`extensões (${conta.nome}): ${errosExt.join(' | ')}`);

  const view = new WebContentsView({
    webPreferences: { partition: particao, backgroundThrottling: false, sandbox: true, contextIsolation: true },
  });
  view.setBackgroundColor('#16171a');
  const wc = view.webContents;
  const reg = { conta, view, status: { estado: 'carregando', dica: '' }, errosExt };
  contas.set(conta.id, reg);
  win.contentView.addChildView(view);
  view.setBounds({ x: 0, y: 0, width: 0, height: 0 });

  wc.setAudioMuted(!!conta.mudo);
  wc.on('did-start-loading', () => definirStatus(conta.id, 'carregando', 'carregando'));
  wc.on('did-stop-loading', () => {
    if (reg.status.estado === 'carregando') definirStatus(conta.id, 'ok', 'ok');
    wc.setZoomFactor(conta.zoom || 1);
  });
  wc.on('did-fail-load', (_e, codigo, desc, _url, principal) => {
    if (principal && codigo !== -3) definirStatus(conta.id, 'erro', `erro: ${desc}`);
  });
  wc.on('render-process-gone', (_e, det) => {
    definirStatus(conta.id, 'erro', `travou (${det.reason}) — reabrindo`);
    setTimeout(() => !wc.isDestroyed() && wc.reload(), 3000);
  });
  wc.on('unresponsive', () => definirStatus(conta.id, 'erro', 'não responde'));
  wc.on('responsive', () => definirStatus(conta.id, 'ok', 'ok'));
  // Ctrl + roda do mouse
  wc.on('zoom-changed', (_e, dir) => mudarZoom(conta.id, dir === 'in' ? 0.1 : -0.1));
  wc.on('before-input-event', (e, input) => {
    const atalho = atalhoDe(input);
    if (atalho) {
      e.preventDefault();
      enviar('atalho', atalho);
    }
  });
  // Pop-ups (login Google/Discord) abrem numa janela com a MESMA sessão da conta.
  wc.setWindowOpenHandler(({ url }) => {
    if (!/^https?:/i.test(url)) return { action: 'deny' };
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        width: 520, height: 720, autoHideMenuBar: true, parent: win, title: `${conta.nome} — pop-up`,
        backgroundColor: '#16171a',
        webPreferences: { partition: particao, sandbox: true, contextIsolation: true },
      },
    };
  });

  if (DIAG) {
    wc.on('did-finish-load', async () => {
      await new Promise((r) => setTimeout(r, 4000));
      if (wc.isDestroyed()) return;
      const api = ses.extensions || ses;
      const exts = api.getAllExtensions().map((x) => x.name).join(', ');
      const hunt = await wc.executeJavaScript('typeof globalThis.__pokeidleHunt').catch((e) => e.message);
      // isolamento: cada conta grava seu id; na abertura seguinte deve ler só o próprio
      const anterior = await wc.executeJavaScript(
        `(() => { const v = localStorage.getItem('pim_diag'); localStorage.setItem('pim_diag', ${JSON.stringify(conta.id)}); return v; })()`,
      ).catch((e) => e.message);
      fs.writeFileSync(
        path.join(PASTA(), `diag-${conta.id}.txt`),
        `extensoes: ${exts}\n__pokeidleHunt: ${hunt}\nerros: ${reg.errosExt.join(' | ')}\nurl: ${wc.getURL()}\n` +
          `localStorage anterior: ${anterior}\n`,
      );
    });
  }

  const url = normalizarUrl(cfg.url);
  if (url) wc.loadURL(url).catch(() => {});
}

function atalhoDe(input) {
  if (input.type !== 'keyDown' || !(input.control || input.meta)) return null;
  if (input.key === 'Tab') return { tipo: input.shift ? 'anterior' : 'proxima' };
  if (/^[0-9]$/.test(input.key)) return { tipo: 'numero', n: Number(input.key) };
  return null;
}

function mudarZoom(id, delta) {
  const c = contas.get(id);
  if (!c) return;
  const z = Math.min(3, Math.max(0.25, Math.round(((c.conta.zoom || 1) + delta) * 100) / 100));
  c.conta.zoom = z;
  c.view.webContents.setZoomFactor(z);
  salvar();
}

function novoId() {
  return crypto.randomBytes(5).toString('hex');
}

async function novaConta() {
  const conta = { id: novoId(), nome: `Conta ${cfg.contas.length + 1}`, zoom: 1, mudo: true };
  cfg.contas.push(conta);
  cfg.focada = conta.id; // abre já na aba nova, para fazer o login
  salvar();
  await abrirConta(conta);
  atualizarUI();
}

async function removerConta(id) {
  const c = contas.get(id);
  if (!c) return;
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Remover', 'Cancelar'], defaultId: 1, cancelId: 1,
    title: 'Remover conta', message: `Remover "${c.conta.nome}" e apagar o login salvo dela?`,
  });
  if (response !== 0) return;
  const ses = c.view.webContents.session;
  win.contentView.removeChildView(c.view);
  c.view.webContents.close();
  contas.delete(id);
  await ses.clearStorageData().catch(() => {});
  await ses.clearCache().catch(() => {});
  cfg.contas = cfg.contas.filter((x) => x.id !== id);
  if (cfg.focada === id) cfg.focada = null;
  if (topoAtual === id) topoAtual = null;
  salvar();
  atualizarUI();
}

async function limparConta(id) {
  const c = contas.get(id);
  if (!c) return;
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Apagar e deslogar', 'Cancelar'], defaultId: 1, cancelId: 1,
    title: 'Limpar dados', message: `Apagar cookies e dados salvos de "${c.conta.nome}"? A conta será deslogada.`,
  });
  if (response !== 0) return;
  await c.view.webContents.session.clearStorageData();
  irParaJogo(id);
}

function irParaJogo(id) {
  const c = contas.get(id);
  const url = normalizarUrl(cfg.url);
  if (c && url) c.view.webContents.loadURL(url).catch(() => {});
}

function recarregar(id) {
  const c = contas.get(id);
  if (!c) return;
  const atual = c.view.webContents.getURL();
  if (!atual || atual === 'about:blank') irParaJogo(id);
  else c.view.webContents.reload();
}

// ---------- guia ----------

function garantirGuia() {
  if (guiaView) return;
  guiaView = new WebContentsView({
    webPreferences: { partition: 'persist:guia', sandbox: true, contextIsolation: true },
  });
  guiaView.setBackgroundColor('#16171a');
  guiaView.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) guiaView.webContents.loadURL(url).catch(() => {});
    return { action: 'deny' };
  });
  guiaView.webContents.on('before-input-event', (e, input) => {
    const atalho = atalhoDe(input);
    if (atalho) {
      e.preventDefault();
      enviar('atalho', atalho);
    }
  });
  win.contentView.addChildView(guiaView);
  const url = normalizarUrl(cfg.guiaUrl);
  if (url) guiaView.webContents.loadURL(url).catch(() => {});
}

// ---------- layout (a UI mede, o main posiciona) ----------

const arred = (r) => ({
  x: Math.round(r.x), y: Math.round(r.y), width: Math.max(0, Math.round(r.w)), height: Math.max(0, Math.round(r.h)),
});

function aplicarLayout({ rects, topo, guia, ocultarTudo }) {
  for (const [id, c] of contas) {
    const r = !ocultarTudo && rects[id];
    c.view.setBounds(r ? arred(r) : { x: 0, y: 0, width: 0, height: 0 });
  }
  // "Uma por vez": todas ficam do mesmo tamanho, empilhadas (nunca escondidas, para o jogo
  // não pausar); a escolhida vai para cima.
  if (topo && topo !== topoAtual && contas.has(topo)) {
    win.contentView.addChildView(contas.get(topo).view);
    if (guiaView) win.contentView.addChildView(guiaView);
  }
  topoAtual = topo;
  if (guiaView) guiaView.setBounds(guia && !ocultarTudo ? arred(guia) : { x: 0, y: 0, width: 0, height: 0 });
}

// ---------- energia e recarga ----------

function aplicarAcordado() {
  if (cfg.manterAcordado && bloqueioSono === null) bloqueioSono = powerSaveBlocker.start('prevent-app-suspension');
  if (!cfg.manterAcordado && bloqueioSono !== null) {
    powerSaveBlocker.stop(bloqueioSono);
    bloqueioSono = null;
  }
}

function armarRecarga() {
  clearInterval(timerRecarga);
  if (cfg.recarregarMin > 0) {
    timerRecarga = setInterval(() => contas.forEach((_c, id) => recarregar(id)), cfg.recarregarMin * 60_000);
  }
}

// ---------- IPC ----------

ipcMain.handle('estado', () => estadoParaUI());
ipcMain.on('layout', (_e, l) => aplicarLayout(l));
ipcMain.handle('nova-conta', () => novaConta());

ipcMain.on('conta', async (_e, { id, acao, valor }) => {
  const c = contas.get(id);
  if (!c) return;
  switch (acao) {
    case 'recarregar': return recarregar(id);
    case 'inicio': return irParaJogo(id);
    case 'voltar': return c.view.webContents.navigationHistory.canGoBack() && c.view.webContents.navigationHistory.goBack();
    case 'mudo':
      c.conta.mudo = !c.conta.mudo;
      c.view.webContents.setAudioMuted(c.conta.mudo);
      salvar();
      return atualizarUI();
    case 'zoom': return mudarZoom(id, valor);
    case 'renomear':
      if (String(valor || '').trim()) c.conta.nome = String(valor).trim().slice(0, 40);
      salvar();
      return atualizarUI();
    case 'limpar': return limparConta(id);
    case 'remover': return removerConta(id);
    case 'mover': {
      // reordena (arrastar aba)
      const de = cfg.contas.findIndex((x) => x.id === id);
      const para = Math.max(0, Math.min(cfg.contas.length - 1, valor));
      if (de >= 0) cfg.contas.splice(para, 0, cfg.contas.splice(de, 1)[0]);
      salvar();
      return atualizarUI();
    }
  }
});

ipcMain.on('todas', (_e, acao) => {
  if (acao === 'recarregar') contas.forEach((_c, id) => recarregar(id));
  if (acao === 'silenciar') {
    contas.forEach((c) => { c.conta.mudo = true; c.view.webContents.setAudioMuted(true); });
    salvar();
    atualizarUI();
  }
});

ipcMain.on('config', (_e, parcial) => {
  const antes = { ...cfg };
  Object.assign(cfg, parcial);
  if ('url' in parcial) {
    cfg.url = normalizarUrl(parcial.url);
    contas.forEach((_c, id) => irParaJogo(id));
  }
  if ('manterAcordado' in parcial) aplicarAcordado();
  if ('recarregarMin' in parcial) armarRecarga();
  if (parcial.guiaAberto && !antes.guiaAberto) garantirGuia();
  salvar();
  if ('focada' in parcial || 'modoGrade' in parcial || 'guiaAberto' in parcial) atualizarUI();
});

ipcMain.on('guia', (_e, acao) => {
  if (!guiaView) return;
  const wc = guiaView.webContents;
  if (acao === 'voltar' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  if (acao === 'recarregar') wc.reload();
  if (acao === 'inicio') wc.loadURL(normalizarUrl(cfg.guiaUrl)).catch(() => {});
  if (acao === 'mais' || acao === 'menos') wc.setZoomFactor(Math.max(0.25, Math.min(3, wc.getZoomFactor() + (acao === 'mais' ? 0.1 : -0.1))));
});

ipcMain.on('menu-extensoes', () => {
  const qtd = extensoes.listar(PASTA_EXT()).length;
  Menu.buildFromTemplate([
    { label: `${qtd} extensão(ões) ativa(s)`, enabled: false },
    { type: 'separator' },
    { label: 'Atualizar dos navegadores e recarregar contas', click: atualizarExtensoes },
    {
      label: 'Abrir pasta das extensões',
      click: () => { fs.mkdirSync(PASTA_EXT(), { recursive: true }); shell.openPath(PASTA_EXT()); },
    },
  ]).popup({ window: win });
});

async function atualizarExtensoes() {
  let novas = [];
  try {
    novas = extensoes.importarDosNavegadores(PASTA_EXT());
  } catch (e) {
    registrar(e);
  }
  const vistas = new Set();
  for (const [, c] of contas) {
    const ses = c.view.webContents.session;
    if (!vistas.has(ses)) {
      vistas.add(ses);
      await extensoes.carregarNaSessao(ses, PASTA_EXT()).catch(registrar);
    }
    c.view.webContents.reload();
  }
  const qtd = extensoes.listar(PASTA_EXT()).length;
  dialog.showMessageBox(win, {
    type: 'info', title: 'Extensões',
    message: (novas.length ? `Atualizadas: ${novas.join(', ')}` : 'Nenhuma versão nova encontrada nos navegadores.') +
      `\n${qtd} extensão(ões) ativa(s) em todas as contas.` +
      (qtd ? '' : '\n\nInstale a extensão "/hunt for PokeIdle" no Chrome, Chromium ou Brave e clique de novo.'),
  });
}

// ---------- janela ----------

async function iniciar() {
  cfg = carregarConfig();
  if (cfg.focada && !cfg.contas.some((c) => c.id === cfg.focada)) cfg.focada = null;
  salvarAgora();

  try {
    const novas = extensoes.importarDosNavegadores(PASTA_EXT());
    if (novas.length) registrar(`extensões importadas: ${novas.join(', ')}`);
  } catch (e) {
    registrar(e);
  }

  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 800, minHeight: 500,
    title: 'PokeIdle Multi', backgroundColor: '#16171a', autoHideMenuBar: true, show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload-ui.js'), contextIsolation: true, sandbox: true },
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.on('before-input-event', (e, input) => {
    const atalho = atalhoDe(input);
    if (atalho) { e.preventDefault(); enviar('atalho', atalho); }
  });
  win.on('close', salvarAgora);
  await win.loadFile(path.join(__dirname, 'ui', 'index.html'));

  for (const c of cfg.contas) await abrirConta(c);
  if (cfg.guiaAberto) garantirGuia();
  aplicarAcordado();
  armarRecarga();
  atualizarUI();
}

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
});

app.whenReady().then(iniciar).catch((e) => {
  registrar(e);
  dialog.showErrorBox('PokeIdle Multi', `Não foi possível abrir: ${e.message}`);
  app.quit();
});

app.on('window-all-closed', () => app.quit());
