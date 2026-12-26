// A pintura do minigolfe: cada mundo tem as suas cores, o seu chão e os seus enfeites. fundo() pinta o que fica
// parado, uma vez por buraco; vivos() pinta por cima, a cada quadro, tudo o que se mexe.
import { folha, mistura } from './arcade.js';
import { GOLFE, alcapao, ateBorda, molhado, naBorda, pas, portao, rolante } from './golfe-regras.js';

export const E = 3.4; // pontinhos por unidade do campo
const [W, H] = [GOLFE.largura * E, GOLFE.altura * E];
const VOLTA = Math.PI * 2;
const acaso = (i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;

const caminho = (c, p) => {
  c.beginPath();
  p.forEach(([x, y], i) => (i ? c.lineTo(x * E, y * E) : c.moveTo(x * E, y * E)));
  c.closePath();
};
const bola = (c, x, y, r, cor) => {
  c.fillStyle = cor;
  c.beginPath(); c.arc(x, y, Math.max(0, r), 0, VOLTA); c.fill();
};
const oval = (c, x, y, rx, ry, cor, giro = 0) => {
  c.fillStyle = cor;
  c.beginPath(); c.ellipse(x, y, rx, ry, giro, 0, VOLTA); c.fill();
};
const caixa = (c, x, y, w, h, r, cor) => {
  c.fillStyle = cor;
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
};
const forma = (c, cor, pontos) => {
  c.fillStyle = cor;
  c.beginPath();
  pontos.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
};
const traco = (c, cor, larg, pontos) => {
  c.strokeStyle = cor;
  c.lineWidth = larg;
  c.beginPath();
  pontos.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
};

// ---------- os enfeites, em volta do campo. s: o tamanho; i: qual é, para variar ----------

function flor(c, s, i) {
  for (let q = 0; q < 5; q++) bola(c, Math.cos(q * 1.257) * 5, Math.sin(q * 1.257) * 5, 3.4, ['#ffd76a', '#ff9fc4', '#ffffff'][i % 3]);
  bola(c, 0, 0, 3, '#f08a2c');
}
function pinheiro(c, s) {
  oval(c, 3, s * 0.52, s * 0.42, s * 0.13, 'rgba(60, 100, 140, 0.28)');
  c.fillStyle = '#7a5236';
  c.fillRect(-s * 0.07, s * 0.3, s * 0.14, s * 0.22);
  [[0.34, 0.44], [0.02, 0.36], [-0.28, 0.27]].forEach(([y, l]) => {
    forma(c, '#2f7d6b', [[0, s * (y - 0.42)], [s * l, s * y], [-s * l, s * y]]);
    forma(c, '#ffffff', [[0, s * (y - 0.42)], [s * l * 0.52, s * (y - 0.2)], [s * l * 0.16, s * (y - 0.24)], [-s * l * 0.1, s * (y - 0.17)], [-s * l * 0.52, s * (y - 0.2)]]);
  });
}
function pinguim(c, s) {
  oval(c, 2, s * 0.46, s * 0.32, s * 0.09, 'rgba(60, 100, 140, 0.28)');
  for (const l of [-1, 1]) oval(c, l * s * 0.13, s * 0.43, s * 0.12, s * 0.06, '#f5a02c');
  oval(c, 0, 0, s * 0.31, s * 0.44, '#23304a');
  for (const l of [-1, 1]) oval(c, l * s * 0.31, s * 0.05, s * 0.08, s * 0.23, '#23304a', l * -0.35);
  oval(c, 0, s * 0.1, s * 0.21, s * 0.31, '#ffffff');
  for (const l of [-1, 1]) {
    bola(c, l * s * 0.09, -s * 0.2, s * 0.08, '#ffffff');
    bola(c, l * s * 0.08, -s * 0.19, s * 0.04, '#101623');
  }
  forma(c, '#f5a02c', [[-s * 0.07, -s * 0.12], [s * 0.07, -s * 0.12], [0, -s * 0.02]]);
}
function bonecoDeNeve(c, s) {
  oval(c, 2, s * 0.46, s * 0.34, s * 0.09, 'rgba(60, 100, 140, 0.28)');
  bola(c, 0, s * 0.2, s * 0.29, '#cfe3f3');
  bola(c, -2, s * 0.18, s * 0.27, '#ffffff');
  bola(c, 0, -s * 0.2, s * 0.2, '#cfe3f3');
  bola(c, -1, -s * 0.21, s * 0.18, '#ffffff');
  caixa(c, -s * 0.2, -s * 0.09, s * 0.4, s * 0.09, 4, '#e5484d');
  for (const l of [-1, 1]) bola(c, l * s * 0.07, -s * 0.25, s * 0.03, '#23304a');
  forma(c, '#f5802c', [[0, -s * 0.21], [s * 0.2, -s * 0.17], [0, -s * 0.15]]);
}
function palmeira(c, s) {
  oval(c, 0, s * 0.36, s * 0.46, s * 0.17, '#f0d596');
  oval(c, 0, s * 0.33, s * 0.4, s * 0.12, '#f9e6b6');
  c.lineCap = 'round';
  c.strokeStyle = '#8a5a32';
  c.lineWidth = s * 0.09;
  c.beginPath(); c.moveTo(-s * 0.05, s * 0.33); c.quadraticCurveTo(-s * 0.1, 0, s * 0.06, -s * 0.2); c.stroke();
  for (let q = 0; q < 6; q++) {
    const a = q * 1.047 + 0.3;
    oval(c, s * 0.06 + Math.cos(a) * s * 0.2, -s * 0.2 + Math.sin(a) * s * 0.13, s * 0.22, s * 0.065, q % 2 ? '#3f9a45' : '#57b553', a * 0.8);
  }
  bola(c, s * 0.03, -s * 0.16, s * 0.05, '#7a4a2b');
}
function barril(c, s) {
  oval(c, 0, s * 0.34, s * 0.34, s * 0.1, 'rgba(255, 255, 255, 0.35)');
  caixa(c, -s * 0.24, -s * 0.34, s * 0.48, s * 0.66, s * 0.12, '#a5683a');
  for (const x of [-0.08, 0.08]) traco(c, '#8a5330', 2, [[x * s, -s * 0.3], [x * s, s * 0.28]]);
  for (const y of [-0.2, 0.14]) caixa(c, -s * 0.25, y * s, s * 0.5, s * 0.07, 2, '#4a4f5c');
}
function barbatana(c, s) {
  forma(c, '#5d6f82', [[-s * 0.2, s * 0.16], [s * 0.16, -s * 0.24], [s * 0.2, s * 0.16]]);
  traco(c, 'rgba(255, 255, 255, 0.8)', 3, [[-s * 0.4, s * 0.17], [-s * 0.2, s * 0.21], [0, s * 0.17], [s * 0.2, s * 0.21], [s * 0.4, s * 0.17]]);
}
function pirulito(c, s, i) {
  traco(c, '#ffffff', s * 0.08, [[0, 0], [0, s * 0.48]]);
  const cor = ['#ff5d8f', '#6cc4ff', '#ffb13d', '#8f7bff'][i % 4];
  bola(c, 0, -s * 0.14, s * 0.3, '#ffffff');
  for (let q = 0; q < 6; q++) {
    c.fillStyle = cor;
    c.beginPath(); c.moveTo(0, -s * 0.14); c.arc(0, -s * 0.14, s * 0.3, q * 1.047, q * 1.047 + 0.52); c.closePath(); c.fill();
  }
  c.strokeStyle = mistura(cor, '#5a1f3c', 0.35);
  c.lineWidth = 3;
  c.beginPath(); c.arc(0, -s * 0.14, s * 0.3, 0, VOLTA); c.stroke();
}
function bala(c, s, i) {
  const cor = ['#7ad7a8', '#ff8fd0', '#ffcf5c'][i % 3];
  c.rotate(acaso(i + 7) * 1.4 - 0.7);
  for (const l of [-1, 1]) forma(c, mistura(cor, '#ffffff', 0.35), [[l * s * 0.18, 0], [l * s * 0.44, -s * 0.17], [l * s * 0.44, s * 0.17]]);
  oval(c, 0, 0, s * 0.25, s * 0.2, cor);
  oval(c, -s * 0.07, -s * 0.07, s * 0.09, s * 0.05, 'rgba(255, 255, 255, 0.7)');
}
function bolinho(c, s, i) {
  forma(c, '#c98b52', [[-s * 0.26, 0], [s * 0.26, 0], [s * 0.18, s * 0.38], [-s * 0.18, s * 0.38]]);
  for (const x of [-0.13, 0, 0.13]) traco(c, '#a86d3a', 2.5, [[x * s, s * 0.04], [x * s * 0.8, s * 0.35]]);
  const cor = ['#ff9fc4', '#fff4e2', '#b7ecd2'][i % 3];
  oval(c, 0, -s * 0.03, s * 0.32, s * 0.14, cor);
  oval(c, 0, -s * 0.16, s * 0.22, s * 0.12, mistura(cor, '#ffffff', 0.25));
  bola(c, 0, -s * 0.3, s * 0.08, '#e5484d');
}
function lapide(c, s) {
  oval(c, 0, s * 0.36, s * 0.36, s * 0.1, 'rgba(0, 0, 0, 0.35)');
  caixa(c, -s * 0.24, -s * 0.34, s * 0.48, s * 0.7, [s * 0.24, s * 0.24, 3, 3], '#8d879e');
  caixa(c, -s * 0.19, -s * 0.29, s * 0.38, s * 0.62, [s * 0.19, s * 0.19, 2, 2], '#a7a1b8');
  c.fillStyle = '#6b6580';
  c.fillRect(-s * 0.025, -s * 0.2, s * 0.05, s * 0.28);
  c.fillRect(-s * 0.09, -s * 0.12, s * 0.18, s * 0.05);
}
function abobora(c, s) {
  oval(c, 0, s * 0.28, s * 0.36, s * 0.09, 'rgba(0, 0, 0, 0.35)');
  for (const [x, l] of [[-0.18, 0.17], [0.18, 0.17], [0, 0.2]]) oval(c, x * s, s * 0.04, l * s, s * 0.26, x ? '#e0711c' : '#f58a2c');
  caixa(c, -s * 0.035, -s * 0.33, s * 0.07, s * 0.14, 3, '#4f7a35');
  for (const l of [-1, 1]) forma(c, '#ffe27a', [[l * s * 0.17, s * 0.02], [l * s * 0.05, s * 0.02], [l * s * 0.11, -s * 0.08]]);
  forma(c, '#ffe27a', [[-s * 0.18, s * 0.1], [-s * 0.07, s * 0.14], [0, s * 0.1], [s * 0.07, s * 0.14], [s * 0.18, s * 0.1], [s * 0.08, s * 0.2], [-s * 0.08, s * 0.2]]);
}
function arvoreSeca(c, s, i) {
  c.lineCap = 'round';
  const l = i % 2 ? 1 : -1;
  traco(c, '#1d1629', s * 0.1, [[0, s * 0.42], [0, 0]]);
  traco(c, '#1d1629', s * 0.06, [[0, s * 0.08], [l * s * 0.2, -s * 0.18], [l * s * 0.18, -s * 0.4]]);
  traco(c, '#1d1629', s * 0.05, [[0, 0], [-l * s * 0.14, -s * 0.2], [-l * s * 0.32, -s * 0.3]]);
  traco(c, '#1d1629', s * 0.035, [[l * s * 0.2, -s * 0.18], [l * s * 0.36, -s * 0.26]]);
}
function planeta(c, s, i) {
  const [cor, anel] = [['#ff9b6a', '#ffd9a8'], ['#7fd0ff', '#d9f3ff'], ['#c58bff', '#f0d9ff']][i % 3];
  c.rotate(-0.4);
  bola(c, 0, 0, s * 0.27, mistura(cor, '#101020', 0.35));
  c.save();
  c.beginPath(); c.arc(0, 0, s * 0.27, 0, VOLTA); c.clip();
  bola(c, -s * 0.06, -s * 0.07, s * 0.26, cor);
  oval(c, 0, s * 0.06, s * 0.3, s * 0.035, mistura(cor, '#ffffff', 0.35));
  c.restore();
  c.strokeStyle = anel;
  c.lineWidth = s * 0.05;
  c.beginPath(); c.ellipse(0, 0, s * 0.45, s * 0.12, 0, -0.35, Math.PI + 0.35); c.stroke();
}
function foguete(c, s) {
  c.rotate(0.7);
  forma(c, '#ffb13d', [[-s * 0.08, s * 0.26], [s * 0.08, s * 0.26], [0, s * 0.48]]);
  for (const l of [-1, 1]) forma(c, '#e5484d', [[l * s * 0.12, s * 0.04], [l * s * 0.27, s * 0.28], [l * s * 0.1, s * 0.26]]);
  oval(c, 0, -s * 0.04, s * 0.15, s * 0.34, '#eef2fb');
  forma(c, '#e5484d', [[-s * 0.11, -s * 0.25], [0, -s * 0.46], [s * 0.11, -s * 0.25]]);
  bola(c, 0, -s * 0.08, s * 0.075, '#3f9bff');
}

// ---------- os mundos ----------

// O chão em faixas inclinadas (grama e neve).
const listras = (a, b) => (c) => {
  for (let x = 0; x * 46 < W + H; x++) {
    c.fillStyle = x % 2 ? a : b;
    c.save();
    c.transform(1, 0, -0.35, 1, 0, 0);
    c.fillRect(x * 46, 0, 46, H);
    c.restore();
  }
};
const xadrez = (a, b, lado, fresta) => (c) => {
  for (let y = 0; y * lado < H; y++)
    for (let x = 0; x * lado < W; x++) {
      c.fillStyle = (x + y) % 2 ? a : b;
      c.fillRect(x * lado, y * lado, lado, lado);
      if (!fresta) continue;
      c.strokeStyle = fresta;
      c.lineWidth = 2.5;
      c.strokeRect(x * lado, y * lado, lado, lado);
    }
};
const tabuas = (c) => {
  for (let y = 0; y * 25 < H; y++) {
    c.fillStyle = ['#cf9a5e', '#c48f54', '#d4a166', '#c99459'][(y * 7) % 4];
    c.fillRect(0, y * 25, W, 25);
    c.fillStyle = 'rgba(90, 50, 20, 0.45)';
    c.fillRect(0, y * 25, W, 2);
    for (let x = ((y * 137) % 260) - 60; x < W; x += 260) {
      c.fillRect(x, y * 25, 2, 25);
      for (const d of [-7, 8]) bola(c, x + d, y * 25 + 13, 1.8, 'rgba(70, 38, 16, 0.6)');
    }
  }
};
// Manchas espalhadas, para o lado de fora não ficar liso.
const manchas = (c, cores, n = 260, rx = 9, ry = 4) => {
  for (let i = 0; i < n; i++) oval(c, acaso(i) * W, acaso(i + 500) * H, rx + (i % 5) * 3, ry + (i % 3) * 2, cores[i % cores.length], i);
};
const ondinhas = (c, cor, n) => {
  c.strokeStyle = cor;
  c.lineWidth = 3;
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const [x, y] = [acaso(i + 31) * W, acaso(i + 77) * H];
    c.beginPath(); c.moveTo(x - 13, y); c.quadraticCurveTo(x - 6, y - 7, x, y); c.quadraticCurveTo(x + 6, y - 7, x + 13, y); c.stroke();
  }
};
const estrelas = (c) => {
  for (const [x, y, r, cor] of [[0.2, 0.25, 330, '#3a2a78'], [0.82, 0.7, 360, '#1f3f7d'], [0.55, 0.05, 240, '#5a2a68']]) {
    const g = c.createRadialGradient(x * W, y * H, 0, x * W, y * H, r);
    g.addColorStop(0, `${cor}b0`);
    g.addColorStop(1, `${cor}00`);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
  for (let i = 0; i < 260; i++) bola(c, acaso(i) * W, acaso(i + 900) * H, 0.7 + acaso(i + 40) * 1.7, i % 9 ? 'rgba(255, 255, 255, 0.75)' : '#ffe9a8');
};

// madeira: as três cores da borda. bloco: em cima e do lado. agua: fundo, raso e a margem. risco: o que se
// desenha no chão (a saída, a boca do buraco, a mira). enfeites: [desenho, tamanho].
export const TEMAS = {
  quintal: {
    fora: (c) => { c.fillStyle = '#2f6b3a'; c.fillRect(0, 0, W, H); manchas(c, ['rgba(150, 210, 110, 0.18)', 'rgba(20, 60, 30, 0.35)', 'rgba(20, 60, 30, 0.35)']); },
    chao: listras('#63b552', '#6fc25c'), sombra: '20, 60, 25', risco: '#ffffff', cova: '#16301a',
    madeira: ['#7a4a2b', '#b9794a', '#d79a66'], bloco: ['#b9794a', '#8a5633'],
    agua: ['#2f7fd0', '#5cb8ee', '#3f8a3c'], areia: ['#f0d596', '#c9a463'], enfeites: [[flor, 14]], quantos: 34, queda: 'Água! +1', mancha: '#5cb8ee',
  },
  polo: {
    fora: (c) => { c.fillStyle = '#b9d9ef'; c.fillRect(0, 0, W, H); manchas(c, ['rgba(255, 255, 255, 0.75)', 'rgba(130, 175, 212, 0.35)', 'rgba(255, 255, 255, 0.5)'], 220, 16, 6); },
    chao: listras('#e3eff9', '#f1f8fe'), sombra: '60, 105, 150', risco: '#2c5f96', cova: '#16304d',
    madeira: ['#3f7fb0', '#7fbde2', '#d2efff'], bloco: ['#a9d9f3', '#5d9fca'],
    agua: ['#174a7c', '#2f7db5', '#ffffff'], areia: ['#ffffff', '#c9dff0'], enfeites: [[pinheiro, 62], [pinguim, 46], [bonecoDeNeve, 48], [pinheiro, 46]], quantos: 16, queda: 'Que gelo! +1', mancha: '#dff4ff',
  },
  pirata: {
    fora: (c) => { c.fillStyle = '#1b8aa3'; c.fillRect(0, 0, W, H); manchas(c, ['rgba(90, 210, 215, 0.25)', 'rgba(10, 80, 110, 0.28)'], 120, 30, 10); ondinhas(c, 'rgba(220, 250, 250, 0.5)', 60); },
    chao: tabuas, sombra: '70, 38, 16', risco: '#fff8e6', cova: '#2b1608',
    madeira: ['#3f2413', '#6d4123', '#a26a3b'], bloco: ['#8a5530', '#573017'],
    agua: ['#0f6b86', '#2ba7b9', '#5a3419'], areia: ['#f0d596', '#c9a463'], enfeites: [[palmeira, 74], [barril, 40], [barbatana, 44], [palmeira, 56]], quantos: 13, queda: 'Ao mar! +1', mancha: '#bff4f2',
  },
  doce: {
    fora: (c) => {
      c.fillStyle = '#ff9cc2'; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 230; i++) { c.save(); c.translate(acaso(i) * W, acaso(i + 500) * H); c.rotate(i); caixa(c, -8, -2.500, 16, 5, 2.5, ['#ffffff', '#ffe27a', '#8fe3ff', '#b7f0c8', '#c9a5ff'][i % 5]); c.restore(); }
    },
    chao: xadrez('#ffe3ec', '#fff6ee', 46), sombra: '160, 60, 95', risco: '#b8386c', cova: '#4a1530',
    madeira: ['#b3264d', '#ffffff', '#ff5d7f'], bengala: true, bloco: ['#f0b56b', '#b57434'],
    agua: ['#4b2312', '#7d4424', '#e8b885'], areia: ['#ffe9a8', '#e6b95c'], enfeites: [[pirulito, 62], [bala, 44], [bolinho, 52]], quantos: 16, queda: 'Chocolate! +1', mancha: '#a5633a',
  },
  casarao: {
    fora: (c) => { c.fillStyle = '#2a2140'; c.fillRect(0, 0, W, H); manchas(c, ['rgba(95, 75, 140, 0.3)', 'rgba(15, 10, 28, 0.4)'], 180, 16, 7); },
    chao: xadrez('#5d5280', '#665b8b', 58, 'rgba(38, 30, 62, 0.55)'), sombra: '18, 10, 34', risco: '#f1e8ff', cova: '#0f0a1c',
    madeira: ['#17112a', '#3d3358', '#6a5c92'], bloco: ['#9a93b2', '#5b5474'],
    agua: ['#2c7a2a', '#8fe04c', '#2a2140'], areia: ['#8d7f6a', '#5f5444'], enfeites: [[lapide, 46], [abobora, 44], [arvoreSeca, 74], [lapide, 38]], quantos: 15, queda: 'Eca, gosma! +1', mancha: '#a8f06a',
  },
  espaco: {
    fora: (c) => { c.fillStyle = '#0d1030'; c.fillRect(0, 0, W, H); estrelas(c); },
    chao: xadrez('#46567f', '#4e5f8b', 52, 'rgba(24, 30, 58, 0.5)'), sombra: '8, 10, 30', risco: '#e6f7ff', cova: '#080a1c',
    madeira: ['#1c2347', '#5fe0ff', '#1c2347'], bloco: ['#a3b0d3', '#5a668f'],
    agua: ['#05060f', '#1a1440', '#5fe0ff'], areia: ['#b8a7d9', '#7d6ca3'], enfeites: [[planeta, 66], [foguete, 58], [planeta, 44]], quantos: 7, queda: 'Sumiu no espaço! +1', mancha: '#8fe9ff',
  },
};
const FORA_BURACO = 'Abriu o alçapão! +1';
export const quedaDe = (k, caiu) => (caiu === 'alcapao' ? FORA_BURACO : TEMAS[k.mundo].queda);

const PARES = ['#59d8ff', '#ffb13d', '#ff7ac0', '#9df07a']; // a cor de cada par de portais
const CENTRO = ([x, y, x2, y2]) => [(x + x2) / 2, (y + y2) / 2];

// ---------- o que fica parado ----------

function enfeitar(c, k, t) {
  const livre = (x, y, r) => {
    if (k.aberto) return !(k.pontes || []).some((p) => ateBorda({ borda: p }, x, y) < r || naBorda({ borda: p }, x, y)) && !(k.discos || []).some(([dx, dy, dr]) => Math.hypot(x - dx, y - dy) < dr + r);
    return !naBorda(k, x, y) && ateBorda(k, x, y) > r + 5;
  };
  const postos = [];
  const semente = k.nome.length * 31 + k.par * 7 + Math.round(k.buraco[0]);
  for (let i = 0; i < 900 && postos.length < t.quantos; i++) {
    const [desenho, s] = t.enfeites[postos.length % t.enfeites.length];
    const r = (s / E) * 0.5;
    const [x, y] = [r + acaso(i + semente) * (GOLFE.largura - 2 * r), r + acaso(i * 1.7 + semente + 300) * (GOLFE.altura - 2 * r)];
    if (!livre(x, y, r) || postos.some((p) => Math.hypot(p.x - x, p.y - y) < (p.r + r) * 1.15)) continue;
    postos.push({ x, y, r, s, desenho });
  }
  postos.sort((a, b) => a.y - b.y).forEach(({ x, y, s, desenho }, i) => {
    c.save();
    c.translate(x * E, y * E);
    desenho(c, s, i);
    c.restore();
  });
}

function pintarAgua(c, t, x, y, rx, ry) {
  oval(c, x * E, y * E, rx * E + 6, ry * E + 6, t.agua[2]);
  const g = c.createRadialGradient(x * E, y * E, 4, x * E, y * E, rx * E);
  g.addColorStop(0, t.agua[0]);
  g.addColorStop(1, t.agua[1]);
  oval(c, x * E, y * E, rx * E, ry * E, g);
}

function pintarRampa(c, t, [x, y, w, h, lado]) {
  c.save();
  c.translate((x + w / 2) * E, (y + h / 2) * E);
  c.rotate((lado * Math.PI) / 2);
  const [f, l] = (lado % 2 ? [h, w] : [w, h]).map((v) => v * E);
  // a sombra que ela faz na frente, a subida e a beirada
  caixa(c, f / 2, -l / 2 + 3, 13, l - 2, [0, 6, 6, 0], `rgba(${t.sombra}, 0.5)`);
  const g = c.createLinearGradient(-f / 2, 0, f / 2, 0);
  g.addColorStop(0, t.bloco[1]);
  g.addColorStop(1, mistura(t.bloco[0], '#ffffff', 0.45));
  caixa(c, -f / 2, -l / 2, f, l, [8, 2, 2, 8], g);
  caixa(c, f / 2 - 5, -l / 2, 6, l, 2, '#ffffff');
  c.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  c.lineWidth = 5;
  c.lineCap = c.lineJoin = 'round';
  for (const q of [-0.22, 0.12]) {
    c.beginPath(); c.moveTo(f * q - 5, -13); c.lineTo(f * q + 7, 0); c.lineTo(f * q - 5, 13); c.stroke();
  }
  c.restore();
}

export function fundo(k) {
  const t = TEMAS[k.mundo];
  const [f, c] = folha(W, H);
  t.fora(c);
  enfeitar(c, k, t);
  const contorno = (p, larg, cor) => {
    caminho(c, p);
    c.lineJoin = 'round';
    c.lineWidth = larg;
    c.strokeStyle = cor;
    c.stroke();
  };
  const [escura, meia, clara] = t.madeira;
  if (!k.aberto) {
    c.save();
    c.translate(0, 9);
    contorno(k.borda, 34, `rgba(${t.sombra}, 0.45)`);
    c.restore();
    contorno(k.borda, 32, escura);
    contorno(k.borda, 24, meia);
    if (t.bengala) c.setLineDash([22, 22]); // a bengala doce
    contorno(k.borda, t.bengala ? 24 : 5, clara);
    c.setLineDash([]);
  }
  c.save();
  if (!k.aberto) {
    caminho(c, k.borda);
    c.clip();
    t.chao(c);
    // o mar, o chocolate, a gosma
    for (const p of k.rios || []) {
      contorno(p, 14, t.agua[2]);
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, t.agua[1]);
      g.addColorStop(0.5, t.agua[0]);
      g.addColorStop(1, t.agua[1]);
      caminho(c, p);
      c.fillStyle = g;
      c.fill();
    }
  }
  if (k.pontes) {
    c.save();
    c.translate(0, 10);
    for (const p of k.pontes) contorno(p, 12, `rgba(${t.sombra}, 0.5)`);
    c.restore();
    for (const p of k.pontes) contorno(p, 12, k.aberto ? clara : t.agua[2]);
    if (k.aberto) for (const p of k.pontes) contorno(p, 6, meia);
    for (const p of k.pontes) {
      c.save();
      caminho(c, p);
      c.clip();
      t.chao(c);
      c.restore();
    }
  }
  // o gelo, com uns riscos de patins
  const gelos = k.liso ? [k.borda] : k.gelo || [];
  for (const p of gelos) {
    c.save();
    caminho(c, p);
    c.clip();
    c.fillStyle = 'rgba(120, 205, 240, 0.62)';
    c.fillRect(0, 0, W, H);
    c.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const [x, y] = [acaso(i + 3) * W, acaso(i + 211) * H];
      traco(c, i % 3 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(70, 150, 200, 0.3)', 2 + (i % 3), [[x, y], [x + 22 + (i % 4) * 14, y - 12 - (i % 4) * 8]]);
    }
    c.restore();
  }
  for (const [x, y, rx, ry] of k.areia || []) {
    oval(c, x * E, y * E, rx * E + 5, ry * E + 5, t.areia[1]);
    oval(c, x * E, y * E + 3, rx * E, ry * E, t.areia[0]);
    c.fillStyle = `${mistura(t.areia[1], '#000000', 0.2)}80`;
    for (let q = 0; q < 26; q++) c.fillRect((x + Math.cos(q * 2.4) * rx * (q / 30)) * E, (y + Math.sin(q * 2.4) * ry * (q / 30)) * E, 3, 3);
  }
  // o puxão dos planetas: a grama escurece para o meio
  for (const [x, y, r, puxa] of k.morros || []) {
    if (k.discos || puxa > 0) continue;
    const g = c.createRadialGradient(x * E, y * E, 0, x * E, y * E, r * E);
    g.addColorStop(0, 'rgba(40, 10, 90, 0.75)');
    g.addColorStop(1, 'rgba(40, 10, 90, 0)');
    bola(c, x * E, y * E, r * E, g);
  }
  if (!k.discos) for (const a of k.agua || []) pintarAgua(c, t, ...a);
  for (const [x, y, w, h] of k.setas || []) caixa(c, x * E, y * E, w * E, h * E, 14, 'rgba(30, 60, 110, 0.55)');
  // o trilho do que rola: mostra por onde ele passa
  c.lineCap = 'round';
  for (const [x, y, , dx, dy, , volta] of k.rolantes || []) {
    c.strokeStyle = `rgba(${t.sombra}, 0.2)`;
    c.lineWidth = 9;
    c.beginPath();
    if (volta) c.ellipse(x * E, y * E, dx * E, dy * E, 0, 0, VOLTA);
    else [c.moveTo((x - dx) * E, (y - dy) * E), c.lineTo((x + dx) * E, (y + dy) * E)];
    c.stroke();
  }
  if (!k.aberto) {
    // sombra da madeira no chão
    c.lineWidth = 16;
    c.strokeStyle = `rgba(${t.sombra}, 0.28)`;
    c.translate(0, 8);
    caminho(c, k.borda);
    c.stroke();
  }
  c.restore();
  for (const r of k.rampas || []) pintarRampa(c, t, r);
  for (const p of k.blocos || []) {
    c.save();
    c.translate(0, 9);
    caminho(c, p);
    c.fillStyle = `rgba(${t.sombra}, 0.4)`;
    c.fill();
    c.translate(0, -4);
    caminho(c, p);
    c.fillStyle = t.bloco[1];
    c.fill();
    c.restore();
    caminho(c, p);
    c.fillStyle = t.bloco[0];
    c.fill();
    c.lineJoin = 'round';
    c.lineWidth = 5;
    c.strokeStyle = t.bloco[1];
    c.stroke();
  }
  // o planeta que puxa fica por cima do bloco redondo dele
  for (const [x, y, , puxa] of k.morros || []) {
    if (puxa > 0 || k.agua || k.discos) continue;
    const r = 24.5 * E;
    bola(c, x * E, y * E, r, '#7a3f1f');
    c.save();
    c.beginPath(); c.arc(x * E, y * E, r, 0, VOLTA); c.clip();
    bola(c, x * E - 10, y * E - 12, r, '#ff9b52');
    for (const [a, b, q] of [[-26, -30, 16], [22, 8, 20], [-20, 30, 11], [30, -40, 9], [-48, 4, 9]]) bola(c, x * E + a, y * E + b, q, '#e07a34');
    c.restore();
  }
  const [sx, sy] = k.saida;
  c.globalAlpha = 0.32;
  caixa(c, (sx - 9) * E, (sy - 9) * E, 18 * E, 18 * E, 12, t.risco);
  c.globalAlpha = 0.55;
  const [bx, by] = k.buraco;
  bola(c, bx * E, by * E, GOLFE.buraco * E + 4, t.risco);
  c.globalAlpha = 1;
  bola(c, bx * E, by * E, GOLFE.buraco * E, t.cova);
  return f;
}

// ---------- o que se mexe ----------

// Cada mundo tem a sua bola que rola. r já em pontinhos, a: quanto ela girou.
const ROLANTES = {
  polo(c, r, a) {
    bola(c, 0, 0, r, '#a9cbe4');
    bola(c, -2, -3, r - 2, '#ffffff');
    for (let q = 0; q < 4; q++) bola(c, Math.cos(a + q * 1.7) * r * 0.5, Math.sin(a + q * 1.7) * r * 0.5, r * 0.13, '#d3e6f4');
  },
  pirata(c, r) {
    bola(c, 0, 0, r, '#15181f');
    bola(c, -1, -2, r - 3, '#343a48');
    bola(c, -r * 0.34, -r * 0.38, r * 0.2, 'rgba(255, 255, 255, 0.65)');
  },
  doce(c, r, a) {
    bola(c, 0, 0, r, '#b06a2f');
    bola(c, 0, -1, r - 3, '#ff7fae');
    c.rotate(a);
    for (let q = 0; q < 9; q++) {
      const g = q * 0.698;
      traco(c, ['#ffffff', '#ffe27a', '#8fe3ff'][q % 3], 3.5, [[Math.cos(g) * r * 0.6, Math.sin(g) * r * 0.6], [Math.cos(g + 0.2) * r * 0.76, Math.sin(g + 0.2) * r * 0.76]]);
    }
    bola(c, 0, 0, r * 0.32, '#8a4d1e');
  },
  casarao(c, r, a) {
    // um fantasma
    c.globalAlpha = 0.93;
    c.fillStyle = '#f4f0ff';
    c.beginPath();
    c.arc(0, -r * 0.1, r, Math.PI, 0);
    for (let q = 0; q <= 6; q++) c.lineTo(r - (q * r) / 3, r * (q % 2 ? 0.72 : 1.05) + Math.sin(a * 2 + q) * 2);
    c.closePath();
    c.fill();
    for (const l of [-1, 1]) oval(c, l * r * 0.34, -r * 0.18, r * 0.15, r * 0.22, '#2a2140');
    oval(c, 0, r * 0.32, r * 0.16, r * 0.2, '#2a2140');
    c.globalAlpha = 1;
  },
  espaco(c, r, a) {
    bola(c, 0, 0, r, '#6b6f85');
    bola(c, -2, -2, r - 3, '#b9bdd0');
    for (const [g, d, q] of [[0, 0.45, 0.22], [2.2, 0.5, 0.16], [4, 0.4, 0.19]]) bola(c, Math.cos(a + g) * r * d, Math.sin(a + g) * r * d, r * q, '#8e92a8');
  },
};
ROLANTES.quintal = ROLANTES.polo;
// O pêndulo do Casarão: uma lâmina que balança de um lado para o outro.
function lamina(c, r, dy) {
  const l = dy < 0 ? -1 : 1;
  forma(c, '#5d5674', [[-4, 0], [4, 0], [3, -l * r * 2.6], [-3, -l * r * 2.6]]);
  c.fillStyle = '#e9ecf5';
  c.beginPath(); c.arc(0, 0, r + 1, 0, VOLTA); c.fill();
  bola(c, 0, 0, r * 0.72, '#aab0c4');
  bola(c, 0, 0, r * 0.3, '#e5484d');
}

const DISCOS = {
  doce(c, r) {
    bola(c, 0, 0, r, '#c98548');
    const n = 18;
    c.fillStyle = '#ff86b4';
    c.beginPath();
    for (let q = 0; q <= n * 4; q++) c.lineTo(Math.cos((q / (n * 4)) * VOLTA) * (r - 14 + Math.sin(q * 1.571) * 6), Math.sin((q / (n * 4)) * VOLTA) * (r - 14 + Math.sin(q * 1.571) * 6));
    c.fill();
    for (let q = 0; q < 44; q++) {
      const [g, d] = [q * 2.399, r * (0.38 + acaso(q) * 0.46)];
      c.save();
      c.translate(Math.cos(g) * d, Math.sin(g) * d);
      c.rotate(q * 1.3);
      caixa(c, -7, -2.500, 14, 5, 2.5, ['#ffffff', '#ffe27a', '#8fe3ff', '#b7f0c8', '#b98bff'][q % 5]);
      c.restore();
    }
  },
  pirata(c, r) {
    bola(c, 0, 0, r, '#1b8aa3');
    c.lineCap = 'round';
    for (let q = 0; q < 6; q++) {
      c.strokeStyle = q % 2 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(10, 70, 100, 0.4)';
      c.lineWidth = 8;
      c.beginPath();
      for (let p = 0; p <= 16; p++) c.lineTo(Math.cos(q * 1.047 - p * 0.13) * r * (0.24 + p * 0.045), Math.sin(q * 1.047 - p * 0.13) * r * (0.24 + p * 0.045));
      c.stroke();
    }
    bola(c, 0, 0, 14 * E, '#06384c');
    bola(c, 0, 0, 10 * E, '#021c28');
  },
  espaco(c, r) {
    c.fillStyle = '#5fe0ff';
    c.beginPath();
    for (let q = 0; q < 48; q++) c.lineTo(Math.cos((q / 48) * VOLTA) * (r + (q % 4 < 2 ? 0 : -8)), Math.sin((q / 48) * VOLTA) * (r + (q % 4 < 2 ? 0 : -8)));
    c.fill();
    bola(c, 0, 0, r - 11, '#54648f');
    for (let q = 0; q < 6; q++) {
      c.fillStyle = q % 2 ? '#5f709d' : '#4a5982';
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r - 15, q * 1.047, (q + 1) * 1.047); c.closePath(); c.fill();
      bola(c, Math.cos(q * 1.047) * (r - 28), Math.sin(q * 1.047) * (r - 28), 5, '#cfe9ff');
    }
    bola(c, 0, 0, 14, '#cfe9ff');
  },
};

function pintarAlcapao(c, t, a, hora) {
  const [x, y, w, h] = a.slice(0, 4).map((v) => v * E);
  const aberto = alcapao(a, hora);
  const treme = aberto > 0 && aberto < 1 ? Math.sin(hora / 22) * 3 : 0;
  caixa(c, x - 4, y - 4, w + 8, h + 8, 8, '#1a1228');
  if (aberto === 1) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#000000');
    g.addColorStop(1, '#2b1f45');
    caixa(c, x, y, w, h, 4, g);
    for (const p of [x, x + w - 9]) caixa(c, p, y, 9, h, 3, '#a5683a');
    return;
  }
  for (const l of [0, 1]) {
    caixa(c, x + (l * w) / 2 + treme, y, w / 2 - 1, h, 4, aberto ? '#c9702f' : '#a5683a');
    for (let q = 1; q < 4; q++) {
      c.fillStyle = 'rgba(50, 25, 10, 0.4)';
      c.fillRect(x + (l * w) / 2 + treme, y + (h * q) / 4, w / 2 - 1, 2.5);
    }
    bola(c, x + w / 2 + (l ? 9 : -9) + treme, y + h / 2, 4, '#f2c14b');
  }
}

function pintarPortal(c, x, y, cor, hora, moldura) {
  const r = 8.500 * E;
  c.save();
  c.translate(x * E, y * E);
  bola(c, 0, 0, r + 5, moldura);
  const g = c.createRadialGradient(0, 0, 2, 0, 0, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, cor);
  g.addColorStop(1, mistura(cor, '#120a2a', 0.65));
  bola(c, 0, 0, r, g);
  c.rotate(hora / 420);
  c.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  c.lineWidth = 3.5;
  c.lineCap = 'round';
  for (let q = 0; q < 3; q++) {
    c.beginPath();
    for (let p = 0; p <= 8; p++) c.lineTo(Math.cos(q * 2.094 + p * 0.24) * r * (0.24 + p * 0.075), Math.sin(q * 2.094 + p * 0.24) * r * (0.24 + p * 0.075));
    c.stroke();
  }
  c.restore();
}

function pintarCano(c, [x, y, sx, sy, , , salta]) {
  c.save();
  c.translate(x * E, y * E);
  const ang = Math.atan2(sy - y, sx - x);
  const longo = Math.hypot(sx - x, sy - y) * E + 12;
  oval(c, 4, 12, 40, 30, 'rgba(40, 20, 8, 0.4)');
  c.rotate(ang);
  if (salta) for (const l of [-1, 1]) caixa(c, 4, l * 25 - 6, 28, 12, 5, '#5a3419'); // as rodas do canhão
  caixa(c, 0, -19, longo, 38, 8, '#15181f');
  caixa(c, 0, -16, longo - 3, 26, 8, '#3c4354');
  caixa(c, longo - 13, -23, 13, 46, 5, '#f2c14b');
  c.rotate(-ang);
  bola(c, 0, 0, 34, '#15181f');
  bola(c, 0, -2, 31, '#f2c14b');
  bola(c, 0, 0, 23, '#0b0d12');
  c.restore();
}

export function vivos(c, k, hora) {
  const t = TEMAS[k.mundo];
  c.lineCap = 'round';
  for (const [x, y, r, voltas] of k.discos || []) {
    if (!k.aberto && k.mundo !== 'pirata') bola(c, x * E, y * E + 7, r * E + 3, `rgba(${t.sombra}, 0.4)`);
    c.save();
    c.translate(x * E, y * E);
    c.rotate(((hora / 1000) * voltas * VOLTA) % VOLTA);
    (DISCOS[k.mundo] || DISCOS.espaco)(c, r * E);
    c.restore();
    // um bloco no meio do disco (o furo da rosquinha) foi pintado no fundo: aparece de novo por cima
    if (k.mundo === 'doce') {
      bola(c, x * E, y * E, 20 * E, '#8a4d1e');
      bola(c, x * E, y * E - 5, 18 * E, '#f0b56b');
      bola(c, x * E, y * E - 5, 13 * E, '#e09a4c');
    }
  }
  // O puxão: anéis que encolhem para o meio.
  for (const [x, y, r, puxa] of k.morros || []) {
    if (k.discos) continue;
    for (let q = 0; q < 4; q++) {
      const p = (((hora / 2600 + q / 4) % 1) + 1) % 1;
      const raio = r * E * (puxa < 0 ? 1 - p * 0.75 : 0.25 + p * 0.75);
      c.strokeStyle = `rgba(190, 150, 255, ${0.4 * Math.sin(p * Math.PI)})`;
      c.lineWidth = 3;
      c.beginPath(); c.arc(x * E, y * E, raio, 0, VOLTA); c.stroke();
    }
    if (!k.agua) continue;
    // o buraco negro
    const s = k.agua[0][2] * E;
    c.save();
    c.translate(x * E, y * E);
    c.rotate(hora / 700);
    for (let q = 0; q < 3; q++) {
      c.strokeStyle = ['#ffb13d', '#ff7ac0', '#8f7bff'][q];
      c.lineWidth = 7 - q * 1.5;
      c.beginPath(); c.ellipse(0, 0, s + 5 + q * 8, s + 2 + q * 7, q * 0.6, q * 2, q * 2 + 4.4); c.stroke();
    }
    c.restore();
    bola(c, x * E, y * E, s, '#000000');
  }
  for (const [x, y, rx, ry] of k.discos || k.morros ? [] : k.agua || []) {
    c.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    c.lineWidth = 3;
    for (let q = 0; q < 4; q++) {
      const [a, b] = [x + Math.sin(q * 2.1) * rx * 0.5 + Math.sin(hora / 900 + q) * 3, y + Math.cos(q * 1.7) * ry * 0.55];
      c.beginPath(); c.moveTo((a - 5) * E, b * E); c.quadraticCurveTo(a * E, (b - 2.5) * E, (a + 5) * E, b * E); c.stroke();
    }
  }
  if (k.rios && !k.aberto) {
    c.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    c.lineWidth = 3;
    for (const [x, y] of ondasDe(k)) {
      const a = x + Math.sin(hora / 900 + y) * 3;
      c.beginPath(); c.moveTo((a - 5) * E, y * E); c.quadraticCurveTo(a * E, (y - 2.5) * E, (a + 5) * E, y * E); c.stroke();
    }
  }
  for (const [x, y, w, h, ax, ay] of k.setas || []) {
    c.save();
    c.beginPath(); c.roundRect(x * E, y * E, w * E, h * E, 14); c.clip();
    c.strokeStyle = 'rgba(170, 220, 255, 0.85)';
    c.lineWidth = 7;
    c.lineJoin = 'round';
    const [longo, ang] = [Math.abs(ax) > Math.abs(ay) ? w : h, Math.atan2(ay, ax)];
    c.translate((x + w / 2) * E, (y + h / 2) * E);
    c.rotate(ang);
    const anda = ((hora / 1000) * 34 * Math.min(1, 0.35 + Math.hypot(ax, ay) / 300)) % 22;
    for (let q = -longo / 2 - 22; q < longo / 2 + 22; q += 22) {
      c.beginPath(); c.moveTo((q + anda - 4) * E, -8 * E); c.lineTo((q + anda + 3) * E, 0); c.lineTo((q + anda - 4) * E, 8 * E); c.stroke();
    }
    c.restore();
  }
  for (const a of k.alcapoes || []) pintarAlcapao(c, t, a, hora);
  (k.portais || []).forEach((p, i) => {
    const moldura = k.mundo === 'casarao' ? '#d9a93f' : '#1c2347';
    pintarPortal(c, p[0], p[1], PARES[i % 4], hora, moldura);
    pintarPortal(c, p[2], p[3], PARES[i % 4], hora, moldura);
  });
  for (const p of k.canos || []) pintarCano(c, p);
  for (const p of k.portas || []) {
    const [x, y, w, h] = portao(p, hora);
    caixa(c, x * E, y * E + 9, w * E, h * E, 8, `rgba(${t.sombra}, 0.4)`);
    caixa(c, x * E, y * E, w * E, h * E, 8, '#d8453b');
    c.save();
    c.clip();
    c.strokeStyle = '#fff4e2';
    c.lineWidth = 9;
    for (let q = -h; q < w + h; q += 9) {
      c.beginPath(); c.moveTo((x + q) * E, (y + h) * E); c.lineTo((x + q + h) * E, y * E); c.stroke();
    }
    c.restore();
  }
  for (const m of k.moinhos || []) {
    const [x, y, r] = m;
    const relogio = k.mundo === 'casarao';
    bola(c, x * E, y * E, r * E, relogio ? 'rgba(240, 225, 180, 0.2)' : `rgba(${t.sombra}, 0.22)`);
    if (relogio) for (let q = 0; q < 12; q++) bola(c, (x + Math.cos(q * 0.5236) * (r - 5)) * E, (y + Math.sin(q * 0.5236) * (r - 5)) * E, q % 3 ? 4 : 8, '#e9d38f');
    for (const [sombra, cor, larg] of [[9, `rgba(${t.sombra}, 0.4)`, 14], [0, relogio ? '#1d1629' : '#8f3430', 15], [0, relogio ? '#e9d38f' : '#fff4e2', 8]]) {
      c.strokeStyle = cor;
      c.lineWidth = larg;
      for (const [a, b, d, f] of pas(m, hora)) {
        c.beginPath(); c.moveTo(a * E, b * E + sombra); c.lineTo(d * E, f * E + sombra); c.stroke();
      }
    }
    bola(c, x * E, y * E, 13, relogio ? '#1d1629' : '#8f3430');
    bola(c, x * E, y * E, 6, '#ffcf5c');
  }
  (k.molas || []).forEach(([x, y, r], i) => {
    const cor = ['#ff5d8f', '#59c06f', '#ffb13d', '#8f7bff', '#3fb4ff'][i % 5];
    const s = r * E;
    const pulsa = 1 + Math.sin(hora / 260 + i) * 0.025;
    bola(c, x * E, y * E + 8, s, `rgba(${t.sombra}, 0.4)`);
    bola(c, x * E, y * E, s, mistura(cor, '#3a0a22', 0.3));
    bola(c, x * E, y * E - 4, (s - 3) * pulsa, cor);
    for (let q = 0; q < 9; q++) bola(c, x * E + Math.cos(q * 2.4) * s * 0.24 * Math.sqrt(q), y * E - 4 + Math.sin(q * 2.4) * s * 0.24 * Math.sqrt(q), 2.2, 'rgba(255, 255, 255, 0.6)');
    oval(c, x * E - s * 0.3, y * E - s * 0.42, s * 0.24, s * 0.14, 'rgba(255, 255, 255, 0.8)', -0.5);
  });
  for (const o of k.rolantes || []) {
    const [x, y] = rolante(o, hora);
    const r = o[2] * E;
    bola(c, x * E, y * E + 8, r, `rgba(${t.sombra}, 0.4)`);
    c.save();
    c.translate(x * E, y * E);
    if (k.nome === 'Pêndulos') lamina(c, r, y - o[1]);
    else (ROLANTES[k.mundo] || ROLANTES.polo)(c, r, (x + y) / o[2]);
    c.restore();
  }
}

// Onde as ondinhas dos rios ficam: em pontos espalhados que estão mesmo na água.
const ondas = new Map();
function ondasDe(k) {
  if (!ondas.has(k)) {
    const l = [];
    for (let i = 0; i < 400 && l.length < 26; i++) {
      const p = [acaso(i + 9) * GOLFE.largura, acaso(i + 610) * GOLFE.altura];
      if (naBorda(k, ...p) && [-9, 0, 9].every((d) => molhado(k, p[0] + d, p[1]))) l.push(p);
    }
    ondas.set(k, l);
  }
  return ondas.get(k);
}

export function bandeira(c, k, agora) {
  const [x, y] = [k.buraco[0] * E, k.buraco[1] * E];
  if (TEMAS[k.mundo].risco !== '#ffffff') traco(c, 'rgba(20, 20, 40, 0.45)', 8, [[x, y], [x, y - 74]]);
  c.lineCap = 'round';
  traco(c, '#f7f3ea', 5, [[x, y], [x, y - 74]]);
  const v = Math.sin(agora / 260) * 5;
  c.fillStyle = '#e5484d';
  c.beginPath();
  c.moveTo(x + 2, y - 74);
  c.quadraticCurveTo(x + 18, y - 72 + v, x + 38, y - 62 + v * 0.6);
  c.quadraticCurveTo(x + 18, y - 54 + v, x + 2, y - 48);
  c.fill();
}
