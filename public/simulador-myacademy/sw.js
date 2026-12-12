// Leva os pedidos da janela do MyAcademy (app/<sessão>/...) até o servidor Python da aba que a abriu.
// Cada aba do simulador tem uma sessão própria, então duas abas nunca se misturam.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const ESCOPO = new URL('./app/', self.location).pathname;

self.addEventListener('fetch', (evento) => {
  const url = new URL(evento.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(ESCOPO)) return;
  const [sessao, ...resto] = url.pathname.slice(ESCOPO.length).split('/');
  if (!sessao) return;
  evento.respondWith(encaminhar(evento.request, sessao, '/' + resto.join('/') + url.search));
});

async function encaminhar(pedido, sessao, caminho) {
  const cabecalhos = {};
  for (const [k, v] of pedido.headers) if (/^(range|content-type|accept)$/i.test(k)) cabecalhos[k] = v;
  const corpo = /^(GET|HEAD)$/.test(pedido.method) ? null : await pedido.arrayBuffer();
  const pagina = new URL('./', self.location).pathname;
  const janelas = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((j) =>
    [pagina, pagina + 'index.html'].includes(new URL(j.url).pathname),
  );
  for (const janela of janelas) {
    const resposta = await perguntar(janela, { sessao, metodo: pedido.method, caminho, cabecalhos, corpo });
    if (!resposta) continue;
    const saida = resposta.cabecalhos.filter(([k]) => !/^content-length$/i.test(k));
    const semCorpo = pedido.method === 'HEAD' || [204, 304].includes(resposta.status);
    return new Response(semCorpo ? null : resposta.corpo, { status: resposta.status, headers: saida });
  }
  return new Response('O simulador foi fechado. Recarregue a página.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

function perguntar(janela, dados) {
  return new Promise((ok) => {
    const canal = new MessageChannel();
    const espera = setTimeout(() => ok(null), 15000);
    canal.port1.onmessage = (m) => {
      clearTimeout(espera);
      ok(m.data);
    };
    janela.postMessage({ tipo: 'myacademy-pedido', ...dados }, [canal.port2]);
  });
}
