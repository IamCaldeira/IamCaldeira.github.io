"""Ponte entre o navegador e o myacademy.py original, rodando no Pyodide.

O myacademy.py é carregado como módulo, sem alterações. Aqui só se adapta o que o navegador não tem:
- threads: a varredura das pastas roda logo depois do pedido, no laço de eventos do Pyodide;
- sockets: cada pedido HTTP chega como bytes e passa pelo próprio Handler do MyAcademy.
Também prepara a demonstração: cadastra a pasta de cursos e cria um histórico fictício de estudo.
"""
import asyncio
import datetime
import io
import json
import random
import time

import myacademy as ma

PASTA = "/home/aluno/Cursos"

# ---------------------------------------------------------------- varredura sem threads
def agendar(lib_id):
    with ma._fila_lock:
        if lib_id not in ma._fila:
            ma._fila.append(lib_id)
    if not ma.ESTADO["ativo"]:
        ma.ESTADO.update(ativo=True, erro="", msg="Lendo pastas...")
        asyncio.get_event_loop().call_later(0.6, ma._trabalhar)


ma.agendar = agendar


# ---------------------------------------------------------------- pedidos HTTP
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
    server_name, server_port = "localhost", 8765


def pedir(metodo, caminho, cabecalhos_json, corpo):
    cab = json.loads(cabecalhos_json)
    corpo = corpo.to_bytes() if hasattr(corpo, "to_bytes") else bytes(corpo or b"")
    cab["Host"] = "localhost:8765"
    cab.pop("Origin", None)
    if corpo:
        cab["Content-Length"] = str(len(corpo))
    linhas = [f"{metodo} {caminho} HTTP/1.1"] + [f"{k}: {v}" for k, v in cab.items()] + ["Connection: close", "", ""]
    sock = Socket("\r\n".join(linhas).encode("latin-1", "replace") + corpo)
    ma.Handler(sock, ("127.0.0.1", 52000), Servidor())
    bruto = bytes(sock.saida)
    cabeca, _, resto = bruto.partition(b"\r\n\r\n")
    linhas = cabeca.decode("latin-1").split("\r\n")
    status = int(linhas[0].split(" ")[1])
    saida = [ln.split(": ", 1) for ln in linhas[1:] if ": " in ln]
    return status, json.dumps(saida), resto


# ---------------------------------------------------------------- demonstração
def preparar():
    """Cadastra a pasta e cria um histórico de quem já estuda há algumas semanas."""
    ma.iniciar_db()
    ma.ESTADO["ativo"] = True  # a varredura inicial roda aqui mesmo, antes do primeiro pedido
    lib_id, _ = ma.adicionar_biblioteca(PASTA, "Cursos")
    ma.ESTADO["ativo"] = False
    ma.processar(lib_id)
    c = ma.db()
    itens = c.execute("""SELECT i.id, i.pid, i.dur, i.tipo, cu.nome AS curso FROM itens i JOIN cursos cu ON cu.id=i.curso_id
        ORDER BY cu.ord, i.seq""").fetchall()
    agora = time.time()
    python = [i for i in itens if i["curso"] == "Python do zero"]
    sql = [i for i in itens if i["curso"] == "SQL na prática"]
    # Python: primeiras etapas concluídas, uma pela metade (é a que aparece em "Continuar")
    for n, it in enumerate(python[:6]):
        dur = it["dur"] or 0
        c.execute("INSERT OR REPLACE INTO progresso(pid,pos,dur,feito,atualizado) VALUES(?,?,?,?,?)",
                  (it["pid"], dur, dur, 1, agora - 86400 * (6 - n)))
    meio = next(i for i in python[6:] if i["tipo"] == "video")
    c.execute("INSERT OR REPLACE INTO progresso(pid,pos,dur,feito,atualizado) VALUES(?,?,?,?,?)",
              (meio["pid"], (meio["dur"] or 0) * 0.4, meio["dur"] or 0, 0, agora - 3600))
    for it in sql[:2]:
        c.execute("INSERT OR REPLACE INTO progresso(pid,pos,dur,feito,atualizado) VALUES(?,?,?,?,?)",
                  (it["pid"], it["dur"] or 0, it["dur"] or 0, 1, agora - 86400 * 3))
    # anotações e marcadores ligados ao momento do vídeo
    notas = [
        (python[0], 4.0, "Marcar Add python.exe to PATH antes de instalar.", 0),
        (python[2], 9.5, "type() mostra o tipo do valor.", 0),
        (python[2], 14.0, "", 1),
        (sql[0], 6.0, "WHERE filtra as linhas; ORDER BY vem depois.", 0),
    ]
    for it, t, texto, marcador in notas:
        c.execute("INSERT INTO notas(pid,t,texto,texto_norm,marcador,criado,atualizado) VALUES(?,?,?,?,?,?,?)",
                  (it["pid"], t, texto, ma.norm(texto), marcador, agora - 86400 * 2, agora - 86400 * 2))
    # histórico: estudo em 5 a 6 dias por semana nos últimos 4 meses, com uma sequência atual de 9 dias
    rnd = random.Random(7)
    hoje = datetime.date.today()
    pids = [i["pid"] for i in python[:7] + sql[:2]]
    for k in range(1, 120):
        dia = hoje - datetime.timedelta(days=k)
        if k > 9 and rnd.random() < 0.28:
            continue
        minutos = rnd.choice([12, 18, 25, 32, 35, 40, 45, 55, 70]) if k > 9 else rnd.choice([31, 34, 38, 42, 50])
        c.execute("INSERT OR REPLACE INTO estudo(dia,pid,seg) VALUES(?,?,?)", (dia.isoformat(), pids[k % len(pids)], minutos * 60))
    c.execute("INSERT OR REPLACE INTO estudo(dia,pid,seg) VALUES(?,?,?)", (hoje.isoformat(), meio["pid"], 14 * 60))
    c.commit()
    ma.fechar_db()


def banner():
    import os
    os.environ["COLUMNS"] = "62"  # a janela do terminal do simulador é estreita: o MyAcademy usa o banner empilhado
    buf = io.StringIO()
    import contextlib
    with contextlib.redirect_stdout(buf):
        ma.banner()
        print("=" * 56)
        print(" MyAcademy rodando em:", "http://localhost:8765")
        print(" Para encerrar, feche esta janela ou pressione Ctrl+C.")
        print("=" * 56)
    return buf.getvalue()
