// Ponte do site do Argos com o simulador: os pedidos ao servidor ("./api/...") vão para o servidor
// que roda na página do simulador, e os downloads abrem no navegador desenhado em volta.
(() => {
  const sim = window.parent.__sim;
  if (!sim) return;
  const pasta = new URL('./', location.href).pathname;
  const doServidor = (url) => {
    if (url.origin !== location.origin || !url.pathname.startsWith(pasta)) return null;
    const resto = url.pathname.slice(pasta.length);
    return resto.startsWith('api/') ? `/${resto}${url.search}` : null;
  };
  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async (entrada, opcoes = {}) => {
    const url = new URL(typeof entrada === 'string' ? entrada : entrada.url, location.href);
    const caminho = doServidor(url);
    if (!caminho) return fetchOriginal(entrada, opcoes);
    let corpo = opcoes.body ?? null;
    if (corpo && typeof corpo !== 'string') corpo = new Uint8Array(await new Response(corpo).arrayBuffer());
    const r = await sim.web.pedir({ metodo: opcoes.method ?? 'GET', caminho, cabecalhos: opcoes.headers ?? {}, corpo });
    return new Response(r.status === 204 ? null : r.corpo, { status: r.status, headers: r.cabecalhos });
  };
  // Links para arquivos do servidor (relatórios, planilhas): o navegador do simulador abre ou baixa.
  document.addEventListener(
    'click',
    (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a || e.defaultPrevented) return;
      const url = new URL(a.href, location.href);
      const caminho = doServidor(url);
      if (caminho) {
        e.preventDefault();
        sim.web.abrirArquivo(caminho);
      } else if (a.target === '_blank' && url.origin === location.origin) {
        e.preventDefault();
        sim.web.novaAba(url.href);
      }
    },
    true,
  );
  window.open = (url) => (sim.web.novaAba(new URL(url, location.href).href), null);
  sim.web.carregou(window);
})();
