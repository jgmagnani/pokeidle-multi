// Interface: barra, abas e grade. Os navegadores de cada conta são desenhados pelo processo
// principal por cima dos elementos ".web"; aqui só medimos onde eles devem ficar.
const $ = (s) => document.querySelector(s);

// Ícones (traços no estilo Feather, MIT)
const ICONES = {
  recarregar: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  inicio: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  voltar: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
  mudo: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
  som: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>',
  menos: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/>',
  mais: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>',
  ampliar: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
  sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  lixo: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  fechar: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  largo: '<polyline points="11 17 6 12 11 7"/><polyline points="18 17 13 12 18 7"/>',
  estreito: '<polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/>',
};

function botaoIcone(icone, dica, aoClicar) {
  const b = document.createElement('button');
  b.title = dica;
  b.innerHTML = `<svg viewBox="0 0 24 24">${ICONES[icone]}</svg>`;
  b.addEventListener('click', aoClicar);
  return b;
}

let estado = { cfg: { contas: [] }, status: {} };
const celulas = new Map(); // id -> { el, nome, ponto, mudo }

const contasCfg = () => estado.cfg.contas;
const topo = () => {
  const c = estado.cfg;
  if (c.focada && c.contas.some((x) => x.id === c.focada)) return c.focada;
  return !c.modoGrade && c.contas.length ? c.contas[0].id : null;
};

function mostrar(id) {
  // id null = grade com todas
  const parcial = { focada: id };
  if (id === null) parcial.modoGrade = true;
  Object.assign(estado.cfg, parcial);
  pim.config(parcial);
  render();
}

// ---------- barra ----------

$('#url').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#abrirTodas').click(); });
$('#abrirTodas').addEventListener('click', () => pim.config({ url: $('#url').value }));
$('#nova').addEventListener('click', () => pim.novaConta());
$('#modo').addEventListener('click', () => {
  const parcial = { modoGrade: !estado.cfg.modoGrade, focada: null };
  Object.assign(estado.cfg, parcial);
  pim.config(parcial);
  render();
});
$('#recTodas').addEventListener('click', () => pim.todas('recarregar'));
$('#mudoTodas').addEventListener('click', () => pim.todas('silenciar'));
$('#guiaBtn').addEventListener('click', () => {
  estado.cfg.guiaAberto = !estado.cfg.guiaAberto;
  pim.config({ guiaAberto: estado.cfg.guiaAberto });
  render();
});
$('#extBtn').addEventListener('click', () => pim.menuExtensoes());
$('#auto').addEventListener('change', (e) => pim.config({ recarregarMin: Number(e.target.value) }));
$('#acordado').addEventListener('change', (e) => pim.config({ manterAcordado: e.target.checked }));

const guiaBotoes = $('#guiaBotoes');
guiaBotoes.append(
  botaoIcone('voltar', 'Voltar', () => pim.guia('voltar')),
  botaoIcone('recarregar', 'Recarregar', () => pim.guia('recarregar')),
  botaoIcone('inicio', 'Voltar para o endereço do guia', () => pim.guia('inicio')),
  botaoIcone('menos', 'Diminuir zoom', () => pim.guia('menos')),
  botaoIcone('mais', 'Aumentar zoom', () => pim.guia('mais')),
  botaoIcone('largo', 'Alargar o guia', () => larguraGuia(+80)),
  botaoIcone('estreito', 'Estreitar o guia', () => larguraGuia(-80)),
  botaoIcone('fechar', 'Fechar o guia', () => $('#guiaBtn').click()),
);
function larguraGuia(d) {
  const max = Math.max(300, window.innerWidth - 400);
  estado.cfg.guiaLargura = Math.max(280, Math.min(max, (estado.cfg.guiaLargura || 520) + d));
  pim.config({ guiaLargura: estado.cfg.guiaLargura });
  render();
}

// ---------- abas ----------

let arrastada = null;
function renderAbas() {
  const abas = $('#abas');
  abas.textContent = '';
  if (!contasCfg().length) return;
  const ativa = topo();

  const todas = document.createElement('button');
  todas.className = 'aba' + (ativa === null ? ' ativa' : '');
  todas.textContent = '▦  Todas';
  todas.title = 'Ver todas as contas em grade (Ctrl+0)';
  todas.addEventListener('click', () => mostrar(null));
  abas.append(todas);

  contasCfg().forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'aba' + (ativa === c.id ? ' ativa' : '');
    b.title = i < 9 ? `${c.nome}  (Ctrl+${i + 1})` : c.nome;
    b.draggable = true;
    const ponto = document.createElement('span');
    ponto.className = `ponto ${estado.status[c.id]?.estado || ''}`;
    const rot = document.createElement('span');
    rot.className = 'rotulo-aba';
    rot.textContent = c.nome;
    b.append(ponto, rot);
    b.addEventListener('click', () => mostrar(c.id));
    // arrastar para reordenar
    b.addEventListener('dragstart', () => { arrastada = c.id; b.classList.add('arrastando'); });
    b.addEventListener('dragend', () => { arrastada = null; b.classList.remove('arrastando'); });
    b.addEventListener('dragover', (e) => { if (arrastada && arrastada !== c.id) { e.preventDefault(); b.classList.add('alvo'); } });
    b.addEventListener('dragleave', () => b.classList.remove('alvo'));
    b.addEventListener('drop', (e) => {
      e.preventDefault();
      b.classList.remove('alvo');
      if (arrastada) pim.conta(arrastada, 'mover', i);
    });
    abas.append(b);
  });
}

// ---------- células ----------

function criarCelula(c) {
  const el = document.createElement('div');
  el.className = 'celula';
  const cab = document.createElement('div');
  cab.className = 'cab';
  const ponto = document.createElement('span');
  ponto.className = 'ponto';
  const nome = document.createElement('span');
  nome.className = 'nome';
  nome.title = 'Duplo clique para renomear';
  nome.addEventListener('dblclick', () => renomear(c.id, nome));

  const botoes = document.createElement('span');
  botoes.className = 'botoes';
  const mudo = botaoIcone('mudo', 'Som liga/desliga', () => pim.conta(c.id, 'mudo'));
  botoes.append(
    botaoIcone('recarregar', 'Recarregar', () => pim.conta(c.id, 'recarregar')),
    botaoIcone('inicio', 'Voltar para a página do jogo', () => pim.conta(c.id, 'inicio')),
    mudo,
    botaoIcone('menos', 'Diminuir zoom (ou Ctrl + roda do mouse)', () => pim.conta(c.id, 'zoom', -0.1)),
    botaoIcone('mais', 'Aumentar zoom', () => pim.conta(c.id, 'zoom', +0.1)),
    botaoIcone('ampliar', 'Ver só esta conta / voltar à grade', () => mostrar(topo() === c.id ? null : c.id)),
    botaoIcone('sair', 'Apagar dados desta conta (deslogar)', () => pim.conta(c.id, 'limpar')),
    botaoIcone('lixo', 'Remover conta', () => pim.conta(c.id, 'remover')),
  );
  cab.append(ponto, nome, botoes);
  const web = document.createElement('div');
  web.className = 'web';
  el.append(cab, web);
  const reg = { el, nome, ponto, mudo, web, editando: false };
  celulas.set(c.id, reg);
  return reg;
}

function renomear(id, alvo) {
  const reg = celulas.get(id);
  if (!reg || reg.editando) return;
  reg.editando = true;
  const atual = contasCfg().find((x) => x.id === id)?.nome || '';
  const input = document.createElement('input');
  input.value = atual;
  input.maxLength = 40;
  alvo.textContent = '';
  alvo.append(input);
  input.focus();
  input.select();
  const fim = (salvar) => {
    if (!reg.editando) return;
    reg.editando = false;
    if (salvar && input.value.trim() && input.value.trim() !== atual) pim.conta(id, 'renomear', input.value.trim());
    alvo.textContent = salvar && input.value.trim() ? input.value.trim() : atual;
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') fim(true);
    if (e.key === 'Escape') fim(false);
  });
  input.addEventListener('blur', () => fim(true));
}

function renderCelulas() {
  const grade = $('#grade');
  const lista = contasCfg();
  const ids = new Set(lista.map((c) => c.id));
  for (const [id, reg] of celulas) if (!ids.has(id)) { reg.el.remove(); celulas.delete(id); }

  const t = topo();
  const visiveis = t ? lista.filter((c) => c.id === t) : lista;
  const n = Math.max(1, visiveis.length);
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  grade.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
  grade.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;

  lista.forEach((c) => {
    const reg = celulas.get(c.id) || criarCelula(c);
    if (reg.el.parentNode !== grade) grade.append(reg.el);
    grade.append(reg.el); // mantém a ordem das abas
    if (!reg.editando) reg.nome.textContent = c.nome;
    reg.ponto.className = `ponto ${estado.status[c.id]?.estado || ''}`;
    reg.ponto.title = estado.status[c.id]?.dica || '';
    reg.mudo.innerHTML = `<svg viewBox="0 0 24 24">${ICONES[c.mudo ? 'mudo' : 'som']}</svg>`;
    reg.el.hidden = !!t && c.id !== t;
  });

  const vazio = lista.length === 0;
  grade.hidden = vazio;
  $('#vazio').hidden = !vazio;
}

function render() {
  const c = estado.cfg;
  if (document.activeElement !== $('#url')) $('#url').value = c.url || '';
  $('#modo').textContent = c.modoGrade ? 'Modo: grade' : 'Modo: uma por vez';
  $('#auto').value = String(c.recarregarMin || 0);
  $('#acordado').checked = !!c.manterAcordado;
  $('#guiaBtn').classList.toggle('primario', !!c.guiaAberto);
  const guia = $('#guia');
  guia.hidden = !c.guiaAberto;
  guia.style.width = `${c.guiaLargura || 520}px`;
  renderAbas();
  renderCelulas();
  agendarLayout();
}

// ---------- layout para o processo principal ----------

let pendente = false;
function agendarLayout() {
  if (pendente) return;
  pendente = true;
  requestAnimationFrame(() => {
    pendente = false;
    enviarLayout();
  });
}

const medir = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

function enviarLayout() {
  const t = topo();
  const rects = {};
  if (t && celulas.has(t)) {
    // "uma por vez": todas do mesmo tamanho, empilhadas; a escolhida por cima
    const r = medir(celulas.get(t).web);
    for (const c of contasCfg()) rects[c.id] = r;
  } else {
    for (const c of contasCfg()) {
      const reg = celulas.get(c.id);
      if (reg) rects[c.id] = medir(reg.web);
    }
  }
  const guia = estado.cfg.guiaAberto ? medir($('#guia .web')) : null;
  pim.layout({ rects, topo: t, guia });
}

new ResizeObserver(agendarLayout).observe($('#area'));
window.addEventListener('resize', agendarLayout);

// ---------- atalhos (Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+1..9, Ctrl+0) ----------

pim.aoAtalho((a) => {
  const lista = contasCfg();
  if (!lista.length) return;
  if (a.tipo === 'numero') {
    if (a.n === 0) return mostrar(null);
    if (a.n <= lista.length) return mostrar(lista[a.n - 1].id);
    return;
  }
  // posição -1 = aba "Todas"
  const t = topo();
  const atual = t ? lista.findIndex((c) => c.id === t) : -1;
  const total = lista.length + 1;
  const passo = a.tipo === 'anterior' ? -1 : 1;
  const prox = ((((atual + 1 + passo) % total) + total) % total) - 1;
  mostrar(prox < 0 ? null : lista[prox].id);
});

pim.aoEstado((e) => { estado = e; render(); });
pim.aoStatus(({ id, estado: st, dica }) => {
  estado.status[id] = { estado: st, dica };
  renderAbas();
  const reg = celulas.get(id);
  if (reg) { reg.ponto.className = `ponto ${st}`; reg.ponto.title = dica || ''; }
});

pim.estado().then((e) => { estado = e; render(); });
