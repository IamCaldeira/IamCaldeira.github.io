// Roda dentro do aplicativo, antes do app.js: liga o aplicativo ao "aparelho" do simulador.
// Rede (o Argos fictício), Wi-Fi, vibração e a câmera do Android para as fotos.
(() => {
  const sim = window.parent.__sim;
  if (!sim) return;
  window.__argosTeste = true; // expõe o estado do aplicativo para a câmera saber a unidade aberta

  // Cada aba do simulador tem o seu "celular": o banco do app (IndexedDB "argos") ganha um nome por aba,
  // para duas abas abertas ao mesmo tempo não mexerem uma na outra.
  const abrirBanco = indexedDB.open.bind(indexedDB);
  indexedDB.open = (nome, ...resto) => abrirBanco(nome === 'argos' ? sim.bancoDoApp : nome, ...resto);

  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async (entrada, opcoes = {}) => {
    const url = new URL(typeof entrada === 'string' ? entrada : entrada.url, location.href);
    if (url.origin === location.origin) return fetchOriginal(entrada, opcoes);
    return sim.celular.pedir(url, opcoes);
  };
  Object.defineProperty(navigator, 'onLine', { get: () => sim.aparelho.online(), configurable: true });
  navigator.vibrate = (padrao) => (sim.aparelho.vibrar(padrao), true);

  // <input type="file" capture>: no Android abre o aplicativo de câmera.
  const clicar = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type !== 'file') return clicar.call(this);
    sim.aparelho.fotografar().then((arquivo) => {
      if (!arquivo) return;
      const dt = new DataTransfer();
      dt.items.add(arquivo);
      this.files = dt.files;
      this.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  // Labels que envolvem o input de foto também abrem a câmera.
  document.addEventListener(
    'click',
    (e) => {
      const label = e.target.closest?.('label');
      const input = label?.querySelector('input[type=file]');
      if (!input || e.target === input) return;
      e.preventDefault();
      input.click();
    },
    true,
  );
  // Ao entrar numa unidade a tela volta ao topo, para a câmera aparecer inteira.
  document.addEventListener('DOMContentLoaded', () => {
    const vistoria = document.getElementById('telaVistoria');
    if (!vistoria) return;
    new MutationObserver(() => !vistoria.hidden && window.scrollTo(0, 0)).observe(vistoria, { attributes: true, attributeFilter: ['hidden'] });
  });
  sim.celular.carregou(window);
})();
