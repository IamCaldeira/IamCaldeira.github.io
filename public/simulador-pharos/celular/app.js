// Aplicativo Pharos (app/lib, Flutter) refeito em HTML, tela por tela, com os mesmos textos e regras.
// Ele fala com o servidor pelas rotas do app real: /app-ca.crt, /api/app/login, /api/app/dados,
// /api/app/vistorias, /api/app/vistorias/<uuid>/fotos/<foto> e /finalizar, /api/app/relatorios.
import { cena, pintarGuia, GUIAS, LARGURA, ALTURA } from './cenas.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const agora = () => {
  const d = new Date();
  const n = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}:${n(d.getMinutes())}:${n(d.getSeconds())}`;
};
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));

const FILTROS = [['pendente', 'Pendentes'], ['em_andamento', 'Em andamento'], ['concluido', 'Feitos'], ['todos', 'Todos']];
const STATUS = { pendente: 'Pendente', em_andamento: 'Em andamento', concluido: 'Concluído' };
const ALERTAS = {
  pendencia_grave: ['fa-triangle-exclamation', 'Pendência grave'], nao_localizado: ['fa-circle-question', 'Não localizado'],
  sem_gps: ['fa-location-crosshairs', 'Sem GPS'], gps_impreciso: ['fa-location-dot', 'GPS impreciso'], puladas: ['fa-forward', 'Fotos puladas'],
  avarias: ['fa-car-burst', 'Com avarias'], parabrisa_quebrado: ['fa-window-maximize', 'Para-brisa quebrado'],
  farois_defeito: ['fa-lightbulb', 'Faróis/lanternas com defeito'], placa_ilegivel: ['fa-eye-slash', 'Placa ilegível'],
  itens_faltando: ['fa-screwdriver-wrench', 'Item de segurança ausente'],
};
const MAQUINAS = /trator|motoniveladora|retroescavadeira|pá-carregadeira|escavadeira|rolo/i;

class ErroServidor extends Error {}
class SessaoExpirada extends Error {
  constructor() {
    super('Sua sessão no computador expirou. Entre novamente.');
  }
}

/**
 * @param {HTMLElement} suporte onde o aparelho é montado
 * @param {{rede: Function, qrDoPainel: Function}} opcoes
 *   rede(metodo, rota, {json, bytes, tipo, token}) -> Promise<{status, tipo, corpo: Uint8Array}>
 *   qrDoPainel() -> src da imagem do QR Code se ele estiver na tela do painel, ou null
 */
export function criarCelular(suporte, { rede, qrDoPainel }) {
  const E = {
    par: null, token: null, usuario: null, cfg: null, veiculos: [], brasao: null,
    vist: new Map(), // id do veículo -> vistoria guardada no celular
    pilha: [], gaveta: false, dialogo: null, camera: null,
    filtro: 'pendente', busca: '', enviados: 0, enviando: null, resultados: [],
    gps: null,
  };
  const ouvintes = new Set();
  const avisar = () => ouvintes.forEach((f) => f());

  suporte.innerHTML = `<div class="aparelho"><div class="tela-fone">
    <div class="status"><span class="hora"></span><span class="cam"></span><span class="icones"><i class="fa-solid fa-wifi"></i><i class="fa-solid fa-signal"></i><i class="fa-solid fa-battery-three-quarters"></i></span></div>
    <div class="pilha"></div>
    <div class="nav-android"><button type="button" aria-label="Início"></button></div>
    <button type="button" class="voltar-android" aria-label="Voltar"><i class="fa-solid fa-chevron-left"></i></button>
  </div></div>`;
  const aparelho = suporte.querySelector('.aparelho');
  const tela = suporte.querySelector('.tela-fone');
  const pilha = suporte.querySelector('.pilha');
  const barraStatus = suporte.querySelector('.status');
  const navAndroid = suporte.querySelector('.nav-android');
  const voltarAndroid = suporte.querySelector('.voltar-android');
  const relogio = () => (suporte.querySelector('.hora').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
  relogio();
  setInterval(relogio, 10000);

  // ---------------------------------------------------------------- rede (rede/api.dart)
  async function pedir(metodo, rota, { json, bytes } = {}) {
    let r;
    try {
      r = await rede(metodo, rota, { json, bytes, tipo: bytes ? 'image/jpeg' : undefined, token: E.token });
    } catch {
      throw new ErroServidor('Sem conexão com o computador. Confira se o celular está na mesma rede.');
    }
    let j;
    try {
      j = JSON.parse(new TextDecoder().decode(r.corpo));
    } catch {
      throw new ErroServidor('Resposta inválida do computador.');
    }
    if (r.status === 401) throw new SessaoExpirada();
    if (r.status >= 400 || j.ok === false) throw new ErroServidor(j.erro ?? `Erro no computador (${r.status}).`);
    return j;
  }

  async function baixarDados() {
    const { veiculos, ...cfg } = await pedir('GET', '/api/app/dados');
    E.cfg = cfg;
    E.veiculos = veiculos;
    if (cfg.organizacao?.brasao_url && !E.brasao) {
      const r = await rede('GET', cfg.organizacao.brasao_url, { token: E.token });
      if (r.status === 200) E.brasao = URL.createObjectURL(new Blob([r.corpo], { type: 'image/png' }));
    }
  }

  // ---------------------------------------------------------------- navegação
  const topo = () => E.pilha[E.pilha.length - 1];
  function ir(tela, dados = {}) {
    E.pilha.push({ tela, ...dados });
    desenhar('entra');
  }
  function trocar(tela, dados = {}) {
    E.pilha = [{ tela, ...dados }];
    E.gaveta = false;
    desenhar('entra');
  }
  function voltar() {
    if (E.dialogo) return fecharDialogo(false);
    if (E.camera) return fecharCamera();
    if (E.gaveta) {
      E.gaveta = false;
      return desenhar();
    }
    const t = topo();
    if (t?.tela === 'vistoria' && !['dados', 'fim'].includes(t.passo)) {
      t.passo = t.passo === 'assinatura' ? 'revisao' : 'dados';
      t.rascunho = null;
      return desenhar('volta');
    }
    if (E.pilha.length > 1) {
      E.pilha.pop();
      desenhar('volta');
    }
  }
  voltarAndroid.addEventListener('click', voltar);

  function inicio() {
    if (!E.par) return trocar('pareamento');
    if (!E.usuario) return trocar('login');
    trocar('lista');
  }

  let ultimoSnack = 0;
  function snack(texto) {
    tela.querySelector('.snack')?.remove();
    const s = document.createElement('div');
    s.className = 'snack';
    s.textContent = texto;
    tela.append(s);
    const id = ++ultimoSnack;
    setTimeout(() => id === ultimoSnack && s.remove(), 3200);
  }

  let resolverDialogo = null;
  function confirmar(pergunta, acao) {
    E.dialogo = { pergunta, acao };
    desenharDialogo();
    return new Promise((ok) => (resolverDialogo = ok));
  }
  function fecharDialogo(sim) {
    E.dialogo = null;
    tela.querySelector('.dialogo-veu')?.remove();
    resolverDialogo?.(sim);
    resolverDialogo = null;
  }
  function desenharDialogo() {
    tela.querySelector('.dialogo-veu')?.remove();
    if (!E.dialogo) return;
    const d = document.createElement('div');
    d.className = 'dialogo-veu';
    d.innerHTML = `<div class="dialogo" role="alertdialog"><p>${esc(E.dialogo.pergunta)}</p><div class="acoes">
      <button type="button" data-d="nao">Cancelar</button><button type="button" data-d="sim">${esc(E.dialogo.acao)}</button></div></div>`;
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-d]');
      if (b) fecharDialogo(b.dataset.d === 'sim');
      else if (e.target === d) fecharDialogo(false);
    });
    tela.append(d);
  }

  // ---------------------------------------------------------------- vistorias guardadas no celular
  const etapas = () => E.cfg?.etapas ?? [];
  const veiculo = (id) => E.veiculos.find((v) => v.id === id);
  const pendentes = () => [...E.vist.values()].filter((v) => v.estado === 'concluida').length;
  function statusDe(v) {
    const vi = E.vist.get(v.id);
    if (vi?.estado === 'andamento') return 'em_andamento';
    if (vi) return 'concluido';
    return v.status || 'pendente';
  }
  function novaVistoria(v) {
    const vi = {
      uuid: crypto.randomUUID(), vid: v.id, ident: v.ident, chave: v.chave, base_versao: v.versao,
      cadastro: Object.fromEntries(['patrimonio', 'placa', 'tipo', 'marca_modelo', 'carroceria', 'ano', 'chassi', 'renavam', 'secretaria', 'responsavel', 'local_cadastro'].map((k) => [k, v[k] ?? ''])),
      dados: { tipo_vistoria: 'periodica', categoria: MAQUINAS.test(v.tipo) ? 'Máquina' : 'Veículo', local_visto: v.local_cadastro ?? '' },
      itens: {}, puladas: [], sem_avarias: false, fotos: [], assinaturas: null,
      inicio: agora(), fim: null, lat: null, lon: null, acc: null, estado: 'andamento', erro: null, resultado: null,
    };
    E.vist.set(v.id, vi);
    return vi;
  }
  function statusEtapas(vi) {
    return etapas().map((e) => {
      const fotos = vi.fotos.filter((f) => f.etapa === e.id);
      let status = 'pendente';
      if (fotos.length) status = 'feita';
      else if (vi.puladas.includes(e.id)) status = 'pulada';
      else if (e.avarias && vi.sem_avarias) status = 'sem_avarias';
      return { ...e, fotos, status };
    });
  }

  // ---------------------------------------------------------------- telas
  const TELAS = { pareamento: telaPareamento, leitor: telaLeitor, login: telaLogin, lista: telaLista, vistoria: telaVistoria, envio: telaEnvio, progresso: telaProgresso, relatorios: telaRelatorios, ajustes: telaAjustes };

  function appbar(titulo, { menu = false, voltar: comVoltar = true, acoes = '', fim = '' } = {}) {
    const esquerda = menu
      ? '<button type="button" class="icone" data-a="menu" aria-label="Abrir menu"><i class="fa-solid fa-bars"></i></button>'
      : comVoltar ? '<button type="button" class="icone" data-a="voltar" aria-label="Voltar"><i class="fa-solid fa-arrow-left"></i></button>' : '';
    return `<header class="appbar">${esquerda}<div class="titulo">${titulo}</div>${fim}${acoes}</header>`;
  }

  function desenhar(animacao) {
    const t = topo();
    if (!t) return;
    const html = TELAS[t.tela](t);
    const nova = document.createElement('section');
    nova.className = `tela-app${animacao ? ` ${animacao}` : ''}`;
    nova.innerHTML = html;
    const antiga = pilha.querySelector('.tela-app');
    const rolagem = !animacao && antiga?.querySelector('.corpo-app')?.scrollTop;
    pilha.replaceChildren(nova);
    if (rolagem) nova.querySelector('.corpo-app').scrollTop = rolagem;
    if (E.gaveta) pilha.insertAdjacentHTML('beforeend', gaveta());
    const escuro = t.tela === 'leitor';
    const claro = ['pareamento', 'login'].includes(t.tela);
    barraStatus.className = `status${escuro ? ' escuro' : claro ? ' claro' : ''}`;
    navAndroid.className = `nav-android${escuro ? ' escuro' : ''}`;
    voltarAndroid.className = `voltar-android${escuro ? ' escuro' : ''}`;
    depois[t.tela]?.(nova, t);
    avisar();
  }

  // ---- pareamento (ui/telas/pareamento_tela.dart)
  function telaPareamento(t) {
    return `${t.trocando ? appbar('Outro computador') : ''}<div class="corpo-app"><div class="centro entrada">
      <img class="logo" src="celular/logo.png" alt="Pharos" />
      <h2>Conectar ao computador</h2>
      <p>No computador, abra a tela "Conectar celular" do painel e leia o QR Code. O celular precisa estar na mesma rede.</p>
      ${t.erro ? `<div class="aviso erro"><i class="fa-solid fa-circle-exclamation"></i><span>${esc(t.erro)}</span></div>` : ''}
      <button type="button" class="cheio" data-a="ler-qr" ${t.ocupado ? 'disabled' : ''}><i class="fa-solid fa-qrcode"></i> ${t.ocupado ? 'Conectando...' : 'Ler QR Code'}</button>
    </div></div>`;
  }

  // ---- leitor de QR (mobile_scanner apontado para a tela do computador)
  function telaLeitor() {
    return `${appbar('Aponte para o QR Code')}<div class="corpo-app" style="position:relative;background:#000">
      <div class="camera-preta"><div class="cena-monitor"></div><div class="mira"><span class="linha"></span></div>
      <div class="dica-camera"></div></div></div>`;
  }
  const depois = {
    leitor(no) {
      const monitor = no.querySelector('.cena-monitor');
      const dica = no.querySelector('.dica-camera');
      let lido = false;
      let visto = 0;
      const ver = () => {
        if (!no.isConnected || lido) return;
        const src = qrDoPainel();
        if (src) {
          if (!monitor.querySelector('img')) monitor.innerHTML = `<img alt="" src="${src}">`;
          dica.textContent = '';
          if (++visto >= 3) {
            lido = true;
            no.querySelector('.mira').classList.add('achou');
            navigator.vibrate?.(40);
            setTimeout(() => qrLido(monitor.querySelector('img').dataset.texto ?? null), 350);
            return;
          }
        } else {
          visto = 0;
          monitor.innerHTML = '<div class="falso"><i></i><i></i><i></i><i></i></div><div class="sem-qr">Nenhum QR Code à vista</div>';
          dica.textContent = 'Entre no painel do computador como administrador: o QR Code fica no quadro "Conectar o aplicativo".';
        }
        setTimeout(ver, 450);
      };
      ver();
    },
    lista: ligarLista,
    vistoria: ligarVistoria,
    login(no) {
      no.querySelector('[name=senha]')?.addEventListener('keydown', (e) => e.key === 'Enter' && acoes.entrar());
    },
  };

  async function qrLido() {
    E.pilha.pop();
    const t = topo();
    t.ocupado = true;
    t.erro = null;
    desenhar('volta');
    try {
      const texto = await qrDoPainel.texto();
      // rede/pareamento.dart: Pareamento.lerQr(texto).confirmar()
      let q;
      try {
        q = JSON.parse(texto);
      } catch {
        q = null;
      }
      if (!q || q.app !== 'sigfrota' || !Array.isArray(q.enderecos)) throw new ErroServidor('Este QR Code não é do Pharos.');
      const r = await rede('GET', '/app-ca.crt', {});
      if (r.status !== 200) throw new ErroServidor('Sem conexão com o computador. Confira se o celular está na mesma rede.');
      const pem = new TextDecoder().decode(r.corpo);
      const b64 = pem.replace(/-----(BEGIN|END) CERTIFICATE-----/g, '').replace(/\s+/g, '');
      const der = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      if ((await sha256(der)) !== q.ca_sha256) throw new ErroServidor('O certificado não é o do computador pareado. Leia o QR Code novamente.');
      await new Promise((ok) => setTimeout(ok, 600));
      E.par = { enderecos: q.enderecos, http: q.http, digital: q.ca_sha256, pem };
      if (t.trocando) {
        E.usuario = null;
        E.token = null;
      }
      inicio();
    } catch (e) {
      t.ocupado = false;
      t.erro = e.message;
      desenhar();
    }
  }

  // ---- login (ui/telas/login_tela.dart)
  function telaLogin(t) {
    return `<div class="corpo-app"><div class="centro entrada">
      <img class="logo" src="celular/logo.png" alt="Pharos" />
      ${E.brasao ? `<img class="brasao" src="${E.brasao}" alt="" />` : ''}
      <div class="org">${esc(E.cfg?.organizacao?.nome ?? 'Vistoria da frota')}</div>
      <label class="campo"><i class="fa-regular fa-id-badge"></i><span>Matrícula</span><input name="matricula" autocomplete="off" value="${esc(t.matricula ?? '')}"></label>
      <label class="campo"><i class="fa-solid fa-lock"></i><span>Senha</span><input name="senha" type="password" value="${esc(t.senha ?? '')}"></label>
      ${t.erro ? `<div class="aviso erro"><i class="fa-solid fa-circle-exclamation"></i><span>${esc(t.erro)}</span></div>` : ''}
      <div style="height:8px"></div>
      <button type="button" class="cheio" data-a="entrar" ${t.ocupado ? 'disabled' : ''}>${t.ocupado ? 'Entrando...' : 'Entrar'}</button>
      <button type="button" class="texto-btn" data-a="outro-computador">Conectar a outro computador</button>
    </div></div>`;
  }

  // ---- lista (ui/telas/lista.dart)
  function telaLista() {
    const u = E.usuario;
    const n = pendentes();
    return `${appbar(`<div class="duas"><b>Vistoria da Frota</b><small>${esc(u.nome)} · Mat. ${esc(u.matricula)}</small></div>`, {
      menu: true, acoes: '<button type="button" class="icone" data-a="envio" aria-label="Enviar"><i class="fa-solid fa-cloud-arrow-up"></i></button>',
    })}
      ${n ? `<button type="button" class="faixa-envio" data-a="envio"><i class="fa-solid fa-paper-plane"></i><span>${n === 1 ? '1 vistoria para enviar' : `${n} vistorias para enviar`}</span><i class="fa-solid fa-chevron-right"></i></button>` : ''}
      <div class="busca"><label class="campo"><i class="fa-solid fa-magnifying-glass"></i><input name="busca" placeholder="Placa (finais), patrimônio, modelo..." value="${esc(E.busca)}"></label></div>
      <div class="filtros">${FILTROS.map(([v, r]) => `<button type="button" class="chip" data-a="filtro" data-v="${v}" aria-pressed="${E.filtro === v}">${r}</button>`).join('')}</div>
      <div class="corpo-app"><div class="itens">${itensDaLista()}</div></div>
      <div class="rodape"><button type="button" class="contorno" data-a="fora-da-lista"><i class="fa-regular fa-square-plus"></i> Veículo fora da lista</button></div>`;
  }
  function itensDaLista() {
    const busca = E.busca.trim().toLowerCase().replace(/[-\s]/g, '');
    const lista = E.veiculos.filter((v) => {
      const s = statusDe(v);
      if (E.filtro !== 'todos' && s !== E.filtro) return false;
      if (!busca) return true;
      return [v.chave, v.placa, v.patrimonio, v.marca_modelo].some((c) => String(c ?? '').toLowerCase().replace(/[-\s]/g, '').includes(busca));
    });
    if (!lista.length) return `<div class="vazio">Nenhum veículo encontrado.</div>`;
    return lista.map((v) => {
      const s = statusDe(v);
      const local = [v.secretaria, v.local_cadastro].filter(Boolean).join(' · ');
      const vi = E.vist.get(v.id);
      const alertas = (v.alertas ?? []).filter((a) => ALERTAS[a]);
      return `<button type="button" class="item" data-a="veiculo" data-id="${v.id}"><div class="lin"><span class="chave">${esc(v.chave)}</span><span class="selo ${s}">${STATUS[s]}</span></div>
        <div class="modelo">${esc(v.marca_modelo || 'sem descrição')}</div>${local ? `<div class="local">${esc(local)}</div>` : ''}
        ${vi?.erro ? `<div class="aviso erro">O computador recusou: ${esc(vi.erro)}</div>` : ''}
        ${alertas.length ? `<div style="margin-top:6px;display:flex;gap:8px;color:#b45309">${alertas.map((a) => `<i class="fa-solid ${ALERTAS[a][0]}" title="${ALERTAS[a][1]}"></i>`).join('')}</div>` : ''}</button>`;
    }).join('');
  }
  function ligarLista(no) {
    no.querySelector('[name=busca]').addEventListener('input', (e) => {
      E.busca = e.target.value;
      no.querySelector('.itens').innerHTML = itensDaLista();
      avisar();
    });
  }

  // ---- menu lateral (ui/menu.dart)
  function gaveta() {
    const n = pendentes();
    const atual = topo().tela;
    const item = (a, icone, rotulo, tela, extra = '') => `<button type="button" data-a="${a}" class="${atual === tela ? 'atual' : ''}"><i class="fa-solid ${icone}"></i>${rotulo}${extra}</button>`;
    return `<div class="veu" data-a="fechar-menu"></div><nav class="gaveta" aria-label="Menu">
      <div class="cab"><img src="celular/logo_clara.png" alt="Pharos" /><div>${esc(E.usuario.nome)} · Mat. ${esc(E.usuario.matricula)}</div></div>
      <h6>MÓDULOS</h6>
      ${item('ir-lista', 'fa-car-side', 'Vistoria da frota', 'lista')}
      ${item('relatorios', 'fa-file-pdf', 'Relatórios', 'relatorios')}
      ${item('progresso', 'fa-chart-pie', 'Progresso', 'progresso')}
      <h6>SISTEMA</h6>
      ${item('envio', 'fa-cloud-arrow-up', 'Enviar vistorias', 'envio', n ? `<span class="n">${n}</span>` : '')}
      ${item('ajustes', 'fa-gear', 'Ajustes', 'ajustes')}
      ${item('sair', 'fa-right-from-bracket', 'Sair', '')}
    </nav>`;
  }

  // ---- vistoria (ui/telas/vistoria.dart e passos)
  function telaVistoria(t) {
    const vi = E.vist.get(t.vid);
    const v = veiculo(t.vid);
    const gps = E.gps ? `GPS ±${Math.round(E.gps.acc)} m` : 'GPS buscando...';
    const cab = appbar(`<b>${esc(vi?.chave ?? v.chave)}</b>`, { fim: `<span class="gps">${gps}</span>` });
    const corpo = { dados: passoDados, foto: passoFoto, revisao: passoRevisao, assinatura: passoAssinatura, fim: passoFim }[t.passo](t, vi, v);
    return `${cab}<div class="corpo-app"><div class="pad entrada">${corpo}</div></div>`;
  }

  const escolha = (campo, rotulo, opcoes, valor) => `<div class="rotulo">${rotulo}</div><div class="chips">${opcoes.map((o) => `<button type="button" class="chip" data-a="escolha" data-campo="${campo}" data-v="${esc(o)}" aria-pressed="${valor === o}">${esc(o)}</button>`).join('')}</div>`;

  function passoDados(t, vi, v) {
    const d = { ...(vi?.dados ?? { tipo_vistoria: 'periodica', categoria: MAQUINAS.test(v.tipo) ? 'Máquina' : 'Veículo', local_visto: v.local_cadastro ?? '' }), ...t.form };
    const itens = { ...(vi?.itens ?? {}), ...t.itens };
    const cfg = E.cfg;
    const respondidos = itens.na ? cfg.itens.length : cfg.itens.filter((i) => typeof itens[i.id] === 'boolean').length;
    const cadastro = [['Patrimônio', v.patrimonio], ['Placa', v.placa], ['Tipo', v.tipo], ['Ano', v.ano], ['Chassi', v.chassi], ['Secretaria', v.secretaria], ['Local cadastrado', v.local_cadastro], ['Responsável', v.responsavel]].filter(([, x]) => x);
    const maquina = d.categoria === 'Máquina';
    return `
      <div class="cartao"><dl class="cad">${cadastro.map(([k, x]) => `<dt>${k}</dt><dd>${esc(x)}</dd>`).join('')}</dl></div>
      ${vi?.estado === 'concluida' ? `<div class="aviso ok"><i class="fa-solid fa-circle-check"></i><span>Vistoria concluída por ${esc(E.usuario.nome)}. Aguardando envio ao computador.</span></div>` : ''}
      ${vi?.estado === 'andamento' && vi.fotos.length ? `<div class="aviso info"><i class="fa-solid fa-camera"></i><span>Vistoria em andamento (${vi.fotos.length} foto(s)).</span></div>` : ''}
      ${!vi && v.status === 'concluido' ? '<div class="aviso info"><i class="fa-solid fa-circle-info"></i><span>Este veículo já tem vistoria concluída no computador.</span></div>' : ''}
      ${escolha('tipo_vistoria', 'Tipo de vistoria', cfg.tipos_vistoria.map((x) => x.titulo), cfg.tipos_vistoria.find((x) => x.id === d.tipo_vistoria)?.titulo)}
      ${escolha('situacao', 'Situação aparente *', cfg.situacoes, d.situacao)}
      ${d.situacao === 'Não localizado' ? '' : `
      ${escolha('categoria', 'Categoria', ['Veículo', 'Máquina'], d.categoria)}
      ${maquina ? escolha('placa_patrimonial', 'Existe placa patrimonial colada?', ['Sim', 'Não'], d.placa_patrimonial) : ''}
      ${escolha('plotado', 'Veículo plotado (adesivado)?', ['Sim', 'Não'], d.plotado)}
      ${maquina ? '' : escolha('placa_legivel', 'Placa legível?', ['Sim', 'Não'], d.placa_legivel)}
      ${escolha('parabrisa_quebrado', 'Para-brisa quebrado?', ['Sim', 'Não'], d.parabrisa_quebrado)}
      ${escolha('farois_funcionando', 'Faróis e lanternas funcionando?', ['Sim', 'Não'], d.farois_funcionando)}
      ${d.farois_funcionando === 'Não' ? `<div style="height:12px"></div><label class="campo sem-icone"><span>Qual o problema nos faróis/lanternas? *</span><input data-campo="farois_problema" placeholder="ex.: lanterna traseira esquerda queimada" value="${esc(d.farois_problema)}"></label>` : ''}
      <div style="height:16px"></div>
      <label class="campo sem-icone"><span>Hodômetro / Horímetro</span><input data-campo="odometro" inputmode="numeric" placeholder="só números" value="${esc(d.odometro)}"></label>`}
      <div style="height:12px"></div>
      <label class="campo sem-icone"><span>Local onde está agora</span><input data-campo="local_visto" value="${esc(d.local_visto)}"></label>
      <div style="height:12px"></div>
      <label class="campo sem-icone"><span>Observações</span><textarea data-campo="obs">${esc(d.obs)}</textarea></label>
      ${d.situacao === 'Não localizado' ? '' : `
      <div class="rotulo">Itens de segurança *<small>${respondidos} de ${cfg.itens.length}</small></div>
      <div class="cartao" style="padding:4px 12px">
        <label class="marca-check" style="margin:8px 0"><input type="checkbox" data-a="item-na" ${itens.na ? 'checked' : ''}> Não se aplica <span class="leg">(moto, máquina, implemento...)</span></label>
        ${itens.na ? '' : cfg.itens.map((i) => `<div class="item-seg"><span>${esc(i.titulo)}</span>
          <button type="button" class="chip" data-a="item" data-id="${i.id}" data-v="1" aria-pressed="${itens[i.id] === true}">Possui</button>
          <button type="button" class="chip" data-a="item" data-id="${i.id}" data-v="0" aria-pressed="${itens[i.id] === false}">Não possui</button></div>`).join('')}
      </div>
      <div class="chave-sw"><span>Pendência grave<small>o veículo não pode rodar</small></span><button type="button" class="sw" role="switch" data-a="pendencia" aria-checked="${d.pendencia_grave === 'Sim'}" aria-label="Pendência grave"></button></div>
      ${d.pendencia_grave === 'Sim' ? `<label class="campo sem-icone"><span>Qual a pendência grave? *</span><input data-campo="pendencia_grave_motivo" placeholder="ex.: sem freio" value="${esc(d.pendencia_grave_motivo)}"></label>` : ''}`}
      ${t.erro ? `<div class="aviso erro"><i class="fa-solid fa-circle-exclamation"></i><span>${esc(t.erro)}</span></div>` : ''}
      <div style="height:16px"></div>
      <div class="pilha-btn">
        <button type="button" class="cheio" data-a="salvar-dados">${vi?.fotos.length ? 'Salvar e continuar fotos' : 'Iniciar fotos'}</button>
        ${vi?.estado === 'concluida' ? '<button type="button" class="contorno" data-a="ver-revisao">Ver revisão das fotos</button>' : ''}
        ${vi ? '<button type="button" class="texto-btn perigo" data-a="descartar">Descartar vistoria</button>' : ''}
      </div>`;
  }

  function passoFoto(t, vi) {
    const lista = statusEtapas(vi);
    const e = lista[t.etapa];
    const total = lista.length;
    const prog = `<div class="prog-etapas">${lista.map((x, i) => `<i class="${i === t.etapa ? 'atual' : x.status === 'feita' || x.status === 'sem_avarias' ? 'feita' : x.status === 'pulada' ? 'pulada' : ''}"></i>`).join('')}</div>`;
    const cab = `<div class="etapa-cab">${esc(vi.chave)} · Etapa ${t.etapa + 1} de ${total}</div><h2 class="etapa-titulo">${esc(e.titulo)}</h2>${prog}
      ${e.dica ? `<div class="aviso info"><i class="fa-solid fa-lightbulb"></i><span>${esc(e.dica)}</span></div>` : ''}`;
    if (t.rascunho) {
      return `${cab}<div class="previa"><img src="${t.rascunho.url}" alt="Foto tirada"></div>
        <label class="campo sem-icone"><span>Legenda / observação (opcional)</span><input data-a-legenda placeholder="${e.avarias ? 'ex.: lanterna traseira quebrada' : e.id === 'pneus' ? 'ex.: pneu dianteiro direito gasto' : ''}" value="${esc(t.rascunho.legenda)}"></label>
        <div style="height:14px"></div><div class="pilha-btn">
        ${e.multi ? '<button type="button" class="contorno" data-a="salvar-outra"><i class="fa-solid fa-plus"></i> Salvar e adicionar outra</button>' : ''}
        <button type="button" class="cheio" data-a="salvar-foto">Salvar e concluir etapa</button>
        <button type="button" class="texto-btn perigo" data-a="descartar-foto">Descartar foto</button></div>`;
    }
    if (e.fotos.length && !e.multi) {
      return `${cab}<div class="previa"><img src="${e.fotos[0].url}" alt=""></div><div class="pilha-btn">
        <button type="button" class="contorno" data-a="camera"><i class="fa-solid fa-camera-rotate"></i> Tirar novamente</button>
        <button type="button" class="cheio" data-a="avancar">Manter e continuar</button></div>`;
    }
    const miniaturas = e.fotos.length ? `<div class="miniaturas">${e.fotos.map((f) => `<div><img src="${f.url}" alt=""><button type="button" data-a="apagar-foto" data-uuid="${f.uuid}" aria-label="Apagar foto"><i class="fa-solid fa-trash"></i></button></div>`).join('')}</div>` : `<div class="silhueta"><i class="fa-solid ${e.avarias ? 'fa-car-burst' : e.id === 'pneus' ? 'fa-circle-dot' : 'fa-camera'}"></i></div>`;
    return `${cab}${miniaturas}<div class="pilha-btn">
      <button type="button" class="cheio" data-a="camera"><i class="fa-solid fa-camera"></i> ${e.fotos.length ? 'Adicionar outra foto' : e.avarias ? 'Tirar foto da avaria' : 'Tirar foto'}</button>
      ${e.fotos.length ? '<button type="button" class="contorno" data-a="avancar">Concluir etapa</button>' : ''}
      ${e.avarias && !e.fotos.length ? '<button type="button" class="contorno" data-a="sem-avarias"><i class="fa-solid fa-check"></i> Sem avarias visíveis</button>' : ''}
      ${e.fotos.length ? '' : '<button type="button" class="texto-btn" data-a="pular">Não se aplica / pular</button>'}
      <button type="button" class="texto-btn" data-a="pausar">Pausar vistoria</button></div>`;
  }

  function passoRevisao(t, vi) {
    const cfg = E.cfg;
    const d = vi.dados;
    const lista = statusEtapas(vi);
    const naoLocalizado = d.situacao === 'Não localizado';
    const faltam = naoLocalizado ? 0 : lista.filter((e) => e.status === 'pendente').length;
    const itens = vi.itens.na ? 'Não se aplica' : cfg.itens.map((i) => `${i.titulo}: ${vi.itens[i.id] ? 'sim' : 'não'}`).join(' · ');
    const linhas = [
      ['Tipo de vistoria', cfg.tipos_vistoria.find((x) => x.id === d.tipo_vistoria)?.titulo], ['Situação', d.situacao],
      ...(naoLocalizado ? [] : [['Plotado', d.plotado], ['Placa legível', d.placa_legivel], ['Para-brisa quebrado', d.parabrisa_quebrado], ['Categoria', d.categoria],
        ['Faróis/lanternas', d.farois_funcionando === 'Não' ? `Com defeito: ${d.farois_problema}` : d.farois_funcionando], ['Hodômetro', d.odometro], ['Itens', itens]]),
      ['GPS', vi.lat == null ? 'não registrado' : `±${Math.round(vi.acc ?? 0)} m`],
    ];
    return `<h2 class="etapa-titulo">Revisão · ${esc(vi.chave)}</h2>
      <div class="cartao revisao" style="padding:6px 14px">${linhas.map(([k, x]) => `<div class="linha-r"><span>${k}</span><span>${esc(x || '—')}</span></div>`).join('')}</div>
      ${d.pendencia_grave === 'Sim' ? `<div class="aviso erro"><i class="fa-solid fa-ban"></i><span>Pendência grave: ${esc(d.pendencia_grave_motivo)}</span></div>` : ''}
      ${naoLocalizado ? '<div class="aviso">Veículo marcado como não localizado. Não é necessário tirar fotos.</div>' : `
      <div class="rotulo">Fotos</div>
      <div class="cartao">${lista.map((e, i) => {
        const sub = { feita: `${e.fotos.length} foto(s)`, pulada: 'Pulada', sem_avarias: 'Sem avarias visíveis', pendente: 'Falta' }[e.status];
        return `<div class="etapa-r"><div class="mini">${e.fotos[0] ? `<img src="${e.fotos[0].url}" alt="">` : '<i class="fa-solid fa-camera"></i>'}</div>
          <div class="nome">${esc(e.titulo)}<small class="${e.status === 'pendente' ? 'falta' : ''}">${sub}</small></div>
          <button type="button" data-a="ir-etapa" data-i="${i}">${e.status === 'pendente' ? 'Fazer' : 'Refazer'}</button></div>`;
      }).join('')}</div>`}
      ${t.erro ? `<div class="aviso erro"><i class="fa-solid fa-circle-exclamation"></i><span>${esc(t.erro)}</span></div>` : ''}
      <div style="height:16px"></div>
      <button type="button" class="cheio" data-a="concluir" ${faltam ? 'disabled' : ''}>${faltam ? `Faltam ${faltam} etapa(s)` : 'Concluir vistoria'}</button>`;
  }

  function passoAssinatura(t, vi) {
    const a = t.ass ?? (t.ass = { sem: false, motivo: '', nome: '', matricula: '' });
    return `<h2 class="etapa-titulo">Assinaturas · ${esc(vi.chave)}</h2>
      <p class="leg" style="margin:0 0 12px">Assine com o dedo ou com a caneta de toque.</p>
      <div class="rotulo" style="margin-top:4px">Vistoriador: ${esc(E.usuario.nome)}</div>
      <div class="quadro-ass" data-ass="vistoriador"><canvas></canvas><span class="linha-base"></span><button type="button" class="limpar" data-a="limpar" data-ass="vistoriador">Limpar</button></div>
      <label class="marca-check"><input type="checkbox" data-a="sem-responsavel" ${a.sem ? 'checked' : ''}> Não há quem acompanhe para assinar</label>
      ${a.sem ? `<label class="campo sem-icone"><span>Por quê? *</span><input data-ass-campo="motivo" placeholder="ex.: setor fechado" value="${esc(a.motivo)}"></label>` : `
        <div style="height:6px"></div>
        <label class="campo sem-icone"><span>Responsável do setor ou motorista *</span><input data-ass-campo="nome" value="${esc(a.nome)}"></label>
        <div style="height:10px"></div>
        <label class="campo sem-icone"><span>Matrícula</span><input data-ass-campo="matricula" value="${esc(a.matricula)}"></label>
        <div class="rotulo">Quem acompanhou</div>
        <div class="quadro-ass" data-ass="responsavel"><canvas></canvas><span class="linha-base"></span><button type="button" class="limpar" data-a="limpar" data-ass="responsavel">Limpar</button></div>`}
      ${t.erro ? `<div class="aviso erro"><i class="fa-solid fa-circle-exclamation"></i><span>${esc(t.erro)}</span></div>` : ''}
      <div style="height:16px"></div><div class="pilha-btn">
      <button type="button" class="cheio" data-a="assinar"><i class="fa-solid fa-signature"></i> Assinar e concluir</button>
      <button type="button" class="texto-btn" data-a="voltar-revisao">Voltar à revisão</button></div>`;
  }

  function passoFim(_t, vi) {
    return `<div class="fim"><i class="fa-solid fa-circle-check grande"></i><h2>Vistoria concluída!</h2>
      <p><b>${esc(vi.chave)}</b><br>Salva no celular. Envie ao computador no fim do expediente.</p>
      <button type="button" class="cheio" data-a="proximo">Próximo veículo</button></div>`;
  }

  // assinaturas: traço com o dedo / mouse
  const tracos = {};
  function ligarVistoria(no, t) {
    if (t.passo === 'assinatura') {
      for (const quadro of no.querySelectorAll('.quadro-ass')) {
        const papel = quadro.dataset.ass;
        const c = quadro.querySelector('canvas');
        const dpr = 2;
        c.width = c.clientWidth * dpr;
        c.height = c.clientHeight * dpr;
        const g = c.getContext('2d');
        g.scale(dpr, dpr);
        g.lineWidth = 2.4;
        g.lineCap = g.lineJoin = 'round';
        g.strokeStyle = '#0f172a';
        tracos[papel] = { canvas: c, feito: false };
        let ant = null;
        c.addEventListener('pointerdown', (e) => {
          c.setPointerCapture(e.pointerId);
          ant = [e.offsetX, e.offsetY];
        });
        c.addEventListener('pointermove', (e) => {
          if (!ant) return;
          g.beginPath();
          g.moveTo(...ant);
          g.lineTo(e.offsetX, e.offsetY);
          g.stroke();
          ant = [e.offsetX, e.offsetY];
          tracos[papel].feito = true;
        });
        c.addEventListener('pointerup', () => {
          ant = null;
          avisar();
        });
      }
    }
    if (!E.gps) {
      setTimeout(() => {
        E.gps = { lat: -21.4807 + (Math.random() - 0.5) * 0.002, lon: -45.9493 + (Math.random() - 0.5) * 0.002, acc: 5 + Math.random() * 4 };
        const g = pilha.querySelector('.appbar .gps');
        if (g) g.textContent = `GPS ±${Math.round(E.gps.acc)} m`;
      }, 1800);
    }
  }

  // ---- câmera (ui/telas/camera.dart)
  async function abrirCamera(t, vi) {
    const e = statusEtapas(vi)[t.etapa];
    const seq = e.fotos.length + 1;
    const fundo = await cena(e.id, veiculo(vi.vid), vi.dados, seq);
    const cam = document.createElement('div');
    cam.className = 'camera';
    cam.innerHTML = `<canvas class="visor"></canvas>
      <div class="topo-cam"><button type="button" class="tonal" data-c="fechar" aria-label="Fechar"><i class="fa-solid fa-xmark"></i></button>
        <div class="instrucao">${esc(e.titulo)}<br>${esc(GUIAS[e.id]?.[1] ?? '')}</div>
        <button type="button" class="tonal" data-c="flash" aria-label="Flash"><i class="fa-solid fa-bolt"></i><sup style="font-size:9px">A</sup></button></div>
      <div class="nivel"><i class="fa-solid fa-circle"></i> Nivelado</div>
      <div class="base-cam"><button type="button" class="disparo" data-c="foto" aria-label="Fotografar"><i class="fa-solid fa-camera"></i></button>
        <button type="button" class="usar" data-c="foto">Usar a câmera do celular</button></div>
      <div class="clarao"></div>`;
    tela.append(cam);
    E.camera = { no: cam, t, vi, e, fundo, seq };
    barraStatus.className = 'status escuro';
    navAndroid.className = 'nav-android escuro';
    voltarAndroid.className = 'voltar-android escuro';
    const visor = cam.querySelector('.visor');
    const w = (visor.width = cam.clientWidth * 2);
    const h = (visor.height = cam.clientHeight * 2);
    const g = visor.getContext('2d');
    // preview 3:4 no centro, como o CameraPreview em pé
    const ph = (w * ALTURA) / LARGURA;
    const py = (h - ph) / 2;
    let quadro = 0;
    const animar = () => {
      if (!cam.isConnected) return;
      quadro++;
      const dx = Math.sin(quadro / 37) * 6 + Math.sin(quadro / 11) * 1.5;
      const dy = Math.cos(quadro / 29) * 5;
      E.camera.tremor = [dx, dy];
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.drawImage(fundo, -dx * 2 - 8, -dy * 2 - 8, LARGURA + 16, ALTURA + 16, 0, py, w, ph);
      g.save();
      g.translate(0, py);
      g.scale(2, 2);
      pintarGuia(g, w / 2, ph / 2, e.id);
      g.restore();
      requestAnimationFrame(animar);
    };
    animar();
    cam.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-c]');
      if (!b) return;
      if (b.dataset.c === 'fechar') fecharCamera();
      if (b.dataset.c === 'flash') {
        const modos = ['A', '', 'off'];
        const sup = b.querySelector('sup');
        const i = (modos.indexOf(b.dataset.modo ?? 'A') + 1) % 3;
        b.dataset.modo = modos[i];
        b.querySelector('i').className = `fa-solid ${modos[i] === 'off' ? 'fa-bolt-lightning' : 'fa-bolt'}`;
        sup.textContent = modos[i] === 'off' ? '✕' : modos[i];
      }
      if (b.dataset.c === 'foto') fotografar();
    });
    avisar();
  }

  function fecharCamera() {
    E.camera?.no.remove();
    E.camera = null;
    desenhar();
  }

  async function fotografar() {
    const c = E.camera;
    if (!c || c.tirando) return;
    c.tirando = true;
    c.no.querySelector('.clarao').classList.add('ativo');
    const [dx, dy] = c.tremor ?? [0, 0];
    const foto = document.createElement('canvas');
    foto.width = LARGURA;
    foto.height = ALTURA;
    foto.getContext('2d').drawImage(c.fundo, -dx * 2 - 8, -dy * 2 - 8, LARGURA + 16, ALTURA + 16, 0, 0, LARGURA, ALTURA);
    const blob = await new Promise((ok) => foto.toBlob(ok, 'image/jpeg', 0.86));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    await new Promise((ok) => setTimeout(ok, 260));
    c.t.rascunho = { bytes, url: URL.createObjectURL(blob), legenda: '', quando: agora() };
    fecharCamera();
  }

  async function guardarRascunho(t, vi) {
    const e = statusEtapas(vi)[t.etapa];
    const r = t.rascunho;
    if (!e.multi) vi.fotos = vi.fotos.filter((f) => f.etapa !== e.id);
    vi.puladas = vi.puladas.filter((p) => p !== e.id);
    vi.fotos.push({
      uuid: crypto.randomUUID(), etapa: e.id, seq: vi.fotos.filter((f) => f.etapa === e.id).length + 1, legenda: r.legenda.trim(), quando: r.quando,
      lat: E.gps?.lat ?? null, lon: E.gps?.lon ?? null, acc: E.gps?.acc ?? null, sha256: await sha256(r.bytes), tamanho: r.bytes.length, bytes: r.bytes, url: r.url,
    });
    if (E.gps && vi.lat == null) Object.assign(vi, { lat: E.gps.lat, lon: E.gps.lon, acc: E.gps.acc });
    t.rascunho = null;
  }

  function avancar(t, vi) {
    const lista = statusEtapas(vi);
    const i = lista.findIndex((e, k) => k > t.etapa && e.status === 'pendente');
    if (i < 0) {
      t.passo = 'revisao';
    } else t.etapa = i;
    desenhar('entra');
  }

  function proximaPendente(t, vi) {
    const i = statusEtapas(vi).findIndex((e) => e.status === 'pendente');
    if (vi.dados.situacao === 'Não localizado' || i < 0) t.passo = 'revisao';
    else {
      t.passo = 'foto';
      t.etapa = i;
    }
  }

  // ---- enviar (ui/telas/envio.dart + rede/sincronizador.dart)
  function telaEnvio() {
    const n = pendentes();
    const env = E.enviando;
    return `${appbar('Enviar vistorias')}<div class="corpo-app"><div class="pad entrada">
      ${n ? `<p style="margin:0 0 6px;font-size:16px"><b>${n} vistoria(s) concluída(s) aguardando envio.</b></p>
        <div class="aviso"><i class="fa-solid fa-triangle-exclamation"></i><span>O que ainda não foi enviado só existe neste celular: desinstalar o aplicativo ou limpar os dados dele apaga essas vistorias.</span></div>`
        : env ? '' : '<p style="margin:0;font-size:16px">Nada pendente para enviar.</p>'}
      ${env ? `<div class="prog-env"><span style="width:${Math.round((env.feito / env.total) * 100)}%"></span></div><p class="leg">Enviando ${env.atual} de ${env.total}: ${esc(env.chave)}. Mantenha o aplicativo aberto.</p>` : ''}
      ${n && !env ? '<div style="height:10px"></div><button type="button" class="cheio" data-a="enviar"><i class="fa-solid fa-cloud-arrow-up"></i> Enviar ao computador</button>' : ''}
      ${E.resultados.length ? `<div class="rotulo">Último envio</div><div class="cartao" style="padding:2px 14px">${E.resultados.map((r) => `<div class="res-envio"><i class="fa-solid ${r.ok ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${r.ok ? '#16a34a' : '#b91c1c'};margin-top:3px"></i><div><b>${esc(r.chave)}</b>${esc(r.texto)}</div></div>`).join('')}</div>` : ''}
      <div class="divisor"></div>
      <p class="leg">Sem Wi-Fi? Gere um arquivo e copie para o computador pelo cabo.</p>
      <button type="button" class="contorno" data-a="exportar"><i class="fa-solid fa-file-export"></i> Exportar arquivo</button>
    </div></div>`;
  }

  function manifesto(vi) {
    const d = { ...vi.dados };
    const campos = ['tipo_vistoria', 'motorista_matricula', 'tipo_detalhe', 'situacao', 'odometro', 'local_visto', 'uso_local', 'motorista', 'plotado', 'placa_legivel', 'parabrisa_quebrado', 'farois_funcionando', 'farois_problema', 'categoria', 'placa_patrimonial', 'placa_patrimonial_nova', 'obs', 'pendencia_grave', 'pendencia_grave_motivo'];
    const dados = Object.fromEntries(campos.map((c) => [c, d[c] ?? '']));
    if (dados.farois_funcionando !== 'Não') dados.farois_problema = '';
    if (dados.pendencia_grave !== 'Sim') dados.pendencia_grave_motivo = '';
    if (dados.categoria !== 'Máquina') dados.placa_patrimonial = '';
    return {
      uuid: vi.uuid, base_id: E.cfg.base_id, anterior: null,
      veiculo: { id: vi.vid, ident: vi.ident, chave: vi.chave, base_versao: vi.base_versao },
      cadastro: vi.cadastro, novo: null, cadastro_alterado: {}, dados, itens: vi.itens,
      puladas: vi.puladas, sem_avarias: vi.sem_avarias, assinaturas: vi.assinaturas,
      vistoriador: { nome: E.usuario.nome, matricula: E.usuario.matricula }, inicio: vi.inicio, fim: vi.fim,
      gps: vi.lat == null ? null : { lat: vi.lat, lon: vi.lon, acc: vi.acc },
      fotos: vi.fotos.map(({ uuid, etapa, seq, legenda, quando, lat, lon, acc, sha256: h, tamanho }) => ({ uuid, etapa, seq, legenda, quando, lat, lon, acc, sha256: h, tamanho })),
    };
  }

  async function enviarTodas() {
    const lista = [...E.vist.values()].filter((v) => v.estado === 'concluida');
    E.resultados = [];
    E.enviando = { total: lista.length, atual: 0, feito: 0, chave: '' };
    desenhar();
    for (const vi of lista) {
      E.enviando.atual++;
      E.enviando.chave = vi.chave;
      desenhar();
      try {
        const dados = manifesto(vi);
        let r = await pedir('POST', '/api/app/vistorias', { json: dados });
        if (r.estado === 'recebendo') {
          for (const f of vi.fotos.filter((x) => r.faltam.includes(x.uuid))) {
            await pedir('POST', `/api/app/vistorias/${vi.uuid}/fotos/${f.uuid}`, { bytes: f.bytes });
            await new Promise((ok) => setTimeout(ok, 60));
          }
          r = await pedir('POST', `/api/app/vistorias/${vi.uuid}/finalizar`);
        }
        vi.estado = 'entregue';
        vi.resultado = r.estado;
        vi.erro = null;
        E.enviados++;
        E.resultados.push({ chave: vi.chave, ok: true, texto: r.estado === 'aplicada' ? 'Recebida pelo computador' : 'Recebida: aguarda revisão no computador' });
      } catch (e) {
        if (e instanceof SessaoExpirada) return sessaoExpirou();
        vi.erro = e.message;
        E.resultados.push({ chave: vi.chave, ok: false, texto: `Não enviada: ${e.message}` });
      }
      E.enviando.feito++;
    }
    try {
      await baixarDados();
      for (const [id, vi] of E.vist) if (vi.estado === 'entregue') E.vist.delete(id);
    } catch {
      /* a lista atualiza no próximo envio */
    }
    E.enviando = null;
    desenhar();
  }

  // ---- progresso (ui/telas/progresso.dart)
  function telaProgresso() {
    const total = E.veiculos.length;
    const concl = E.veiculos.filter((v) => statusDe(v) === 'concluido').length;
    const pct = total ? Math.floor((concl * 100) / total) : 0;
    const hoje = agora().slice(0, 10);
    const feitasHoje = E.enviados + [...E.vist.values()].filter((v) => v.fim?.startsWith(hoje)).length;
    const andamento = [...E.vist.values()].filter((v) => v.estado === 'andamento').length;
    const graves = E.veiculos.filter((v) => (v.alertas ?? []).includes('pendencia_grave')).length;
    const porSec = {};
    for (const v of E.veiculos) {
      const s = (porSec[v.secretaria || '—'] ??= { total: 0, feitos: 0 });
      s.total++;
      if (statusDe(v) === 'concluido') s.feitos++;
    }
    return `${appbar('Progresso')}<div class="corpo-app"><div class="pad entrada">
      <div class="cartao" style="padding:18px"><div class="grande-pct">${pct}%</div><div class="barra-p"><span style="width:${pct}%"></span></div><div class="leg">${concl} de ${total} veículos vistoriados</div></div>
      <div class="numeros">${[['Feitas hoje neste celular', feitasHoje], ['Aguardando envio', pendentes()], ['Em andamento', andamento], ['Pendência grave', graves]].map(([r, n]) => `<div class="cartao"><b>${n}</b><span>${r}</span></div>`).join('')}</div>
      <div class="rotulo">Por secretaria</div>
      <div class="cartao" style="padding:6px 14px">${Object.entries(porSec).map(([s, x]) => `<div class="sec-l"><div class="lin"><span>${esc(s)}</span><b>${x.feitos}/${x.total}</b></div><div class="barra-p"><span style="width:${(x.feitos * 100) / x.total}%"></span></div></div>`).join('')}</div>
      <p class="leg" style="margin-top:12px">Os números do computador valem desde a última atualização da lista.</p>
    </div></div>`;
  }

  // ---- relatórios (ui/telas/relatorios.dart)
  function telaRelatorios(t) {
    if (!t.lista && !t.carregando) {
      t.carregando = true;
      pedir('GET', '/api/app/relatorios').then((j) => {
        t.lista = j.relatorios ?? [];
        t.carregando = false;
        if (topo() === t) desenhar();
      }).catch((e) => {
        t.carregando = false;
        t.lista = [];
        t.erro = e.message;
        if (topo() === t) desenhar();
      });
    }
    const emitido = (s) => {
      const d = new Date(String(s).replace(' ', 'T'));
      return Number.isNaN(+d) ? s : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    };
    return `${appbar('Relatórios')}<div class="corpo-app"><div class="pad entrada">
      ${t.carregando ? '<div class="carregando-app"><i class="fa-solid fa-circle-notch girando"></i></div>' : ''}
      ${t.erro ? `<div class="aviso erro">${esc(t.erro)}</div>` : ''}
      ${t.lista && !t.lista.length ? '<div class="vazio">Nenhum relatório emitido ainda. Os relatórios em PDF aparecem aqui depois que o computador recebe as vistorias.</div>' : ''}
      ${(t.lista ?? []).map((r, i) => `<button type="button" class="item" data-a="abrir-relatorio" data-i="${i}" style="margin-bottom:10px"><div class="lin"><i class="fa-solid fa-file-pdf" style="color:#c62828;font-size:22px"></i>
        <span class="chave" style="font-size:15px">${esc(r.referencia === 'geral' ? 'Relatório geral da frota' : r.referencia)}</span></div>
        <div class="local">${esc([r.marca_modelo, r.secretaria].filter(Boolean).join(' · '))}</div><div class="local">Nº ${esc(r.numero)} · ${esc(emitido(r.gerado_em))}</div></button>`).join('')}
    </div></div>`;
  }

  // ---- ajustes (ui/telas/ajustes.dart)
  function telaAjustes() {
    return `${appbar('Ajustes')}<div class="corpo-app"><div class="pad entrada">
      <div class="rotulo" style="margin-top:0">Computador</div>
      <div class="cartao" style="padding:12px 14px"><div><i class="fa-solid fa-lock" style="color:#16a34a"></i> Conectado com segurança</div>
        <div class="leg" style="margin-top:4px">${esc(E.par?.enderecos?.join(' · '))}</div>
        <div class="leg">Certificado ${esc(E.par?.digital?.slice(0, 16))}…</div></div>
      <div style="height:10px"></div>
      <button type="button" class="contorno" data-a="atualizar-lista"><i class="fa-solid fa-rotate"></i> Atualizar a lista de veículos</button>
      <div style="height:10px"></div>
      <button type="button" class="contorno" data-a="outro-computador"><i class="fa-solid fa-qrcode"></i> Conectar a outro computador</button>
      <p class="leg" style="margin-top:18px">Pharos · aplicativo de vistoria da frota</p>
    </div></div>`;
  }

  function sessaoExpirou() {
    E.usuario = null;
    E.token = null;
    E.enviando = null;
    trocar('login', { erro: new SessaoExpirada().message });
  }

  // ---------------------------------------------------------------- ações
  const acoes = {
    voltar,
    menu() {
      E.gaveta = true;
      desenhar();
    },
    'fechar-menu'() {
      E.gaveta = false;
      desenhar();
    },
    'ler-qr'() {
      ir('leitor');
    },
    async entrar() {
      const t = topo();
      const no = pilha.querySelector('.tela-app');
      t.matricula = no.querySelector('[name=matricula]').value;
      t.senha = no.querySelector('[name=senha]').value;
      t.ocupado = true;
      t.erro = null;
      desenhar();
      try {
        const j = await pedir('POST', '/api/app/login', { json: { matricula: t.matricula, senha: t.senha } });
        E.token = j.token;
        E.usuario = j.usuario;
        await baixarDados();
        inicio();
      } catch (e) {
        t.ocupado = false;
        t.erro = e.message;
        desenhar();
      }
    },
    'outro-computador'() {
      ir('pareamento', { trocando: true });
    },
    filtro(b) {
      E.filtro = b.dataset.v;
      desenhar();
    },
    'fora-da-lista'() {
      snack('Cadastro em campo: disponível no aplicativo real.');
    },
    veiculo(b) {
      const id = Number(b.dataset.id);
      ir('vistoria', { vid: id, passo: 'dados', etapa: 0, form: {}, itens: {} });
    },
    'ir-lista'() {
      trocar('lista');
    },
    relatorios() {
      E.gaveta = false;
      if (topo().tela !== 'relatorios') ir('relatorios');
      else desenhar();
    },
    progresso() {
      E.gaveta = false;
      if (topo().tela !== 'progresso') ir('progresso');
      else desenhar();
    },
    envio() {
      E.gaveta = false;
      if (topo().tela !== 'envio') ir('envio');
      else desenhar();
    },
    ajustes() {
      E.gaveta = false;
      ir('ajustes');
    },
    async sair() {
      E.gaveta = false;
      desenhar();
      const n = pendentes();
      if (await confirmar(n ? `Há ${n} vistoria(s) para enviar. Elas continuam salvas no celular. Sair?` : 'Sair?', 'Sair')) {
        E.usuario = null;
        E.token = null;
        trocar('login');
      }
    },
    escolha(b) {
      const t = topo();
      const campo = b.dataset.campo;
      let v = b.dataset.v;
      if (campo === 'tipo_vistoria') v = E.cfg.tipos_vistoria.find((x) => x.titulo === v).id;
      t.form[campo] = v;
      desenhar();
    },
    'item-na'(b) {
      const t = topo();
      t.itens.na = b.checked;
      desenhar();
    },
    item(b) {
      const t = topo();
      t.itens.na = false;
      t.itens[b.dataset.id] = b.dataset.v === '1';
      desenhar();
    },
    pendencia(b) {
      const t = topo();
      t.form.pendencia_grave = b.getAttribute('aria-checked') === 'true' ? 'Não' : 'Sim';
      desenhar();
    },
    'salvar-dados'() {
      const t = topo();
      const v = veiculo(t.vid);
      let vi = E.vist.get(t.vid);
      const d = { ...(vi?.dados ?? { tipo_vistoria: 'periodica', categoria: MAQUINAS.test(v.tipo) ? 'Máquina' : 'Veículo', local_visto: v.local_cadastro ?? '' }), ...t.form };
      const itens = { ...(vi?.itens ?? {}), ...t.itens };
      const erro = (() => {
        if (!E.cfg.situacoes.includes(d.situacao)) return 'Escolha a situação aparente.';
        if (d.situacao === 'Não localizado') return null;
        if (d.farois_funcionando === 'Não' && !String(d.farois_problema ?? '').trim()) return 'Descreva o problema dos faróis/lanternas.';
        const km = String(d.odometro ?? '').trim().replace(/\s*(km|hs?|horas)\.?$/i, '');
        if (km && !/^\d{1,3}(\.\d{3})+(,\d+)?$|^\d+([.,]\d+)?$/.test(km)) return 'Hodômetro/horímetro: digite apenas números.';
        if (!itens.na && E.cfg.itens.some((i) => typeof itens[i.id] !== 'boolean')) return 'Responda os itens de segurança: Possui, Não possui ou Não se aplica.';
        if (d.pendencia_grave === 'Sim' && !String(d.pendencia_grave_motivo ?? '').trim()) return 'Descreva a pendência grave.';
        return null;
      })();
      if (erro) {
        t.erro = erro;
        desenhar();
        pilha.querySelector('.corpo-app').scrollTop = 1e6;
        return;
      }
      if (d.odometro) d.odometro = String(d.odometro).trim().replace(/\s*(km|hs?|horas)\.?$/i, '').replace(/^(\d{1,3}(\.\d{3})+)(,\d+)?$/, (m) => m.replace(/\./g, ''));
      vi ??= novaVistoria(v);
      if (vi.estado !== 'andamento') vi.estado = 'andamento';
      vi.dados = d;
      vi.itens = itens.na ? { na: true } : Object.fromEntries(E.cfg.itens.map((i) => [i.id, itens[i.id]]));
      t.form = {};
      t.itens = {};
      t.erro = null;
      proximaPendente(t, vi);
      desenhar('entra');
    },
    'ver-revisao'() {
      topo().passo = 'revisao';
      desenhar('entra');
    },
    async descartar() {
      const t = topo();
      if (!(await confirmar('Descartar esta vistoria? Os dados e as fotos dela serão apagados deste celular.', 'Descartar'))) return;
      E.vist.delete(t.vid);
      voltar();
    },
    camera() {
      const t = topo();
      abrirCamera(t, E.vist.get(t.vid));
    },
    async 'salvar-foto'() {
      const t = topo();
      const vi = E.vist.get(t.vid);
      await guardarRascunho(t, vi);
      avancar(t, vi);
    },
    async 'salvar-outra'() {
      const t = topo();
      const vi = E.vist.get(t.vid);
      await guardarRascunho(t, vi);
      desenhar();
      abrirCamera(t, vi);
    },
    'descartar-foto'() {
      topo().rascunho = null;
      desenhar();
    },
    async 'apagar-foto'(b) {
      if (!(await confirmar('Apagar esta foto?', 'Apagar'))) return;
      const t = topo();
      const vi = E.vist.get(t.vid);
      vi.fotos = vi.fotos.filter((f) => f.uuid !== b.dataset.uuid);
      desenhar();
    },
    avancar() {
      const t = topo();
      avancar(t, E.vist.get(t.vid));
    },
    'sem-avarias'() {
      const t = topo();
      const vi = E.vist.get(t.vid);
      vi.sem_avarias = true;
      avancar(t, vi);
    },
    async pular() {
      const t = topo();
      const vi = E.vist.get(t.vid);
      const e = statusEtapas(vi)[t.etapa];
      if (!(await confirmar(`Pular: ${e.titulo}?`, 'Pular'))) return;
      vi.puladas = [...new Set([...vi.puladas, e.id])];
      snack('Etapa pulada.');
      avancar(t, vi);
    },
    pausar() {
      const t = topo();
      t.passo = 'dados';
      t.rascunho = null;
      desenhar('volta');
    },
    'ir-etapa'(b) {
      const t = topo();
      const vi = E.vist.get(t.vid);
      const e = statusEtapas(vi)[Number(b.dataset.i)];
      vi.puladas = vi.puladas.filter((p) => p !== e.id);
      if (e.avarias) vi.sem_avarias = false;
      t.passo = 'foto';
      t.etapa = Number(b.dataset.i);
      desenhar('entra');
    },
    concluir() {
      const t = topo();
      const vi = E.vist.get(t.vid);
      t.passo = vi.estado === 'concluida' ? 'fim' : 'assinatura';
      t.erro = null;
      desenhar('entra');
    },
    'voltar-revisao'() {
      topo().passo = 'revisao';
      desenhar('volta');
    },
    'sem-responsavel'(b) {
      const t = topo();
      t.ass.sem = b.checked;
      desenhar();
    },
    limpar(b) {
      const tr = tracos[b.dataset.ass];
      tr.canvas.getContext('2d').clearRect(0, 0, tr.canvas.width, tr.canvas.height);
      tr.feito = false;
    },
    assinar() {
      const t = topo();
      const vi = E.vist.get(t.vid);
      const a = t.ass;
      const png = (papel) => tracos[papel].canvas.toDataURL('image/png').split(',')[1];
      t.erro = !tracos.vistoriador?.feito ? 'Falta a sua assinatura.'
        : a.sem && !a.motivo.trim() ? 'Diga por que não há quem assine.'
        : !a.sem && !a.nome.trim() ? 'Informe o nome de quem acompanhou.'
        : !a.sem && !tracos.responsavel?.feito ? 'Falta a assinatura de quem acompanhou.' : null;
      if (t.erro) return desenhar();
      vi.assinaturas = a.sem
        ? { vistoriador: png('vistoriador'), sem_responsavel: a.motivo.trim() }
        : { vistoriador: png('vistoriador'), responsavel: { nome: a.nome.trim(), matricula: a.matricula.trim(), imagem: png('responsavel') } };
      vi.fim = agora();
      vi.estado = 'concluida';
      t.passo = 'fim';
      desenhar('entra');
    },
    proximo() {
      trocar('lista');
    },
    enviar() {
      enviarTodas();
    },
    exportar() {
      snack('Exportar arquivo: disponível no aplicativo real.');
    },
    async 'atualizar-lista'() {
      try {
        await baixarDados();
        snack('Lista atualizada.');
      } catch (e) {
        if (e instanceof SessaoExpirada) return sessaoExpirou();
        snack(e.message);
      }
    },
    async 'abrir-relatorio'(b) {
      const r = topo().lista[Number(b.dataset.i)];
      const janela = window.open('', '_blank');
      const resp = await rede('GET', r.url, { token: E.token });
      const url = URL.createObjectURL(new Blob([resp.corpo], { type: 'application/pdf' }));
      if (janela) janela.location = url;
      else location.assign(url);
    },
  };

  tela.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || !tela.contains(b) || b.disabled) return;
    if (b.tagName === 'INPUT' && b.type === 'checkbox') return; // tratado no change
    e.preventDefault();
    acoes[b.dataset.a]?.(b);
  });
  tela.addEventListener('change', (e) => {
    const b = e.target.closest('input[type=checkbox][data-a]');
    if (b) acoes[b.dataset.a]?.(b);
  });
  tela.addEventListener('input', (e) => {
    const t = topo();
    const alvo = e.target;
    if (alvo.dataset.campo) t.form[alvo.dataset.campo] = alvo.value;
    if (alvo.dataset.assCampo) t.ass[alvo.dataset.assCampo] = alvo.value;
    if (alvo.hasAttribute('data-a-legenda') && t.rascunho) t.rascunho.legenda = alvo.value;
    if (t.tela === 'login') t[alvo.name] = alvo.value;
  });

  // ---------------------------------------------------------------- tamanho e ajudas para o guia
  function ajustarEscala() {
    const disponivel = suporte.parentElement.clientHeight - 40;
    const escala = Math.min(1, disponivel / 826);
    aparelho.style.transform = `scale(${escala})`;
    suporte.style.width = `${384 * escala}px`;
    suporte.style.height = `${800 * escala}px`;
  }
  addEventListener('resize', ajustarEscala);
  requestAnimationFrame(ajustarEscala);

  inicio();

  return {
    aoMudar: (f) => ouvintes.add(f),
    raiz: tela,
    estado() {
      const t = topo();
      const vi = t?.vid != null ? E.vist.get(t.vid) : null;
      return {
        tela: E.camera ? 'camera' : t?.tela, passo: t?.passo, etapa: t?.etapa, rascunho: !!t?.rascunho, pareado: !!E.par, logado: !!E.usuario,
        vistoria: vi && { estado: vi.estado, fotos: vi.fotos.length, situacao: vi.dados.situacao },
        temVistoria: E.vist.size > 0, pendentes: pendentes(), enviados: E.enviados, enviando: !!E.enviando, gaveta: E.gaveta,
        etapas: vi ? statusEtapas(vi).map((e) => e.status) : [], assinou: !!tracos.vistoriador?.feito,
      };
    },
    sugerido() {
      return E.veiculos.find((v) => /cronos/i.test(v.marca_modelo) && v.situacao_cadastro === 'Em uso' && statusDe(v) === 'pendente') ?? E.veiculos[0];
    },
    preencherLogin(matricula, senha) {
      const t = topo();
      if (t.tela !== 'login') return;
      t.matricula = matricula;
      t.senha = senha;
      desenhar();
    },
    preencherDados() {
      const t = topo();
      if (t.tela !== 'vistoria' || t.passo !== 'dados') return;
      Object.assign(t.form, { situacao: 'Em uso', plotado: 'Sim', placa_legivel: 'Sim', parabrisa_quebrado: 'Não', farois_funcionando: 'Sim', odometro: t.form.odometro || '48250' });
      for (const i of E.cfg.itens) t.itens[i.id] = true;
      t.itens.na = false;
      desenhar();
      tela.querySelector('[data-a="salvar-dados"]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },
    assinarPorMim() {
      const t = topo();
      if (t.tela !== 'vistoria' || t.passo !== 'assinatura') return;
      t.ass.sem = true;
      t.ass.motivo = 'Veículo na garagem, sem motorista no momento';
      desenhar();
      const tr = tracos.vistoriador;
      const g = tr.canvas.getContext('2d');
      const w = tr.canvas.clientWidth;
      g.beginPath();
      for (let x = 0; x <= 1; x += 0.01) {
        const px = 30 + x * (w - 90);
        const py = 100 + Math.sin(x * 14) * 18 * (1 - x * 0.6) - x * 22;
        x ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.stroke();
      tr.feito = true;
      avisar();
    },
  };
}
