// Extensões aplicadas em todas as contas.
//
// O app não traz nenhuma extensão de terceiros. Na abertura, ele procura nos navegadores
// instalados (Chrome, Chromium, Brave, Edge, Vivaldi — Windows, Linux e macOS, inclusive
// Flatpak) as extensões que atuam no pokeidle.io (ex.: "/hunt for PokeIdle") e copia a
// versão mais nova para <dados do app>/extensoes/<id>. Quem quiser outra extensão
// descompactada pode colocá-la nessa pasta.
const fs = require('fs');
const path = require('path');
const os = require('os');

const ALVO = 'pokeidle.io';

function raizesDeNavegador() {
  const home = os.homedir();
  if (process.platform === 'win32') {
    const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    return [
      ['Google', 'Chrome', 'User Data'],
      ['Chromium', 'User Data'],
      ['BraveSoftware', 'Brave-Browser', 'User Data'],
      ['Microsoft', 'Edge', 'User Data'],
      ['Vivaldi', 'User Data'],
    ].map((p) => path.join(local, ...p));
  }
  if (process.platform === 'darwin') {
    const sup = path.join(home, 'Library', 'Application Support');
    return [
      ['Google', 'Chrome'], ['Chromium'], ['BraveSoftware', 'Brave-Browser'], ['Microsoft Edge'], ['Vivaldi'],
    ].map((p) => path.join(sup, ...p));
  }
  const cfg = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
  const flat = (appId, ...p) => path.join(home, '.var', 'app', appId, 'config', ...p);
  return [
    path.join(cfg, 'google-chrome'),
    path.join(cfg, 'google-chrome-beta'),
    path.join(cfg, 'chromium'),
    path.join(cfg, 'BraveSoftware', 'Brave-Browser'),
    path.join(cfg, 'microsoft-edge'),
    path.join(cfg, 'vivaldi'),
    flat('com.google.Chrome', 'google-chrome'),
    flat('org.chromium.Chromium', 'chromium'),
    flat('com.brave.Browser', 'BraveSoftware', 'Brave-Browser'),
    flat('com.microsoft.Edge', 'microsoft-edge'),
  ];
}

function lerManifesto(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  } catch {
    return null;
  }
}

const atuaNoJogo = (m) =>
  Array.isArray(m?.content_scripts) &&
  m.content_scripts.some((s) => (s.matches || []).some((x) => String(x).toLowerCase().includes(ALVO)));

function compararVersao(a = '0', b = '0') {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

const subpastas = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(dir, d.name));
  } catch {
    return [];
  }
};

// "_metadata" é da loja; extensão descompactada não pode ter pasta começando com "_" (exceto _locales).
function copiar(origem, destino) {
  fs.mkdirSync(destino, { recursive: true });
  for (const e of fs.readdirSync(origem, { withFileTypes: true })) {
    const o = path.join(origem, e.name);
    const d = path.join(destino, e.name);
    if (e.isDirectory()) {
      if (e.name.startsWith('_') && e.name !== '_locales') continue;
      copiar(o, d);
    } else if (e.isFile()) {
      fs.copyFileSync(o, d);
    }
  }
}

/** Copia/atualiza as extensões do jogo achadas nos navegadores. Devolve "nome versão" das atualizadas. */
function importarDosNavegadores(pastaExt) {
  const achadas = new Map(); // id -> { versao, dir, nome }
  for (const raiz of raizesDeNavegador()) {
    for (const perfil of subpastas(raiz)) {
      for (const idDir of subpastas(path.join(perfil, 'Extensions'))) {
        for (const verDir of subpastas(idDir)) {
          const m = lerManifesto(verDir);
          if (!m || !atuaNoJogo(m)) continue;
          const id = path.basename(idDir);
          const atual = achadas.get(id);
          if (!atual || compararVersao(m.version, atual.versao) > 0) {
            achadas.set(id, { versao: m.version, dir: verDir, nome: m.name });
          }
        }
      }
    }
  }

  const atualizadas = [];
  for (const [id, { versao, dir, nome }] of achadas) {
    const destino = path.join(pastaExt, id);
    const existente = lerManifesto(destino);
    if (existente && compararVersao(existente.version, versao) >= 0) continue;
    fs.rmSync(destino, { recursive: true, force: true });
    copiar(dir, destino);
    atualizadas.push(`${nome} ${versao}`);
  }
  return atualizadas;
}

function listar(pastaExt) {
  return subpastas(pastaExt).filter((d) => fs.existsSync(path.join(d, 'manifest.json')));
}

/** Carrega (ou recarrega) na sessão todas as extensões da pasta. Devolve os erros. */
async function carregarNaSessao(ses, pastaExt) {
  const api = ses.extensions || ses; // Electron >= 36 usa ses.extensions
  const erros = [];
  const dirs = listar(pastaExt);
  const caminhos = new Set(dirs.map((d) => path.resolve(d).toLowerCase()));
  for (const e of api.getAllExtensions()) {
    if (caminhos.has(path.resolve(e.path).toLowerCase())) api.removeExtension(e.id);
  }
  for (const dir of dirs) {
    try {
      await api.loadExtension(dir, { allowFileAccess: false });
    } catch (err) {
      erros.push(`${path.basename(dir)}: ${err.message}`);
    }
  }
  return erros;
}

module.exports = { importarDosNavegadores, carregarNaSessao, listar };
