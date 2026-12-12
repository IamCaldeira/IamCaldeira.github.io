// O que a câmera do celular "vê" em cada etapa da vistoria. As cenas são desenhadas com os dados do veículo
// escolhido (placa, patrimônio, chassi e o hodômetro digitado), para a foto bater com o cadastro.
// Se existir celular/cenas/<etapa>.jpg, a foto de verdade é usada no lugar do desenho.

export const LARGURA = 960;
export const ALTURA = 1280; // 3:4 em pé, como a câmera do celular

const fotos = new Map();

function carregarFoto(etapa) {
  if (!fotos.has(etapa)) {
    fotos.set(etapa, new Promise((ok) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => ok(null);
      img.src = `celular/cenas/${etapa}.jpg`;
    }));
  }
  return fotos.get(etapa);
}

/** Cena pronta para a câmera: um canvas 960x1280. */
export async function cena(etapa, veiculo, dados, seq = 1) {
  const c = document.createElement('canvas');
  c.width = LARGURA;
  c.height = ALTURA;
  const g = c.getContext('2d');
  const foto = await carregarFoto(etapa);
  if (foto) {
    // foto deitada: preenche o quadro em pé sem distorcer
    const e = Math.max(LARGURA / foto.width, ALTURA / foto.height);
    g.drawImage(foto, (LARGURA - foto.width * e) / 2, (ALTURA - foto.height * e) / 2, foto.width * e, foto.height * e);
  } else {
    const r = aleatorio(`${veiculo.chave}${etapa}${seq}`);
    (DESENHOS[etapa] ?? DESENHOS.frente)(g, veiculo, dados, r, seq);
  }
  acabamento(g, aleatorio(`${etapa}${seq}grão`));
  return c;
}

// ---------------------------------------------------------------- utilidades
function aleatorio(semente) {
  let h = 2166136261;
  for (const ch of semente) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function caixa(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function grad(g, x0, y0, x1, y1, ...cores) {
  const d = g.createLinearGradient(x0, y0, x1, y1);
  cores.forEach((c, i) => d.addColorStop(i / (cores.length - 1), c));
  return d;
}

/** Grão de sensor, vinheta e leve desfoque de lente: o desenho deixa de parecer vetor. */
function acabamento(g, r) {
  const { width: w, height: h } = g.canvas;
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 16;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const v = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,.38)');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
}

function corDoVeiculo(v) {
  const m = `${v.tipo} ${v.marca_modelo}`.toLowerCase();
  if (/escolar|ônibus|volare/.test(m)) return ['#f6c21c', '#d39b06'];
  if (/trator|massey|caterpillar|jcb|retro|motoniv/.test(m)) return ['#f2b01e', '#c4840a'];
  if (/hilux|strada|delivery|caminh/.test(m)) return ['#f4f5f6', '#b9bec6'];
  if (/onix|spin|gol/.test(m)) return ['#d7dbe0', '#8d949e'];
  return ['#f7f8f9', '#bcc2ca']; // branco da frota
}

function formato(v) {
  const t = `${v.tipo}`.toLowerCase();
  if (/ônibus|micro|van|ambul/.test(t)) return 'alto';
  if (/caminh|trator|retro|motoniv|pá|escav|rolo/.test(t)) return 'pesado';
  return 'sedan';
}

function garagem(g, chao) {
  g.fillStyle = grad(g, 0, 0, 0, chao, '#c9ccd0', '#b3b7bc');
  g.fillRect(0, 0, LARGURA, chao);
  g.fillStyle = 'rgba(255,255,255,.18)';
  for (let x = 0; x < LARGURA; x += 240) g.fillRect(x, 0, 6, chao); // juntas do concreto
  g.fillStyle = '#2c6e49'; // faixa verde da parede da garagem
  g.fillRect(0, chao - 210, LARGURA, 18);
  g.fillStyle = grad(g, 0, chao, 0, ALTURA, '#7d7f82', '#55575a');
  g.fillRect(0, chao, LARGURA, ALTURA - chao);
  g.strokeStyle = 'rgba(255,255,255,.55)';
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(-40, ALTURA);
  g.lineTo(150, chao);
  g.moveTo(LARGURA + 40, ALTURA);
  g.lineTo(LARGURA - 150, chao);
  g.stroke();
}

function placaMercosul(g, x, y, w, texto) {
  const h = w / 3.08;
  caixa(g, x, y, w, h, w * 0.03);
  g.fillStyle = '#fbfbfb';
  g.fill();
  g.lineWidth = w * 0.012;
  g.strokeStyle = '#1b1b1b';
  g.stroke();
  g.fillStyle = '#0a3b9c';
  g.fillRect(x + w * 0.012, y + w * 0.012, w * 0.976, h * 0.22);
  g.fillStyle = '#fff';
  g.font = `700 ${h * 0.13}px Inter, Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('BRASIL', x + w / 2, y + h * 0.13);
  g.fillStyle = '#18a84b';
  g.fillRect(x + w * 0.86, y + h * 0.06, w * 0.08, h * 0.13);
  g.fillStyle = '#111';
  g.font = `800 ${h * 0.56}px 'Arial Narrow', 'Roboto Condensed', Arial, sans-serif`;
  g.fillText(texto || 'SEM PLACA', x + w / 2, y + h * 0.63, w * 0.9);
}

function plaqueta(g, x, y, w, patrimonio) {
  const h = w * 0.36;
  caixa(g, x, y, w, h, 8);
  g.fillStyle = grad(g, x, y, x + w, y + h, '#e9ecef', '#b9bfc6', '#eef0f2');
  g.fill();
  g.strokeStyle = '#8a9098';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = '#20252b';
  g.textAlign = 'center';
  g.font = `700 ${h * 0.14}px Inter, Arial, sans-serif`;
  g.fillText('PREFEITURA MUNICIPAL DE CALDEIRA DE MINAS', x + w / 2, y + h * 0.24, w * 0.92);
  g.font = `600 ${h * 0.12}px Inter, Arial, sans-serif`;
  g.fillText('PATRIMÔNIO', x + w / 2, y + h * 0.48);
  g.font = `800 ${h * 0.3}px Consolas, monospace`;
  g.fillText(patrimonio || '—', x + w / 2, y + h * 0.76);
}

// ---------------------------------------------------------------- veículo inteiro
function rodaFrente(g, x, y, w, h) {
  caixa(g, x, y, w, h, w * 0.25);
  g.fillStyle = '#151618';
  g.fill();
}

function frenteOuTraseira(g, v, _d, r, _s, traseira) {
  const chao = 930; // a linha do chão da moldura (proporção 1,25) cai em y≈940
  garagem(g, chao - 120);
  const [cor, sombra] = corDoVeiculo(v);
  const tipo = formato(v);
  const larg = tipo === 'sedan' ? 760 : 800;
  const alt = tipo === 'sedan' ? 430 : tipo === 'alto' ? 640 : 560;
  const x = (LARGURA - larg) / 2 + (r() - 0.5) * 20;
  const base = chao + 10;
  g.fillStyle = 'rgba(0,0,0,.45)';
  g.beginPath();
  g.ellipse(LARGURA / 2, base + 8, larg * 0.56, 34, 0, 0, Math.PI * 2);
  g.fill();
  rodaFrente(g, x + 40, base - 120, 120, 130);
  rodaFrente(g, x + larg - 160, base - 120, 120, 130);
  const topo = base - alt;
  // carroceria
  g.beginPath();
  if (tipo === 'sedan') {
    g.moveTo(x, base - 70);
    g.lineTo(x + 10, topo + 190);
    g.quadraticCurveTo(x + 40, topo + 150, x + 120, topo + 140);
    g.lineTo(x + 190, topo + 20);
    g.quadraticCurveTo(x + larg / 2, topo - 8, x + larg - 190, topo + 20);
    g.lineTo(x + larg - 120, topo + 140);
    g.quadraticCurveTo(x + larg - 40, topo + 150, x + larg - 10, topo + 190);
    g.lineTo(x + larg, base - 70);
  } else {
    g.roundRect(x, topo, larg, alt - 70, [70, 70, 18, 18]);
  }
  g.closePath();
  g.fillStyle = grad(g, x, topo, x + larg, base, cor, sombra, cor);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,.25)';
  g.lineWidth = 3;
  g.stroke();
  // vidro
  g.beginPath();
  if (tipo === 'sedan') {
    g.moveTo(x + 150, topo + 138);
    g.lineTo(x + 212, topo + 38);
    g.quadraticCurveTo(x + larg / 2, topo + 20, x + larg - 212, topo + 38);
    g.lineTo(x + larg - 150, topo + 138);
  } else {
    g.roundRect(x + 50, topo + 40, larg - 100, alt * 0.36, 30);
  }
  g.closePath();
  g.fillStyle = grad(g, 0, topo, 0, topo + 200, '#5f7387', '#1f2a36');
  g.fill();
  g.fillStyle = 'rgba(255,255,255,.12)';
  g.fillRect(x + larg * 0.32, topo + 40, 50, 90);
  // faróis / lanternas, grade, para-choque
  const yl = base - 250;
  for (const lx of [x + 40, x + larg - 200]) {
    caixa(g, lx, yl, 160, 52, 22);
    g.fillStyle = traseira ? grad(g, lx, yl, lx, yl + 52, '#d0202a', '#7c0d12') : grad(g, lx, yl, lx, yl + 52, '#f8fbff', '#9fb3c6');
    g.fill();
  }
  if (!traseira) {
    caixa(g, x + larg / 2 - 150, yl + 70, 300, 70, 16);
    g.fillStyle = '#1d1f22';
    g.fill();
    g.fillStyle = '#9aa0a8';
    g.fillRect(x + larg / 2 - 26, yl + 92, 52, 22);
  }
  caixa(g, x - 6, base - 110, larg + 12, 52, 20);
  g.fillStyle = grad(g, 0, base - 110, 0, base - 58, sombra, '#55595f');
  g.fill();
  placaMercosul(g, LARGURA / 2 - 140, traseira ? base - 300 : base - 140, 280, v.placa);
  if (tipo !== 'sedan' && /ambul/i.test(v.tipo)) {
    g.fillStyle = '#d0202a';
    g.font = '800 70px Inter, Arial';
    g.textAlign = 'center';
    g.fillText(traseira ? 'AMBULÂNCIA' : 'ƎIƆNÂLUBMA', LARGURA / 2, topo + alt * 0.5);
  }
}

function lateral(g, v, _d, r, _s, direita) {
  if (direita) {
    g.save();
    g.translate(LARGURA, 0);
    g.scale(-1, 1);
  }
  const chao = 780; // moldura 2,2: chão em y≈811
  garagem(g, chao - 140);
  const [cor, sombra] = corDoVeiculo(v);
  const tipo = formato(v);
  const larg = 880;
  const x = (LARGURA - larg) / 2 + (r() - 0.5) * 16;
  const base = chao + 30;
  const alt = tipo === 'sedan' ? 300 : tipo === 'alto' ? 430 : 380;
  const topo = base - alt;
  g.fillStyle = 'rgba(0,0,0,.42)';
  g.beginPath();
  g.ellipse(LARGURA / 2, base + 4, larg * 0.5, 22, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  if (tipo === 'sedan') {
    g.moveTo(x, base - 70);
    g.lineTo(x + 6, topo + 150);
    g.quadraticCurveTo(x + 20, topo + 118, x + 180, topo + 108);
    g.lineTo(x + 300, topo + 10);
    g.lineTo(x + 610, topo + 6);
    g.lineTo(x + 740, topo + 100);
    g.quadraticCurveTo(x + larg - 10, topo + 115, x + larg, topo + 160);
    g.lineTo(x + larg, base - 70);
  } else {
    g.roundRect(x, topo, larg, alt - 60, [50, 26, 14, 14]);
  }
  g.closePath();
  g.fillStyle = grad(g, 0, topo, 0, base, cor, cor, sombra);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,.25)';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = grad(g, 0, topo, 0, topo + 120, '#64798e', '#1e2935');
  if (tipo === 'sedan') {
    g.beginPath();
    g.moveTo(x + 210, topo + 104);
    g.lineTo(x + 312, topo + 24);
    g.lineTo(x + 600, topo + 22);
    g.lineTo(x + 706, topo + 100);
    g.closePath();
    g.fill();
    g.fillStyle = cor;
    g.fillRect(x + 452, topo + 20, 16, 86);
  } else {
    for (let i = 0; i < 5; i++) {
      caixa(g, x + 70 + i * 160, topo + 34, 130, alt * 0.3, 12);
      g.fill();
    }
  }
  g.strokeStyle = 'rgba(0,0,0,.3)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x + 210, base - 70);
  g.lineTo(x + 210, topo + 112);
  g.moveTo(x + 460, base - 70);
  g.lineTo(x + 460, topo + 112);
  g.stroke();
  const raio = tipo === 'pesado' ? 105 : 78;
  for (const cx of [x + 170, x + larg - 170]) {
    g.fillStyle = '#121315';
    g.beginPath();
    g.arc(cx, base - 40, raio + 6, Math.PI, 0);
    g.fill();
    g.beginPath();
    g.arc(cx, base - 40, raio, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = grad(g, cx - 50, base - 90, cx + 50, base + 10, '#d9dde2', '#6d737b');
    g.beginPath();
    g.arc(cx, base - 40, raio * 0.58, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2a2d31';
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.3;
      g.beginPath();
      g.ellipse(cx + Math.cos(a) * raio * 0.33, base - 40 + Math.sin(a) * raio * 0.33, 10, 20, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (direita) g.restore();
}

// ---------------------------------------------------------------- detalhes
function placaEPatrimonio(g, v, _d, r) {
  g.fillStyle = grad(g, 0, 0, 0, ALTURA, '#e9ecef', '#c5cad0');
  g.fillRect(0, 0, LARGURA, ALTURA);
  g.save();
  g.translate(LARGURA / 2, ALTURA / 2);
  g.rotate((r() - 0.5) * 0.04);
  if (v.placa) placaMercosul(g, -410, -110, 820, v.placa);
  plaqueta(g, -200, v.placa ? 190 : -70, 400, v.patrimonio);
  g.restore();
}

function chassi(g, v, _d, r) {
  g.fillStyle = grad(g, 0, 0, LARGURA, ALTURA, '#8d939b', '#5f656d', '#9aa1a9');
  g.fillRect(0, 0, LARGURA, ALTURA);
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(255,255,255,${r() * 0.06})`;
    g.fillRect(r() * LARGURA, r() * ALTURA, r() * 300, 2);
  }
  caixa(g, 60, ALTURA / 2 - 110, LARGURA - 120, 220, 14);
  g.fillStyle = grad(g, 0, ALTURA / 2 - 110, 0, ALTURA / 2 + 110, '#c4c9cf', '#9ea4ab');
  g.fill();
  g.font = "700 74px Consolas, 'Courier New', monospace";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,.55)';
  g.fillText(v.chassi || 'SEM NÚMERO', LARGURA / 2 + 2, ALTURA / 2 + 3, LARGURA - 180);
  g.fillStyle = '#3b4047';
  g.fillText(v.chassi || 'SEM NÚMERO', LARGURA / 2, ALTURA / 2, LARGURA - 180);
}

function painel(g, _v, d) {
  g.fillStyle = grad(g, 0, 0, 0, ALTURA, '#1a1c1f', '#0c0d0f');
  g.fillRect(0, 0, LARGURA, ALTURA);
  caixa(g, 80, 360, LARGURA - 160, 560, 120);
  g.fillStyle = '#060708';
  g.fill();
  for (const [cx, rotulo, maximo] of [[300, 'km/h', 220], [660, 'x1000 rpm', 7]]) {
    g.strokeStyle = '#2b2e33';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(cx, 600, 165, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#e8eef5';
    g.lineWidth = 4;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 140, 600 + Math.sin(a) * 140);
      g.lineTo(cx + Math.cos(a) * 160, 600 + Math.sin(a) * 160);
      g.stroke();
    }
    g.fillStyle = '#9fb3c8';
    g.font = '600 26px Inter, Arial';
    g.textAlign = 'center';
    g.fillText(rotulo, cx, 680);
    g.fillText(String(maximo), cx + 105, 700);
    g.strokeStyle = '#ff5a36';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(cx, 600);
    g.lineTo(cx + Math.cos(Math.PI * 0.8) * 130, 600 + Math.sin(Math.PI * 0.8) * 130);
    g.stroke();
  }
  const km = String(d?.odometro || '48250').replace(/\D/g, '') || '0';
  caixa(g, 330, 790, 300, 70, 10);
  g.fillStyle = '#0f2230';
  g.fill();
  g.fillStyle = '#7fe0ff';
  g.font = '700 46px Consolas, monospace';
  g.textAlign = 'center';
  g.fillText(`${Number(km).toLocaleString('pt-BR')} km`, LARGURA / 2, 840, 280);
}

function interior(g) {
  g.fillStyle = grad(g, 0, 0, 0, ALTURA, '#4a4f56', '#1c1e21');
  g.fillRect(0, 0, LARGURA, ALTURA);
  g.fillStyle = '#d9dde2';
  g.fillRect(0, 0, LARGURA, 260); // vidro
  for (const [x, w] of [[120, 300], [540, 300]]) {
    caixa(g, x, 520, w, 520, 60);
    g.fillStyle = grad(g, x, 520, x + w, 1040, '#2a2c30', '#151618');
    g.fill();
    caixa(g, x + 70, 420, w - 140, 120, 40);
    g.fill();
  }
  g.strokeStyle = '#0f1012';
  g.lineWidth = 40;
  g.beginPath();
  g.arc(300, 520, 170, Math.PI * 1.05, Math.PI * 1.95);
  g.stroke();
}

function pneu(g, _v, _d, r, seq) {
  g.fillStyle = grad(g, 0, 0, 0, ALTURA, '#9aa0a6', '#6d7176');
  g.fillRect(0, 0, LARGURA, ALTURA);
  const cx = LARGURA / 2 + (seq % 2 ? -10 : 14);
  const cy = ALTURA / 2;
  g.fillStyle = '#141517';
  g.beginPath();
  g.arc(cx, cy, 400, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e2e5e8';
  g.font = '700 34px Inter, Arial';
  g.textAlign = 'center';
  g.save();
  g.translate(cx, cy);
  g.rotate(-0.9 + r() * 0.2);
  g.fillText('185/65 R15  88H', 0, -335);
  g.restore();
  g.fillStyle = grad(g, cx - 250, cy - 250, cx + 250, cy + 250, '#eef1f4', '#8e959d', '#d4d8dd');
  g.beginPath();
  g.arc(cx, cy, 250, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2b2e32';
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    g.beginPath();
    g.ellipse(cx + Math.cos(a) * 140, cy + Math.sin(a) * 140, 40, 92, a + Math.PI / 2, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#555b62';
  g.beginPath();
  g.arc(cx, cy, 52, 0, Math.PI * 2);
  g.fill();
}

function avaria(g, v, d, r, seq) {
  const [cor, sombra] = corDoVeiculo(v);
  g.fillStyle = grad(g, 0, 0, LARGURA, ALTURA, cor, sombra);
  g.fillRect(0, 0, LARGURA, ALTURA);
  g.strokeStyle = 'rgba(0,0,0,.25)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, 820);
  g.bezierCurveTo(300, 790, 600, 800, LARGURA, 840);
  g.stroke();
  g.strokeStyle = 'rgba(90,90,90,.75)';
  for (let i = 0; i < 7 + seq * 3; i++) {
    g.lineWidth = 1 + r() * 3;
    const x = 240 + r() * 420;
    const y = 520 + r() * 220;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 120 + r() * 160, y - 30 + r() * 60);
    g.stroke();
  }
}

function motor(g) {
  g.fillStyle = grad(g, 0, 0, 0, ALTURA, '#2a2d31', '#121315');
  g.fillRect(0, 0, LARGURA, ALTURA);
  caixa(g, 200, 430, 560, 360, 40);
  g.fillStyle = grad(g, 200, 430, 760, 790, '#4b5057', '#26292d');
  g.fill();
  g.fillStyle = '#b81f2a';
  g.font = '800 70px Inter, Arial';
  g.textAlign = 'center';
  g.fillText('1.3', LARGURA / 2, 630);
  caixa(g, 90, 300, 160, 220, 24);
  g.fillStyle = 'rgba(230,230,210,.75)';
  g.fill();
  g.fillStyle = '#f3c614';
  g.beginPath();
  g.arc(800, 360, 46, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#0c0d0f';
  g.lineWidth = 26;
  g.beginPath();
  g.moveTo(150, 900);
  g.bezierCurveTo(400, 980, 600, 860, 860, 960);
  g.stroke();
}

const DESENHOS = {
  frente: (g, v, d, r, s) => frenteOuTraseira(g, v, d, r, s, false),
  traseira: (g, v, d, r, s) => frenteOuTraseira(g, v, d, r, s, true),
  lateral_esquerda: (g, v, d, r, s) => lateral(g, v, d, r, s, false),
  lateral_direita: (g, v, d, r, s) => lateral(g, v, d, r, s, true),
  placa_patrimonio: placaEPatrimonio,
  chassi_serie: chassi,
  painel,
  interior,
  pneus: pneu,
  avarias: avaria,
  motor,
};

// ---------------------------------------------------------------- moldura de enquadramento (ui/guia.dart)
export const GUIAS = {
  frente: [1.25, 'De frente, com o veículo inteiro entre os cantos', true],
  traseira: [1.25, 'De trás, com o veículo inteiro entre os cantos', true],
  lateral_esquerda: [2.2, 'Lado do motorista, frente do veículo à esquerda', true],
  lateral_direita: [2.2, 'Lado do passageiro, frente do veículo à direita', true],
  placa_patrimonio: [3.0, 'Placa ou plaqueta preenchendo o quadro', false],
  chassi_serie: [4.0, 'Número legível entre os cantos', false],
  painel: [2.0, 'Painel com o hodômetro aparecendo', false],
  interior: [1.3, 'Pela porta do motorista: volante e bancos', false],
  pneus: [1.0, 'Roda inteira entre os cantos', false],
  motor: [1.5, 'Capô aberto, motor inteiro no quadro', false],
};

export function pintarGuia(g, w, h, etapa) {
  const guia = GUIAS[etapa];
  if (!guia) return;
  let lq = w * 0.9;
  let aq = lq / guia[0];
  if (aq > h * 0.7) {
    aq = h * 0.7;
    lq = aq * guia[0];
  }
  const q = { l: (w - lq) / 2, t: (h - aq) / 2, r: (w + lq) / 2, b: (h + aq) / 2 };
  const braco = Math.min(lq, aq) * 0.18;
  const tracar = (desenho, cor) => {
    for (const [c, e] of [['rgba(0,0,0,.6)', 6], [cor, 3]]) {
      g.strokeStyle = c;
      g.lineWidth = e;
      g.stroke(desenho);
    }
  };
  const cantos = new Path2D();
  for (const [cx, cy, dx, dy] of [[q.l, q.t, 1, 1], [q.r, q.t, -1, 1], [q.r, q.b, -1, -1], [q.l, q.b, 1, -1]]) {
    cantos.moveTo(cx, cy + dy * braco);
    cantos.lineTo(cx, cy);
    cantos.lineTo(cx + dx * braco, cy);
  }
  tracar(cantos, '#fff');
  if (!guia[2]) return;
  const chao = q.b - braco * 0.35;
  const linha = new Path2D();
  for (let x = w * 0.03; x < w * 0.97; x += 18) {
    linha.moveTo(x, chao);
    linha.lineTo(Math.min(x + 10, w * 0.97), chao);
  }
  tracar(linha, '#ffb454');
  g.fillStyle = '#fff';
  g.font = '600 12px Inter, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'top';
  g.shadowColor = '#000';
  g.shadowBlur = 3;
  g.fillText('chão nesta linha', w / 2, chao + 6);
  g.shadowBlur = 0;
}
