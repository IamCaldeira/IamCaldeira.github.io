// Simulador do MyAcademy: liga o myacademy.py original no Pyodide e abre a interface dele numa janela de
// navegador. Os pedidos da janela passam pelo Service Worker (sw.js) e voltam para cá.
const $ = (id) => document.getElementById(id);
const sessao = Math.random().toString(36).slice(2, 10);
const PASTA = '/home/aluno/Cursos';
let pedir = null;
const PREFIXO = new URL(`app/${sessao}`, location.href).pathname;
// Atividades abrem num iframe com sandbox sem allow-same-origin, que o Service Worker não alcança.
// Na janela do simulador o conteúdo é buscado pelo caminho normal e entregue como srcdoc (o sandbox continua o mesmo).
const SCRIPT_JANELA = `<script>new MutationObserver(() => {
  for (const f of document.querySelectorAll('iframe[sandbox][src]')) {
    const src = f.getAttribute('src');
    f.removeAttribute('src');
    fetch(src).then((r) => r.text()).then((t) => { f.srcdoc = t; });
  }
}).observe(document.documentElement, { childList: true, subtree: true });</script>`;
const ROTAS_RAIZ = /([("'`])\/(api\/|media\/|assets\/|app\.js|style\.css|vendor\.css|favicon\.svg)/g;
let python = null;

function etapa(texto, pct) {
  $('etapa').textContent = texto;
  $('progresso').style.width = `${pct}%`;
}

async function iniciar() {
  if (!('serviceWorker' in navigator)) throw new Error('Este navegador não aceita Service Workers.');
  const registro = navigator.serviceWorker.register('sw.js', { scope: './' });

  etapa('Baixando o Python para o navegador', 8);
  const py = await loadPyodide();
  python = py;
  etapa('Carregando o SQLite', 45);
  await py.loadPackage('sqlite3');

  etapa('Copiando os cursos para o disco virtual', 62);
  const lista = await (await fetch('cursos/indice.json')).json();
  await Promise.all(
    lista.map(async (rel) => {
      // encodeURI mantém as vírgulas dos nomes ("if, elif e else"): alguns servidores não decodificam %2C.
      const resposta = await fetch('cursos/' + encodeURI(rel));
      if (!resposta.ok || (!rel.endsWith('.html') && /text\/html/.test(resposta.headers.get('content-type') ?? ''))) throw new Error(`Arquivo do curso não encontrado: ${rel}`);
      let dados = new Uint8Array(await resposta.arrayBuffer());
      // o servidor de desenvolvimento (Vite) injeta o próprio script nos .html: não faz parte do curso
      if (rel.endsWith('.html')) dados = new TextEncoder().encode(new TextDecoder().decode(dados).replace(/\s*<script type="module" src="\/@vite\/client"><\/script>/, ''));
      const destino = `${PASTA}/${rel}`;
      py.FS.mkdirTree(destino.slice(0, destino.lastIndexOf('/')));
      py.FS.writeFile(destino, dados);
    }),
  );
  for (const arquivo of ['myacademy.py', 'ponte.py']) py.FS.writeFile(`/home/pyodide/${arquivo}`, await (await fetch(arquivo)).text());

  etapa('Lendo as pastas e organizando a biblioteca', 80);
  const ponte = py.pyimport('ponte');
  ponte.preparar();
  pedir = ponte.pedir;
  $('terminal').innerHTML =
    `<span class="cmd">C:\\Users\\aluno\\MyAcademy&gt; python myacademy.py</span>\n` +
    escapar(ponte.banner()) +
    '<span class="vivo"></span>';

  etapa('Abrindo o navegador', 94);
  await registro;
  await navigator.serviceWorker.ready;
  navigator.serviceWorker.addEventListener('message', responder);
  $('programa').src = `app/${sessao}/`;
  await new Promise((ok) => $('programa').addEventListener('load', ok, { once: true }));
  etapa('Pronto', 100);
  $('carregando').classList.add('saindo');
  setTimeout(() => ($('carregando').hidden = true), 450);
  iniciarGuia();
}

const escapar = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

function responder(evento) {
  const dados = evento.data;
  const porta = evento.ports[0];
  if (dados?.tipo !== 'myacademy-pedido' || !porta) return;
  if (dados.sessao !== sessao || !pedir) return porta.postMessage(null);
  try {
    const corpo = dados.corpo ? new Uint8Array(dados.corpo) : null;
    const r = pedir(dados.metodo, dados.caminho, JSON.stringify(dados.cabecalhos), corpo);
    const [status, cab] = [r.get(0), r.get(1)];
    const bytes = r.get(2);
    const buf = bytes.getBuffer('u8');
    let saida = buf.data.slice();
    buf.release();
    // A interface do MyAcademy usa caminhos a partir da raiz (/app.js, /api/...): aqui eles ganham o prefixo da janela.
    const tipo = (JSON.parse(cab).find(([k]) => /^content-type$/i.test(k)) ?? [])[1] ?? '';
    if (/text\/(html|javascript|css)/.test(tipo)) {
      let texto = new TextDecoder().decode(saida).replace(ROTAS_RAIZ, (_, abre, resto) => `${abre}${PREFIXO}/${resto}`);
      if (/text\/html/.test(tipo) && texto.includes('<main id="app">')) texto = texto.replace('</body>', `${SCRIPT_JANELA}</body>`);
      saida = new TextEncoder().encode(texto);
    }
    bytes.destroy();
    r.destroy();
    porta.postMessage({ status, cabecalhos: JSON.parse(cab), corpo: saida.buffer }, [saida.buffer]);
  } catch (e) {
    console.error(e);
    porta.postMessage({ status: 500, cabecalhos: [['Content-Type', 'text/plain; charset=utf-8']], corpo: new TextEncoder().encode(String(e)).buffer });
  }
}

// ---------------------------------------------------------------- janela do navegador
const frame = $('programa');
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
    $('tituloAba').textContent = frame.contentDocument.title || 'MyAcademy';
  } catch {
    /* carregando */
  }
}, 300);
$('recomecar').addEventListener('click', () => location.reload());
$('comoFunciona').addEventListener('click', () => $('dlgComo').showModal());
$('dlgComo').addEventListener('click', (e) => {
  if (e.target === $('dlgComo') || e.target.closest('[data-fechar]')) $('dlgComo').close();
});

// ---------------------------------------------------------------- guia
function iniciarGuia() {
  const barra = $('guia');
  const balao = $('balaoGuia');
  const CHAVE = 'simulador-myacademy:dicas';
  let oculto = localStorage.getItem(CHAVE) === 'desligadas';
  let ultimoId = '';
  let marcado = null;
  const visto = new Set();
  let notasIniciais = null;
  let notasAgora = 0;

  const doc = () => frame.contentDocument;
  const rota = () => (frame.contentWindow.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || 'inicio');
  function contarNotas() {
    notasAgora = python.runPython("import myacademy as _m\n_n = _m.db().execute('SELECT COUNT(*) FROM notas').fetchone()[0]\n_m.fechar_db()\n_n");
    notasIniciais ??= notasAgora;
  }
  setInterval(contarNotas, 1500);

  function passo() {
    const d = doc();
    const r = rota();
    visto.add(r);
    const anotou = notasIniciais != null && notasAgora > notasIniciais;
    if (!visto.has('aula'))
      return { id: 'continuar', n: 1, titulo: 'Continue de onde parou', texto: 'A tela inicial mostra a meta do dia e a aula que ficou pela metade. Clique em <b>Continuar</b>.', alvo: d.querySelector('a.btn.primario[href^="#/aula/"]') ?? d.querySelector('a[href^="#/aula/"]') };
    if (!anotou)
      return {
        id: 'anotar', n: 2, titulo: 'Anote no minuto do vídeo',
        texto: r === 'aula'
          ? 'Dê play, e quando quiser guardar algo aperte <kbd>A</kbd> ou escreva no campo de anotação e clique em <b>Salvar anotação</b>. Ela fica presa ao minuto do vídeo.'
          : 'Abra uma aula e crie uma anotação: aperte <kbd>A</kbd> durante o vídeo.',
        alvo: d.querySelector('.nota-campo') ?? d.querySelector('a[href^="#/aula/"]'),
      };
    if (!visto.has('notas'))
      return { id: 'notas', n: 3, titulo: 'Reveja as anotações', texto: 'Sua anotação foi salva. Abra <b>Anotações</b>: elas ficam reunidas por curso e aula, e o horário abre o vídeo naquele momento.', alvo: d.querySelector('nav a[href="#/notas"]') };
    if (!visto.has('estudo'))
      return { id: 'estudo', n: 4, titulo: 'Acompanhe o estudo', texto: 'Em <b>Estudo</b> ficam a meta diária, a sequência de dias, a semana e o calendário. O tempo que você acabou de assistir já entrou na conta.', alvo: d.querySelector('nav a[href="#/estudo"]') };
    if (!visto.has('busca'))
      return { id: 'busca', n: 5, titulo: 'Busque dentro das aulas', texto: 'A busca procura em cursos, textos, atividades e até nas <b>legendas</b> dos vídeos. Digite <code>indentação</code> e aperte Enter.', alvo: d.getElementById('busca'), acao: ['Buscar para mim', () => { frame.contentWindow.location.hash = '#/busca/indenta%C3%A7%C3%A3o'; }] };
    if (!visto.has('config'))
      return { id: 'config', n: 6, titulo: 'Veja as configurações', texto: 'O resultado da legenda leva ao segundo exato do vídeo. Por fim, abra a <b>engrenagem</b>: pastas de cursos, metas, backup e aparência.', alvo: d.querySelector('nav a[href="#/config"]') };
    return { id: 'fim', n: 7, titulo: 'Pronto! Agora explore', texto: 'Troque o tema no canto de cima (claro, automático, escuro), faça as atividades em HTML do curso de Python ou marque uma aula como concluída e veja o progresso mudar.', alvo: d.querySelector('.tema') };
  }

  function marcar(alvo) {
    if (marcado === alvo) return;
    marcado?.style.removeProperty('outline');
    marcado?.style.removeProperty('outline-offset');
    marcado = alvo;
    if (alvo) {
      alvo.style.setProperty('outline', '3px solid #d4ff24', 'important');
      alvo.style.setProperty('outline-offset', '3px');
    }
  }

  function desenhar() {
    const p = passo();
    if (p.id !== ultimoId) {
      ultimoId = p.id;
      barra.querySelector('.guia-n').textContent = `Passo ${p.n} de 7`;
      barra.querySelector('.guia-titulo').textContent = p.titulo;
      barra.querySelector('.guia-barra span').style.width = `${(p.n / 7) * 100}%`;
      balao.querySelector('.balao-n').textContent = `${p.n}/7`;
      balao.querySelector('.balao-titulo').textContent = p.titulo;
      balao.querySelector('.balao-texto').innerHTML = p.texto;
      const botao = balao.querySelector('.balao-acao');
      botao.hidden = !p.acao;
      if (p.acao) [botao.textContent, botao.onclick] = p.acao;
      balao.classList.remove('entra');
      void balao.offsetWidth;
      balao.classList.add('entra');
    }
    marcar(oculto ? null : p.alvo);
    balao.hidden = oculto;
    if (oculto) return;
    const f = frame.getBoundingClientRect();
    let x = f.right - balao.offsetWidth - 16;
    let y = f.top + 70;
    let lado = 'nenhum';
    if (p.alvo?.isConnected) {
      const r = p.alvo.getBoundingClientRect();
      const ax = f.left + r.left;
      const ay = f.top + r.top + r.height / 2;
      if (r.top < 140) {
        // alvo no topo da janela (menu, busca): o balão fica logo abaixo dele
        x = ax + r.width / 2 - 36;
        y = f.top + r.bottom + 14;
        lado = 'cima';
      } else if (ax + r.width + 20 + balao.offsetWidth < window.innerWidth - 8) {
        x = ax + r.width + 18;
        lado = 'esquerda';
      } else {
        x = ax - balao.offsetWidth - 18;
        lado = 'direita';
      }
      if (lado !== 'cima') y = ay - 30;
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
  $('etapa').innerHTML = `<span class="erro">Não foi possível iniciar: ${escapar(String(e.message || e))}</span>`;
});
