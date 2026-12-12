// Simulador do Pharos: liga o servidor original (pacote pharos/) no Pyodide, abre o painel numa janela de
// navegador e põe o aplicativo num celular ao lado. Os pedidos do painel passam pelo Service Worker (sw.js);
// os do celular vão direto ao mesmo servidor, como se fosse a rede Wi-Fi.
import { criarCelular } from './celular/app.js';

const $ = (id) => document.getElementById(id);
const sessao = Math.random().toString(36).slice(2, 10);
const PREFIXO = new URL(`app/${sessao}`, location.href).pathname;
// O painel usa caminhos a partir da raiz (/api/..., /web/...): na janela do simulador eles ganham o prefixo dela.
const ROTAS_RAIZ = /([("'`])\/(api\/|web\/|relatorios\/|fotos\/|qr\.svg|verificar|ca\.crt|app-ca\.crt|certificado)/g;
const SENHA = 'Demonstracao2027';
let ponte = null;
let python = null;
const cookies = new Map(); // o navegador não entrega cookies ao Service Worker: o painel guarda a sessão aqui

function etapa(texto, pct) {
  $('etapa').textContent = texto;
  $('progresso').style.width = `${pct}%`;
}

async function iniciar() {
  if (!('serviceWorker' in navigator)) throw new Error('Este navegador não aceita Service Workers.');
  const registro = navigator.serviceWorker.register('sw.js', { scope: './' });

  etapa('Baixando o Python para o navegador', 6);
  const py = await loadPyodide();
  python = py;
  etapa('Carregando SQLite, Pillow, cryptography e OpenSSL', 30);
  await py.loadPackage(['sqlite3', 'ssl', 'hashlib', 'pillow', 'cryptography', 'micropip']);
  etapa('Instalando reportlab, segno e openpyxl', 52);
  // reportlab 4.2.5: a última que aceita o Pillow 10 do Pyodide
  await py.pyimport('micropip').install(['reportlab==4.2.5', 'segno', 'openpyxl']);

  etapa('Copiando o sistema para o disco virtual', 66);
  const lista = await (await fetch('servidor/indice.json')).json();
  await Promise.all(lista.map(async (rel) => {
    // ?direct: sem isso o Vite entrega o .css embrulhado em JavaScript (hospedagem estática ignora o parâmetro)
    const resposta = await fetch('servidor/' + encodeURI(rel) + (rel.endsWith('.css') ? '?direct' : ''));
    if (!resposta.ok) throw new Error(`Arquivo do sistema não encontrado: ${rel}`);
    let dados = new Uint8Array(await resposta.arrayBuffer());
    // o servidor de desenvolvimento (Vite) injeta o próprio script nos .html: não faz parte do sistema
    if (rel.endsWith('.html')) dados = new TextEncoder().encode(new TextDecoder().decode(dados).replace(/\s*<script type="module" src="\/@vite\/client"><\/script>/, ''));
    const destino = `/home/pyodide/${rel}`;
    py.FS.mkdirTree(destino.slice(0, destino.lastIndexOf('/')));
    py.FS.writeFile(destino, dados);
  }));
  py.FS.writeFile('/home/pyodide/ponte.py', await (await fetch('ponte.py')).text());

  etapa('Gerando os certificados do computador', 76);
  ponte = py.pyimport('ponte');
  ponte.iniciar();
  etapa('Criando o administrador e importando a planilha da frota', 86);
  ponte.preparar(await (await fetch('dados/frota.csv')).text());
  $('saidaTerminal').innerHTML =
    `<span class="cmd">C:\\Pharos&gt; python servidor.py</span>\n` + ansiParaHtml(ponte.banner()) +
    `<span class="log">  (demonstração: administrador e planilha da frota já cadastrados)</span>\n<span class="vivo"></span>`;

  etapa('Abrindo o painel no navegador', 94);
  await registro;
  await navigator.serviceWorker.ready;
  navigator.serviceWorker.addEventListener('message', responder);
  $('painel').src = `app/${sessao}/`;
  await new Promise((ok) => $('painel').addEventListener('load', ok, { once: true }));

  const celular = criarCelular($('suporteCelular'), { rede, qrDoPainel });
  etapa('Pronto', 100);
  $('carregando').classList.add('saindo');
  setTimeout(() => ($('carregando').hidden = true), 450);
  iniciarGuia(celular);
}

// ---------------------------------------------------------------- servidor
function chamar(metodo, caminho, cabecalhos, corpo) {
  const r = ponte.pedir(metodo, caminho, JSON.stringify(cabecalhos), corpo ?? null);
  const status = r.get(0);
  const cab = JSON.parse(r.get(1));
  const bytes = r.get(2);
  const buf = bytes.getBuffer('u8');
  const saida = buf.data.slice();
  buf.release();
  bytes.destroy();
  r.destroy();
  return { status, cab, corpo: saida };
}
const tipoDe = (cab) => (cab.find(([k]) => /^content-type$/i.test(k)) ?? [])[1] ?? '';

/** Pedidos do painel, vindos do Service Worker. */
function responder(evento) {
  const dados = evento.data;
  const porta = evento.ports[0];
  if (dados?.tipo !== 'pharos-pedido' || !porta) return;
  if (dados.sessao !== sessao || !ponte) return porta.postMessage(null);
  try {
    const cabecalhos = { ...dados.cabecalhos };
    if (cookies.size) cabecalhos.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const r = chamar(dados.metodo, dados.caminho, cabecalhos, dados.corpo ? new Uint8Array(dados.corpo) : null);
    for (const [k, v] of r.cab) {
      if (!/^set-cookie$/i.test(k)) continue;
      const [par, ...attrs] = v.split(';');
      const [nome, valor] = par.trim().split('=');
      if (attrs.some((a) => /max-age=0\b/i.test(a.trim())) || !valor) cookies.delete(nome);
      else cookies.set(nome, valor);
    }
    let saida = r.corpo;
    const tipo = tipoDe(r.cab);
    if (/text\/(html|javascript|css)|application\/(json|javascript)/.test(tipo)) {
      saida = new TextEncoder().encode(new TextDecoder().decode(saida).replace(ROTAS_RAIZ, (_, abre, resto) => `${abre}${PREFIXO}/${resto}`));
    }
    const cab = r.cab.filter(([k]) => !/^(set-cookie|content-length)$/i.test(k));
    porta.postMessage({ status: r.status, cabecalhos: cab, corpo: saida.buffer }, [saida.buffer]);
  } catch (e) {
    console.error(e);
    porta.postMessage({ status: 500, cabecalhos: [['Content-Type', 'text/plain; charset=utf-8']], corpo: new TextEncoder().encode(String(e)).buffer });
  }
}

/** A "rede Wi-Fi" do celular: o mesmo servidor, com o token do aplicativo. */
async function rede(metodo, rota, { json, bytes, tipo, token } = {}) {
  await new Promise((ok) => setTimeout(ok, 120 + Math.random() * 160)); // latência de Wi-Fi
  const cab = { 'User-Agent': 'Pharos-App/Android', Accept: 'application/json' };
  let corpo = null;
  if (token) cab.Authorization = `Bearer ${token}`;
  if (json !== undefined) {
    corpo = new TextEncoder().encode(JSON.stringify(json));
    cab['Content-Type'] = 'application/json; charset=utf-8';
  } else if (bytes) {
    corpo = bytes;
    cab['Content-Type'] = tipo ?? 'application/octet-stream';
  }
  const r = chamar(metodo, rota, cab, corpo);
  return { status: r.status, tipo: tipoDe(r.cab), corpo: r.corpo };
}

/** O QR Code que está na tela do painel agora (o celular só "lê" o que o computador mostra). */
function qrDoPainel() {
  try {
    const img = $('painel').contentDocument.querySelector('#qrimg img');
    if (!img || !img.complete || !img.offsetWidth) return null;
    const r = img.getBoundingClientRect();
    const janela = $('painel').contentWindow;
    return r.bottom > 0 && r.top < janela.innerHeight ? img.src : null;
  } catch {
    return null;
  }
}
qrDoPainel.texto = async () => ponte.pareamento();

// ---------------------------------------------------------------- terminal
const CORES = { 30: '#0c0c0c', 31: '#c50f1f', 32: '#13a10e', 33: '#c19c00', 34: '#0037da', 35: '#881798', 36: '#3a96dd', 37: '#cccccc' };
function ansiParaHtml(texto) {
  let estilo = {};
  let html = '';
  let aberto = false;
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  for (const parte of texto.split(/(\x1b\[[0-9;?]*[a-zA-Z])/)) {
    const m = parte.match(/^\x1b\[([0-9;]*)m$/);
    if (m) {
      const n = m[1].split(';').map(Number);
      for (let i = 0; i < n.length; i++) {
        if (n[i] === 0) estilo = {};
        else if (n[i] === 1) estilo.peso = 'bold';
        else if (n[i] === 2) estilo.opacidade = '.65';
        else if ((n[i] === 38 || n[i] === 48) && n[i + 1] === 2) {
          estilo[n[i] === 38 ? 'cor' : 'fundo'] = `rgb(${n[i + 2]},${n[i + 3]},${n[i + 4]})`;
          i += 4;
        } else if (CORES[n[i]]) estilo.cor = CORES[n[i]];
      }
      if (aberto) html += '</span>';
      const css = [estilo.cor && `color:${estilo.cor}`, estilo.fundo && `background:${estilo.fundo}`, estilo.peso && 'font-weight:bold', estilo.opacidade && `opacity:${estilo.opacidade}`].filter(Boolean).join(';');
      html += css ? `<span style="${css}">` : '<span>';
      aberto = true;
    } else if (!/^\x1b/.test(parte)) html += esc(parte);
  }
  return html + (aberto ? '</span>' : '');
}
function minimizarTerminal() {
  $('terminal').classList.add('minimizado');
  $('chipTerminal').hidden = false;
}
$('minimizar').addEventListener('click', minimizarTerminal);
$('chipTerminal').addEventListener('click', () => {
  $('terminal').classList.remove('minimizado');
  $('chipTerminal').hidden = true;
});

// ---------------------------------------------------------------- janela do navegador
const frame = $('painel');
document.querySelector('.barra-endereco').addEventListener('click', (e) => {
  const acao = e.target.closest('button')?.dataset.acao;
  const w = frame.contentWindow;
  if (acao === 'voltar') w.history.back();
  else if (acao === 'avancar') w.history.forward();
  else if (acao === 'recarregar') w.location.reload();
});
setInterval(() => {
  try {
    const l = frame.contentWindow.location;
    const resto = l.pathname.replace(new RegExp(`^.*/app/${sessao}`), '') + l.search + l.hash;
    $('resto').textContent = resto === '/' ? '' : resto;
    $('tituloAba').textContent = frame.contentDocument.title || 'Pharos';
  } catch {
    /* carregando */
  }
}, 300);
$('recomecar').addEventListener('click', () => location.reload());
$('comoFunciona').addEventListener('click', () => $('dlgComo').showModal());
$('dlgComo').addEventListener('click', (e) => {
  if (e.target === $('dlgComo') || e.target.closest('[data-fechar]')) $('dlgComo').close();
});
function verLado(lado) {
  document.body.classList.toggle('ver-painel', lado === 'painel');
  for (const b of document.querySelectorAll('.alternar button')) b.setAttribute('aria-pressed', String(b.dataset.ver === lado));
}
document.querySelector('.alternar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ver]');
  if (b) verLado(b.dataset.ver);
});
const estreito = matchMedia('(max-width: 1099px)');

// ---------------------------------------------------------------- guia
function iniciarGuia(celular) {
  const barra = $('guia');
  const balao = $('balaoGuia');
  const CHAVE = 'simulador-pharos:dicas';
  const TOTAL = 10;
  let oculto = localStorage.getItem(CHAVE) === 'desligadas';
  let ultimoId = '';
  let marcado = null;
  let viuDetalhe = false;

  const doc = () => frame.contentDocument;
  const noCelular = (sel) => celular.raiz.querySelector(sel);
  const visivel = (el) => !!el && el.offsetParent !== null;

  function painelLogado() {
    const d = doc();
    const login = d?.getElementById('login');
    return !!d?.body?.className.includes('perfil-') && !visivel(login);
  }

  function passo() {
    const c = celular.estado();
    const d = doc();
    if (!painelLogado()) {
      return { id: 'painel', n: 1, lado: 'painel', titulo: 'Entre no painel do computador',
        texto: 'O <code>servidor.py</code> já está rodando e o painel abriu no navegador. Entre como administradora: matrícula <code>1001</code>, senha <code>Demonstracao2027</code>.',
        alvo: d?.getElementById('lg-mat')?.value && d.getElementById('lg-senha').value
          ? d.querySelector('#lg-login button[type=submit]') : d?.getElementById('lg-mat'),
        acao: ['Preencher para mim', () => {
          d.getElementById('lg-mat').value = '1001';
          d.getElementById('lg-senha').value = SENHA;
          d.querySelector('#lg-login button[type=submit]').focus();
        }] };
    }
    if (!c.pareado) {
      const qr = d?.getElementById('qrbox');
      return { id: 'parear', n: 2, lado: 'celular', titulo: 'Conecte o celular ao computador',
        texto: c.tela === 'leitor'
          ? 'A câmera está apontada para o QR Code do quadro <b>Conectar o aplicativo</b>. Ao ler, o celular baixa o certificado do computador e confere a impressão digital.'
          : 'O QR Code do quadro <b>Conectar o aplicativo</b> leva os endereços do computador e a impressão digital do certificado. No celular, toque em <b>Ler QR Code</b>.',
        alvo: c.tela === 'leitor' ? qr : noCelular('[data-a="ler-qr"]') };
    }
    if (!c.logado) {
      return { id: 'login-app', n: 3, lado: 'celular', titulo: 'Entre no aplicativo',
        texto: 'Conectado. Agora entre com o vistoriador Rafael Souza: matrícula <code>2001</code>, senha <code>Demonstracao2027</code>. O celular baixa a lista da frota.',
        alvo: noCelular('[data-a="entrar"]'), acao: ['Preencher para mim', () => celular.preencherLogin('2001', SENHA)] };
    }
    if (c.enviados > 0) {
      const v = celular.sugerido();
      return { id: 'painel-final', n: 10, lado: 'painel', titulo: 'Veja a vistoria no painel',
        texto: viuDetalhe
          ? 'Pronto! Explore à vontade: abra o <b>PDF</b> do relatório, veja <b>Envios do app</b> e a <b>Auditoria</b>, faça outra vistoria pulando etapas ou abra <b>Relatórios</b> no menu do celular.'
          : 'O computador recebeu as fotos, aplicou a marca d\'água, conferiu as assinaturas e gerou o relatório. O painel atualiza a cada 8 segundos: clique no veículo vistoriado para abrir a vistoria.',
        alvo: viuDetalhe ? null : d?.querySelector('#tbody tr.vist-recente') ?? d?.querySelector('#tbody tr[data-id]'), v };
    }
    if (c.pendentes > 0 && !(c.tela === 'vistoria' && c.passo === 'fim')) {
      return { id: 'enviar', n: 9, lado: 'celular', titulo: 'Envie ao computador',
        texto: 'A vistoria fica guardada só no celular até ser enviada. Toque na faixa laranja e em <b>Enviar ao computador</b>: o app manda os dados, as fotos uma a uma e pede a conferência.',
        alvo: noCelular('[data-a="enviar"]') ?? noCelular('.faixa-envio') ?? noCelular('[data-a="voltar"]') };
    }
    if (c.tela === 'vistoria' && c.passo === 'fim') {
      return { id: 'fim-vistoria', n: 9, lado: 'celular', titulo: 'Envie ao computador', texto: 'Vistoria concluída e assinada. Toque em <b>Próximo veículo</b> e depois na faixa laranja para enviar.', alvo: noCelular('[data-a="proximo"]') };
    }
    if (c.tela === 'vistoria' && c.passo === 'assinatura') {
      return { id: 'assinar', n: 8, lado: 'celular', titulo: 'Assine a vistoria',
        texto: 'Desenhe sua assinatura com o mouse no quadro. Se ninguém acompanhou, marque a opção e diga o motivo. Depois toque em <b>Assinar e concluir</b>.',
        alvo: c.assinou ? noCelular('[data-a="assinar"]') : noCelular('.quadro-ass'), acao: ['Assinar para mim', () => celular.assinarPorMim()] };
    }
    if (c.tela === 'vistoria' && c.passo === 'revisao') {
      return { id: 'revisao', n: 7, lado: 'celular', titulo: 'Revise e conclua', texto: 'Confira o resumo e as fotos de cada etapa (dá para refazer qualquer uma). Depois toque em <b>Concluir vistoria</b>.', alvo: noCelular('[data-a="concluir"]') };
    }
    if ((c.tela === 'vistoria' && c.passo === 'foto') || c.tela === 'camera') {
      const feitas = c.etapas.filter((s) => s !== 'pendente').length;
      const avarias = !!noCelular('[data-a="sem-avarias"]');
      const alvo = c.tela === 'camera' ? noCelular('.disparo')
        : noCelular('[data-a="salvar-foto"]') ?? (avarias ? noCelular('[data-a="sem-avarias"]') : null) ?? noCelular('[data-a="avancar"]') ?? noCelular('[data-a="camera"]');
      return { id: 'fotos', n: 6, lado: 'celular', titulo: `Fotografe o roteiro (${feitas} de ${c.etapas.length})`,
        texto: c.tela === 'camera'
          ? 'Enquadre o veículo entre os quatro cantos, com o chão na linha tracejada, e toque no botão da câmera.'
          : avarias ? 'Nesta etapa você fotografa cada avaria. Se não houver nenhuma, toque em <b>Sem avarias visíveis</b>.'
          : c.rascunho ? 'Confira a foto. Se quiser, escreva uma legenda, e toque em <b>Salvar e concluir etapa</b>.'
          : 'O app guia 11 etapas: frente, traseira, laterais, placa, chassi, painel, interior, pneus, avarias e motor. Toque em <b>Tirar foto</b>.',
        alvo };
    }
    if (c.tela === 'vistoria' && c.passo === 'dados') {
      return { id: 'dados', n: 5, lado: 'celular', titulo: 'Preencha os dados da vistoria',
        texto: 'Responda a situação aparente, as perguntas e os itens de segurança, e anote o hodômetro. Depois toque em <b>Iniciar fotos</b>.',
        alvo: noCelular('[data-a="salvar-dados"]'), acao: ['Preencher para mim', () => celular.preencherDados()] };
    }
    const v = celular.sugerido();
    const cartao = v && noCelular(`.item[data-id="${v.id}"]`);
    return { id: 'escolher', n: 4, lado: 'celular', titulo: 'Escolha um veículo',
      texto: c.tela === 'lista'
        ? `A lista veio do computador: ${v ? `toque no <b>${v.marca_modelo}</b> de placa <code>${v.placa}</code>, da ${v.secretaria}.` : 'toque num veículo pendente.'}`
        : 'Volte para a lista de veículos.',
      alvo: c.tela === 'lista' ? cartao : noCelular('[data-a="voltar"]') ?? noCelular('[data-a="menu"]'),
      acao: c.tela === 'lista' && cartao ? ['Mostrar na lista', () => cartao.scrollIntoView({ behavior: 'smooth', block: 'center' })] : null };
  }

  function marcar(alvo) {
    if (marcado === alvo) return;
    if (marcado) {
      marcado.classList?.remove('sim-alvo');
      marcado.style?.removeProperty('outline');
      marcado.style?.removeProperty('outline-offset');
    }
    marcado = alvo;
    if (!alvo) return;
    if (celular.raiz.contains(alvo)) alvo.classList.add('sim-alvo');
    else {
      alvo.style.setProperty('outline', '3px solid #f9a825', 'important');
      alvo.style.setProperty('outline-offset', '3px');
    }
  }

  function desenhar() {
    const d = doc();
    // a vistoria recebida fica marcada na tabela do painel, e o guia percebe quando a pessoa abre o detalhe
    const p = passo();
    if (p.id === 'painel-final' && p.v && d) {
      const tr = [...d.querySelectorAll('#tbody tr[data-id]')].find((t) => t.textContent.includes(p.v.chave) || t.querySelector('.b-concluido'));
      tr?.classList.add('vist-recente');
      // o detalhe do veículo abre na janela #det do painel, com as fotos recebidas
      if (visivel(d.getElementById('det')) && d.querySelector('#det img')) viuDetalhe = true;
    }
    if (p.id !== ultimoId) {
      ultimoId = p.id;
      barra.querySelector('.guia-n').textContent = `Passo ${p.n} de ${TOTAL}`;
      barra.querySelector('.guia-titulo').textContent = p.titulo;
      barra.querySelector('.guia-barra span').style.width = `${(p.n / TOTAL) * 100}%`;
      balao.classList.remove('entra');
      void balao.offsetWidth;
      balao.classList.add('entra');
      if (estreito.matches) verLado(p.lado);
    }
    balao.querySelector('.balao-n').textContent = `${p.n}/${TOTAL}`;
    balao.querySelector('.balao-titulo').textContent = p.titulo;
    if (balao.querySelector('.balao-texto').innerHTML !== p.texto) balao.querySelector('.balao-texto').innerHTML = p.texto;
    const botao = balao.querySelector('.balao-acao');
    botao.hidden = !p.acao;
    if (p.acao) [botao.textContent, botao.onclick] = p.acao;
    marcar(oculto ? null : p.alvo);
    balao.hidden = oculto;
    if (oculto || estreito.matches) return;

    const f = frame.getBoundingClientRect();
    const fone = $('suporteCelular').getBoundingClientRect();
    let x;
    let y;
    let lado = 'nenhum';
    if (p.alvo?.isConnected) {
      const noPainel = !celular.raiz.contains(p.alvo);
      const r = p.alvo.getBoundingClientRect();
      const [ax, ay] = noPainel ? [f.left + r.left, f.top + r.top] : [r.left, r.top];
      // o terminal flutuante não pode esconder o que o guia está apontando
      const t = $('terminal');
      if (noPainel && !t.classList.contains('minimizado')) {
        const tr = t.getBoundingClientRect();
        if (ax < tr.right && ax + r.width > tr.left && ay < tr.bottom && ay + r.height > tr.top) minimizarTerminal();
      }
      if (noPainel) {
        // à direita do alvo, ou à esquerda se não couber antes do celular
        x = ax + r.width + 18;
        lado = 'esquerda';
        if (x + balao.offsetWidth > fone.left - 8) {
          x = ax - balao.offsetWidth - 18;
          lado = 'direita';
        }
        // alvo largo (uma linha da tabela): sem espaço dos lados, o balão vai logo abaixo
        if (x < 8) {
          balao.dataset.lado = 'cima';
          balao.style.left = `${Math.round(Math.max(8, f.left + 24))}px`;
          balao.style.top = `${Math.round(Math.min(ay + r.height + 12, window.innerHeight - balao.offsetHeight - 12))}px`;
          return;
        }
      } else {
        x = fone.left - balao.offsetWidth - 22;
        lado = 'direita';
      }
      y = ay + r.height / 2 - 30;
    } else {
      x = fone.left - balao.offsetWidth - 22;
      y = fone.top + 80;
    }
    balao.dataset.lado = lado;
    balao.style.left = `${Math.round(Math.min(Math.max(8, x), window.innerWidth - balao.offsetWidth - 8))}px`;
    balao.style.top = `${Math.round(Math.min(Math.max(y, 70), window.innerHeight - balao.offsetHeight - 12))}px`;
  }

  const botao = barra.querySelector('.guia-ocultar');
  function definir(desligar) {
    oculto = desligar;
    localStorage.setItem(CHAVE, desligar ? 'desligadas' : 'ligadas');
    botao.innerHTML = desligar ? '<i class="fa-solid fa-lightbulb"></i> Ativar dicas' : '<i class="fa-solid fa-eye-slash"></i> Desativar dicas';
    botao.setAttribute('aria-pressed', String(!desligar));
    barra.classList.toggle('sem-dicas', desligar);
    ultimoId = '';
    try {
      desenhar();
    } catch {
      /* janela carregando */
    }
  }
  botao.addEventListener('click', () => definir(!oculto));
  balao.querySelector('.balao-fechar').addEventListener('click', () => definir(true));
  definir(oculto);
  setInterval(() => {
    try {
      desenhar();
    } catch {
      /* janela trocando de página */
    }
  }, 250);
}

iniciar().catch((e) => {
  console.error(e);
  $('etapa').innerHTML = `<span class="erro">Não foi possível iniciar: ${String(e.message || e).replace(/[&<>]/g, '')}</span>`;
});
