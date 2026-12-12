"""Ponte entre o navegador e o servidor original do Pharos (pacote pharos/), rodando no Pyodide.

O código do Pharos não muda. Aqui só se adapta o que o navegador não tem:
- sockets e threads: cada pedido HTTP chega como bytes e passa pelo próprio Atendente do Pharos
  (pharos.pedido.criar_handler);
- rede: o painel e o aplicativo do celular falam com este mesmo servidor, sem HTTPS de verdade.
A demonstração é montada pelas rotas reais: criação do administrador, importação da planilha da frota e
cadastro do vistoriador, como faria uma pessoa no painel.
"""
import io
import json
from http.cookies import SimpleCookie

from pharos.certificados import preparar_certificado_app
from pharos.contexto import Contexto
from pharos.pedido import criar_handler
from pharos.secretarias import sincronizar

SENHA = "Demonstracao2027"
ADMIN = {"nome": "Helena Martins", "matricula": "1001"}
VISTORIADOR = {"nome": "Rafael Souza", "matricula": "2001"}
IP = "192.168.137.1"

app = None
Atendente = None


class Socket:
    def __init__(self, dados):
        self.entrada = io.BytesIO(dados)
        self.saida = bytearray()

    def makefile(self, modo, *_, **__):
        return self.entrada

    def sendall(self, dados):
        self.saida += dados

    def settimeout(self, _):
        pass

    def setsockopt(self, *_):
        pass


class Servidor:
    server_name, server_port = "localhost", 8000


def bruto(metodo, caminho, cab, corpo=b""):
    cab = dict(cab)
    cab["Host"] = "localhost:8000"
    if corpo:
        cab["Content-Length"] = str(len(corpo))
    linhas = [f"{metodo} {caminho} HTTP/1.1"] + [f"{k}: {v}" for k, v in cab.items()] + ["Connection: close", "", ""]
    sock = Socket("\r\n".join(linhas).encode("utf-8") + corpo)
    Atendente(sock, (IP, 52000), Servidor())
    cabeca, _, resto = bytes(sock.saida).partition(b"\r\n\r\n")
    linhas = cabeca.decode("latin-1").split("\r\n")
    return int(linhas[0].split(" ")[1]), [ln.split(": ", 1) for ln in linhas[1:] if ": " in ln], resto


def pedir(metodo, caminho, cabecalhos_json, corpo):
    corpo = corpo.to_bytes() if hasattr(corpo, "to_bytes") else bytes(corpo or b"")
    status, cab, resto = bruto(metodo, caminho, json.loads(cabecalhos_json), corpo)
    return status, json.dumps(cab), resto


def json_api(metodo, caminho, dados=None, cookie=""):
    cab = {"Content-Type": "application/json"}
    if cookie:
        cab["Cookie"] = cookie
    status, cabecalhos, corpo = bruto(metodo, caminho, cab, json.dumps(dados or {}).encode("utf-8"))
    if status != 200:
        raise RuntimeError(f"{caminho}: {status} {corpo[:300]!r}")
    return cabecalhos, json.loads(corpo or b"{}")


def iniciar(dados="/home/pyodide/dados", web="/home/pyodide/web"):
    global app, Atendente
    app = Contexto(dados=dados, web=web)
    app.ips_fixos = [IP]
    app.log = lambda *a, **k: None
    with app.banco.tx():
        sincronizar(app.banco)
    app.app_ativo = bool(preparar_certificado_app(app))
    Atendente = criar_handler(app)


def preparar(planilha_csv):
    """Primeiro uso, pelas rotas do sistema: administrador, planilha da frota e vistoriador."""
    json_api("POST", "/api/setup", {**ADMIN, "senha": SENHA})
    cab, _ = json_api("POST", "/api/login", {"matricula": ADMIN["matricula"], "senha": SENHA})
    ck = SimpleCookie()
    for k, v in cab:
        if k.lower() == "set-cookie":
            ck.load(v)
    sessao = f"sid={ck['sid'].value}"
    status, _, corpo = bruto("POST", "/api/importar?nome=frota.csv", {"Cookie": sessao, "Content-Type": "text/csv"},
                             planilha_csv.encode("utf-8"))
    if status != 200:
        raise RuntimeError(f"importar: {status} {corpo[:300]!r}")
    json_api("POST", "/api/usuarios", {**VISTORIADOR, "perfil": "vistoriador", "senha": SENHA}, sessao)
    json_api("POST", "/api/logout", {}, sessao)
    return json.loads(corpo)


def pareamento():
    from pharos.rotas.paginas import texto_pareamento
    return texto_pareamento(app)


def banner():
    """O que o servidor.py escreve na janela preta ao abrir (pharos/principal.py)."""
    import contextlib
    from pharos import abertura
    saida = io.StringIO()
    with contextlib.redirect_stdout(saida):
        # o último quadro da animação de abertura.mostrar(), já colorido (StringIO não é console)
        print("\n" + "\n".join(abertura.linhas(cor=True)) + "\n")
        print("  Levantamento da Frota Municipal - Prefeitura de Caldeira de Minas")
        print("  " + "-" * 60)
        print(f"\n  Painel (neste PC):    http://localhost:{app.porta_http}")
        print(f"  Aplicativo (celular): https://{IP}:{app.porta_app}   (leia o QR Code do painel no aplicativo)")
        print(f"  Dados salvos em:      {app.dados}")
        print("\n  Deixe esta janela aberta durante o levantamento. Ctrl+C para encerrar.\n")
    return saida.getvalue()


def qr_svg(texto):
    """O QR Code que o painel mostra em "Conectar celular" (o mesmo da rota /qr.svg)."""
    import segno
    return segno.make(texto, error="m").svg_inline(scale=6, border=2)
