// O boneco e tudo o que ele pode vestir. Chapéus e roupas são malhas de verdade, com a luz do cômodo;
// óculos, bigode e o resto do rosto são SVG, porque o rosto é desenhado em cima, na página.
//
// Os chapéus são feitos com o centro da cabeça em (0, 0, 0) e depois inclinados para trás: a câmera olha de
// cima, e assim a aba não passa na frente dos olhos. As roupas são cascas por cima do corpo.

import { MAT, Malha, girar, hexLinear, norma } from './malha.js';
import { TINTAS, lerPeca } from './roupas.js';

export const CABECA = { y: 1.1, r: 0.4 };
const CORPO = [[0, 0], [0.2, 0.01], [0.27, 0.07], [0.3, 0.22], [0.28, 0.42], [0.2, 0.62], [0.12, 0.74], [0, 0.78]];

// Quem está em casa: um peão de corpo e cabeça redondos.
export function pessoa() {
  const m = new Malha();
  m.torno([0, 0, 0], CORPO, [1, 1, 1], { seg: 28 });
  m.esfera([0, CABECA.y, 0], CABECA.r, [1.35, 1.35, 1.35], { seg: 36, aneis: 20 });
  return m;
}

// ---------- formas ----------

const { PI, sin, cos, sqrt, abs, min, max, floor } = Math;
const VOLTA = PI * 2;
const GRAU = PI / 180;
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const menos = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerp = (a, b, t) => a + (b - a) * t;

const cores = new Map();
function cor3(c) {
  if (typeof c !== 'string') return c;
  if (!cores.has(c)) cores.set(c, hexLinear(c));
  return cores.get(c);
}
const tom = (c, k) => cor3(c).map((v) => min(1, v * k)); // a mesma cor, mais escura ou mais clara
const claro = (c) => { const [r, g, b] = cor3(c); return 0.3 * r + 0.6 * g + 0.1 * b > 0.32; };

// Uma folha curva qualquer: f(u, v) dá o ponto, e a normal sai da própria forma. cor pode mudar de quadrinho em quadrinho.
function folha(m, nu, nv, f, cor, { sinal = 1, mat = MAT.liso } = {}) {
  const e = 1e-3;
  const normal = (u, v) => {
    const [a, b] = [min(1 - e, max(e, u)), min(1 - e, max(e, v))];
    return norma(cruz(menos(f(a + e, b), f(a - e, b)), menos(f(a, b + e), f(a, b - e)))).map((k) => k * sinal);
  };
  const pontos = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pontos.push([f(i / nu, j / nv), normal(i / nu, j / nv)]);
  const lugar = (i, j) => pontos[j * (nu + 1) + i];
  if (typeof cor !== 'function') {
    const c = cor3(cor);
    const ids = pontos.map(([p, n]) => m.vertice(p, n, c, mat));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) m.quad(ids[j * (nu + 1) + i], ids[j * (nu + 1) + i + 1], ids[(j + 1) * (nu + 1) + i + 1], ids[(j + 1) * (nu + 1) + i]);
    return m;
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const c = cor3(cor((i + 0.5) / nu, (j + 0.5) / nv, i, j));
      m.quad(...[lugar(i, j), lugar(i + 1, j), lugar(i + 1, j + 1), lugar(i, j + 1)].map(([p, n]) => m.vertice(p, n, c, mat)));
    }
  }
  return m;
}

// Um perfil [raio, altura] girado, com a volta começando na frente. onda(a, v) mexe no raio.
function volta(m, perfil, cor, { nu = 36, passos = 1, onda = () => 1, mexer = (p) => p, ...o } = {}) {
  const n = perfil.length - 1;
  return folha(m, nu, n * passos, (u, v) => {
    const a = u * VOLTA - PI;
    const k = min(n - 1, floor(v * n));
    const t = v * n - k;
    const r = lerp(perfil[k][0], perfil[k + 1][0], t) * onda(a, v);
    return mexer([r * sin(a), lerp(perfil[k][1], perfil[k + 1][1], t), r * cos(a)], a, v);
  }, cor, o);
}

// Cúpula de chapéu: ate(a) é o ângulo, a partir do topo, em que ela termina de cada lado.
function cupula(m, r, ate, cor, { achata = 1, nu = 40, nv = 12, onda = () => 1, ...o } = {}) {
  const fim = typeof ate === 'function' ? ate : () => ate;
  return folha(m, nu, nv, (u, v) => {
    const a = u * VOLTA - PI;
    const f = fim(a) * (1 - v);
    const k = r * onda(a, v);
    return [k * sin(f) * sin(a), k * cos(f) * achata, k * sin(f) * cos(a)];
  }, cor, o);
}

function bolota(m, c, r, cor, { nu = 14, nv = 9, onda = () => 1, rx = 0, ry = 0, rz = 0, ...o } = {}) {
  const [x, y, z] = typeof r === 'number' ? [r, r, r] : r;
  return folha(m, nu, nv, (u, v) => {
    const [a, b] = [u * VOLTA - PI, (v - 0.5) * PI];
    const k = onda(a, b);
    const p = girar([x * k * cos(b) * sin(a), y * k * sin(b), z * k * cos(b) * cos(a)], { rx, ry, rz });
    return [p[0] + c[0], p[1] + c[1], p[2] + c[2]];
  }, cor, o);
}

// Um tubo ao longo de um caminho: chifre, cordão, anel.
function tubo(m, caminho, raio, cor, { nu = 10, nv = 18, ...o } = {}) {
  const r = typeof raio === 'function' ? raio : () => raio;
  const rumo = (v) => { const t = min(0.999, max(0.001, v)); return norma(menos(caminho(t + 0.001), caminho(t - 0.001))); };
  // O eixo que o caminho menos segue serve de referência do começo ao fim, para o tubo não torcer no meio.
  const segue = [0, 1, 2].map((i) => max(...[0, 0.13, 0.27, 0.4, 0.55, 0.7, 0.85, 1].map((t) => abs(rumo(t)[i]))));
  const eixo = [0, 1, 2].map((i) => (i === segue.indexOf(min(...segue)) ? 1 : 0));
  return folha(m, nu, nv, (u, v) => {
    const T = rumo(v);
    const N = norma(cruz(eixo, T));
    const B = cruz(T, N);
    const a = u * VOLTA;
    const p = caminho(v);
    return p.map((k, i) => k + r(v) * (cos(a) * N[i] + sin(a) * B[i]));
  }, cor, o);
}
const anel = (m, R, y, r, cor, o = {}) => tubo(m, (t) => [R * sin(t * VOLTA), y, R * cos(t * VOLTA)], r, cor, { nv: 40, ...o });

// A aba: embaixo, a beirada e em cima. fora(a) é até onde vai; curva(a, k), quanto ela sobe, de dentro (0) para fora (1).
const BEIRA = [[0, 0], [0.45, 0], [0.8, 0], [0.98, 0.1], [1, 0.5], [0.98, 0.9], [0.8, 1], [0.45, 1], [0, 1]];
function aba(m, dentro, fora, y, cor, { a0 = -PI, a1 = PI, alt = 0.024, curva = () => 0, nu = 48 } = {}) {
  const ate = typeof fora === 'function' ? fora : () => fora;
  const n = BEIRA.length - 1;
  return folha(m, nu, n, (u, v) => {
    const a = lerp(a0, a1, u);
    const i = min(n - 1, floor(v * n));
    const [k, h] = [0, 1].map((j) => lerp(BEIRA[i][j], BEIRA[i + 1][j], v * n - i));
    const r = lerp(dentro, ate(a), k);
    return [r * sin(a), y + h * alt + curva(a, k), r * cos(a)];
  }, cor);
}

// Uma placa em pé na frente do chapéu, dos dois lados. s vai de -1 a 1 e v de baixo para cima.
function placa(m, ponto, cor, tras = cor, nu = 28, nv = 6) {
  folha(m, nu, nv, (u, v) => ponto(u * 2 - 1, v), cor);
  folha(m, nu, nv, (u, v) => { const [x, y, z] = ponto(u * 2 - 1, v); return [x, y, z - 0.02]; }, tras, { sinal: -1 });
}

// Estrela chata virada para n.
function estrela(m, c, n, r, cor, pontas = 5) {
  n = norma(n);
  const lado = norma(cruz([0, 1, 0], n));
  const cima = cruz(n, lado);
  const ponta = (k) => {
    const a = (k / pontas) * PI;
    const q = k % 2 ? r * 0.42 : r;
    return m.vertice(c.map((v, i) => v + q * (sin(a) * lado[i] + cos(a) * cima[i])), n, cor3(cor), MAT.liso);
  };
  const meio = m.vertice(c.map((v, i) => v + n[i] * r * 0.18), n, cor3(cor), MAT.liso);
  const ids = Array.from({ length: pontas * 2 }, (_, k) => ponta(k));
  ids.forEach((id, k) => m.i.push(meio, id, ids[(k + 1) % ids.length]));
}

// Põe uma peça pronta dentro da outra, girada, aumentada e no lugar.
function juntar(m, t, { c = [0, 0, 0], e = 1, ...giro } = {}) {
  const base = m.v.length / 10;
  for (let k = 0; k < t.v.length; k += 10) {
    const p = girar(t.v.slice(k, k + 3).map((v) => v * e), giro);
    m.vertice([p[0] + c[0], p[1] + c[1], p[2] + c[2]], girar(t.v.slice(k + 3, k + 6), giro), t.v.slice(k + 6, k + 9), t.v[k + 9]);
  }
  for (const i of t.i) m.i.push(base + i);
  return m;
}
const peca = (m, giro, fazer) => { const t = new Malha(); fazer(t); return juntar(m, t, giro); };

// ---------- por cima do corpo ----------

// O raio do corpo em cada altura, um tico para fora do peão (que é feito de retas).
const LINHA = [[0, 0.005], [0.2, 0.012], [0.25, 0.035], [0.277, 0.07], [0.297, 0.14], [0.304, 0.22], [0.299, 0.32], [0.284, 0.42], [0.248, 0.52], [0.205, 0.62], [0.166, 0.68], [0.126, 0.74], [0.05, 0.775]];
function raio(y) {
  const n = LINHA.length;
  let k = 0;
  while (k < n - 2 && y > LINHA[k + 1][1]) k++;
  const [[r0, y0], [r1, y1]] = [LINHA[k], LINHA[k + 1]];
  const t = max(0, min(1, (y - y0) / (y1 - y0)));
  const inclina = (i) => {
    const [a, b] = [LINHA[max(0, i - 1)], LINHA[min(n - 1, i + 1)]];
    return ((b[0] - a[0]) / (b[1] - a[1])) * (y1 - y0);
  };
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * r0 + (t3 - 2 * t2 + t) * inclina(k) + (-2 * t3 + 3 * t2) * r1 + (t3 - t2) * inclina(k + 1);
}
const noCorpo = (a, y, folga = 0) => { const r = raio(y) + folga; return [r * sin(a), y, r * cos(a)]; };

// Um pano em volta do corpo, de y0 a y1. a0 e a1 (0 é a frente) recortam um pedaço e podem mudar com a altura.
function pano(m, y0, y1, cor, { a0 = -PI, a1 = PI, folga = 0.018, mais = () => 0, nu = 40, nv = 14, ...o } = {}) {
  const [de, ate] = [a0, a1].map((a) => (typeof a === 'function' ? a : () => a));
  return folha(m, nu, nv, (u, v) => {
    const y = lerp(y0, y1, v);
    const a = lerp(de(y), ate(y), u);
    return noCorpo(a, y, folga + mais(a, y));
  }, cor, o);
}
const remendo = (m, y0, y1, a0, a1, cor, folga = 0.028, o = {}) => pano(m, y0, y1, cor, { a0, a1, folga, nu: 12, nv: 10, ...o });
const calca = (m, cor, y1 = 0.2) => pano(m, 0.013, y1, cor, { folga: 0.012, nv: 10 });
const blusa = (m, cor, y0 = 0.17, o = {}) => pano(m, y0, 0.715, cor, { nv: 18, ...o });
const botao = (m, a, y, r, cor, folga = 0.018, o = {}) => bolota(m, noCorpo(a, y, folga), r, cor, { nu: 9, nv: 5, ...o });
const gola = (m, cor, r = 0.022, R = 0.2, y = 0.662) => anel(m, R, y, r, cor);

// ---------- chapéus ----------

const OURO = '#efb12f';
const NEVE = '#f4f1ea';
const PRETO = '#22232b';

// Touca de bicho: na frente para na testa, atrás desce até a nuca.
const touca = (a) => (60 + 48 * ((1 - cos(a)) / 2)) * GRAU;
const naTouca = (a, graus, r = 0.43) => { const f = graus * GRAU; return [r * sin(f) * sin(a), r * cos(f), r * sin(f) * cos(a)]; };

const CHAPEUS = {
  bone(m, cor) {
    peca(m, { ry: 0.8 }, (t) => {
      cupula(t, 0.426, 63 * GRAU, cor);
      aba(t, 0.355, (a) => 0.375 + 0.34 * max(0, cos((a / 1.15) * (PI / 2))) ** 0.6, 0.2, tom(cor, 0.72), { a0: -1.15, a1: 1.15, alt: 0.024, curva: (a, k) => 0.012 - 0.02 * a * a * k - 0.052 * k * k, nu: 28 });
      bolota(t, [0, 0.428, 0], [0.04, 0.02, 0.04], tom(cor, 0.72));
      for (const a of [0, PI / 3, (2 * PI) / 3]) tubo(t, (v) => { const f = (v * 2 - 1) * 62 * GRAU; return [0.427 * sin(f) * sin(a), 0.427 * cos(f), 0.427 * sin(f) * cos(a)]; }, 0.004, tom(cor, 0.6), { nu: 5, nv: 24 });
    });
  },
  gorro(m, cor) {
    cupula(m, 0.45, 62 * GRAU, cor, { achata: 1.12, nu: 88, onda: (a) => 1 + 0.012 * cos(22 * a) });
    volta(m, [[0.36, 0.2], [0.408, 0.208], [0.421, 0.25], [0.412, 0.295], [0.375, 0.31]], tom(cor, 0.74), { nu: 88, passos: 2, onda: (a) => 1 + 0.014 * cos(22 * a) });
    bolota(m, [0, 0.57, 0], 0.1, NEVE, { nu: 24, nv: 14, onda: (a, b) => 1 + 0.07 * sin(a * 6) * cos(b * 7) });
  },
  palha(m, cor) {
    const palha = (u, v, i, j) => tom('#e3c27a', j % 2 ? 0.88 : 1);
    volta(m, [[0.335, 0.24], [0.33, 0.4], [0.315, 0.47], [0.26, 0.52], [0.15, 0.545], [0, 0.55]], palha, { passos: 3 });
    aba(m, 0.3, 0.7, 0.245, palha, { curva: (a, k) => k * (0.018 * sin(3 * a + 1) + 0.01 * sin(5 * a)) - 0.015 * k * k });
    volta(m, [[0.342, 0.265], [0.34, 0.35]], cor);
  },
  cartola(m, cor) {
    const fita = cor === TINTAS[10][1] || cor === TINTAS[6][1] ? '#b52a33' : PRETO;
    volta(m, [[0.315, 0.25], [0.3, 0.42], [0.31, 0.62], [0.335, 0.8], [0.32, 0.815], [0, 0.815]], cor, { passos: 2 });
    aba(m, 0.28, 0.53, 0.24, cor, { alt: 0.028, curva: (a, k) => 0.075 * sin(a) ** 2 * k * k });
    volta(m, [[0.322, 0.268], [0.308, 0.37]], fita);
  },
  coroa(m) {
    const topo = (a) => 0.4 + 0.15 * abs(((((a / VOLTA) * 7 + 0.5) % 1) + 1) % 1 * 2 - 1);
    const parede = (r) => (u, v) => { const a = u * VOLTA - PI; const y = lerp(0.225, topo(a), v); const R = r + 0.09 * (y - 0.225); return [R * sin(a), y, R * cos(a)]; };
    folha(m, 84, 5, parede(0.352), OURO);
    folha(m, 84, 5, parede(0.338), tom(OURO, 0.7), { sinal: -1 });
    anel(m, 0.352, 0.235, 0.022, tom(OURO, 0.92));
    ['#d93a3f', '#2f6fd6', '#2f9e57', '#d93a3f', '#2f6fd6', '#2f9e57', '#7a48c0'].forEach((c, k) => {
      const a = (k / 7) * VOLTA;
      bolota(m, [0.383 * sin(a), 0.565, 0.383 * cos(a)], 0.03, NEVE);
      bolota(m, [0.372 * sin(a), 0.33, 0.372 * cos(a)], [0.03, 0.036, 0.03], c);
    });
  },
  festa(m, cor) {
    peca(m, { rz: -0.14, c: [0.02, 0, 0] }, (t) => {
      volta(t, [[0.285, 0.275], [0.006, 0.92]], cor, { passos: 6 });
      anel(t, 0.284, 0.283, 0.022, NEVE);
      for (let k = 0; k < 26; k++) {
        const v = 0.08 + (0.78 * k) / 26;
        const a = k * 2.4;
        const r = lerp(0.285, 0.006, v);
        bolota(t, [r * sin(a), lerp(0.275, 0.92, v), r * cos(a)], 0.024, ['#f5c52c', NEVE, '#5fc9e8'][k % 3], { nu: 8, nv: 5 });
      }
      bolota(t, [0, 0.93, 0], 0.07, '#f5c52c', { nu: 20, nv: 12, onda: (a, b) => 1 + 0.12 * sin(a * 5) * cos(b * 6) });
    });
  },
  cozinheiro(m) {
    volta(m, [[0.336, 0.22], [0.332, 0.46]], NEVE, { nu: 72, passos: 3, onda: (a) => 1 + 0.008 * cos(24 * a) });
    folha(m, 72, 18, (u, v) => {
      const a = u * VOLTA - PI;
      const f = v * PI;
      const r = (0.32 + 0.14 * sin(min(f, PI / 2) * 1)) * (v < 0.5 ? 1 : cos(f - PI / 2) ** 0.7) * (1 + 0.055 * cos(9 * a) * sin(f));
      return [r * sin(a), 0.45 + 0.17 * (1 - cos(f)) + 0.012 * cos(9 * a) * v, r * cos(a)];
    }, NEVE);
  },
  bruxo(m, cor) {
    aba(m, 0.28, 0.68, 0.235, tom(cor, 0.85), { curva: (a, k) => k * k * (0.03 * sin(2 * a + 0.6) + 0.012 * sin(5 * a)) });
    folha(m, 36, 26, (u, v) => {
      const a = u * VOLTA - PI;
      const r = (0.32 * (1 - v) ** 0.86 + 0.008) * (1 + 0.035 * sin(v * 24) * v);
      return [r * sin(a) + 0.24 * v ** 2.6, 0.24 + 0.74 * v - 0.1 * v ** 4, r * cos(a) - 0.05 * v];
    }, cor);
    volta(m, [[0.327, 0.262], [0.292, 0.35]], tom(cor, 0.35));
    m.caixa([0, 0.306, 0.317], [0.05, 0.04, 0.012], 0.008, OURO, { rx: -0.35 });
    m.caixa([0, 0.306, 0.322], [0.028, 0.02, 0.012], 0.004, tom(cor, 0.35), { rx: -0.35 });
    for (const [a, v, r] of [[0.7, 0.3, 0.045], [-0.6, 0.38, 0.05], [0.15, 0.56, 0.036], [-1.3, 0.2, 0.04], [1.4, 0.45, 0.035]]) {
      const R = 0.32 * (1 - v) ** 0.86 + 0.02;
      estrela(m, [R * sin(a) + 0.24 * v ** 2.6, 0.24 + 0.74 * v, R * cos(a) - 0.05 * v], [sin(a), 0.42, cos(a)], r, OURO);
    }
  },
  vaqueiro(m, cor) {
    const amassa = (p) => { const k = max(0, (p[1] - 0.38) / 0.2); return [p[0] * (1 - 0.1 * k), p[1] - k * 0.1 * Math.exp(-((p[0] / 0.1) ** 2)), p[2]]; };
    volta(m, [[0.33, 0.24], [0.325, 0.36], [0.31, 0.47], [0.27, 0.55], [0.17, 0.58], [0, 0.58]], cor, { passos: 3, nu: 48, mexer: amassa });
    aba(m, 0.29, (a) => 0.58 + 0.12 * abs(sin(a)), 0.24, cor, { nu: 64, curva: (a, k) => k * k * (0.2 * abs(sin(a)) ** 2.4 - 0.012) });
    volta(m, [[0.338, 0.262], [0.333, 0.335]], tom(cor, 0.4));
    estrela(m, [0, 0.3, 0.348], [0, 0.1, 1], 0.045, OURO);
  },
  cangaceiro(m) {
    const couro = '#8a5a30';
    cupula(m, 0.42, 62 * GRAU, tom(couro, 0.8));
    const frente = (s, v) => [0.6 * s, 0.215 + 0.05 * s * s + v * 0.43 * max(0, 1 - s * s) ** 0.5, 0.41 - 0.33 * s * s + 0.05 * v];
    placa(m, (s, v) => { const [x, y, z] = frente(s, v); return [x, y, -z * 0.95]; }, tom(couro, 0.55), tom(couro, 0.55));
    placa(m, frente, couro, tom(couro, 0.6));
    tubo(m, (t) => frente(t * 2 - 1, 1), 0.017, '#d9b57c', { nv: 44, nu: 8 });
    tubo(m, (t) => { const [x, y, z] = frente((t * 2 - 1) * 0.97, 0.12); return [x, y, z + 0.008]; }, 0.013, '#d9b57c', { nv: 36, nu: 8 });
    for (const [s, r] of [[-0.46, 0.066], [0, 0.085], [0.46, 0.066]]) { const [x, y, z] = frente(s, s ? 0.5 : 0.56); estrela(m, [x, y, z + 0.012], [s * 0.7, 0, 1], r, NEVE, 8); bolota(m, [x + s * 0.01, y, z + 0.02], [0.02, 0.02, 0.01], OURO); }
    for (const s of [-0.7, -0.24, 0.24, 0.7]) { const [x, y, z] = frente(s, 0.42); bolota(m, [x, y, z + 0.008], [0.03, 0.03, 0.01], OURO, { ry: s * 0.6 }); }
  },
  pirata(m, cor) {
    cupula(m, 0.42, 60 * GRAU, cor);
    const frente = (s, v) => [0.66 * s, 0.225 + 0.05 * abs(s) ** 3 + v * (0.4 * max(0, 1 - abs(s) ** 2.3) ** 0.9 + 0.035), 0.41 - 0.36 * s * s + 0.04 * v];
    placa(m, (s, v) => { const [x, y, z] = frente(s, v); return [x, y, -z]; }, tom(cor, 0.7), tom(cor, 0.7), 32);
    placa(m, frente, cor, tom(cor, 0.7), 32);
    const fio = claro(cor) ? '#c98b1d' : OURO;
    tubo(m, (t) => frente(t * 2 - 1, 1), 0.018, fio, { nv: 48, nu: 8 });
    const osso = '#f6f1e2';
    bolota(m, [0, 0.475, 0.43], [0.082, 0.074, 0.03], osso, { nu: 18 });
    m.caixa([0, 0.41, 0.43], [0.042, 0.028, 0.02], 0.012, osso);
    for (const s of [-1, 1]) {
      bolota(m, [0.031 * s, 0.472, 0.452], [0.02, 0.022, 0.012], PRETO, { nu: 10, nv: 6 });
      tubo(m, (t) => [(t * 2 - 1) * 0.14 * s, 0.31 + t * 0.075, 0.43], 0.013, osso, { nv: 3, nu: 8 });
      for (const t of [0, 1]) for (const d of [-1, 1]) bolota(m, [(t * 2 - 1) * 0.145 * s, 0.31 + t * 0.075 + d * 0.013, 0.43], 0.018, osso, { nu: 8, nv: 6 });
    }
  },
  viking(m) {
    const aco = '#a7b0ba';
    cupula(m, 0.428, 62 * GRAU, aco);
    tubo(m, (t) => { const f = (t * 2 - 1) * 60 * GRAU; return [0, 0.43 * cos(f), 0.43 * sin(f)]; }, 0.02, OURO, { nv: 30 });
    volta(m, [[0.375, 0.2], [0.404, 0.205], [0.4, 0.275], [0.36, 0.285]], OURO);
    for (let k = 0; k < 12; k++) { const a = ((k + 0.5) / 12) * VOLTA; bolota(m, [0.402 * sin(a), 0.24, 0.402 * cos(a)], 0.014, tom(OURO, 0.6), { nu: 8, nv: 5 }); }
    for (const s of [-1, 1]) {
      const chifre = (t) => [s * (0.36 + 0.27 * sin(t * 1.9)), 0.26 + 0.46 * max(0, t) ** 1.5, 0.02 + 0.06 * t];
      tubo(m, chifre, (t) => 0.082 * (1 - t) ** 0.75 + 0.004, (u, v) => tom('#f2e6c8', 1 - 0.35 * v ** 3), { nv: 18, nu: 16 });
      tubo(m, (t) => chifre(t * 0.1 - 0.02), 0.088, OURO, { nv: 3, nu: 16 });
    }
  },
  natal(m, cor) {
    const eixo = (t) => [0.02 + 0.5 * t ** 1.7, 0.26 + 0.42 * sin(t * 2.5), -0.02 * t];
    tubo(m, eixo, (t) => 0.37 * (1 - t) ** 0.72 + 0.02, cor, { nu: 28, nv: 26 });
    tubo(m, (t) => [0.375 * sin(t * VOLTA), 0.255, 0.375 * cos(t * VOLTA)], (t) => 0.062 * (1 + 0.07 * sin(t * VOLTA * 13)), NEVE, { nv: 78, nu: 12 });
    bolota(m, eixo(1.03), 0.085, NEVE, { nu: 22, nv: 13, onda: (a, b) => 1 + 0.07 * sin(a * 6) * cos(b * 7) });
  },
  gato(m, cor) {
    tubo(m, (t) => { const f = lerp(-78, 78, t) * GRAU; return [0.413 * sin(f), 0.413 * cos(f), 0]; }, 0.018, tom(cor, 0.7), { nv: 30 });
    for (const s of [-1, 1]) {
      peca(m, { rz: -s * 0.42, c: [s * 0.225, 0.32, 0.01] }, (t) => {
        const orelha = (r, alto, z) => (u, v) => { const a = u * VOLTA - PI; const k = (1 - v) ** 0.82; return [r * k * sin(a), v * alto, z + r * 0.42 * k * cos(a)]; };
        folha(t, 24, 10, orelha(0.155, 0.31, 0), cor);
        folha(t, 24, 10, orelha(0.098, 0.215, 0.034), '#f2a3b8');
      });
    }
  },
  flores(m) {
    anel(m, 0.35, 0.275, 0.022, '#3f8f4a');
    const petalas = ['#ee6fa8', NEVE, '#f07f2e', '#a06be0', '#f6d23c', '#e5484d'];
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * VOLTA;
      const c = petalas[k % petalas.length];
      const n = norma([sin(a), 0.35, cos(a)]);
      const lado = norma(cruz([0, 1, 0], n));
      const cima = cruz(n, lado);
      const centro = [0.362 * sin(a), 0.293 + 0.012 * (k % 2), 0.362 * cos(a)];
      for (let j = 0; j < 5; j++) { const b = (j / 5) * VOLTA; bolota(m, centro.map((v, i) => v + 0.043 * (cos(b) * cima[i] + sin(b) * lado[i]) + n[i] * 0.012), 0.036, c, { nu: 9, nv: 6 }); }
      bolota(m, centro.map((v, i) => v + n[i] * 0.036), 0.027, c === '#f6d23c' ? '#a8571d' : '#f6d23c', { nu: 9, nv: 6 });
      const b = a + VOLTA / 22;
      bolota(m, [0.362 * sin(b), 0.262, 0.362 * cos(b)], [0.05, 0.022, 0.022], '#57ab5c', { nu: 8, nv: 6, ry: b });
    }
  },
  fones(m, cor) {
    tubo(m, (t) => { const f = lerp(-88, 88, t) * GRAU; return [0.475 * sin(f), 0.475 * cos(f), 0]; }, (t) => 0.024 + 0.014 * sin(t * PI) ** 4, PRETO, { nv: 36 });
    for (const s of [-1, 1]) {
      bolota(m, [s * 0.415, 0, 0.02], [0.062, 0.135, 0.13], '#34363f', { nu: 20, nv: 14 });
      bolota(m, [s * 0.465, 0, 0.02], [0.062, 0.115, 0.11], cor, { nu: 20, nv: 14 });
      bolota(m, [s * 0.522, 0, 0.02], [0.012, 0.05, 0.05], NEVE, { nu: 14, nv: 8 });
    }
  },
  aureola(m) {
    anel(m, 0.27, 0.64, 0.032, '#ffd76a', { mat: MAT.lampadinha, nu: 12 });
  },
  pinguim(m) {
    cupula(m, 0.434, touca, '#262833', { nu: 48, nv: 16 });
    tubo(m, (t) => { const a = t * VOLTA; return naTouca(a, touca(a) / GRAU, 0.43); }, 0.014, NEVE, { nv: 60, nu: 8 });
    for (const s of [-1, 1]) {
      bolota(m, naTouca(s * 0.62, 33, 0.425), [0.075, 0.08, 0.04], NEVE, { rx: -0.55, ry: s * 0.4, nu: 18 });
      bolota(m, naTouca(s * 0.55, 35, 0.457), [0.034, 0.038, 0.02], PRETO, { rx: -0.55, ry: s * 0.4 });
    }
    bolota(m, naTouca(0, 47, 0.47), [0.07, 0.034, 0.085], '#f39a2b', { rx: 0.15 });
    for (const x of [-0.03, 0, 0.03]) tubo(m, (t) => [x + x * 1.6 * t, 0.42 + 0.13 * t, -0.03 - 0.05 * t], (t) => 0.014 * (1 - t) + 0.004, '#262833', { nv: 6, nu: 7 });
  },
  dino(m, cor) {
    cupula(m, 0.434, touca, cor, { nu: 48, nv: 16 });
    const espinho = tom(TINTAS[1][1] === cor ? '#2f9e57' : '#f07f2e', 1);
    for (const [g, r] of [[20, 0.062], [0, 0.085], [-24, 0.105], [-50, 0.105]]) {
      const [x, y, z] = naTouca(0, g, 0.42);
      peca(m, { rx: g * GRAU, c: [x, y, z] }, (t) => folha(t, 14, 6, (u, v) => { const a = u * VOLTA - PI; const k = 1 - v; return [r * 0.72 * k * sin(a), v * r * 2, r * k * cos(a)]; }, espinho));
    }
    for (const s of [-1, 1]) {
      bolota(m, naTouca(s * 0.75, 36, 0.43), [0.075, 0.085, 0.06], tom(cor, 1.1), { nu: 16 });
      bolota(m, naTouca(s * 0.68, 38, 0.468), [0.05, 0.056, 0.035], '#fbf3c9', { nu: 14 });
      bolota(m, naTouca(s * 0.63, 39, 0.496), [0.014, 0.04, 0.014], PRETO, { nu: 8, nv: 6 });
      bolota(m, naTouca(s * 0.17, 47, 0.434), 0.013, tom(cor, 0.3), { nu: 8, nv: 6 });
    }
    for (let k = -4; k <= 4; k++) { const a = k * 0.26; const [x, y, z] = naTouca(a, touca(a) / GRAU - 1, 0.43); folha(m, 8, 3, (u, v) => { const b = u * VOLTA - PI; return [x + 0.03 * v * sin(b), y - 0.055 * (1 - v) + 0.006, z + 0.02 * v * cos(b)]; }, NEVE); }
  },
};
// Quanto cada um vai para trás, em graus; e quais encaixam em volta da cabeça, sem inclinar.
const INCLINA = { fones: 0, gato: 8, aureola: 14, festa: 16, flores: 22 };

// ---------- roupas ----------

const JEANS = '#33497a';
const V = (y0, y1, largo) => (y) => largo * max(0, (y - y0) / (y1 - y0)) ** 0.9; // decote que abre para cima

// letra: a cor da inicial no peito; sem ela, a peça tem frente própria e a inicial some.
const ROUPAS = {
  listrada(m, cor) {
    calca(m, claro(cor) || cor === TINTAS[6][1] ? '#8a5a3a' : JEANS);
    blusa(m, (u, v) => (floor(v * 9) % 2 ? NEVE : cor), 0.17, { nv: 27 });
    gola(m, cor);
    return { letra: null };
  },
  time(m, cor) {
    const brasil = cor === TINTAS[2][1];
    const fio = brasil ? '#1f8f4d' : claro(cor) ? '#2b2d38' : NEVE;
    calca(m, brasil ? '#2456b8' : tom(cor, claro(cor) ? 0.16 : 0.42), 0.19);
    blusa(m, cor);
    pano(m, 0.17, 0.2, fio, { folga: 0.024, nv: 2 });
    for (const s of [-1, 1]) remendo(m, 0.19, 0.7, s * 1.35 - 0.14, s * 1.35 + 0.14, fio, 0.024);
    gola(m, fio, 0.026);
    return { letra: fio };
  },
  moletom(m, cor) {
    calca(m, '#3a3d49', 0.16);
    blusa(m, cor, 0.13, { folga: 0.03 });
    pano(m, 0.115, 0.165, tom(cor, 0.72), { folga: 0.036, nu: 80, nv: 4, mais: (a) => 0.004 * cos(30 * a) });
    remendo(m, 0.175, 0.325, (y) => -lerp(0.72, 0.42, (y - 0.175) / 0.15), (y) => lerp(0.72, 0.42, (y - 0.175) / 0.15), tom(cor, 0.82), 0.045);
    tubo(m, (t) => { const a = t * VOLTA; return [0.215 * sin(a), 0.655 - 0.01 * cos(a), 0.215 * cos(a) - 0.03]; }, (t) => 0.05 + 0.035 * (1 - cos(t * VOLTA)) / 2, tom(cor, 0.86), { nv: 40, nu: 14 });
    for (const s of [-1, 1]) { tubo(m, (t) => noCorpo(s * lerp(0.42, 0.3, t), lerp(0.61, 0.485, t), 0.043), 0.009, NEVE, { nv: 6, nu: 7 }); botao(m, s * 0.3, 0.48, 0.014, tom(NEVE, 0.8), 0.045); }
    return { letra: claro(cor) ? '#2b2d38' : '#ffffff' };
  },
  terno(m, cor) {
    const lapela = claro(cor) ? tom(cor, 0.72) : tom(cor, 1.9);
    calca(m, tom(cor, 0.85), 0.18);
    blusa(m, cor, 0.13, { folga: 0.026 });
    const abre = V(0.31, 0.7, 0.72);
    remendo(m, 0.31, 0.712, (y) => -abre(y), abre, '#f6f4ee', 0.034, { nv: 16 });
    remendo(m, 0.33, 0.6, (y) => -0.13 * min(1, (y - 0.3) * 12) * (1.25 - y), (y) => 0.13 * min(1, (y - 0.3) * 12) * (1.25 - y), '#b52a33', 0.045);
    botao(m, 0, 0.6, [0.034, 0.028, 0.022], '#8f1f29', 0.045);
    const larga = (y) => 0.24 * max(0, sin(((y - 0.31) / 0.42) * PI)) ** 0.6;
    for (const s of [-1, 1]) remendo(m, 0.31, 0.712, (y) => s * abre(y) - (s < 0 ? larga(y) : 0), (y) => s * abre(y) + (s > 0 ? larga(y) : 0), lapela, 0.042, { nv: 18 });
    remendo(m, 0.13, 0.31, -0.012, 0.012, tom(cor, 0.4), 0.03, { nu: 2 });
    for (const y of [0.27, 0.2]) botao(m, 0.07, y, 0.015, tom(cor, claro(cor) ? 0.3 : 3), 0.028);
    remendo(m, 0.455, 0.5, 0.78, 0.98, NEVE, 0.036, { nu: 4, nv: 3 });
    return { letra: null };
  },
  vestido(m, cor) {
    const roda = (a, y) => { const k = max(0, (0.4 - y) / 0.35); return 0.19 * k ** 1.15 + 0.022 * k * cos(9 * a); };
    pano(m, 0.013, 0.12, NEVE, { folga: 0.01, nv: 5 });
    pano(m, 0.055, 0.41, cor, { mais: roda, nu: 90, nv: 14 });
    pano(m, 0.05, 0.075, NEVE, { folga: 0.024, mais: roda, nu: 90, nv: 2 });
    blusa(m, cor, 0.4);
    pano(m, 0.385, 0.425, tom(cor, 0.5), { folga: 0.03, nv: 4 });
    for (let k = 0; k < 44; k++) { const [a, y] = [k * 2.4, 0.1 + (0.27 * k) / 44]; botao(m, a, y, 0.019, NEVE, 0.014 + roda(a, y), { nu: 8 }); }
    for (const s of [-1, 1]) bolota(m, noCorpo(s * 0.16, 0.408, 0.045), [0.05, 0.032, 0.018], tom(cor, 0.5), { rz: s * 0.35 });
    gola(m, NEVE, 0.03);
    return { letra: null };
  },
  macacao(m, cor) {
    const brim = '#2f5bb0';
    blusa(m, cor, 0.3, { folga: 0.014 });
    pano(m, 0.013, 0.36, brim, { folga: 0.026, nv: 16 });
    remendo(m, 0.35, 0.565, (y) => -lerp(0.75, 0.55, (y - 0.35) / 0.215), (y) => lerp(0.75, 0.55, (y - 0.35) / 0.215), brim, 0.03);
    remendo(m, 0.42, 0.515, -0.27, 0.27, tom(brim, 0.72), 0.038);
    for (const s of [-1, 1]) {
      remendo(m, 0.54, 0.71, s * 0.52 - 0.13, s * 0.52 + 0.13, brim, 0.036, { nu: 5 });
      remendo(m, 0.35, 0.71, PI + s * 0.45 - 0.13, PI + s * 0.45 + 0.13, brim, 0.03, { nu: 5 });
      botao(m, s * 0.5, 0.545, [0.03, 0.03, 0.02], '#f5c52c', 0.036, { nu: 12 });
    }
    gola(m, tom(cor, 0.8));
    return { letra: null };
  },
  cachecol(m, cor) {
    const faixa = claro(cor) ? tom(cor, 0.45) : NEVE;
    tubo(m, (t) => { const a = t * VOLTA; return [0.212 * sin(a), 0.645 + 0.016 * sin(a), 0.212 * cos(a)]; }, 0.064, (u, v, i, j) => (floor(j / 3) % 4 === 0 ? faixa : cor), { nv: 48, nu: 14 });
    remendo(m, 0.3, 0.64, (y) => 0.5 + 0.08 * (y - 0.3), (y) => 0.92 + 0.08 * (y - 0.3), (u, v, i, j) => (j === 1 || j === 2 || j === 5 || j === 6 ? faixa : cor), 0.05, { nv: 14 });
    for (let k = 0; k < 5; k++) tubo(m, (t) => noCorpo(0.54 + k * 0.085, 0.302 - 0.04 * t, 0.05), 0.008, cor, { nv: 2, nu: 6 });
    return { letra: '' };
  },
  capa(m, cor) {
    const solta = (d) => (u, v) => {
      const s = u * 2 - 1;
      return [s * (0.16 + 0.36 * v ** 0.8), 0.685 - 0.665 * v, -(0.13 + 0.22 * v ** 0.55) - 0.05 * (1 - s * s) + 0.03 * v * cos(s * 9) + 0.36 * v * abs(s) ** 2.6 + d];
    };
    folha(m, 40, 16, solta(0), tom(cor, 0.62), { sinal: -1 });
    folha(m, 40, 16, solta(-0.012), cor);
    tubo(m, (t) => { const a = t * VOLTA; return [0.205 * sin(a), 0.66 - 0.018 * cos(a), 0.205 * cos(a)]; }, 0.036, cor, { nv: 40, nu: 12 });
    bolota(m, [0, 0.632, 0.242], [0.036, 0.036, 0.016], OURO, { nu: 16 });
    return { letra: '' };
  },
  havaiana(m, cor) {
    calca(m, '#d8c49a');
    blusa(m, cor, 0.15, { folga: 0.024 });
    const abre = V(0.5, 0.7, 0.5);
    remendo(m, 0.5, 0.712, (y) => -abre(y), abre, NEVE, 0.03);
    for (const s of [-1, 1]) remendo(m, 0.5, 0.712, (y) => s * abre(y) - (s < 0 ? 0.2 : 0), (y) => s * abre(y) + (s > 0 ? 0.2 : 0), tom(cor, 0.78), 0.034);
    [[-0.62, 0.27], [0.5, 0.22], [0.75, 0.44], [-0.2, 0.42], [-1.15, 0.45], [1.35, 0.28], [-1.6, 0.25], [2.2, 0.4], [-2.4, 0.42], [3, 0.28], [0.08, 0.2], [1.55, 0.52]].forEach(([a, y], k) => {
      const c = [NEVE, '#ff8a5c', '#ffd23f'][k % 3];
      const n = noCorpo(a, y, 0.026);
      const lado = [cos(a), 0, -sin(a)];
      for (let j = 0; j < 5; j++) { const b = (j / 5) * VOLTA + k; bolota(m, [n[0] + 0.033 * cos(b) * lado[0], y + 0.033 * sin(b), n[2] + 0.033 * cos(b) * lado[2]], [0.026, 0.026, 0.012], c, { ry: a, nu: 8, nv: 6 }); }
      bolota(m, noCorpo(a, y, 0.036), [0.014, 0.014, 0.01], k % 3 === 2 ? '#c2452f' : '#f5c52c', { nu: 7, nv: 5 });
    });
    for (const y of [0.46, 0.36, 0.26]) botao(m, 0, y, 0.012, NEVE, 0.026);
    return { letra: null };
  },
  pijama(m, cor) {
    const fio = claro(cor) ? tom(cor, 0.55) : NEVE;
    pano(m, 0.013, 0.715, (u, v, i) => (i % 4 === 0 ? fio : cor), { nu: 84, nv: 22, folga: 0.022 });
    pano(m, 0.165, 0.18, tom(cor, 0.5), { folga: 0.026, nv: 1 });
    remendo(m, 0.18, 0.66, -0.045, 0.045, fio, 0.03, { nu: 3 });
    for (const y of [0.54, 0.43, 0.32, 0.22]) botao(m, 0, y, 0.016, tom(cor, 0.4), 0.032);
    for (const s of [-1, 1]) remendo(m, 0.555, 0.7, (y) => (s < 0 ? -0.1 - 0.5 * ((y - 0.555) / 0.145) : 0.02), (y) => (s < 0 ? -0.02 : 0.1 + 0.5 * ((y - 0.555) / 0.145)), fio, 0.036);
    remendo(m, 0.36, 0.45, 0.55, 0.95, tom(cor, 0.72), 0.032);
    return { letra: null };
  },
  avental(m, cor) {
    const barra = claro(cor) ? '#d93a3f' : NEVE;
    remendo(m, 0.05, 0.42, (y) => -1.05 - 0.25 * (0.42 - y), (y) => 1.05 + 0.25 * (0.42 - y), cor, 0.024, { nu: 24 });
    remendo(m, 0.05, 0.075, -1.14, 1.14, barra, 0.03, { nu: 24, nv: 2 });
    remendo(m, 0.4, 0.61, (y) => -lerp(0.8, 0.62, (y - 0.4) / 0.21), (y) => lerp(0.8, 0.62, (y - 0.4) / 0.21), cor, 0.024);
    pano(m, 0.392, 0.418, barra, { folga: 0.03, nv: 2, mais: (a) => (abs(a) < 0.95 ? 0 : -0.018) });
    remendo(m, 0.16, 0.29, -0.42, 0.42, tom(cor, 0.82), 0.034);
    remendo(m, 0.275, 0.292, -0.42, 0.42, barra, 0.038, { nv: 1 });
    for (const s of [-1, 1]) { remendo(m, 0.6, 0.715, s * 0.6 - 0.08, s * 0.6 + 0.08, barra, 0.024, { nu: 3 }); bolota(m, noCorpo(PI + s * 0.2, 0.405, 0.05), [0.075, 0.04, 0.02], barra, { rz: s * 0.4 }); }
    return { letra: claro(cor) ? '#8f1f29' : '#ffffff' };
  },
  quimono(m, cor) {
    const faixa = cor === TINTAS[0][1] || cor === TINTAS[8][1] ? '#26345f' : '#c8303c';
    const beira = claro(cor) ? '#26345f' : NEVE;
    pano(m, 0.013, 0.715, cor, { folga: 0.022, nv: 22 });
    remendo(m, 0.55, 0.712, (y) => -V(0.55, 0.7, 0.4)(y), V(0.55, 0.7, 0.4), '#f6f4ee', 0.028);
    const faixinha = (s, folga) => { const meio = (y) => s * lerp(-0.5, 0.52, (y - 0.4) / 0.31); remendo(m, 0.4, 0.712, (y) => meio(y) - 0.09, (y) => meio(y) + 0.09, beira, folga, { nu: 5, nv: 14 }); };
    faixinha(-1, 0.032);
    faixinha(1, 0.038);
    remendo(m, 0.015, 0.31, (y) => 0.34 - 0.5 * (0.31 - y), (y) => 0.47 - 0.5 * (0.31 - y), beira, 0.028, { nu: 4 });
    pano(m, 0.3, 0.425, faixa, { folga: 0.04, nv: 6 });
    pano(m, 0.352, 0.372, OURO, { folga: 0.046, nv: 1 });
    bolota(m, [0, 0.4, -0.35], [0.15, 0.1, 0.05], faixa, { nu: 18 });
    for (const [a, y] of [[-0.75, 0.2], [-1.1, 0.12], [1.2, 0.2], [0.95, 0.1], [-1.2, 0.52], [1.15, 0.5]]) for (let j = 0; j < 5; j++) { const b = (j / 5) * VOLTA; const [x, , z] = noCorpo(a, y, 0.024); bolota(m, [x + 0.022 * cos(b) * cos(a), y + 0.022 * sin(b), z - 0.022 * cos(b) * sin(a)], [0.016, 0.016, 0.008], '#f7b9cf', { ry: a, nu: 7, nv: 5 }); }
    return { letra: null };
  },
  bailarina(m, cor) {
    const tule = tom(cor, 1.35).map((v) => min(1, v * 0.8 + 0.18));
    calca(m, tule, 0.24);
    blusa(m, cor, 0.24);
    [[0.6, 0.29, 0.05, 11, 0], [0.56, 0.325, 0.045, 13, 1], [0.47, 0.355, 0.04, 9, 2]].forEach(([r, y, sobe, n, f], k) => {
      aba(m, 0.25, (a) => r + 0.018 * cos(n * a + f), y, k === 1 ? tom(cor, 1.05) : tule, { nu: 110, alt: 0.008, curva: (a, q) => q * (0.03 * sin(n * a + f) - 0.03) + sobe * q * (1 - q) * 2 });
    });
    pano(m, 0.375, 0.41, tom(cor, 0.6), { folga: 0.028, nv: 3 });
    for (const s of [-1, 1]) { bolota(m, noCorpo(s * 0.17, 0.395, 0.045), [0.05, 0.034, 0.018], tom(cor, 0.6), { rz: s * 0.35 }); }
    botao(m, 0, 0.55, [0.02, 0.02, 0.014], NEVE, 0.022);
    return { letra: null };
  },
  sueter(m, cor) {
    const fio = claro(cor) ? '#b52a33' : NEVE;
    // Tricô: cada letra é um ponto, repetido em volta. De baixo para cima.
    const pontos = ['........', 'x.x.x.x.', '........', '...g....', '..ggg...', '.ggggg..', '..ggg...', '.ggggg..', '..ggg...', '...y....', '........', 'x...x...', '.x.x.x.x', '..x...x.', '........', 'x.x.x.x.', '........', '........', '........', '........'];
    const lado = { x: fio, g: claro(cor) ? '#1f7a45' : '#3fbf6d', y: '#f5c52c', '.': cor };
    calca(m, '#3a3d49', 0.16);
    blusa(m, (u, v, i, j) => lado[pontos[j][(i + 4) % 8]], 0.15, { nu: 72, nv: 20, folga: 0.03 });
    pano(m, 0.115, 0.16, fio, { folga: 0.034, nu: 80, nv: 4, mais: (a) => 0.005 * cos(32 * a) });
    gola(m, fio, 0.042, 0.205, 0.655);
    return { letra: null };
  },
  astronauta(m) {
    const branco = '#eceef2';
    pano(m, 0.013, 0.715, branco, { folga: 0.042, nv: 22, nu: 44 });
    pano(m, 0.09, 0.115, '#d9483f', { folga: 0.05, nv: 2 });
    pano(m, 0.13, 0.15, '#2f6fd6', { folga: 0.05, nv: 2 });
    pano(m, 0.3, 0.345, '#8b93a1', { folga: 0.052, nv: 3 });
    anel(m, 0.235, 0.655, 0.05, '#a9b1bd', { nu: 14 });
    anel(m, 0.262, 0.64, 0.018, '#d9483f');
    m.caixa([0, 0.455, 0.305], [0.115, 0.075, 0.035], 0.018, '#c4cad4', { rx: -0.22 });
    [['#ff5a4d', -0.07], ['#ffd34d', -0.025], ['#5be08a', 0.02]].forEach(([c, x]) => bolota(m, [x, 0.487, 0.337], [0.015, 0.015, 0.01], c, { mat: MAT.lampadinha, nu: 10, nv: 6 }));
    m.caixa([0.075, 0.485, 0.334], [0.02, 0.016, 0.01], 0.004, '#23262f', { rx: -0.22 });
    m.caixa([0, 0.427, 0.345], [0.085, 0.014, 0.008], 0.004, '#4a5160', { rx: -0.22 });
    for (const s of [-1, 1]) tubo(m, (t) => [s * lerp(0.12, 0.33, t), 0.45 - 0.1 * sin(t * PI), 0.32 * cos(t * 1.6)], 0.018, '#8b93a1', { nv: 14 });
    m.caixa([0, 0.44, -0.36], [0.29, 0.25, 0.09], 0.05, '#d3d8e0');
    return { letra: null };
  },
  pinguim(m) {
    const preto = '#262833';
    pano(m, 0.013, 0.715, preto, { folga: 0.034, nv: 20 });
    const barriga = (y) => 1.12 * sqrt(max(0, 1 - ((y - 0.27) / 0.33) ** 2));
    remendo(m, 0.018, 0.6, (y) => -barriga(y), barriga, NEVE, 0.042, { nu: 24, nv: 22 });
    for (const s of [-1, 1]) {
      bolota(m, [s * 0.375, 0.37, 0.02], [0.034, 0.17, 0.085], preto, { rz: s * 0.38, nu: 16, nv: 12 });
      bolota(m, [s * 0.125, 0.032, 0.315], [0.095, 0.032, 0.11], '#f39a2b', { ry: s * 0.25, nu: 18 });
    }
    return { letra: null };
  },
  dino(m, cor) {
    const espinho = TINTAS[1][1] === cor ? '#2f9e57' : '#f07f2e';
    pano(m, 0.013, 0.715, cor, { folga: 0.036, nv: 20 });
    const barriga = (y) => 0.95 * sqrt(max(0, 1 - ((y - 0.28) / 0.33) ** 2));
    const [b0, b1] = [tom(cor, 1.5).map((v) => min(1, v * 0.7 + 0.25)), tom(cor, 1.3).map((v) => min(1, v * 0.7 + 0.14))];
    remendo(m, 0.018, 0.605, (y) => -barriga(y), barriga, (u, v, i, j) => (floor(j / 3) % 2 ? b1 : b0), 0.044, { nu: 20, nv: 24 });
    const rabo = (t) => [0.12 + 0.52 * sin(t * 1.5), 0.13 + 0.16 * t * t, -0.22 - 0.14 * sin(t * 2.4)];
    tubo(m, rabo, (t) => 0.15 * (1 - t) ** 0.8 + 0.008, cor, { nv: 20, nu: 16 });
    for (const t of [0.35, 0.52, 0.68, 0.82]) { const [x, y, z] = rabo(t); const r = 0.15 * (1 - t) ** 0.8; const q = 0.05 * (1.25 - t); folha(m, 12, 5, (u, v) => { const a = u * VOLTA - PI; const k = 1 - v; return [x + q * k * sin(a), y + r * 0.85 + v * q * 2.2, z + q * 0.6 * k * cos(a)]; }, espinho); }
    for (const s of [-1, 1]) {
      bolota(m, noCorpo(s * 0.78, 0.44, 0.07), [0.045, 0.04, 0.085], tom(cor, 0.88), { ry: s * 0.45, rx: 0.25, nu: 14 });
      bolota(m, [s * 0.15, 0.04, 0.3], [0.1, 0.045, 0.11], tom(cor, 0.88), { ry: s * 0.25, nu: 18 });
      for (const d of [-1, 0, 1]) bolota(m, [s * 0.17 + d * 0.045, 0.028, 0.4 - abs(d) * 0.012], 0.018, NEVE, { nu: 8, nv: 6 });
    }
    return { letra: null };
  },
};

// ---------- rosto ----------
// Em cima dos olhos e da boca, no mesmo quadro de 100 por 100: olhos em (37, 41) e (63, 41), boca em (50, 62).

const oculos = (cor, aros, extra = '') => `<g fill="none" stroke="${cor}" stroke-linecap="round"><path stroke-width="3" d="M25 38.500 11.500 35.500M75 38.500 88.500 35.500"/>${aros}</g>${extra}`;
const BRILHO = '<path d="M29.500 38q1.500-5 6-6M55.500 38q1.500-5 6-6" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>';
const coracao = (x) => `M${x} 56C${x - 9} 49 ${x - 15} 43.500 ${x - 15} 37c0-5 3.500-8.500 7.700-8.500 3 0 5.800 1.700 7.300 4.700 1.500-3 4.300-4.700 7.300-4.700 4.200 0 7.700 3.500 7.700 8.500 0 6.500-6 12-15 19z`;
// Os óculos de pixel, linha por linha: P preto, B branco.
const PIXELS = ['PPPPPPPPPPPPPPPPPP', '.PPBPBPPPPPBPBPPP.', '..PPBPBPP.PPBPBPP.', '...PPPPP...PPPPP..'];

const ROSTOS = {
  redondos: (c) => oculos(c, `<circle cx="37" cy="41" r="11.800" stroke-width="3.400" fill="#dff1ff" fill-opacity=".2"/><circle cx="63" cy="41" r="11.800" stroke-width="3.400" fill="#dff1ff" fill-opacity=".2"/>`, BRILHO),
  quadrados: (c) => oculos(c, `<rect x="24" y="30.500" width="24" height="21" rx="5" stroke-width="4" fill="#dff1ff" fill-opacity=".2"/><rect x="52" y="30.500" width="24" height="21" rx="5" stroke-width="4" fill="#dff1ff" fill-opacity=".2"/><path stroke-width="4" d="M48 38h4"/>`, BRILHO),
  escuros: () => '<path d="M23 36 8 33M77 36l15-3" stroke="#101116" stroke-width="3.500" stroke-linecap="round"/><path d="M21 31.500c9-2 20-2 28 .8h2c8-2.800 19-2.800 28-.8 1.500 10-2.500 22-14.500 22-7.500 0-11.500-6-12.500-13.500q-2-2-4 0C47 47.500 43 53.500 35.500 53.500 23.500 53.500 19.500 41.500 21 31.500z" fill="#14151b"/><path d="m27 46 8-12M32 49l9-13.500M58 46l8-12M63 49l9-13.500" stroke="#fff" stroke-opacity=".28" stroke-width="2.600" stroke-linecap="round"/>',
  coracao: (c) => `<path d="M24 35 10 32M76 35l14-3" stroke="${c}" stroke-width="3" stroke-linecap="round"/><path d="${coracao(35.5)}${coracao(64.5)}" fill="${c}" fill-opacity=".86" stroke="#fff" stroke-width="2.400" stroke-linejoin="round"/><path d="M26.500 38q0-4.500 3.500-5.500M55.500 38q0-4.500 3.500-5.500" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.200" stroke-linecap="round"/>`,
  pixel: () => `<g shape-rendering="crispEdges">${PIXELS.map((l, y) => [...l].map((p, x) => (p === '.' ? '' : `<rect x="${(12.5 + x * 4.2).toFixed(1)}" y="${(32 + y * 5).toFixed(1)}" width="4.400" height="5.200" fill="${p === 'P' ? '#101116' : '#f4f4f6'}"/>`)).join('')).join('')}</g>`,
  tresd: () => '<path d="M20 34 8 31.500M80 34l12-2.500" stroke="#f4f1ea" stroke-width="4" stroke-linecap="round"/><path d="M19 29.500h62q2.500 0 2.500 2.500v17q0 4-4 4H60q-3 0-4.500-3l-2.500-4.500q-3-3-6 0L44.500 50q-1.500 3-4.500 3H20.500q-4 0-4-4V32q0-2.500 2.500-2.500z" fill="#f4f1ea"/><rect x="21.500" y="33.500" width="24" height="15" rx="2.500" fill="#e8323c" fill-opacity=".88"/><rect x="54.500" y="33.500" width="24" height="15" rx="2.500" fill="#1fb8de" fill-opacity=".88"/><path d="m27 45 6-9M60 45l6-9" stroke="#fff" stroke-opacity=".4" stroke-width="2.600" stroke-linecap="round"/>',
  monoculo: () => '<path d="M75 46q13 14 7 33" fill="none" stroke="#d9a13a" stroke-width="1.800" stroke-dasharray="2.600 1.700"/><circle cx="63" cy="41" r="13" fill="#dff1ff" fill-opacity=".28" stroke="#efb12f" stroke-width="3.400"/><path d="M54.500 38q1.500-6 7-7" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.200" stroke-linecap="round"/><path d="M52 24q10-6 21 0" fill="none" stroke="#1d1216" stroke-width="3" stroke-linecap="round"/>',
  tapaolho: () => '<path d="M9 21 28 33M47 34l46-14" fill="none" stroke="#15161c" stroke-width="3.200" stroke-linecap="round"/><path d="M24 33q13-6 26 1 1 13-7.500 18.500-5.500 3-11 0Q23 47 24 33z" fill="#15161c"/><path d="M29 36q8-3 15 0" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.800" stroke-linecap="round"/>',
  mascara: (c) => `<path fill-rule="evenodd" fill="${c}" d="M5 34C16 24 36 23 50 30.500 64 23 84 24 95 34 95 49 84 58 70 57 61 56.500 56 50 50 50S39 56.500 30 57C16 58 5 49 5 34zM37 30.500c-6 0-9.500 4.500-9.500 10.500S31 52 37 52s9.500-5 9.500-11S43 30.500 37 30.500zM63 30.500c-6 0-9.500 4.500-9.500 10.500S57 52 63 52s9.500-5 9.500-11S69 30.500 63 30.500z"/>`,
  bigode: (c) => `<path fill="${c}" d="M50 53.500C46 48 37 48.500 31.500 54 28.500 57 24.500 57 21.500 53c-.5 9 10 14.500 19.500 11 4-1.500 7-3.500 9-6.500 2 3 5 5 9 6.500C68.500 67.500 79 62 78.500 53c-3 4-7 4-10 1C63 48.500 54 48 50 53.500z"/>`,
  barba: (c) => `<path fill-rule="evenodd" fill="${c}" d="M4 46C10 57 20 56 27 56 34 50 43 49.500 50 53.500 57 49.500 66 50 73 56c7 0 17 1 23-10 4 24-8 46-22 55-8 5-14 9.500-24 9.500S34 106 26 101C12 92 0 70 4 46zM50 57.500c-7.500 0-13.500 1-13.500 5.500S42 72.500 50 72.500 63.500 67.500 63.500 63 57.500 57.500 50 57.500z"/><path fill="none" stroke="#000" stroke-opacity=".16" stroke-width="2.400" stroke-linecap="round" d="M20 72q4 10 10 16M35 82q3 9 7 15M50 84v15M65 82q-3 9-7 15M80 72q-4 10-10 16"/>`,
  nariz: () => '<circle cx="50" cy="51" r="8.800" fill="#e2313b"/><ellipse cx="47" cy="47.500" rx="2.800" ry="2" fill="#fff" fill-opacity=".75"/>',
  bochechas: () => '<g fill="#ff4d74" fill-opacity=".5"><ellipse cx="21" cy="57" rx="9" ry="6"/><ellipse cx="79" cy="57" rx="9" ry="6"/></g><path d="m17 59 2.500-4M22 59l2.500-4M75.500 59l2.500-4M80.500 59l2.500-4" stroke="#fff" stroke-opacity=".6" stroke-width="1.500" stroke-linecap="round"/>',
};

export function rostoSvg(valor) {
  const x = lerPeca('rosto', valor);
  if (!x) return '';
  // A barba acompanha menos o olhar: ela vai de um lado ao outro da cabeça.
  return `<svg class="b-acess${x.peca.id === 'barba' || x.peca.id === 'mascara' ? ' leve' : ''}" viewBox="0 0 100 100" aria-hidden="true">${ROSTOS[x.peca.id](x.cor === null ? '' : TINTAS[x.cor][1])}</svg>`;
}

// ---------- o que a casa usa ----------

const CHAPEU_ATRAS = 20;
// Com a câmera ligada, a cabeça vira uma bolinha maior desenhada por cima: o chapéu cresce e sobe para sair de trás dela.
const NA_CAMERA = { e: 1.2, sobe: 0.17 };

const prontas = new Map();

// { malha, letra, alto, contorno }, sempre a mesma para a mesma peça e cor. alto é quanto passa do topo da cabeça.
export function figura(lugar, valor, camera = false) {
  const x = lerPeca(lugar, valor);
  if (!x || lugar === 'rosto') return null;
  const chave = `${lugar}/${x.peca.id}/${x.cor}/${lugar === 'cabeca' && camera ? 'cam' : ''}`;
  let f = prontas.get(chave);
  if (f) return f;
  const tinta = x.cor === null ? null : TINTAS[x.cor][1];
  const malha = new Malha();
  if (lugar === 'cabeca') {
    const t = new Malha();
    CHAPEUS[x.peca.id](t, tinta);
    const { e, sobe } = camera ? NA_CAMERA : { e: 1, sobe: 0 };
    juntar(malha, t, { rx: -(INCLINA[x.peca.id] ?? CHAPEU_ATRAS) * GRAU, e, c: [0, CABECA.y + sobe, 0] });
    f = { malha, contorno: fatias(malha) };
    f.alto = max(0, ...f.contorno.map(([, y, , ry]) => y + ry)) - CABECA.y - 0.46;
  } else {
    f = { malha, ...ROUPAS[x.peca.id](malha, tinta) };
    f.contorno = fatias(malha);
  }
  f.chave = chave;
  prontas.set(chave, f);
  return f;
}

// A silhueta vista da câmera, em elipses [x, y, meia largura, meia altura]: é por elas que o boneco fura o vídeo que está atrás.
const VISTA = 0.57; // quanto a profundidade desce na tela
const naTela = ([x, y, z]) => [x, y - VISTA * z];
const [FATIA, VAO] = [0.08, 0.1]; // altura de cada fatia, e o menor vão que fica sem furo
function fatias(malha) {
  const pontos = [];
  for (let k = 0; k < malha.i.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => naTela(malha.v.slice(malha.i[k + j] * 10, malha.i[k + j] * 10 + 3)));
    for (const t of [0, 0.33, 0.67]) for (const [p, q] of [[a, b], [b, c], [c, a]]) pontos.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]);
  }
  let [y0, y1] = [Infinity, -Infinity];
  for (const [, y] of pontos) [y0, y1] = [min(y0, y), max(y1, y)];
  const n = max(1, Math.round((y1 - y0) / FATIA));
  const passo = (y1 - y0) / n;
  const elipses = [];
  for (let k = 0; k < n; k++) {
    const [a, b] = [y0 + k * passo, y0 + (k + 1) * passo];
    const xs = pontos.filter(([, y]) => y >= a - 1e-6 && y <= b + 1e-6).map(([x]) => x).sort((p, q) => p - q);
    // Um vão no meio (entre os chifres, entre as orelhas) separa a fatia em duas: ali não se fura.
    for (let i = 0, de = 0; i < xs.length; i++) {
      if (i + 1 < xs.length && xs[i + 1] - xs[i] < VAO) continue;
      elipses.push([(xs[de] + xs[i]) / 2, (a + b) / 2, ((xs[i] - xs[de]) / 2) * 1.04 + 0.01, passo * 1.2]);
      de = i + 1;
    }
  }
  // O que já cai dentro da cabeça ou do corpo não precisa de furo próprio.
  const { r, y: cy } = CABECA;
  const pe = -VISTA * 0.36;
  const peao = [[0, cy, r, r * 1.16], [0, cy + (pe - cy) * 0.62, r * 0.8, (cy - pe) * 0.44]]; // o mesmo contorno que a sala usa
  const dentro = ([x, y, rx, ry]) => peao.some(([px, py, prx, pry]) => [0, 1, 2, 3, 4, 5, 6, 7].every((k) => ((x + rx * cos((k * PI) / 4) - px) / prx) ** 2 + ((y + ry * sin((k * PI) / 4) - py) / pry) ** 2 < 1.15));
  return elipses.filter((e) => !dentro(e));
}
