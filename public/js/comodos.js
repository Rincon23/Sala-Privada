// A planta de cada cômodo da casa: móveis, janelas, lugares para sentar, luzes e onde fica o jogo.
// Todos têm o mesmo tamanho e a mesma tela no fundo (no Cinema ela está sempre lá; nos outros, um telão desce).
//
// Regras para caber tudo: a frente das portas (x perto de ±5, z de -3 a -1,6) fica livre, e o que está no
// meio do cômodo não passa da altura em que taparia a tela.

import { PORTA } from './jogos/regras.js';
import { MAT, Malha, SALA, TV, assarSdf, norma, sorteio } from './malha.js';

const { x: X, z: Z, y: Y } = SALA;
const solto = { solido: false };
const jacaranda = '#5a3322';
const madeira = '#9a6238';

// ---------- peças que se repetem ----------

// Paredes, piso, janelas e portas. janelas: [centro x, centro y, meia largura, meia altura].
function casca(m, { piso = MAT.chao, corPiso = '#a56a3c', cor = '#e9dfcf', janelas = [], cobogo = false, portas = [], telao = true }) {
  m.placa([-X, 0, Z], [X, 0, Z], [X, 0, -Z], [-X, 0, -Z], [0, 1, 0], corPiso, piso);
  const parede = (x0, x1, y0, y1) => m.placa([x0, y0, -Z], [x1, y0, -Z], [x1, y1, -Z], [x0, y1, -Z], [0, 0, 1], cor, MAT.parede);
  let x = -X;
  for (const [cx, cy, hx, hy] of [...janelas].sort((a, b) => a[0] - b[0])) {
    const [a, b, y0, y1] = [cx - hx, cx + hx, cy - hy, cy + hy];
    parede(x, a, 0, Y);
    parede(a, b, 0, y0);
    parede(a, b, y1, Y);
    x = b;
    m.placa([a, y0, -Z - 0.14], [b, y0, -Z - 0.14], [b, y1, -Z - 0.14], [a, y1, -Z - 0.14], [0, 0, 1], '#ffffff', MAT.janela);
    const vao = '#f3ede0';
    m.placa([a, y0, -Z], [b, y0, -Z], [b, y0, -Z - 0.14], [a, y0, -Z - 0.14], [0, 1, 0], vao, MAT.liso);
    m.placa([a, y0, -Z], [a, y1, -Z], [a, y1, -Z - 0.14], [a, y0, -Z - 0.14], [1, 0, 0], vao, MAT.liso);
    m.placa([b, y0, -Z], [b, y1, -Z], [b, y1, -Z - 0.14], [b, y0, -Z - 0.14], [-1, 0, 0], vao, MAT.liso);
    m.caixa([cx, y0 - 0.03, -Z + 0.05], [hx + 0.11, 0.035, 0.1], 0.012, '#f6f1e6', solto);
    m.caixa([cx, y1 + 0.03, -Z + 0.02], [hx + 0.07, 0.035, 0.04], 0.01, '#f6f1e6', solto);
    for (const q of [a, b]) m.caixa([q, cy, -Z + 0.02], [0.035, hy + 0.03, 0.04], 0.01, '#f6f1e6', solto);
    m.caixa([cx, cy, -Z - 0.06], [0.022, hy, 0.025], 0, '#f6f1e6', solto);
    m.caixa([cx, cy + 0.4, -Z - 0.06], [hx, 0.022, 0.025], 0, '#f6f1e6', solto);
  }
  parede(x, X, 0, Y);
  m.placa([-X, 0, Z], [-X, 0, -Z], [-X, Y, -Z], [-X, Y, Z], [1, 0, 0], cor, cobogo ? MAT.cobogo : MAT.parede);
  m.placa([X, 0, Z], [X, 0, -Z], [X, Y, -Z], [X, Y, Z], [-1, 0, 0], cor, MAT.parede);
  for (const lado of portas) porta(m, lado);
  if (telao) m.cilindro([TV.x0 - 0.1, TV.y1 + 0.13, TV.z], 0.07, TV.x1 - TV.x0 + 0.2, '#d9d4c8', { rz: -Math.PI / 2, seg: 14, ...solto });
  corte(m);
}

// O corte da maquete: a espessura das paredes e do piso.
function corte(m) {
  const c = { mat: MAT.corte, solido: false };
  m.caixa([-X - 0.11, Y / 2 - 0.14, 0], [0.1, Y / 2 + 0.14, Z + 0.21], 0, '#ffffff', c);
  m.caixa([X + 0.11, Y / 2 - 0.14, 0], [0.1, Y / 2 + 0.14, Z + 0.21], 0, '#ffffff', c);
  m.caixa([0, Y + 0.02, -Z - 0.1], [X + 0.21, 0.02, 0.1], 0, '#ffffff', c);
  m.caixa([0, -0.15, 0], [X + 0.21, 0.14, Z + 0.21], 0, '#ffffff', c);
}

// A porta para o cômodo do lado: o vão acende quando tem gente lá.
function porta(m, lado) {
  const { z, meia } = PORTA;
  const x = lado * (X - 0.01);
  const alto = 2.2;
  m.placa([x, 0, z - meia], [x, 0, z + meia], [x, alto, z + meia], [x, alto, z - meia], [-lado, 0, 0], [lado, 0, 0], MAT.porta);
  for (const s of [-1, 1]) m.caixa([lado * (X - 0.05), alto / 2, z + s * (meia + 0.04)], [0.06, alto / 2 + 0.05, 0.05], 0.01, '#f6f1e6', solto);
  m.caixa([lado * (X - 0.05), alto + 0.05, z], [0.06, 0.05, meia + 0.09], 0.01, '#f6f1e6', solto);
  m.caixa([lado * (X - 0.52), 0.014, z], [0.36, 0.014, meia - 0.12], 0.01, '#b4552f', solto);
  m.caixa([lado * (X - 0.52), 0.02, z], [0.28, 0.012, meia - 0.22], 0.01, '#d98a4e', solto);
}

function sofa(m, x, z, lugares, cor, escura) {
  const meio = lugares * 0.46;
  m.caixa([x - 0.15, 0.25, z], [0.5, 0.15, meio + 0.12], 0.05, escura);
  for (let k = 0; k < lugares; k++) {
    const c = z + (k - (lugares - 1) / 2) * 0.92;
    m.caixa([x - 0.04, 0.46, c], [0.46, 0.1, 0.45], 0.075, cor);
    m.caixa([x - 0.5, 0.76, c], [0.15, 0.3, 0.45], 0.1, cor, { rz: 0.13 });
  }
  for (const s of [-1, 1]) m.caixa([x - 0.13, 0.46, z + s * (meio + 0.18)], [0.5, 0.26, 0.13], 0.09, escura);
}

const pufe = (m, x, z, cor) => m.torno([x, 0, z], [[0, 0], [0.42, 0], [0.55, 0.13], [0.54, 0.26], [0.4, 0.4], [0.16, 0.44], [0, 0.43]], cor, { seg: 28 });

function banqueta(m, x, z, alto, cor) {
  m.torno([x, alto - 0.08, z], [[0, 0], [0.2, 0], [0.22, 0.03], [0.22, 0.06], [0.19, 0.09], [0, 0.09]], cor, { seg: 24 });
  m.cilindro([x, 0, z], 0.035, alto - 0.08, '#2a2a2d', { seg: 10, ...solto });
  m.torno([x, 0, z], [[0, 0], [0.19, 0], [0.18, 0.03], [0, 0.05]], '#2a2a2d', { seg: 20, ...solto });
}

function vaso(m, [x, y, z], r, alto, cor) {
  m.torno([x, y, z], [[0, 0], [r * 0.74, 0], [r, alto], [r * 0.89, alto], [r * 0.81, alto * 0.86], [0, alto * 0.86]], cor, { seg: 24, solido: y < 0.1 });
}

function costela(m, rnd, x, z, n = 15) {
  vaso(m, [x, 0, z], 0.27, 0.42, '#b9562f');
  for (let k = 0; k < n; k++) {
    const a = k * 2.399 + rnd();
    m.folha([x, 0.36, z], a, 0.55 + rnd() * 0.4, 0.12 + rnd() * 0.06, 0.1 + rnd() * 0.5, k % 3 ? '#3f8a4a' : '#5fa650', 1.5 + rnd() * 1.1);
  }
}

function samambaia(m, rnd, [x, y, z], n = 34, porte = 1) {
  m.torno([x, y - 0.16, z], [[0, 0], [0.13, 0], [0.18, 0.2], [0.15, 0.2], [0, 0.17]], '#efe6d6', { seg: 20, ...solto });
  for (let k = 0; k < n; k++) {
    const c = (0.32 + rnd() * 0.42) * porte;
    m.folha([x, y, z], k * 2.399 + rnd() * 0.6, c, 0.028 + rnd() * 0.02, c * (1.3 + rnd() * 1.1), k % 2 ? '#4d9a4b' : '#6db455', 0.7 + rnd() * 0.7);
  }
}

function luminariaDePe(m, x, z) {
  m.torno([x, 0, z], [[0, 0], [0.22, 0], [0.21, 0.03], [0, 0.05]], '#2a2a2d', { seg: 20, ...solto });
  m.cilindro([x, 0, z], 0.022, 1.95, '#2a2a2d', { seg: 8, ...solto });
  m.torno([x, 1.72, z], [[0.32, 0], [0.18, 0.34]], '#ffe2b0', { mat: MAT.abajur, seg: 28, ...solto });
}

function abajur(m, [x, y, z], cor) {
  m.torno([x, y, z], [[0, 0], [0.11, 0], [0.13, 0.04], [0.05, 0.16], [0.03, 0.34], [0, 0.34]], cor, { seg: 20, ...solto });
  m.torno([x, y + 0.3, z], [[0.24, 0], [0.13, 0.27]], '#ffe2b0', { mat: MAT.abajur, seg: 28, ...solto });
}

function pendente(m, x, y, z, cor) {
  m.cilindro([x, y + 0.25, z], 0.008, Y - y - 0.25, '#2a2a2d', { seg: 6, ...solto });
  m.torno([x, y, z], [[0.3, 0], [0.25, 0.14], [0.06, 0.26], [0, 0.27]], cor, { seg: 28, ...solto });
  m.torno([x, y - 0.01, z], [[0, 0.05], [0.24, 0.03]], '#ffe2b0', { mat: MAT.abajur, seg: 20, ...solto });
}

// Quadro na parede do fundo: a pintura sai do shader, sorteada pela cor.
function quadro(m, x, y, w, h, semente, z = -Z + 0.03) {
  m.caixa([x, y, z], [w + 0.05, h + 0.05, 0.025], 0.01, '#3b2a20', solto);
  m.placa([x - w, y - h, z + 0.03], [x + w, y - h, z + 0.03], [x + w, y + h, z + 0.03], [x - w, y + h, z + 0.03], [0, 0, 1], [semente, w, h], MAT.quadro);
}

// Varal de lâmpadas entre dois pontos.
const CORES_VARAL = ['#ffd9a0', '#ff9d6b', '#ffd9a0', '#8fd0ff', '#ffd9a0', '#ff9fc4', '#ffd9a0', '#a8e6a1'];
function varal(m, [x0, y0, z0], [x1, y1, z1], n, barriga = 0.35, coloridas = true) {
  let antes = null;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const p = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - barriga * 4 * t * (1 - t), z0 + (z1 - z0) * t];
    if (antes) {
      const meio = p.map((v, i) => (v + antes[i]) / 2);
      const [dx, dy, dz] = p.map((v, i) => v - antes[i]);
      const l = Math.hypot(dx, dy, dz) / 2;
      if (Math.abs(dx) > Math.abs(dz)) m.caixa(meio, [l, 0.007, 0.007], 0, '#23211f', { rz: Math.atan2(dy, dx), ...solto });
      else m.caixa(meio, [0.007, 0.007, l], 0, '#23211f', { rx: -Math.atan2(dy, dz), ...solto });
    }
    if (k && k < n) m.esfera([p[0], p[1] - 0.07, p[2]], 0.05, coloridas ? CORES_VARAL[k % CORES_VARAL.length] : '#ffd9a0', { mat: MAT.lampadinha, seg: 10, ...solto });
    antes = p;
  }
}

function livros(m, rnd, [x, y, z], n, emPe = true) {
  const cores = ['#2f5d8a', '#e2a52b', '#e9e0cf', '#c9553a', '#3c7a5e', '#23303d', '#8a5aa8'];
  for (let k = 0; k < n; k++) {
    if (emPe) m.caixa([x, y + 0.13, z + k * 0.058], [0.09, 0.12 + rnd() * 0.03, 0.022], 0.004, cores[Math.floor(rnd() * 7)], solto);
    else m.caixa([x + (k % 2) * 0.03, y + 0.03 + k * 0.05, z], [0.17, 0.024, 0.13], 0.005, cores[Math.floor(rnd() * 7)], { ry: k * 0.35, ...solto });
  }
}

// Uma fileira de livros em pé, com a lombada virada para a frente do cômodo.
function lombadas(m, rnd, [x, y, z], largura, alto = 0.3, fundo = 0.09) {
  const cores = ['#7a2f2a', '#2f5d8a', '#c79a3e', '#e9e0cf', '#2f6b4a', '#23303d', '#8a5aa8', '#a8492f', '#d9cdb8'];
  for (let k = x; k < x + largura - 0.03; ) {
    const [w, h] = [0.018 + rnd() * 0.02, alto * (0.72 + rnd() * 0.26)];
    if (rnd() < 0.07) k += 0.09; // um vão, de vez em quando
    else m.caixa([k + w, y + h / 2, z], [w, h / 2, fundo], 0.004, cores[Math.floor(rnd() * cores.length)], solto);
    k += w * 2 + 0.006;
  }
}

function vitrola(m, x, z) {
  m.caixa([x, 0.82, z], [0.36, 0.06, 0.27], 0.015, '#c98d4e', solto);
  m.cilindro([x - 0.06, 0.88, z], 0.225, 0.018, '#0c0c0e', { mat: MAT.vinil, seg: 40, ...solto });
  m.caixa([x + 0.26, 0.91, z + 0.04], [0.012, 0.012, 0.14], 0.004, '#d9d9d9', { ry: 0.35, ...solto });
}

function filtroDeBarro(m, [x, y, z], frente) {
  m.torno([x, y, z], [[0, 0], [0.2, 0], [0.22, 0.05], [0.22, 0.34], [0.2, 0.37], [0.21, 0.4], [0.21, 0.66], [0.17, 0.71], [0.05, 0.75], [0.05, 0.79], [0, 0.8]], '#c0643a', { seg: 28 });
  m.caixa([x + frente[0] * 0.24, y + 0.125, z + frente[1] * 0.24], [0.02 + Math.abs(frente[0]) * 0.03, 0.018, 0.02 + Math.abs(frente[1]) * 0.03], 0.008, '#e9e1d2', solto);
}

function mesa(m, x, z, hx, hz, alto, cor, pe = jacaranda) {
  m.caixa([x, alto - 0.04, z], [hx, 0.04, hz], 0.025, cor);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.caixa([x + sx * (hx - 0.1), (alto - 0.08) / 2, z + sz * (hz - 0.1)], [0.04, (alto - 0.08) / 2, 0.04], 0.01, pe);
}

// ---------- os cômodos ----------

// Uma casa brasileira moderna: chão de taco, azulejo, cobogó, poltrona mole, samambaia e filtro de barro.
function sala(m) {
  const rnd = sorteio(23);
  // ---- a parede de quadros, com o banco comprido embaixo ----
  quadro(m, 0.1, 2.72, 1.05, 0.78, 11);
  quadro(m, -1.72, 3.05, 0.5, 0.44, 4);
  quadro(m, -1.72, 1.96, 0.5, 0.4, 9);
  quadro(m, 1.95, 2.72, 0.5, 0.78, 15);
  quadro(m, 2.92, 2.4, 0.3, 0.4, 2);
  m.caixa([0, 0.27, -4.18], [2.3, 0.18, 0.24], 0.03, jacaranda);
  for (const x of [-1.5, 0, 1.5]) m.caixa([x, 0.27, -3.935], [0.72, 0.13, 0.008], 0.004, '#744530', solto);
  lombadas(m, rnd, [-1.35, 0.45, -4.2], 0.95, 0.32, 0.1);
  abajur(m, [0.55, 0.45, -4.18], '#2c6e66');
  // o rádio de válvula e a espada-de-são-jorge
  m.caixa([-0.02, 0.62, -4.18], [0.27, 0.16, 0.13], 0.05, '#a9693f', solto);
  m.caixa([-0.1, 0.63, -4.045], [0.15, 0.1, 0.008], 0.004, '#e9d9b4', solto);
  for (const y of [0.58, 0.68]) m.cilindro([0.15, y, -4.05], 0.024, 0.02, '#f1e6cf', { rx: Math.PI / 2, seg: 12, ...solto });
  for (const [x, n] of [[-1.85, 9], [1.75, 11]]) {
    vaso(m, [x, 0.45, -4.18], 0.17, 0.24, x < 0 ? '#efe6d6' : '#b9562f');
    for (let k = 0; k < n; k++) m.folha([x, 0.66, -4.18], k * 2.4, 0.16 + rnd() * 0.12, 0.045, 0.06, k % 3 ? '#3f7d45' : '#86a94f', 3.1 + rnd() * 1.6);
  }

  // ---- tapete (calçadão de Copacabana) e sofá, de costas para o cobogó ----
  m.caixa([0, 0.012, 0.42], [2.12, 0.014, 1.72], 0.01, '#ece3d2', { mat: MAT.tapete, ...solto });
  sofa(m, -2.9, 0.4, 3, '#2f6b58', '#28594a');
  m.caixa([-3.14, 0.74, -0.72], [0.09, 0.21, 0.23], 0.08, '#e2a52b', { ry: 0.25, rz: 0.35, ...solto });
  m.caixa([-3.13, 0.73, 1.6], [0.09, 0.2, 0.22], 0.08, '#d8593b', { ry: -0.2, rz: 0.35, ...solto });

  // ---- poltronas moles ----
  for (const z of [-0.78, 1.38]) {
    const couro = '#9c4f27';
    m.caixa([2.94, 0.4, z], [0.44, 0.13, 0.42], 0.11, couro, { mat: MAT.couro });
    m.caixa([3.34, 0.7, z], [0.15, 0.33, 0.45], 0.12, couro, { mat: MAT.couro, rz: -0.22 });
    for (const s of [-1, 1]) {
      m.caixa([2.98, 0.58, z + s * 0.48], [0.42, 0.055, 0.1], 0.05, '#8a4421', { mat: MAT.couro });
      m.caixa([2.98, 0.27, z + s * 0.48], [0.44, 0.045, 0.045], 0.02, jacaranda, solto);
      for (const x of [2.6, 3.38]) m.caixa([x, 0.27, z + s * 0.48], [0.045, 0.27, 0.045], 0.02, jacaranda, solto);
    }
  }

  // ---- mesa de centro ----
  m.torno([0, 0, 0.42], [[0, 0.36], [0.74, 0.36], [0.78, 0.39], [0.78, 0.42], [0.74, 0.45], [0, 0.45]], '#7a4a2c', { seg: 40 });
  for (const a of [0.5, 2.6, 4.7]) m.cilindro([Math.cos(a) * 0.46, 0, 0.42 + Math.sin(a) * 0.46], 0.045, 0.37, jacaranda, { seg: 10 });
  m.torno([0.5, 0.45, 0.06], [[0, 0], [0.07, 0], [0.075, 0.15], [0.06, 0.15], [0, 0.13]], '#ffdfae', { mat: MAT.vela, seg: 16, ...solto });
  // o jogo de damas, com a pipoca do lado
  const [dx, dz] = [-0.06, 0.5];
  m.caixa([dx, 0.468, dz], [0.42, 0.018, 0.42], 0.008, '#3b2419', solto);
  for (let k = 0; k < 64; k++) {
    const [x, z] = [dx - 0.333 + (k & 7) * 0.095, dz - 0.333 + (k >> 3) * 0.095];
    const escura = ((k >> 3) + (k & 7)) % 2;
    if (!escura) m.caixa([x, 0.488, z], [0.0475, 0.003, 0.0475], 0, '#f1e2c6', solto);
    else if (k < 18 || [27, 44].includes(k) || k > 46) m.cilindro([x, 0.488, z], 0.037, 0.024, k < 40 ? '#d8593b' : '#fbf4e2', { seg: 16, ...solto });
  }
  m.torno([-0.58, 0.45, 0.22], [[0, 0.01], [0.06, 0], [0.13, 0.08], [0.122, 0.085], [0.05, 0.03], [0, 0.03]], '#d9cdb8', solto);
  for (let k = 0; k < 7; k++) m.esfera([-0.58 + Math.cos(k * 2.4) * 0.055, 0.52 + (k % 3) * 0.012, 0.22 + Math.sin(k * 2.4) * 0.055], 0.026, k % 2 ? '#fff3cf' : '#f6dc97', { seg: 8, ...solto });
  m.torno([0.56, 0.45, 0.66], [[0, 0], [0.055, 0], [0.062, 0.12], [0.05, 0.12], [0.045, 0.03], [0, 0.03]], '#3f6fb5', { seg: 16, ...solto });

  // ---- aparador com a vitrola e o abajur, embaixo da janela ----
  m.caixa([-4.25, 0.5, -4.08], [0.98, 0.26, 0.33], 0.02, '#6b3d27');
  for (const [x, z] of [[-5.1, -4.3], [-3.4, -4.3], [-5.1, -3.86], [-3.4, -3.86]]) m.cilindro([x, 0, z], 0.03, 0.25, jacaranda, { seg: 8, ...solto });
  for (const x of [-4.74, -3.76]) m.caixa([x, 0.5, -3.745], [0.44, 0.2, 0.008], 0.004, '#855136', solto);
  vitrola(m, -4.62, -4.06);
  abajur(m, [-3.62, 0.76, -4.1], '#c65a34');
  for (let k = 0; k < 6; k++) m.caixa([-4.08 + k * 0.052, 0.89, -4.16], [0.021, 0.12 + rnd() * 0.03, 0.09], 0.004, ['#2f5d8a', '#e2a52b', '#e9e0cf', '#c9553a', '#3c7a5e', '#23303d'][k], solto);

  // ---- o fliperama, de frente, com um quadro em cima ----
  const fx = 4.5;
  m.caixa([fx, 0.5, -3.98], [0.44, 0.5, 0.4], 0.02, '#1d3a6b');
  m.caixa([fx, 1.38, -4.12], [0.44, 0.42, 0.28], 0.02, '#1d3a6b');
  for (const s of [-1, 1]) m.caixa([fx + s * 0.43, 1.2, -4.0], [0.025, 0.78, 0.38], 0.01, '#e2a52b', solto);
  m.caixa([fx, 1.0, -3.6], [0.42, 0.05, 0.2], 0.02, '#e2a52b', { rx: 0.25, ...solto });
  m.caixa([fx, 1.92, -3.98], [0.44, 0.12, 0.38], 0.02, '#f0563f', solto);
  m.placa([4.17, 1.1, -3.78], [4.83, 1.1, -3.78], [4.83, 1.72, -3.83], [4.17, 1.72, -3.83], norma([0, 0.08, 1]), '#000000', MAT.fliper);
  m.placa([4.14, 0.16, -3.57], [4.86, 0.16, -3.57], [4.86, 0.86, -3.57], [4.14, 0.86, -3.57], [0, 0, 1], '#2c57a0', MAT.liso);
  m.cilindro([4.28, 1.05, -3.6], 0.014, 0.13, '#dddddd', { seg: 8, ...solto });
  m.esfera([4.28, 1.2, -3.6], 0.045, '#f0563f', { seg: 10, ...solto });
  for (const [x, cor] of [[4.5, '#5fd38d'], [4.62, '#ff5c5c'], [4.74, '#5aa2ff']]) m.cilindro([x, 1.05, -3.58], 0.035, 0.03, cor, { seg: 10, ...solto });
  quadro(m, 4.42, 2.95, 0.55, 0.42, 7);

  // ---- samambaia num cepo e costela-de-adão ----
  m.cilindro([3.45, 0, -4.05], 0.2, 0.6, madeira, { seg: 20 });
  samambaia(m, rnd, [3.45, 0.76, -4.05], 30, 0.8);
  costela(m, rnd, 4.98, -0.6);

  // ---- balcão, banquetas e o filtro de barro ----
  m.caixa([4.72, 0.52, 2.66], [0.32, 0.52, 1.3], 0.015, '#7c4a2e');
  for (let k = 0; k < 16; k++) m.caixa([4.39, 0.53, 1.44 + k * 0.163], [0.02, 0.47, 0.05], 0.01, '#a9693f', solto);
  m.caixa([4.62, 1.08, 2.66], [0.48, 0.035, 1.38], 0.02, '#efe7da');
  filtroDeBarro(m, [4.7, 1.115, 3.55], [-1, 0]);
  for (const [x, z] of [[4.4, 2.0], [4.55, 2.16], [4.62, 3.12]]) m.torno([x, 1.115, z], [[0, 0], [0.045, 0], [0.055, 0.14], [0.047, 0.14], [0.04, 0.02], [0, 0.02]], '#a9d3cf', { seg: 14, ...solto });
  m.torno([4.8, 1.115, 1.72], [[0, 0], [0.07, 0], [0.075, 0.22], [0.03, 0.32], [0.03, 0.4], [0, 0.4]], '#2c6e4f', { seg: 16, ...solto });
  m.torno([4.86, 1.115, 1.98], [[0, 0], [0.06, 0], [0.065, 0.2], [0.025, 0.3], [0.025, 0.38], [0, 0.38]], '#b5472f', { seg: 16, ...solto });
  // o mentiroso: a mesa de ases, as cartas viradas e o revólver de brinquedo
  const by = 1.115;
  m.caixa([4.5, by + 0.004, 2.62], [0.2, 0.004, 0.28], 0.003, '#5b1626', solto);
  for (const [x, z, g] of [[4.53, 2.56, 0.3], [4.47, 2.62, -0.5], [4.52, 2.68, 1.1], [4.49, 2.6, 1.9]]) m.caixa([x, by + 0.014, z], [0.052, 0.003, 0.074], 0.002, '#8e2230', { ry: g, ...solto });
  m.caixa([4.42, by + 0.012, 2.44], [0.052, 0.003, 0.074], 0.002, '#fffaf0', { ry: -0.35, ...solto });
  m.caixa([4.42, by + 0.0155, 2.44], [0.016, 0.001, 0.016], 0, '#1b1b22', { ry: 0.5, ...solto });
  m.caixa([4.4, by + 0.035, 2.8], [0.022, 0.02, 0.1], 0.01, '#aab2bf', { ry: 0.5, ...solto });
  m.caixa([4.44, by + 0.038, 2.87], [0.034, 0.028, 0.04], 0.014, '#7d8592', { ry: 0.5, ...solto });
  m.caixa([4.49, by + 0.032, 2.92], [0.02, 0.02, 0.06], 0.012, '#8a4a27', { ry: 1.25, ...solto });
  for (const z of [2.18, 3.16]) banqueta(m, 3.66, z, 0.74, '#e2a52b');

  // ---- canto de leitura ----
  pufe(m, -4.3, 2.2, '#d8593b');
  luminariaDePe(m, -4.95, 3.75);
  livros(m, rnd, [-4.98, 0, 2.98], 4, false);
}

// Só para filme: a tela com cortina, duas fileiras de poltronas, os cartazes e o carrinho de pipoca.
function cinema(m) {
  const rnd = sorteio(83);
  // ---- tela, palco e cortina ----
  const [tx, ty] = [(TV.x0 + TV.x1) / 2, (TV.y0 + TV.y1) / 2];
  m.caixa([tx, ty, -4.45], [(TV.x1 - TV.x0) / 2 + 0.06, (TV.y1 - TV.y0) / 2 + 0.06, 0.04], 0.02, '#0b0a0c', solto);
  m.placa([TV.x0, TV.y0, TV.z], [TV.x1, TV.y0, TV.z], [TV.x1, TV.y1, TV.z], [TV.x0, TV.y1, TV.z], [0, 0, 1], '#000000', MAT.tv);
  m.caixa([0, 0.2, -4.12], [3.86, 0.2, 0.36], 0.03, '#2a1216');
  for (let k = 0; k < 25; k++) m.esfera([-3.72 + k * 0.31, 0.33, -3.75], 0.032, '#ffcf87', { mat: MAT.lampadinha, seg: 8, ...solto });
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) m.cilindro([s * (3.06 + k * 0.15), 0.4, -4.3 + (k % 2) * 0.05], 0.105, 3.7, k % 2 ? '#a11d2c' : '#8a1725', { seg: 12, ...solto });
  m.caixa([0, 4.16, -4.27], [3.98, 0.13, 0.14], 0.03, '#8a1725', solto);
  for (let k = 0; k < 13; k++) m.esfera([-3.72 + k * 0.62, 4.06, -4.2], 0.2, k % 2 ? '#a11d2c' : '#8a1725', { achatar: 0.62, seg: 14, ...solto });
  m.caixa([0, 4.28, -4.2], [4.02, 0.025, 0.2], 0.01, '#c99a45', solto);

  // ---- cartazes acesos dos dois lados ----
  for (const [x, semente] of [[-4.72, 6], [4.72, 13]]) {
    quadro(m, x, 2.35, 0.5, 0.76, semente);
    for (let k = 0; k < 22; k++) {
      const volta = (k / 22) * 5.52;
      const [px, py] = volta < 1.16 ? [volta - 0.58, 0.84] : volta < 2.84 ? [0.58, 0.84 - (volta - 1.16)] : volta < 4 ? [0.58 - (volta - 2.84), -0.84] : [-0.58, -0.84 + (volta - 4) * 1.1];
      m.esfera([x + px, 2.35 + py, -4.42], 0.03, '#ffd59a', { mat: MAT.lampadinha, seg: 8, ...solto });
    }
  }

  // ---- as poltronas, de frente para a tela ----
  const veludo = '#a01c2e';
  for (const [z, n] of [[-1.35, 5], [0.45, 6]]) {
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * 0.98;
      m.caixa([x, 0.38, z], [0.37, 0.11, 0.36], 0.08, veludo);
      m.caixa([x, 0.72, z + 0.4], [0.38, 0.3, 0.1], 0.09, '#8b1726', { rx: 0.1 });
      m.caixa([x, 0.14, z + 0.05], [0.3, 0.14, 0.26], 0.02, '#1c1619', solto);
    }
    for (let k = 0; k <= n; k++) {
      const x = (k - n / 2) * 0.98;
      m.caixa([x, 0.55, z + 0.06], [0.075, 0.04, 0.33], 0.03, '#2a1c1e', solto);
      m.caixa([x, 0.27, z + 0.12], [0.035, 0.27, 0.2], 0.01, '#1c1619', solto);
      if (k % 2 === (n & 1)) m.torno([x, 0.59, z - 0.16], [[0, 0], [0.05, 0], [0.066, 0.16], [0, 0.16]], k % 4 ? '#e8e1d3' : '#c73a34', { seg: 14, ...solto });
    }
    // luzinhas de chão no fim de cada fileira
    for (const s of [-1, 1]) for (const dz of [-0.3, 0.1, 0.5]) m.esfera([s * (n * 0.49 + 0.24), 0.03, z + dz], 0.028, '#ffb765', { mat: MAT.lampadinha, seg: 8, ...solto });
  }

  // ---- arandelas ----
  for (const s of [-1, 1]) for (const z of [-0.55, 2.35]) {
    m.caixa([s * 5.44, 2.3, z], [0.05, 0.2, 0.07], 0.02, '#c99a45', solto);
    m.torno([s * 5.3, 2.2, z], [[0.05, 0], [0.17, 0.3]], '#ffe2b0', { mat: MAT.abajur, seg: 20, ...solto });
  }

  // ---- o carrinho de pipoca ----
  const [px, pz] = [4.55, 2.45];
  m.caixa([px, 0.52, pz], [0.42, 0.34, 0.34], 0.03, '#c5202c');
  for (let k = 0; k < 4; k++) m.caixa([px - 0.32 + k * 0.215, 0.52, pz + 0.345], [0.045, 0.3, 0.006], 0, '#f6ead2', solto);
  for (const s of [-1, 1]) for (const dz of [-1, 1]) {
    m.caixa([px + s * 0.39, 1.2, pz + dz * 0.31], [0.022, 0.36, 0.022], 0.005, '#c99a45', solto);
    m.cilindro([px + s * 0.34 - 0.03, 0.13, pz + dz * 0.38], 0.13, 0.05, '#2a2a2d', { rx: Math.PI / 2, seg: 18, ...solto });
  }
  m.caixa([px, 0.875, pz], [0.44, 0.025, 0.36], 0.01, '#c99a45', solto);
  for (let k = 0; k < 90; k++) {
    const [a, r] = [k * 2.399, 0.31 * Math.sqrt(rnd())];
    m.esfera([px + Math.cos(a) * r, 0.92 + (0.31 - r) * 0.75 * rnd() + rnd() * 0.05, pz + Math.sin(a) * r * 0.85], 0.042, k % 3 ? '#fff0c4' : '#ffd77c', { seg: 7, ...solto });
  }
  m.torno([px, 1.3, pz], [[0, 0], [0.13, 0], [0.15, 0.13], [0, 0.13]], '#c8ccd2', { seg: 18, ...solto });
  m.caixa([px, 1.58, pz], [0.48, 0.035, 0.4], 0.02, '#c5202c', solto);
  m.torno([px, 1.61, pz], [[0.46, 0], [0.3, 0.16], [0.05, 0.24], [0, 0.24]], '#d8322f', { seg: 8, ...solto });
  m.bloco([px, 1.2, pz], [0.42, 0.4, 0.34]);

  // ---- o projetor antigo, no pedestal, e as latas de filme ----
  const [jx, jz] = [-4.55, 2.5];
  m.caixa([jx, 0.42, jz], [0.3, 0.42, 0.3], 0.02, '#3a2a26');
  m.caixa([jx, 1.02, jz], [0.15, 0.18, 0.26], 0.03, '#6d737c', solto);
  m.cilindro([jx, 1.05, jz - 0.44], 0.065, 0.2, '#22242a', { rx: Math.PI / 2, seg: 16, ...solto });
  for (const [dy, dz] of [[0.42, -0.17], [0.42, 0.25]]) {
    m.cilindro([jx + 0.06, 1.02 + dy, jz + dz], 0.21, 0.05, '#2b2d33', { rz: -Math.PI / 2, seg: 24, ...solto });
    m.cilindro([jx + 0.11, 1.02 + dy, jz + dz], 0.07, 0.02, '#c99a45', { rz: -Math.PI / 2, seg: 14, ...solto });
  }
  for (const [x, y, z] of [[-4.95, 0, 3.4], [-4.9, 0.06, 3.36], [-4.97, 0.12, 3.42], [-4.4, 0, 3.6]]) m.cilindro([x, y, z], 0.21, 0.055, y ? '#9aa1ab' : '#7f8791', { seg: 24, ...solto });

  // ---- o cordão da entrada ----
  for (const s of [-1, 1]) {
    const postes = [[s * 3.75, 3.95], [s * 2.75, 3.95]];
    for (const [x, z] of postes) {
      m.torno([x, 0, z], [[0, 0], [0.13, 0], [0.12, 0.03], [0.025, 0.06], [0.025, 0.72], [0, 0.72]], '#c99a45', { seg: 16 });
      m.esfera([x, 0.75, z], 0.05, '#c99a45', { seg: 12, ...solto });
    }
    for (let k = 0; k < 13; k++) {
      const t = k / 12;
      m.esfera([postes[0][0] + (postes[1][0] - postes[0][0]) * t, 0.64 - 0.9 * t * (1 - t), 3.95], 0.045, '#a11d2c', { seg: 8, ...solto });
    }
  }
}

// O salão: a mesa de sinuca no meio, embaixo da luminária, os tacos na parede e o balcão do canto.
function salao(m) {
  const rnd = sorteio(97);
  m.caixa([0, 0.012, 0.35], [2.75, 0.014, 1.95], 0.01, '#7a2630', { mat: MAT.tapete, ...solto });

  // ---- a mesa ----
  const [mx, mz, hx, hz, alto] = [0, 0.3, 1.62, 0.86, 0.84];
  m.caixa([mx, alto - 0.13, mz], [hx + 0.02, 0.12, hz + 0.02], 0.03, '#5e2f1b');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.torno([mx + sx * (hx - 0.24), 0, mz + sz * (hz - 0.2)], [[0, 0], [0.09, 0], [0.1, 0.05], [0.06, 0.12], [0.13, 0.42], [0.1, 0.56], [0.15, 0.6], [0.15, 0.7], [0, 0.7]], '#4a2414', { seg: 18 });
  m.caixa([mx, alto - 0.015, mz], [hx - 0.1, 0.012, hz - 0.1], 0, '#1f7a4d', solto);
  for (const s of [-1, 1]) {
    m.caixa([mx, alto + 0.02, mz + s * (hz - 0.04)], [hx + 0.04, 0.045, 0.085], 0.03, '#7a4022', solto);
    m.caixa([mx + s * (hx - 0.04), alto + 0.02, mz], [0.085, 0.045, hz + 0.04], 0.03, '#7a4022', solto);
    m.caixa([mx, alto + 0.012, mz + s * (hz - 0.145)], [hx - 0.17, 0.028, 0.025], 0.012, '#2a9560', solto);
    m.caixa([mx + s * (hx - 0.145), alto + 0.012, mz], [0.025, 0.028, hz - 0.17], 0.012, '#2a9560', solto);
    for (const x of [-1.05, -0.7, -0.35, 0.35, 0.7, 1.05]) m.caixa([mx + x, alto + 0.0655, mz + s * (hz - 0.02)], [0.016, 0.002, 0.016], 0, '#f3e6c8', { ry: Math.PI / 4, ...solto });
    for (const x of [-1, 0, 1]) m.cilindro([mx + x * (hx - 0.13), alto - 0.002, mz + s * (hz - (x ? 0.13 : 0.1))], 0.092, 0.004, '#0b0908', { seg: 20, ...solto });
  }
  // as bolas arrumadas, a branca e um taco deitado na tabela
  const cores = ['#f2c230', '#2b5fc4', '#d9342b', '#5b2f8f', '#ef7a22', '#1b1b20', '#1f8a4c', '#8c2430'];
  let k = 0;
  for (let f = 0; f < 5; f++) for (let c = 0; c <= f; c++) {
    const n = [0, 1, 6, 2, 5, 3, 4, 0, 2, 7, 6, 3, 1, 4, 7][k++];
    const p = [mx + 0.62 + f * 0.092, alto + 0.05, mz + (c - f / 2) * 0.106];
    m.esfera(p, 0.053, cores[n], { seg: 16, ...solto });
    if (k % 2) m.cilindro([p[0], p[1] + 0.047, p[2]], 0.02, 0.0075, '#fbf6ea', { seg: 10, ...solto });
  }
  m.esfera([mx - 0.78, alto + 0.05, mz], 0.053, '#fbf6ea', { seg: 16, ...solto });
  const taco = (c, comp, giro) => {
    m.torno(c, [[0, 0], [0.024, 0], [0.018, comp * 0.55], [0.009, comp], [0, comp]], '#d9a868', { seg: 10, ...solto, ...giro });
    m.torno(c, [[0.0255, 0.02], [0.0225, comp * 0.28]], '#3a1f16', { seg: 10, ...solto, ...giro });
  };
  taco([mx - 2.3, alto + 0.095, mz + 0.27], 1.42, { rz: -Math.PI / 2 + 0.02 });

  // ---- a luminária comprida em cima da mesa ----
  for (const x of [-1, 0, 1]) pendente(m, mx + x * 1.05, 2.72, mz - 0.1, '#1f6b46');
  m.caixa([mx, 3.02, mz - 0.1], [1.3, 0.025, 0.025], 0.01, '#c99a45', solto);

  // ---- o suporte dos tacos, a lousa do placar e o alvo ----
  m.caixa([-1.75, 1.78, -4.44], [0.72, 0.9, 0.04], 0.03, '#5e2f1b', solto);
  for (const y of [1.02, 2.3]) m.caixa([-1.75, y, -4.36], [0.66, 0.045, 0.07], 0.02, '#7a4022', solto);
  for (let i = 0; i < 6; i++) taco([-2.25 + i * 0.2, 1.05, -4.33], 1.5, {});
  m.caixa([0.35, 2.4, -4.45], [0.95, 0.68, 0.035], 0.02, '#7a4022', solto);
  m.caixa([0.35, 2.4, -4.415], [0.88, 0.61, 0.01], 0, '#1f2d29', solto);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) m.caixa([-0.28 + i * 0.09 + (i > 1 ? 0.72 : 0), 2.72 - j * 0.16, -4.402], [0.008, 0.045 + (i + j) % 2 * 0.01, 0.002], 0, '#dfe7df', { rz: 0.08 * ((i + j) % 3 - 1), ...solto });
  m.caixa([0.35, 2.4, -4.402], [0.005, 0.5, 0.002], 0, '#dfe7df', solto);
  const alvo = [2.15, 2.45];
  for (const [r, cor, z] of [[0.46, '#1b1b1f', 0], [0.4, '#efe3c6', 0.012], [0.34, '#1f7a4d', 0.024], [0.31, '#efe3c6', 0.036], [0.2, '#b52a2a', 0.048], [0.17, '#efe3c6', 0.06], [0.055, '#1f7a4d', 0.072], [0.026, '#b52a2a', 0.084]]) m.cilindro([alvo[0], alvo[1], -4.47 + z], r, 0.02, cor, { rx: Math.PI / 2, seg: 32, ...solto });

  // ---- a jukebox ----
  const [jx, jz] = [-4.45, -3.98];
  m.caixa([jx, 0.62, jz], [0.5, 0.62, 0.36], 0.05, '#6b1f2a');
  m.cilindro([jx, 1.24, jz - 0.34], 0.5, 0.68, '#6b1f2a', { rx: Math.PI / 2, seg: 32, ...solto });
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI;
    m.esfera([jx + Math.cos(a) * 0.44, 1.26 + Math.sin(a) * 0.44, jz + 0.36], 0.045, ['#ff9d4d', '#ff5c7a', '#7fd0ff', '#ffd76a'][i % 4], { mat: MAT.lampadinha, seg: 8, ...solto });
  }
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) m.esfera([jx + s * 0.44, 0.2 + i * 0.12, jz + 0.37], 0.036, i % 2 ? '#ff9d4d' : '#ffd76a', { mat: MAT.lampadinha, seg: 8, ...solto });
  m.caixa([jx, 1.24, jz + 0.35], [0.3, 0.17, 0.012], 0.01, '#f4e2b8', solto);
  for (let i = 0; i < 4; i++) m.caixa([jx, 1.35 - i * 0.075, jz + 0.365], [0.25, 0.012, 0.003], 0, i % 2 ? '#c5202c' : '#2b5fc4', solto);
  m.caixa([jx, 0.55, jz + 0.36], [0.3, 0.3, 0.015], 0.02, '#c99a45', solto);
  for (let i = 0; i < 6; i++) m.caixa([jx - 0.225 + i * 0.09, 0.55, jz + 0.378], [0.018, 0.26, 0.006], 0, '#3a1f16', solto);

  // ---- o balcão com a prateleira de garrafas ----
  m.caixa([4.55, 0.52, -3.95], [0.9, 0.52, 0.32], 0.02, '#4a2414');
  m.caixa([4.55, 1.075, -3.92], [0.97, 0.035, 0.42], 0.02, '#c98d4e');
  for (const y of [1.75, 2.45]) {
    m.caixa([4.5, y, -4.33], [0.85, 0.025, 0.14], 0.008, '#5e2f1b', solto);
    for (let i = 0; i < 9; i++) {
      const h = 0.24 + rnd() * 0.1;
      m.torno([3.76 + i * 0.185, y + 0.025, -4.32], [[0, 0], [0.055, 0], [0.055, h * 0.6], [0.02, h * 0.8], [0.02, h * 1.15], [0, h * 1.15]], ['#2c6e4f', '#b5472f', '#c99a45', '#e9e0cf', '#2b5fc4', '#7a2f2a'][Math.floor(rnd() * 6)], { seg: 12, ...solto });
    }
  }
  for (const x of [4.15, 4.5]) m.torno([x, 1.11, -3.78], [[0, 0], [0.045, 0], [0.055, 0.14], [0.047, 0.14], [0.04, 0.02], [0, 0.02]], '#f0b64a', { seg: 14, ...solto });

  // ---- mesinha alta com banquetas, um sofá encostado e a planta ----
  m.cilindro([4.55, 0, 1.6], 0.045, 1.0, '#2a2a2d', { seg: 12 });
  m.torno([4.55, 0, 1.6], [[0, 0], [0.26, 0], [0.24, 0.03], [0, 0.05]], '#2a2a2d', { seg: 24, ...solto });
  m.torno([4.55, 1.0, 1.6], [[0, 0], [0.42, 0], [0.42, 0.05], [0, 0.05]], '#c98d4e', { seg: 32, solido: false });
  m.torno([4.45, 1.05, 1.5], [[0, 0], [0.05, 0], [0.06, 0.15], [0, 0.13]], '#f0b64a', { seg: 14, ...solto });
  m.caixa([4.68, 1.075, 1.72], [0.05, 0.025, 0.05], 0.006, '#2b7fc4', solto); // o giz
  banqueta(m, 4.4, 0.75, 0.74, '#b5472f');
  banqueta(m, 4.4, 2.5, 0.74, '#b5472f');
  sofa(m, -4.55, 1.5, 2, '#7a2f2a', '#64241f');
  luminariaDePe(m, -4.95, 3.4);
  costela(m, rnd, 4.9, 3.7, 13);
}

// Cama desfeita, luzinhas, telescópio na janela e a mesinha do quatro em linha no tapete.
function quarto(m) {
  const rnd = sorteio(41);
  m.caixa([0.5, 0.012, 1.35], [2.3, 0.014, 1.55], 0.01, '#7f8fd0', { mat: MAT.tapete, ...solto });

  // ---- cama ----
  m.caixa([-1.4, 0.2, -3.08], [1.18, 0.16, 1.22], 0.04, '#6b3d27');
  m.caixa([-1.4, 0.72, -4.33], [1.3, 0.66, 0.08], 0.05, '#7a4830');
  m.caixa([-1.4, 0.45, -3.06], [1.12, 0.14, 1.18], 0.1, '#f3efe6');
  m.caixa([-1.4, 0.54, -2.62], [1.17, 0.09, 0.78], 0.08, '#4a5fb5');
  m.caixa([-1.4, 0.61, -3.36], [1.17, 0.05, 0.16], 0.045, '#dfe4f7', solto);
  for (const [x, ry, cor] of [[-1.95, 0.12, '#ffffff'], [-0.88, -0.1, '#f6d9c4']]) m.caixa([x, 0.68, -3.92], [0.42, 0.11, 0.24], 0.1, cor, { ry, rx: -0.25, ...solto });
  // O gato dorme enroscado na ponta da cama.
  const gato = '#e8a45c';
  m.esfera([-0.62, 0.7, -2.98], 0.17, gato, { achatar: 0.62, seg: 18, ...solto });
  m.esfera([-0.47, 0.74, -2.86], 0.09, gato, { achatar: 0.9, seg: 14, ...solto });
  for (const s of [-1, 1]) m.torno([-0.47 + s * 0.05, 0.8, -2.86], [[0.03, 0], [0, 0.06]], '#c98440', { seg: 8, ...solto });

  // ---- criados-mudos ----
  for (const x of [-2.98, 0.16]) {
    m.caixa([x, 0.3, -4.08], [0.27, 0.28, 0.26], 0.02, '#8a5636');
    for (const y of [0.2, 0.42]) m.caixa([x, y, -3.815], [0.21, 0.085, 0.008], 0.004, '#a56b45', solto);
  }
  abajur(m, [-2.98, 0.58, -4.1], '#5b6fc4');
  m.esfera([0.16, 0.76, -4.08], 0.17, '#fff1d6', { mat: MAT.lampadinha, seg: 24, ...solto }); // a luminária de lua

  // ---- telescópio, olhando pela janela ----
  for (const a of [0.4, 2.5, 4.6]) m.caixa([-4.25 + Math.cos(a) * 0.16, 0.48, -3.7 + Math.sin(a) * 0.16], [0.016, 0.5, 0.016], 0.004, '#3a3a40', { rz: Math.cos(a) * 0.32, rx: -Math.sin(a) * 0.32, ...solto });
  m.torno([-4.25, 0.94, -3.52], [[0, 0], [0.05, 0], [0.055, 0.5], [0.085, 0.5], [0.085, 0.72], [0, 0.72]], '#e9e4da', { rx: -0.85, seg: 18, ...solto });

  // ---- cômoda baixa com o globo e a caixa de brinquedos ----
  m.caixa([1.85, 0.28, -4.12], [0.95, 0.26, 0.26], 0.02, '#8a5636');
  for (const x of [1.4, 2.3]) for (const y of [0.18, 0.4]) m.caixa([x, y, -3.855], [0.4, 0.085, 0.008], 0.004, '#a56b45', solto);
  m.esfera([1.3, 0.76, -4.12], 0.16, '#3f86c4', { seg: 22, ...solto });
  m.torno([1.3, 0.54, -4.12], [[0, 0], [0.1, 0], [0.09, 0.02], [0.02, 0.05], [0, 0.05]], '#c99a4a', { seg: 16, ...solto });
  livros(m, rnd, [2.2, 0.54, -4.12], 3, false);

  // ---- escrivaninha com o notebook ----
  m.caixa([4.15, 0.74, -4.06], [1.02, 0.035, 0.38], 0.015, '#c58a57');
  for (const x of [3.22, 5.08]) m.caixa([x, 0.36, -4.06], [0.03, 0.36, 0.34], 0.01, '#f0ebe0');
  m.caixa([3.9, 0.785, -3.94], [0.24, 0.01, 0.16], 0.005, '#3a3d45', solto);
  m.caixa([3.9, 0.95, -4.12], [0.24, 0.16, 0.01], 0.006, '#23262d', { rx: -0.22, ...solto });
  m.placa([3.68, 0.82, -4.06], [4.12, 0.82, -4.06], [4.12, 1.08, -4.12], [3.68, 1.08, -4.12], norma([0, 0.2, 1]), '#5fa8ff', MAT.lampadinha);
  for (const [k, cor] of ['#ff6b5e', '#ffc04a', '#6edc9c'].entries()) m.cilindro([4.62 + k * 0.05, 0.78, -4.1], 0.012, 0.2, cor, { seg: 6, rz: (k - 1) * 0.16, ...solto });
  m.torno([4.67, 0.775, -4.1], [[0, 0], [0.07, 0], [0.075, 0.13], [0.06, 0.13], [0, 0.1]], '#efe6d6', { seg: 16, ...solto });
  // cadeira
  m.caixa([4.1, 0.46, -3.28], [0.26, 0.06, 0.25], 0.05, '#e2584a');
  m.caixa([4.1, 0.86, -3.02], [0.23, 0.32, 0.05], 0.045, '#e2584a', { rx: 0.1 });
  m.cilindro([4.1, 0, -3.28], 0.03, 0.42, '#2a2a2d', { seg: 8, ...solto });
  m.torno([4.1, 0, -3.28], [[0, 0], [0.24, 0], [0.22, 0.03], [0, 0.07]], '#2a2a2d', { seg: 5, ...solto });

  // ---- estante de livros na parede da esquerda ----
  m.caixa([-5.2, 0.62, 0.9], [0.22, 0.62, 1.25], 0.015, '#c58a57');
  for (const y of [0.32, 0.9]) {
    m.caixa([-4.975, y, 0.9], [0.01, 0.26, 1.18], 0.004, '#4a2f20', solto);
    livros(m, rnd, [-5.03, y - 0.25, -0.18], 13);
    livros(m, rnd, [-5.03, y - 0.25, 1.05], 9);
  }
  vaso(m, [-5.2, 1.24, 1.75], 0.13, 0.18, '#e2a52b');
  for (let k = 0; k < 14; k++) m.folha([-5.2, 1.4, 1.75], k * 2.4, 0.28 + rnd() * 0.2, 0.03, 0.4 + rnd() * 0.3, k % 2 ? '#4d9a4b' : '#79bd62', 0.7);
  m.esfera([-5.2, 1.36, 0.2], 0.12, '#f0efe9', { seg: 16, ...solto });

  // ---- prateleira em cima da escrivaninha ----
  m.caixa([4.15, 1.72, -4.34], [0.98, 0.022, 0.15], 0.008, madeira, solto);
  lombadas(m, rnd, [3.24, 1.742, -4.36], 0.72, 0.3);
  m.torno([4.3, 1.742, -4.34], [[0, 0], [0.09, 0], [0.09, 0.03], [0.025, 0.05], [0.025, 0.11], [0.1, 0.2], [0.115, 0.31], [0.1, 0.31], [0, 0.22]], '#e6b84a', { seg: 20, ...solto });
  m.caixa([4.62, 1.83, -4.34], [0.07, 0.085, 0.06], 0.015, '#8fb7d6', solto); // o robozinho
  m.caixa([4.62, 1.97, -4.34], [0.055, 0.045, 0.05], 0.015, '#8fb7d6', solto);
  for (const q of [-1, 1]) m.esfera([4.62 + q * 0.022, 1.975, -4.288], 0.013, '#ffd24a', { mat: MAT.lampadinha, seg: 8, ...solto });
  vaso(m, [4.93, 1.742, -4.34], 0.075, 0.12, '#b9562f');
  for (let k = 0; k < 9; k++) m.folha([4.93, 1.85, -4.34], k * 2.4, 0.13 + rnd() * 0.09, 0.028, 0.06, k % 2 ? '#4d9a4b' : '#7cc05f', 1.4);
  quadro(m, 3.72, 2.78, 0.42, 0.55, 19);
  quadro(m, 4.72, 2.72, 0.42, 0.42, 27);

  // ---- a mesinha com o quatro em linha, em pé, de frente para a casa ----
  mesa(m, 1.2, 0.62, 0.98, 0.5, 0.42, '#c58a57', '#8a5f35');
  m.caixa([1.2, 0.435, 0.62], [0.88, 0.016, 0.13], 0.008, '#1f3f86', solto);
  m.caixa([1.2, 1.1, 0.6], [0.75, 0.64, 0.04], 0.025, '#2a55b8');
  for (const q of [-1, 1]) m.caixa([1.2 + q * 0.775, 0.78, 0.6], [0.036, 0.34, 0.1], 0.015, '#1f3f86', solto);
  for (const [x, z, cor] of [[0.42, 0.98, '#ffc04a'], [0.56, 1.02, '#ffc04a'], [1.96, 0.96, '#ff6b5e'], [1.82, 1.03, '#ff6b5e']]) m.cilindro([x, 0.42, z], 0.075, 0.024, cor, { seg: 18, ...solto });

  // ---- uno espalhado na cama ----
  const naCama = (x, z, ry, cor, y = 0.645) => {
    m.caixa([x, y, z], [0.13, 0.006, 0.19], 0.004, '#fbf7ee', { ry, ...solto });
    m.caixa([x, y + 0.006, z], [0.112, 0.004, 0.172], 0.003, cor, { ry, ...solto });
    m.caixa([x, y + 0.011, z], [0.045, 0.002, 0.075], 0.002, '#fbf7ee', { ry: ry + 0.5, ...solto });
  };
  for (let k = 0; k < 7; k++) m.caixa([-1.98, 0.64 + k * 0.012, -2.3], [0.13, 0.005, 0.19], 0.004, k % 2 ? '#fbf7ee' : '#23262d', { ry: 0.1 + k * 0.02, ...solto });
  for (const [x, z, ry, cor] of [[-1.5, -2.38, 0.35, '#e5484d'], [-1.3, -2.2, -0.2, '#f2b91f'], [-1.12, -2.4, 0.6, '#35a862'], [-0.9, -2.16, -0.45, '#3478e0']]) naCama(x, z, ry, cor);

  // ---- o ludo aberto no tapete ----
  const [lx, lz] = [-0.75, 1.55];
  m.caixa([lx, 0.045, lz], [0.62, 0.02, 0.62], 0.012, '#e9dcc3', solto);
  for (const [qx, qz, cor] of [[-1, -1, '#35a862'], [1, -1, '#f2b91f'], [1, 1, '#3478e0'], [-1, 1, '#e5484d']]) {
    m.caixa([lx + qx * 0.37, 0.068, lz + qz * 0.37], [0.21, 0.006, 0.21], 0.004, cor, solto);
    m.caixa([lx + qx * 0.37, 0.075, lz + qz * 0.37], [0.14, 0.004, 0.14], 0.003, '#fffaf0', solto);
    for (const [a, b] of [[-0.06, -0.06], [0.07, 0.05]]) m.torno([lx + qx * 0.37 + a, 0.078, lz + qz * 0.37 + b], [[0, 0], [0.045, 0], [0.03, 0.05], [0.018, 0.09], [0.034, 0.12], [0.02, 0.15], [0, 0.155]], cor, { seg: 12, ...solto });
    m.caixa([lx + (qx * qz > 0 ? 0 : qx * 0.34), 0.068, lz + (qx * qz > 0 ? qz * 0.34 : 0)], [qx * qz > 0 ? 0.035 : 0.22, 0.004, qx * qz > 0 ? 0.22 : 0.035], 0.002, cor, solto);
  }
  m.caixa([lx + 0.78, 0.075, lz + 0.35], [0.05, 0.05, 0.05], 0.014, '#ffffff', { ry: 0.5, ...solto });
  m.esfera([lx + 0.78, 0.125, lz + 0.35], 0.014, '#23262d', { achatar: 0.3, seg: 8, ...solto });

  // ---- pufes, quadros e luzinhas ----
  pufe(m, -2.25, 1.2, '#f08a5a');
  pufe(m, 2.75, 1.5, '#57b0a0');
  pufe(m, 0.5, 3.1, '#8a72cf');
  quadro(m, -2.1, 2.5, 0.5, 0.62, 3);
  quadro(m, -0.75, 2.62, 0.62, 0.45, 11);
  quadro(m, 1.6, 2.4, 0.85, 0.6, 5);
  varal(m, [-3.3, 3.75, -4.3], [0, 3.85, -4.3], 12, 0.35);
  varal(m, [0, 3.85, -4.3], [3.2, 3.75, -4.3], 12, 0.35);
  luminariaDePe(m, -4.95, 3.6);
}

// Lousa no fundo, paredes de livros, a mesa de estudo no meio e um sofá de frente para a lareira.
function biblioteca(m) {
  const rnd = sorteio(53);
  const nogueira = '#5e3a24';
  m.caixa([-0.9, 0.012, 0.75], [2.35, 0.014, 1.75], 0.01, '#7d2a2a', { mat: MAT.tapete, ...solto });

  // ---- a lousa ----
  m.caixa([0, 2.38, -4.45], [2.27, 1.12, 0.045], 0.02, '#8a5a34', solto);
  m.caixa([0, 2.38, -4.415], [2.17, 1.02, 0.02], 0.004, '#23453a', solto);
  m.caixa([0, 1.24, -4.33], [2.2, 0.022, 0.1], 0.01, '#8a5a34', solto);
  for (const [x, cor] of [[-1.7, '#ffffff'], [-1.55, '#ffd76a'], [-1.38, '#ff9fb0'], [1.5, '#ffffff']]) m.caixa([x, 1.272, -4.29], [0.05, 0.011, 0.011], 0.008, cor, solto);
  m.caixa([1.15, 1.285, -4.3], [0.12, 0.024, 0.045], 0.01, '#c9b79c', solto);

  // ---- estante baixa embaixo da lousa ----
  m.caixa([0, 0.56, -4.36], [2.42, 0.54, 0.06], 0.01, '#3a2416');
  m.caixa([0, 1.09, -4.2], [2.48, 0.028, 0.24], 0.012, nogueira);
  m.caixa([0, 0.05, -4.2], [2.45, 0.05, 0.22], 0.01, nogueira);
  m.caixa([0, 0.57, -4.2], [2.42, 0.02, 0.21], 0.006, nogueira, solto);
  for (let k = 0; k < 5; k++) m.caixa([-2.42 + k * 1.21, 0.57, -4.2], [0.026, 0.5, 0.22], 0.006, nogueira, solto);
  for (let k = 0; k < 4; k++) for (const y of [0.1, 0.59]) lombadas(m, rnd, [-2.38 + k * 1.21, y, -4.17], 1.13, 0.42, 0.13);

  // ---- estante alta na parede da esquerda, com a escada ----
  m.caixa([-5.38, 1.45, 1.75], [0.08, 1.45, 1.98], 0.01, '#3a2416');
  for (let k = 0; k < 6; k++) m.caixa([-5.2, 0.05 + k * 0.56, 1.75], [0.24, 0.03, 2.0], 0.008, nogueira, k ? solto : {});
  for (let k = 0; k < 4; k++) m.caixa([-5.2, 1.45, -0.23 + k * 1.32], [0.24, 1.45, 0.03], 0.008, nogueira, k % 3 ? solto : {});
  for (let k = 0; k < 5; k++) for (let c = 0; c < 3; c++) livros(m, rnd, [-5.1, 0.08 + k * 0.56, -0.14 + c * 1.32], 17 + Math.floor(rnd() * 4));
  for (const q of [-1, 1]) m.caixa([-4.66, 1.3, 0.62 + q * 0.2], [0.028, 1.42, 0.03], 0.008, '#c99a63', { rz: 0.2, ...solto });
  for (let k = 0; k < 7; k++) m.caixa([-4.42 - k * 0.075, 0.25 + k * 0.37, 0.62], [0.05, 0.016, 0.2], 0.006, '#c99a63', solto);

  // ---- mesa de estudo ----
  mesa(m, -0.9, 0.62, 1.25, 0.68, 0.76, '#8a5636', nogueira);
  m.torno([-1.85, 0.76, 0.3], [[0, 0], [0.13, 0], [0.12, 0.03], [0.02, 0.05], [0.02, 0.33], [0, 0.33]], '#c79a3e', { seg: 20, ...solto });
  m.caixa([-1.85, 1.13, 0.34], [0.2, 0.055, 0.09], 0.05, '#1f7a4d', solto);
  m.caixa([-1.85, 1.082, 0.35], [0.17, 0.008, 0.065], 0.004, '#fff0c8', { mat: MAT.lampadinha, ...solto });
  // o xadrez, no meio da partida
  const [tx, tz] = [-0.92, 0.66];
  m.caixa([tx, 0.785, tz], [0.47, 0.022, 0.47], 0.01, '#4a2c1a', solto);
  for (let k = 0; k < 64; k++) if (((k >> 3) + (k & 7)) % 2 === 0) m.caixa([tx - 0.368 + (k & 7) * 0.105, 0.809, tz - 0.368 + (k >> 3) * 0.105], [0.0525, 0.003, 0.0525], 0, '#ecd9b8', solto);
  const PECAS3D = {
    p: [[0, 0], [0.036, 0], [0.03, 0.02], [0.014, 0.05], [0.02, 0.07], [0.02, 0.09], [0, 0.105]],
    r: [[0, 0], [0.042, 0], [0.034, 0.03], [0.026, 0.08], [0.036, 0.1], [0.036, 0.13], [0, 0.13]],
    b: [[0, 0], [0.042, 0], [0.032, 0.03], [0.016, 0.09], [0.028, 0.12], [0.02, 0.16], [0, 0.185]],
    n: [[0, 0], [0.042, 0], [0.034, 0.03], [0.026, 0.06], [0.036, 0.11], [0.022, 0.15], [0, 0.155]],
    q: [[0, 0], [0.046, 0], [0.036, 0.03], [0.018, 0.12], [0.038, 0.19], [0.02, 0.2], [0.012, 0.22], [0, 0.225]],
    k: [[0, 0], [0.046, 0], [0.036, 0.03], [0.02, 0.13], [0.036, 0.19], [0.03, 0.21], [0.008, 0.215], [0.008, 0.26], [0, 0.26]],
  };
  [...'r.bqkb.rppp..ppp..n..n...ppp........P.....PN....PPPP.PPPRNBQKB.R'].forEach((p, k) => {
    if (p !== '.') m.torno([tx - 0.368 + (k & 7) * 0.105, 0.811, tz - 0.368 + (k >> 3) * 0.105], PECAS3D[p.toLowerCase()], p < 'a' ? '#f5ead2' : '#33241c', { seg: 12, ...solto });
  });
  livros(m, rnd, [0.06, 0.76, 0.36], 3, false);
  m.torno([-0.1, 0.76, 0.98], [[0, 0], [0.055, 0], [0.062, 0.11], [0.05, 0.11], [0, 0.08]], '#e5662f', { seg: 16, ...solto });
  for (const [x, z] of [[-1.5, -0.42], [-0.3, -0.42], [-1.5, 1.68], [-0.3, 1.68]]) {
    m.caixa([x, 0.46, z], [0.24, 0.045, 0.23], 0.035, '#a33c32');
    const fundo = z < 0 ? -1 : 1;
    m.caixa([x, 0.82, z + fundo * 0.23], [0.22, 0.05, 0.022], 0.02, nogueira, solto);
    for (const a of [-1, 1]) {
      m.caixa([x + a * 0.2, 0.44, z + fundo * 0.22], [0.022, 0.43, 0.022], 0.008, nogueira, solto);
      m.caixa([x + a * 0.2, 0.21, z - fundo * 0.19], [0.022, 0.21, 0.022], 0.008, nogueira, solto);
    }
  }

  // ---- lareira na parede da direita e o sofá de frente para ela ----
  const pedra = '#b9ab98';
  for (const q of [-1, 1]) m.caixa([5.2, 0.62, 1.55 + q * 0.72], [0.27, 0.62, 0.2], 0.02, pedra);
  m.caixa([5.2, 1.13, 1.55], [0.27, 0.13, 0.9], 0.02, pedra);
  m.caixa([5.14, 1.29, 1.55], [0.36, 0.035, 1.05], 0.015, nogueira);
  m.caixa([5.24, 2.7, 1.55], [0.22, 1.4, 0.62], 0.02, '#a8492f', solto);
  m.placa([5.42, 0, 1.03], [5.42, 0, 2.07], [5.42, 1.0, 2.07], [5.42, 1.0, 1.03], [-1, 0, 0], '#1a0c07', MAT.liso);
  m.placa([4.98, 0.03, 1.05], [4.98, 0.03, 2.05], [5.42, 0.03, 2.05], [5.42, 0.03, 1.05], [0, 1, 0], '#ff6a1f', MAT.lampadinha);
  for (const [z, ry] of [[1.42, 0.25], [1.68, -0.3], [1.55, 0.05]]) m.cilindro([5.2, z === 1.55 ? 0.2 : 0.1, z - 0.3], 0.06, 0.62, '#4a2a18', { rx: Math.PI / 2, ry, seg: 10, ...solto });
  for (const [z, h] of [[1.38, 0.34], [1.55, 0.46], [1.73, 0.3]]) m.torno([5.2, 0.14, z], [[0, 0], [0.09, 0.06], [0.07, h * 0.5], [0, h]], '#ffb23d', { mat: MAT.lampadinha, seg: 10, ...solto });
  m.torno([5.12, 1.325, 0.8], [[0, 0], [0.1, 0], [0.03, 0.05], [0.025, 0.24], [0.05, 0.27], [0, 0.27]], '#c79a3e', { seg: 16, ...solto });
  m.caixa([5.14, 1.52, 1.62], [0.06, 0.19, 0.16], 0.05, nogueira, solto); // o relógio
  m.cilindro([5.075, 1.54, 1.62], 0.1, 0.02, '#f7f1e2', { rz: Math.PI / 2, seg: 20, ...solto });
  sofa(m, 3.02, 1.55, 2, '#2c5a78', '#234a63');
  m.caixa([2.76, 0.74, 1.0], [0.09, 0.2, 0.22], 0.08, '#e2a52b', { ry: 0.2, rz: 0.35, ...solto });
  pufe(m, 4.05, 3.35, '#a33c32');

  // ---- globo no pedestal, embaixo do letreiro de palavras ----
  m.caixa([4.2, 0.42, -4.1], [0.98, 0.4, 0.3], 0.02, nogueira);
  for (const x of [3.73, 4.67]) m.caixa([x, 0.42, -3.79], [0.42, 0.31, 0.008], 0.004, '#7a4c30', solto);
  m.torno([3.72, 0.82, -4.1], [[0, 0], [0.12, 0], [0.11, 0.025], [0.02, 0.05], [0, 0.07]], '#c79a3e', { seg: 18, ...solto });
  m.esfera([3.72, 1.03, -4.1], 0.165, '#3f86c4', { seg: 24, ...solto });
  for (const [a, b, r] of [[0.4, 0.05, 0.07], [-0.5, 0.02, 0.055], [0.1, -0.08, 0.05]]) m.esfera([3.72 + Math.sin(a) * 0.125, 1.03 + b, -4.1 + Math.cos(a) * 0.125], r, '#6fae57', { seg: 10, ...solto });
  livros(m, rnd, [4.3, 0.82, -4.1], 3, false);
  abajur(m, [4.88, 0.82, -4.14], '#1f7a4d');

  // ---- cantos ----
  costela(m, rnd, -4.95, -4.0, 13);
  m.caixa([-3.3, 0.32, -3.98], [0.42, 0.32, 0.36], 0.02, '#7a4c30'); // o baú
  for (const y of [0.18, 0.5]) m.caixa([-3.3, y, -3.615], [0.43, 0.022, 0.012], 0.004, '#c79a3e', solto);
  luminariaDePe(m, 1.95, 3.5);
}

// Tijolinho branco, chão respingado, o cavalete no meio e potes de tinta por todo lado.
function atelie(m) {
  const rnd = sorteio(67);
  const tintas = ['#e5484d', '#f5a524', '#f7d64a', '#3fae6b', '#3b82e0', '#8a5ad0', '#ef7fb4', '#23262d'];

  // ---- o cavalete ----
  for (const s of [-1, 1]) m.caixa([s * 0.66, 1.42, -1.03], [0.045, 1.46, 0.035], 0.012, '#a8743f', { rz: s * 0.2, ...solto });
  m.caixa([0, 1.3, -1.35], [0.04, 1.36, 0.03], 0.012, '#94632f', { rx: 0.22, ...solto });
  m.caixa([0, 0.8, -0.9], [1.24, 0.035, 0.11], 0.012, '#a8743f', solto);
  m.caixa([0, 1.675, -0.96], [1.14, 0.865, 0.03], 0.008, '#fbf8f0');
  m.bloco([0, 0.3, -1.0], [0.9, 0.28, 0.2]); // só ocupa lugar
  for (let k = 0; k < 5; k++) m.cilindro([-0.9 + k * 0.17, 0.835, -0.86], 0.035, 0.07, tintas[k], { seg: 10, ...solto });

  // ---- mesa de trabalho ----
  mesa(m, 3.75, 1.05, 0.62, 1.35, 0.8, '#c99a63', '#8a5f35');
  for (let k = 0; k < 3; k++) {
    const [x, z] = [3.55 + (k % 2) * 0.34, 0.1 + k * 0.3];
    m.torno([x, 0.8, z], [[0, 0], [0.075, 0], [0.08, 0.17], [0.065, 0.17], [0, 0.14]], ['#efe6d6', '#8fc7c0', '#e2a52b'][k], { seg: 16, ...solto });
    for (let j = 0; j < 5; j++) {
      const a = j * 1.3 + k;
      m.cilindro([x + Math.cos(a) * 0.03, 0.88, z + Math.sin(a) * 0.03], 0.009, 0.24, '#d9b27c', { seg: 6, rz: Math.cos(a) * 0.25, rx: Math.sin(a) * 0.25, ...solto });
      m.esfera([x + Math.cos(a) * 0.03 - Math.sin(Math.cos(a) * 0.25) * 0.25, 1.13, z + Math.sin(a) * 0.03 + Math.sin(Math.sin(a) * 0.25) * 0.25], 0.022, tintas[(j + k * 2) % 8], { achatar: 1.8, seg: 8, ...solto });
    }
  }
  m.caixa([3.8, 0.812, 1.25], [0.28, 0.01, 0.36], 0.004, '#fbf8f0', { ry: 0.2, ...solto });
  m.torno([3.6, 0.8, 1.85], [[0, 0], [0.24, 0], [0.25, 0.015], [0, 0.02]], '#c08a50', { seg: 24, ...solto }); // paleta
  for (let k = 0; k < 7; k++) m.esfera([3.6 + Math.cos(k * 0.9) * 0.16, 0.825, 1.85 + Math.sin(k * 0.9) * 0.16], 0.035, tintas[k], { achatar: 0.4, seg: 10, ...solto });
  for (const [z, cor] of [[0.45, '#e5484d'], [1.65, '#3b82e0']]) banqueta(m, 2.72, z, 0.6, cor);

  // ---- armário baixo com latas de tinta ----
  m.caixa([0, 0.33, -4.18], [2.7, 0.32, 0.24], 0.02, '#e9e4d8');
  for (let k = 0; k < 6; k++) m.caixa([-2.23 + k * 0.89, 0.33, -3.935], [0.4, 0.26, 0.008], 0.004, tintas[k], solto);
  for (let k = 0; k < 15; k++) {
    const h = 0.14 + rnd() * 0.12;
    m.cilindro([-2.5 + k * 0.36, 0.65, -4.2 + rnd() * 0.08], 0.09, h, '#c9ccd2', { seg: 14, ...solto });
    m.cilindro([-2.5 + k * 0.36, 0.65 + h, -4.2 + 0.04], 0.082, 0.012, tintas[k % 8], { seg: 14, ...solto });
  }

  // ---- quadros prontos ----
  quadro(m, -1.95, 2.55, 0.62, 0.8, 2);
  quadro(m, 0, 2.6, 0.95, 0.68, 9);
  quadro(m, 1.95, 2.55, 0.62, 0.8, 13);
  m.caixa([-3.3, 0.55, -4.28], [0.42, 0.55, 0.03], 0.01, '#f3ede0', { rx: -0.14, ...solto });
  quadro(m, -3.35, 0.62, 0.3, 0.42, 17, -4.2);

  // ---- busto num pedestal ----
  m.caixa([3.35, 0.45, -3.95], [0.24, 0.45, 0.24], 0.02, '#e4ded1');
  m.torno([3.35, 0.9, -3.95], [[0, 0], [0.17, 0], [0.13, 0.08], [0.23, 0.24], [0.2, 0.34], [0.08, 0.4], [0.075, 0.5], [0, 0.5]], '#f7f3ea', { seg: 24, ...solto });
  m.esfera([3.35, 1.52, -3.95], 0.17, '#f7f3ea', { achatar: 1.2, seg: 20, ...solto });
  m.caixa([3.35, 1.52, -3.77], [0.02, 0.05, 0.03], 0.015, '#f7f3ea', solto);
  costela(m, rnd, 4.75, -3.9, 13);

  // ---- sofá velho manchado, baldes e escada ----
  sofa(m, -3.95, 1.7, 2, '#d9a441', '#b98630');
  m.caixa([-4.25, 0.74, 2.2], [0.09, 0.2, 0.22], 0.08, '#3b82e0', { ry: -0.2, rz: 0.35, ...solto });
  // a guerra de tinta: uma tela baixa, manchada em volta, com o rolo encostado
  m.caixa([2.3, 0.62, -2.98], [0.76, 0.5, 0.03], 0.012, '#f3ede0', solto);
  m.caixa([2.3, 0.62, -2.945], [0.7, 0.44, 0.012], 0.004, '#23262d', solto);
  for (const q of [-1, 1]) m.caixa([2.3 + q * 0.6, 0.34, -3.06], [0.03, 0.36, 0.03], 0.008, '#a8743f', { rx: 0.2, ...solto });
  for (const [x, y, r, k] of [[1.58, 0.3, 0.08, 0], [1.6, 0.86, 0.06, 4], [3.03, 0.4, 0.07, 3], [3.0, 1.04, 0.09, 1], [2.1, 1.12, 0.06, 0], [2.55, 0.14, 0.07, 4]]) m.esfera([x, y, -2.965], r, tintas[k], { achatar: 0.9, seg: 12, ...solto });
  m.cilindro([3.2, 0.12, -2.84], 0.012, 0.62, '#c99a63', { rz: 0.16, seg: 8, ...solto });
  m.cilindro([3.08, 0.1, -2.84], 0.055, 0.26, '#e5484d', { rz: -Math.PI / 2, seg: 14, ...solto });
  m.bloco([2.3, 0.4, -3.0], [0.74, 0.4, 0.12]);
  for (const [x, z, k] of [[-2.1, -2.7, 0], [1.28, -2.9, 4], [3.5, -2.75, 3], [-2.6, 3.7, 6]]) {
    m.torno([x, 0, z], [[0, 0], [0.13, 0], [0.16, 0.28], [0.145, 0.28], [0.14, 0.22], [0, 0.22]], '#dfe3e8', { seg: 20 });
    m.cilindro([x, 0.2, z], 0.14, 0.025, tintas[k], { seg: 18, ...solto });
  }
  for (const s of [-1, 1]) {
    m.caixa([-4.95 + s * 0.26, 0.86, 3.75], [0.03, 0.9, 0.045], 0.008, '#c99a63', { rx: 0.18, ...solto });
    m.caixa([-4.95 + s * 0.26, 0.86, 3.42], [0.025, 0.9, 0.03], 0.008, '#b98a54', { rx: -0.18, ...solto });
  }
  for (let k = 1; k < 5; k++) m.caixa([-4.95, k * 0.36, 3.93 - k * 0.075], [0.26, 0.018, 0.06], 0.006, '#c99a63', solto);
  m.bloco([-4.95, 0.8, 3.6], [0.3, 0.8, 0.32]);
  pendente(m, -2.4, 3.25, 2.5, '#2f6b58');
  pendente(m, 2.4, 3.25, 2.5, '#2f6b58');
}

// Ladrilho no chão, geladeira vermelha com o pinguim em cima, bolo no forno e o x-tudo na mesa.
function cozinha(m) {
  const rnd = sorteio(89);
  // ---- geladeira ----
  const verm = '#c8362d';
  m.caixa([-4.35, 1.02, -3.98], [0.52, 1.0, 0.42], 0.12, verm);
  m.caixa([-4.35, 1.42, -3.555], [0.5, 0.008, 0.012], 0.004, '#7d1c17', solto);
  for (const [y, h] of [[1.66, 0.14], [1.08, 0.24]]) m.caixa([-3.98, y, -3.5], [0.022, h, 0.03], 0.018, '#e8e8ea', solto);
  for (const [x, y, cor] of [[-4.62, 1.72, '#f7d64a'], [-4.5, 1.6, '#6edc9c'], [-4.6, 1.0, '#5aa9ff'], [-4.36, 1.12, '#ffffff']]) m.caixa([x, y, -3.55], [0.05, 0.05, 0.012], 0.01, cor, solto);
  // o pinguim
  const [px, py, pz] = [-4.35, 2.02, -3.92];
  m.torno([px, py, pz], [[0, 0], [0.15, 0], [0.19, 0.12], [0.18, 0.3], [0.12, 0.44], [0.115, 0.5], [0.13, 0.58], [0.1, 0.68], [0, 0.72]], '#191b22', { seg: 24, ...solto });
  m.esfera([px, py + 0.22, pz + 0.075], 0.14, '#f7f4ec', { achatar: 1.35, seg: 20, ...solto });
  m.esfera([px, py + 0.57, pz + 0.05], 0.095, '#f7f4ec', { achatar: 0.8, seg: 16, ...solto });
  m.torno([px, py + 0.56, pz + 0.13], [[0.035, 0], [0, 0.1]], '#f5a524', { rx: Math.PI / 2, seg: 10, ...solto });
  for (const s of [-1, 1]) {
    m.esfera([px + s * 0.045, py + 0.61, pz + 0.118], 0.016, '#16181d', { seg: 8, ...solto });
    m.caixa([px + s * 0.19, py + 0.27, pz], [0.022, 0.13, 0.06], 0.02, '#191b22', { rz: s * 0.25, ...solto });
    m.caixa([px + s * 0.07, py + 0.01, pz + 0.12], [0.05, 0.015, 0.07], 0.012, '#f5a524', solto);
  }

  // ---- bancada ----
  const verde = '#3f7f72';
  m.caixa([1.0, 0.42, -4.1], [4.25, 0.42, 0.34], 0.015, verde);
  for (let k = 0; k < 9; k++) if (k !== 1) m.caixa([-2.78 + k * 0.945, 0.45, -3.755], [0.42, 0.33, 0.008], 0.004, '#4f9486', solto);
  for (let k = 0; k < 9; k++) if (k !== 1) m.caixa([-2.5 + k * 0.945, 0.68, -3.74], [0.05, 0.012, 0.012], 0.006, '#e9d9a8', solto);
  m.caixa([1.0, 0.87, -4.08], [4.3, 0.035, 0.38], 0.02, '#efe7da');
  // fogão
  m.caixa([-1.83, 0.45, -4.04], [0.46, 0.45, 0.36], 0.02, '#f4f1ea');
  m.caixa([-1.83, 0.4, -3.67], [0.34, 0.2, 0.012], 0.01, '#1d1f25', solto);
  m.placa([-2.08, 0.26, -3.655], [-1.58, 0.26, -3.655], [-1.58, 0.52, -3.655], [-2.08, 0.52, -3.655], [0, 0, 1], '#ff9b3d', MAT.lampadinha); // o forno aceso
  m.caixa([-1.83, 0.66, -3.66], [0.3, 0.015, 0.02], 0.01, '#c8ccd2', solto);
  for (let k = 0; k < 4; k++) m.cilindro([-2.1 + k * 0.18, 0.79, -3.68], 0.03, 0.03, '#2a2a2d', { rx: Math.PI / 2, seg: 10, ...solto });
  m.caixa([-1.83, 0.915, -4.04], [0.45, 0.012, 0.35], 0.008, '#23252b', solto);
  m.torno([-2.06, 0.93, -4.0], [[0, 0], [0.16, 0], [0.17, 0.2], [0.15, 0.2], [0, 0.19]], '#e5662f', { seg: 24, ...solto });
  m.torno([-2.06, 1.13, -4.0], [[0.17, 0], [0.12, 0.05], [0.03, 0.07], [0.03, 0.11], [0, 0.11]], '#e5662f', { seg: 24, ...solto });
  m.torno([-1.6, 0.93, -4.1], [[0, 0], [0.13, 0], [0.12, 0.12], [0.05, 0.2], [0, 0.2]], '#6d8fb8', { seg: 20, ...solto });
  // pia
  m.caixa([4.25, 0.9, -4.06], [0.42, 0.012, 0.24], 0.01, '#c4cad1', solto);
  m.caixa([4.25, 0.905, -4.06], [0.35, 0.01, 0.18], 0.008, '#7f8791', solto);
  m.cilindro([4.25, 0.9, -4.32], 0.022, 0.34, '#dfe4ea', { seg: 10, ...solto });
  m.caixa([4.25, 1.24, -4.22], [0.02, 0.02, 0.12], 0.018, '#dfe4ea', solto);
  // em cima da bancada
  filtroDeBarro(m, [2.95, 0.905, -4.12], [0, 1]);
  m.torno([1.7, 0.905, -4.05], [[0, 0.01], [0.12, 0], [0.26, 0.12], [0.24, 0.13], [0.1, 0.04], [0, 0.04]], '#f7f3ea', { seg: 24, ...solto });
  for (const [x, y, z, r, cor] of [[1.62, 1.03, -4.05, 0.075, '#e5484d'], [1.78, 1.03, -4.0, 0.075, '#7dbb42'], [1.72, 1.03, -4.14, 0.075, '#f5a524'], [1.7, 1.12, -4.06, 0.07, '#e5484d']]) m.esfera([x, y, z], r, cor, { seg: 14, ...solto });
  m.torno([0.55, 0.905, -4.08], [[0, 0], [0.02, 0], [0.03, 0.16], [0.26, 0.18], [0.26, 0.19], [0, 0.19]], '#cfe3df', { seg: 28, ...solto });
  m.torno([0.55, 1.095, -4.08], [[0, 0], [0.2, 0], [0.2, 0.12], [0.18, 0.14], [0, 0.14]], '#6b3a22', { seg: 28, ...solto });
  for (let k = 0; k < 6; k++) m.esfera([0.55 + Math.cos(k * 1.05) * 0.13, 1.25, -4.08 + Math.sin(k * 1.05) * 0.13], 0.028, '#e5484d', { seg: 8, ...solto });
  m.torno([-0.55, 0.905, -4.12], [[0, 0], [0.1, 0], [0.1, 0.1], [0.07, 0.12], [0.11, 0.42], [0, 0.43]], '#e9edf0', { seg: 18, ...solto });
  // a tevezinha da cobrinha, na ponta da bancada
  m.caixa([3.5, 1.28, -4.1], [0.4, 0.35, 0.22], 0.06, '#e2a52b', solto);
  m.caixa([3.5, 1.3, -3.875], [0.35, 0.24, 0.012], 0.02, '#16181d', solto);
  for (const q of [-1, 1]) m.cilindro([3.5 + q * 0.05, 1.62, -4.1], 0.008, 0.3, '#c8ccd2', { rz: q * -0.5, seg: 6, ...solto });
  for (const [x, cor] of [[3.24, '#e5484d'], [3.32, '#3b82e0'], [3.4, '#3fae6b']]) m.cilindro([x, 1.0, -3.885], 0.018, 0.02, cor, { rx: Math.PI / 2, seg: 8, ...solto });
  // prateleira com canecas e potes
  m.caixa([0.35, 2.2, -4.36], [2.35, 0.025, 0.13], 0.008, madeira, solto);
  for (let k = 0; k < 12; k++) {
    const x = -1.8 + k * 0.39;
    if (k % 3 === 0) vaso(m, [x, 2.225, -4.36], 0.09, 0.2, ['#e2a52b', '#8fc7c0', '#ef9aa8', '#efe6d6'][(k / 3) % 4]);
    else m.torno([x, 2.225, -4.36], [[0, 0], [0.07, 0], [0.075, 0.15], [0.06, 0.15], [0, 0.12]], ['#3b82e0', '#e5484d', '#f7f3ea', '#3fae6b'][k % 4], { seg: 14, ...solto });
  }
  for (const x of [4.15, 4.42, 4.7]) {
    vaso(m, [x, 1.15, -4.42], 0.075, 0.12, '#b9562f');
    for (let k = 0; k < 9; k++) m.folha([x, 1.25, -4.42], k * 2.4 + x, 0.1 + rnd() * 0.08, 0.025, 0.03, k % 2 ? '#4d9a4b' : '#7cc05f', 1.6);
  }

  // ---- a mesa do x-tudo: a tábua, os molhos e o cesto de pão ----
  mesa(m, 0, 0.5, 1.55, 0.85, 0.78, '#c58a57', '#8a5f35');
  m.caixa([0, 0.8, 0.42], [0.86, 0.022, 0.42], 0.02, '#8a5a30', solto);
  m.torno([0, 0.82, 0.36], [[0, 0], [0.42, 0], [0.62, 0.03], [0.6, 0.045], [0.4, 0.02], [0, 0.02]], '#f4f0e6', { seg: 36, ...solto });
  for (const [x, z, cor] of [[-1.18, 0.35, '#d8392f'], [-1.0, 0.24, '#f2b632'], [-1.24, 0.12, '#f4efe2']]) m.torno([x, 0.78, z], [[0, 0], [0.075, 0], [0.08, 0.2], [0.03, 0.27], [0.012, 0.36], [0, 0.36]], cor, { seg: 18, ...solto });
  m.torno([1.12, 0.78, 0.3], [[0, 0], [0.2, 0], [0.28, 0.13], [0.26, 0.14], [0.18, 0.04], [0, 0.04]], '#b98146', { seg: 24, ...solto });
  for (const [x, z] of [[1.03, 0.33], [1.2, 0.36], [1.13, 0.2]]) m.esfera([x, 0.92, z], 0.095, '#dd9442', { achatar: 0.72, seg: 16, ...solto });
  for (const q of [-1, 1]) m.caixa([-0.98 + q * 0.03, 0.79, 0.92], [0.012, 0.006, 0.15], 0.004, '#d5d9df', { ry: q * 0.1, ...solto });
  for (const [x, z, cor] of [[-2.15, 0.5, '#e2a52b'], [2.15, 0.5, '#d8593b'], [-0.9, 1.95, '#3f7f72'], [0.9, 1.95, '#3f7f72']]) banqueta(m, x, z, 0.52, cor);

  // ---- carrinho de café, planta e pendentes ----
  m.caixa([4.75, 0.78, 1.6], [0.36, 0.025, 0.75], 0.01, madeira);
  m.caixa([4.75, 0.3, 1.6], [0.34, 0.02, 0.72], 0.01, madeira);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.caixa([4.75 + sx * 0.33, 0.4, 1.6 + sz * 0.7], [0.018, 0.4, 0.018], 0.004, '#2a2a2d', solto);
  m.caixa([4.78, 1.02, 1.35], [0.2, 0.22, 0.2], 0.03, '#c8ccd2', solto);
  m.torno([4.55, 0.805, 1.35], [[0, 0], [0.06, 0], [0.065, 0.09], [0.05, 0.09], [0, 0.06]], '#f7f3ea', { seg: 14, ...solto });
  for (let k = 0; k < 3; k++) m.torno([4.6 + (k % 2) * 0.16, 0.805, 1.85 + k * 0.16], [[0, 0], [0.055, 0], [0.06, 0.1], [0.048, 0.1], [0, 0.07]], ['#3b82e0', '#e5484d', '#e2a52b'][k], { seg: 14, ...solto });
  costela(m, rnd, 4.9, 3.6, 13);
  m.cilindro([-4.9, 0, 3.4], 0.2, 0.7, madeira, { seg: 20 });
  samambaia(m, rnd, [-4.9, 0.86, 3.4], 32, 0.95);
  m.caixa([-5.0, 0.42, 0.9], [0.34, 0.42, 0.62], 0.02, '#a9693f');
  for (let k = 0; k < 6; k++) m.caixa([-4.655, 0.12 + k * 0.13, 0.9], [0.012, 0.045, 0.56], 0.006, '#c58a57', solto);
  for (let k = 0; k < 7; k++) m.esfera([-5.0 + (k % 2) * 0.2 - 0.1, 0.9, 0.5 + k * 0.13], 0.09, k % 3 ? '#f5a524' : '#7dbb42', { seg: 12, ...solto });

  // ---- a mesinha do dominó, com a partida pela metade: a fileira, a carroça atravessada e as pedras de quem joga, em pé ----
  const [dx, dz] = [-3.6, 2.35];
  mesa(m, dx, dz, 0.56, 0.52, 0.72, '#e2b04a', '#8a5f35');
  m.caixa([dx, 0.732, dz], [0.49, 0.004, 0.45], 0.002, '#1f6a4d', solto);
  const pedrinha = (x, z, gira) => {
    const [c, s] = [Math.cos(gira), Math.sin(gira)];
    m.caixa([dx + x, 0.75, dz + z], [0.052, 0.012, 0.104], 0.008, '#fbf6ea', { ry: gira, ...solto });
    m.caixa([dx + x, 0.763, dz + z], [0.042, 0.0015, 0.005], 0, '#2b2320', { ry: gira, ...solto });
    for (const [a, b] of [[-0.022, -0.075], [0.022, -0.03], [0, 0.052]]) m.caixa([dx + x + a * c + b * s, 0.763, dz + z - a * s + b * c], [0.011, 0.0015, 0.011], 0, '#2b2320', { ry: gira, ...solto });
  };
  const deitada = Math.PI / 2;
  for (const [x, z, gira] of [[-0.31, -0.1, deitada], [-0.15, -0.1, 0], [0.01, -0.1, deitada], [0.23, -0.1, deitada], [0.3, 0.07, 0], [0.19, 0.23, deitada], [-0.03, 0.23, deitada]]) pedrinha(x, z, gira);
  for (let i = 0; i < 4; i++) for (const [x, z] of [[-0.23, -0.34], [-0.25, 0.39]]) m.caixa([dx + x + i * 0.115, 0.837, dz + z], [0.05, 0.1, 0.014], 0.008, '#fbf6ea', { rx: z < 0 ? 0.12 : -0.12, ...solto });
  banqueta(m, -3.6, 1.42, 0.52, '#d8593b');
  banqueta(m, -4.55, 2.4, 0.52, '#3f7f72');
  pendente(m, -2.5, 3.2, 2.4, verm);
  pendente(m, 2.5, 3.2, 2.4, verm);
}

// Parede de ripas, tapete persa, a bateria no meio e a parede de luzes que toca a batida.
function estudio(m) {
  const rnd = sorteio(131);
  m.caixa([0, 0.012, 0.35], [2.5, 0.014, 2.0], 0.01, '#8a2f2a', { mat: MAT.tapete, ...solto });

  // ---- a parede de luzes ----
  m.caixa([0, 2.3, -4.44], [2.72, 1.42, 0.05], 0.03, '#0d0e13', solto);

  // ---- bateria ----
  const casco = '#b3262e';
  const cromo = '#d5d9df';
  const deitado = { rx: Math.PI / 2 };
  m.cilindro([0, 0.47, -2.75], 0.44, 0.44, casco, { ...deitado, seg: 32, ...solto });
  m.bloco([0, 0.45, -2.55], [0.44, 0.44, 0.24]); // só ocupa lugar
  m.cilindro([0, 0.47, -2.31], 0.445, 0.03, cromo, { ...deitado, seg: 32, ...solto });
  m.cilindro([0, 0.47, -2.285], 0.4, 0.012, '#f7f3ea', { ...deitado, seg: 32, ...solto });
  m.cilindro([0, 0.47, -2.275], 0.12, 0.01, '#1b1d24', { ...deitado, seg: 24, ...solto });
  for (const s of [-1, 1]) {
    m.cilindro([s * 0.25, 0.92, -2.62], 0.2, 0.2, casco, { rx: 0.25, seg: 24, ...solto });
    m.cilindro([s * 0.25, 1.115, -2.57], 0.19, 0.012, '#f7f3ea', { rx: 0.25, seg: 24, ...solto });
  }
  m.cilindro([0.78, 0.14, -2.6], 0.27, 0.42, casco, { seg: 26 });
  m.cilindro([0.78, 0.56, -2.6], 0.26, 0.012, '#f7f3ea', { seg: 26, ...solto });
  m.cilindro([-0.72, 0.5, -2.5], 0.21, 0.14, cromo, { seg: 24, ...solto });
  m.cilindro([-0.72, 0.64, -2.5], 0.2, 0.012, '#f7f3ea', { seg: 24, ...solto });
  for (const [x, y, z, r] of [[-0.95, 1.18, -2.95, 0.3], [0.98, 1.22, -2.95, 0.34], [-1.12, 0.86, -2.45, 0.2]]) {
    m.cilindro([x, 0, z], 0.014, y, cromo, { seg: 8, ...solto });
    m.torno([x, y, z], [[0, 0.03], [0.05, 0.025], [r, 0], [0, 0.015]], '#e6b84a', { seg: 28, rx: 0.14, ...solto });
    m.torno([x, 0, z], [[0, 0], [0.16, 0], [0, 0.12]], '#4a4d55', { seg: 3, ...solto });
  }
  banqueta(m, 0, -3.35, 0.56, '#1b1d24');

  // ---- teclado ----
  m.caixa([3.55, 0.82, 0.2], [0.24, 0.055, 1.05], 0.02, '#1b1d24');
  m.caixa([3.42, 0.882, 0.2], [0.1, 0.012, 0.98], 0.004, '#f7f3ea', solto);
  for (let k = 0; k < 18; k++) if (![2, 6, 9, 13, 16].includes(k)) m.caixa([3.46, 0.9, -0.73 + k * 0.109], [0.06, 0.014, 0.02], 0.004, '#15161a', solto);
  for (let k = 0; k < 5; k++) m.cilindro([3.68, 0.875, -0.6 + k * 0.12], 0.022, 0.025, ['#e5484d', '#f5a524', '#6edc9c', '#5aa9ff', '#c58bff'][k], { seg: 10, ...solto });
  for (const z of [-0.6, 1.0]) for (const s of [-1, 1]) m.caixa([3.55, 0.39, z], [0.3, 0.02, 0.02], 0.006, '#4a4d55', { rz: s * 1.05, ...solto });
  banqueta(m, 2.75, 0.2, 0.52, '#c58bff');

  // ---- amplificadores e guitarras ----
  for (const [x, z, h, cor] of [[4.5, -3.95, 0.5, '#23252c'], [4.5, -3.95, 1.32, '#23252c']]) {
    m.caixa([x, h, z], [0.5, h > 1 ? 0.32 : 0.5, 0.32], 0.03, cor);
    m.caixa([x, h - 0.04, z + 0.325], [0.43, h > 1 ? 0.22 : 0.4, 0.008], 0.004, '#4a4438', solto);
  }
  for (let k = 0; k < 6; k++) m.cilindro([4.18 + k * 0.13, 1.56, -3.63], 0.022, 0.02, '#e6b84a', { ...deitado, seg: 10, ...solto });
  m.esfera([4.86, 1.56, -3.61], 0.02, '#ff4d4d', { mat: MAT.lampadinha, seg: 8, ...solto });
  for (const [x, cor, corpo] of [[3.35, '#e2a52b', 1], [-3.2, '#3b82e0', 0.9]]) {
    const z = -4.12;
    m.esfera([x, 0.42, z], 0.24 * corpo, cor, { achatar: 0.95, seg: 22, ...solto });
    m.esfera([x, 0.72, z], 0.18 * corpo, cor, { achatar: 0.95, seg: 22, ...solto });
    m.cilindro([x, 0.5, z + 0.19], 0.07, 0.02, '#1b1d24', { ...deitado, seg: 16, ...solto });
    m.caixa([x, 1.2, z + 0.14], [0.03, 0.46, 0.02], 0.008, '#6b3d27', solto);
    m.caixa([x, 1.72, z + 0.14], [0.05, 0.1, 0.02], 0.01, '#3b2a20', solto);
    m.bloco([x, 0.4, z], [0.24, 0.4, 0.15]);
  }

  // ---- o monitor do rastro, em cima dos amplificadores ----
  m.caixa([4.5, 1.68, -4.0], [0.2, 0.03, 0.14], 0.01, '#15161c', solto);
  m.caixa([4.5, 2.1, -3.98], [0.66, 0.42, 0.04], 0.02, '#15161c', solto);
  for (const q of [-1, 1]) m.caixa([4.5 + q * 0.655, 2.1, -3.955], [0.012, 0.38, 0.03], 0.008, q < 0 ? '#ff4fa3' : '#3fd0ff', { mat: MAT.lampadinha, ...solto });

  // ---- o cartaz de "procura-se" do Impostor: a página escreve por cima do papel ----
  const [ix, iy] = [3.38, 2.78];
  m.caixa([ix, iy, -4.46], [0.46, 0.66, 0.03], 0.012, '#4a2414', solto);
  m.caixa([ix, iy, -4.425], [0.4, 0.6, 0.006], 0.002, '#ecd9ab', { rz: 0.012, ...solto });
  for (const x of [-0.34, 0.34]) for (const y of [-0.54, 0.54]) m.esfera([ix + x, iy + y, -4.41], 0.022, '#c99a45', { seg: 8, ...solto });

  // ---- microfone ----
  m.torno([-1.75, 0, -0.9], [[0, 0], [0.17, 0], [0.16, 0.03], [0, 0.04]], '#23252c', { seg: 20 });
  m.cilindro([-1.75, 0, -0.9], 0.013, 1.12, cromo, { seg: 8, ...solto });
  m.torno([-1.75, 1.1, -0.9], [[0, 0], [0.025, 0], [0.035, 0.15], [0.05, 0.17], [0.05, 0.23], [0.03, 0.27], [0, 0.28]], '#2a2d35', { rx: 0.5, seg: 16, ...solto });

  // ---- aparador com a vitrola ----
  m.caixa([-4.35, 0.5, -4.08], [0.85, 0.26, 0.33], 0.02, '#6b3d27');
  for (const [x, z] of [[-5.1, -4.3], [-3.6, -4.3], [-5.1, -3.86], [-3.6, -3.86]]) m.cilindro([x, 0, z], 0.03, 0.25, jacaranda, { seg: 8, ...solto });
  vitrola(m, -4.62, -4.06);
  abajur(m, [-3.8, 0.76, -4.1], '#8a5ad0');

  // ---- sofá, caixas de disco e quadros ----
  sofa(m, -3.95, 1.0, 3, '#5b3f8f', '#46306f');
  m.caixa([-4.2, 0.74, 0.0], [0.09, 0.21, 0.23], 0.08, '#e2a52b', { ry: 0.25, rz: 0.35, ...solto });
  m.caixa([4.95, 0.24, 2.4], [0.28, 0.24, 0.4], 0.01, '#a9693f');
  for (let k = 0; k < 9; k++) m.caixa([4.95, 0.42, 2.08 + k * 0.08], [0.24, 0.24, 0.012], 0.002, ['#e5484d', '#23262d', '#f5a524', '#3b82e0', '#efe6d6'][k % 5], { rx: (rnd() - 0.5) * 0.12, ...solto });
  pufe(m, 1.7, 3.2, '#ff8fc7');
  luminariaDePe(m, -4.95, 3.75);
  costela(m, rnd, 4.9, 3.7, 12);
}

// Céu aberto: gramado com dois golzinhos, churrasqueira acesa, varal de lâmpadas e um caramelo dormindo.
function quintal(m) {
  const rnd = sorteio(177);
  m.placa([-X, 0, Z], [X, 0, Z], [X, 0, -Z], [-X, 0, -Z], [0, 1, 0], '#4c8f3c', MAT.grama);
  // ---- céu e muro ----
  const muro = 1.45;
  m.placa([-X, 0, -Z - 0.1], [X, 0, -Z - 0.1], [X, Y, -Z - 0.1], [-X, Y, -Z - 0.1], [0, 0, 1], '#ffffff', MAT.janela);
  for (const s of [-1, 1]) m.placa([s * X, 0, Z], [s * X, 0, -Z], [s * X, Y, -Z], [s * X, Y, Z], [-s, 0, 0], '#ffffff', MAT.janela);
  m.placa([-X, 0, -Z], [X, 0, -Z], [X, muro, -Z], [-X, muro, -Z], [0, 0, 1], '#f1e9da', MAT.parede);
  m.caixa([0, muro + 0.03, -Z], [X, 0.045, 0.09], 0.01, '#c9693f', solto);
  for (const s of [-1, 1]) {
    m.placa([s * (X - 0.02), 0, Z], [s * (X - 0.02), 0, -Z], [s * (X - 0.02), muro, -Z], [s * (X - 0.02), muro, Z], [-s, 0, 0], '#f1e9da', MAT.parede);
    m.caixa([s * (X - 0.04), muro + 0.03, 0], [0.07, 0.045, Z], 0.01, '#c9693f', solto);
  }
  corte(m);
  porta(m, -1);
  m.cilindro([TV.x0 - 0.1, TV.y1 + 0.13, TV.z], 0.05, TV.x1 - TV.x0 + 0.2, '#e4ded1', { rz: -Math.PI / 2, seg: 14, ...solto });
  for (const s of [-1, 1]) m.cilindro([s * (TV.x1 + 0.12), 0, TV.z], 0.035, Y - 0.1, '#8a5f35', { seg: 10, ...solto });

  // ---- golzinhos ----
  for (const s of [-1, 1]) {
    const [gx, fundo] = [s * 4.95, s * 5.38];
    const branco = '#f7f7f2';
    for (const z of [-0.15, 1.95]) {
      m.cilindro([gx, 0, z], 0.045, 1.35, branco, { seg: 12, ...solto });
      m.caixa([(gx + fundo) / 2, 1.33, z], [Math.abs(fundo - gx) / 2, 0.02, 0.02], 0.01, branco, solto);
    }
    m.caixa([gx, 1.35, 0.9], [0.045, 0.045, 1.095], 0.04, branco, solto);
    for (let k = 0; k <= 12; k++) m.caixa([fundo, 0.67, -0.15 + k * 0.175], [0.006, 0.67, 0.006], 0, '#dfe5ea', solto);
    for (let k = 0; k <= 7; k++) m.caixa([fundo, 0.04 + k * 0.185, 0.9], [0.006, 0.006, 1.05], 0, '#dfe5ea', solto);
    for (let k = 0; k <= 3; k++) m.caixa([(gx + fundo) / 2, 1.33, 0.2 + k * 0.45], [Math.abs(fundo - gx) / 2, 0.005, 0.006], 0, '#dfe5ea', solto);
  }

  // ---- churrasqueira ----
  const tijolo = '#a8492f';
  m.caixa([-4.1, 0.45, -4.05], [0.72, 0.45, 0.36], 0.01, tijolo);
  m.caixa([-4.1, 0.93, -4.03], [0.78, 0.035, 0.41], 0.01, '#d8cfc0');
  for (const s of [-1, 1]) m.caixa([-4.1 + s * 0.62, 1.32, -4.12], [0.1, 0.36, 0.28], 0.01, tijolo);
  m.caixa([-4.1, 1.76, -4.12], [0.72, 0.09, 0.3], 0.01, tijolo);
  m.caixa([-4.1, 2.25, -4.18], [0.34, 0.42, 0.2], 0.01, tijolo, solto);
  m.caixa([-4.1, 2.7, -4.18], [0.4, 0.035, 0.25], 0.01, '#d8cfc0', solto);
  m.placa([-4.6, 0.97, -3.82], [-3.6, 0.97, -3.82], [-3.6, 0.97, -4.38], [-4.6, 0.97, -4.38], [0, 1, 0], '#ff6a1f', MAT.lampadinha);
  m.placa([-4.62, 0.97, -4.38], [-3.58, 0.97, -4.38], [-3.58, 1.66, -4.38], [-4.62, 1.66, -4.38], [0, 0, 1], '#3a150b', MAT.liso);
  for (let k = 0; k < 8; k++) m.caixa([-4.5 + k * 0.115, 1.12, -4.05], [0.008, 0.008, 0.3], 0, '#34363c', solto);
  for (const [x, z, cor] of [[-4.35, -3.95, '#7a3a22'], [-4.12, -4.08, '#8c4527'], [-3.86, -3.98, '#7a3a22'], [-4.02, -4.2, '#5f2b18']]) m.caixa([x, 1.16, z], [0.085, 0.035, 0.06], 0.03, cor, { ry: x * 3, ...solto });

  // ---- bancos encostados no muro ----
  for (const x of [-1.15]) {
    m.caixa([x, 0.43, -3.86], [1.2, 0.035, 0.2], 0.015, '#b98149');
    m.caixa([x, 0.82, -4.12], [1.2, 0.09, 0.025], 0.015, '#b98149', solto);
    m.caixa([x, 1.05, -4.16], [1.2, 0.09, 0.025], 0.015, '#b98149', solto);
    for (const s of [-1, 1]) m.caixa([x + s * 1.0, 0.2, -3.86], [0.04, 0.2, 0.17], 0.01, '#6f4a28', solto);
  }

  // ---- a mesa de bar com o truco: a vira, as cartas de cada um, os tentos de feijão e uma gelada ----
  const [tx, tz] = [2.72, -3.8];
  m.caixa([tx, 0.74, tz], [0.5, 0.022, 0.42], 0.015, '#f2b632');
  m.caixa([tx, 0.7, tz], [0.47, 0.03, 0.39], 0.01, '#d99a1e', solto);
  for (const s of [-1, 1]) {
    m.caixa([tx + s * 0.02, 0.35, tz + 0.3], [0.02, 0.44, 0.02], 0.008, '#e9e4d8', { rz: s * 0.75, ...solto });
    m.caixa([tx + s * 0.02, 0.35, tz - 0.3], [0.02, 0.44, 0.02], 0.008, '#e9e4d8', { rz: s * 0.75, ...solto });
  }
  m.caixa([tx + 0.03, 0.766, tz + 0.03], [0.055, 0.007, 0.078], 0.003, '#a3222b', { ry: 1.2, ...solto });
  m.caixa([tx + 0.04, 0.777, tz + 0.05], [0.055, 0.003, 0.078], 0.002, '#fffaf0', { ry: 0.15, ...solto });
  m.caixa([tx + 0.04, 0.7805, tz + 0.05], [0.017, 0.0015, 0.017], 0, '#c9252d', { ry: 0.9, ...solto });
  for (const s of [-1, 1]) {
    for (let k = -1; k <= 1; k++) m.caixa([tx + s * 0.36, 0.766 + (k + 1) * 0.003, tz + 0.06 + k * 0.055], [0.078, 0.003, 0.055], 0.002, s < 0 && k === 1 ? '#fffaf0' : '#a3222b', { ry: k * 0.28 * s, ...solto });
    for (let k = 0; k < 4; k++) m.esfera([tx + s * 0.2 + (k % 2) * 0.035, 0.77, tz + 0.27 + (k >> 1) * 0.035], 0.012, '#5a2d1a', { seg: 8, ...solto });
    banqueta(m, tx + s * 0.86, tz + 0.02, 0.5, '#f2b632');
  }
  m.torno([tx + 0.16, 0.762, tz - 0.26], [[0, 0], [0.05, 0], [0.052, 0.17], [0.02, 0.26], [0.022, 0.32], [0, 0.32]], '#7a4a1c', { seg: 16, ...solto });
  m.torno([tx - 0.12, 0.762, tz - 0.24], [[0, 0], [0.034, 0], [0.042, 0.11], [0, 0.11]], '#f0c04a', { seg: 14, ...solto });
  m.torno([tx - 0.12, 0.872, tz - 0.24], [[0, 0], [0.042, 0], [0.04, 0.025], [0, 0.028]], '#fffdf6', { seg: 14, ...solto });

  // ---- o minigolfe: o tapete com o buraco, a bandeira, o moinho e um taco ----
  m.caixa([0.78, 0.03, -3.72], [0.68, 0.03, 0.5], 0.02, '#a86d42', solto);
  m.caixa([0.78, 0.05, -3.72], [0.62, 0.016, 0.45], 0.008, '#a4ee7c', solto);
  m.cilindro([1.12, 0.066, -3.82], 0.075, 0.006, '#16301a', { seg: 20, ...solto });
  m.cilindro([1.12, 0.06, -3.82], 0.014, 1.12, '#fffaf0', { seg: 8, ...solto });
  for (let k = 0; k < 5; k++) m.caixa([1.18 + k * 0.062, 1.06, -3.82], [0.033, 0.125 - k * 0.022, 0.007], 0.002, '#ff5257', solto);
  m.torno([0.42, 0.06, -3.92], [[0, 0], [0.2, 0], [0.145, 0.58], [0.17, 0.6], [0, 0.84]], '#fffaf0', { seg: 18, ...solto });
  for (const a of [0.5, 2.07, 3.64, 5.21]) m.caixa([0.42 + Math.cos(a) * 0.21, 0.63 + Math.sin(a) * 0.21, -3.73], [0.21, 0.048, 0.01], 0.004, '#ffbf3d', { rz: a, ...solto });
  m.esfera([0.66, 0.12, -3.42], 0.058, '#ffffff', { seg: 16, ...solto });
  m.bloco([0.78, 0.2, -3.75], [0.66, 0.2, 0.42]);

  // ---- o caramelo ----
  const caramelo = '#c98645';
  const [cx, cz] = [-2.95, -3.72];
  m.esfera([cx, 0.16, cz], 0.26, caramelo, { achatar: 0.62, seg: 20, ...solto });
  m.esfera([cx + 0.2, 0.17, cz + 0.02], 0.2, caramelo, { achatar: 0.72, seg: 18, ...solto });
  m.esfera([cx + 0.4, 0.17, cz + 0.12], 0.125, '#d39452', { achatar: 0.9, seg: 16, ...solto });
  m.esfera([cx + 0.5, 0.14, cz + 0.17], 0.065, '#efe0c4', { achatar: 0.85, seg: 12, ...solto });
  m.esfera([cx + 0.555, 0.155, cz + 0.2], 0.022, '#1f1a18', { seg: 8, ...solto });
  for (const s of [-1, 1]) m.caixa([cx + 0.37, 0.25, cz + 0.11 + s * 0.09], [0.045, 0.014, 0.035], 0.012, '#8f5a2a', { rz: 0.5, rx: s * 0.5, ...solto });
  m.torno([cx - 0.24, 0.14, cz + 0.02], [[0.035, 0], [0.02, 0.3], [0, 0.32]], caramelo, { rz: 1.25, seg: 10, ...solto });
  m.bloco([cx, 0.1, cz], [0.42, 0.14, 0.2]);

  // ---- bananeira, arbustos e o varal ----
  for (const [x, z, alto] of [[4.75, -4.0, 1.5], [5.05, -3.72, 1.05]]) {
    m.torno([x, 0, z], [[0, 0], [0.13, 0], [0.09, alto], [0, alto]], '#7d8f45', { seg: 14 });
    for (let k = 0; k < 9; k++) m.folha([x, alto - 0.05, z], k * 2.4 + x, 0.75 + rnd() * 0.4, 0.17, 0.75 + rnd() * 0.5, k % 2 ? '#4f9a3f' : '#6fb84e', 1.1);
  }
  for (let j = 0; j < 7; j++) {
    const x = [-5.1, 0.25, 0.75, 3.75, 4.2, -2.55, 1.05][j];
    for (let k = 0; k < 9; k++) m.folha([x, 0, -4.32], k * 2.4 + j, 0.2 + rnd() * 0.22, 0.045, 0.15 + rnd() * 0.2, k % 2 ? '#3f8a3a' : '#66ad4c', 1.7);
    m.esfera([x + 0.06, 0.42, -4.26], 0.045, ['#ff8fc7', '#ffd24a', '#ff6b5e'][j % 3], { seg: 8, ...solto });
  }
  for (const [x, z] of [[-5.15, 3.9], [5.15, 3.9]]) costela(m, rnd, x, z, 11);
  varal(m, [-5.4, 3.55, -4.25], [0, 3.95, -4.25], 14, 0.55);
  varal(m, [0, 3.95, -4.25], [5.4, 3.55, -4.25], 14, 0.55);
  for (const s of [-1, 1]) varal(m, [s * 5.4, 3.55, -4.25], [s * 5.4, 3.3, 4.3], 16, 0.5);
}

const JANELA_E = [-4.25, 2.32, 0.75, 1.17];
const JANELA_D = [4.25, 2.32, 0.75, 1.17];
const ABAJUR = 'abajur';

// assentos: [x, z, altura]. luzes: { p, cor, f (força), r (alcance), sombra, treme, halo: [y, z, raio, força] }.
// pecas: o retângulo de cada jogo dentro do cômodo, onde o app desenha por cima.
export const PLANTAS = {
  sala: {
    monta: sala, casca: { janelas: [JANELA_E], cobogo: true, portas: [-1, 1] }, parede: 0,
    tapete: [0, 0.42, 2.02, 1.62], tapeteTipo: 0, vinil: [-4.68, -4.06],
    assentos: [[-2.9, -0.52, 0.5], [-2.9, 0.4, 0.5], [-2.9, 1.32, 0.5], [2.86, -0.78, 0.46], [2.86, 1.38, 0.46], [3.66, 2.18, 0.74], [3.66, 3.16, 0.74], [-4.3, 2.2, 0.4]],
    luzes: [
      { p: [0.55, 0.98, -3.85], cor: ABAJUR, f: 1.9, r: 7, sombra: true, halo: [0.9, -3.9, 1.2, 0.3] },
      { p: [-3.62, 1.3, -3.78], cor: ABAJUR, f: 3.1, r: 9, sombra: true, halo: [1.2, -3.8, 1.5, 0.34] },
      { p: [-4.7, 1.86, 3.5], cor: ABAJUR, f: 3.3, r: 9, sombra: true, halo: [1.88, 3.8, 1.7, 0.34] },
      { p: [0.5, 0.82, 0.08], cor: [1, 0.5, 0.17], f: 1.15, r: 4.5, sombra: true, treme: true, halo: [0.66, 0.1, 0.55, 0.4] },
      { p: [4.5, 1.45, -3.2], cor: [0.25, 0.75, 1], f: 0.6, r: 3.4, sempre: true, halo: [1.45, -3.6, 0.9, 0.18] },
    ],
    pecas: { invasores: { x0: 4.17, x1: 4.83, y0: 1.1, y1: 1.72, z: -3.8 }, damas: { x0: -0.52, x1: 0.4, y0: 0.42, y1: 0.66, z: 0.86 }, mentiroso: { x0: 4.14, x1: 4.86, y0: 1.08, y1: 1.4, z: 2.62 } },
  },
  cinema: {
    monta: cinema, casca: { piso: MAT.tapete, cor: '#7a2233', portas: [-1, 1], telao: false }, parede: 3,
    tapete: [0, 0, 9, 9], tapeteTipo: 3, tvFixa: true,
    assentos: [...[-1.96, -0.98, 0, 0.98, 1.96].map((x) => [x, -1.35, 0.49]), ...[-2.45, -1.47, -0.49, 0.49, 1.47, 2.45].map((x) => [x, 0.45, 0.49])],
    luzes: [
      { p: [-5.05, 2.45, -0.55], cor: ABAJUR, f: 3.2, r: 7, sombra: true, halo: [2.35, -0.55, 1.0, 0.3] },
      { p: [5.05, 2.45, -0.55], cor: ABAJUR, f: 3.2, r: 7, sombra: true, halo: [2.35, -0.55, 1.0, 0.3] },
      { p: [-5.05, 2.45, 2.35], cor: ABAJUR, f: 3.2, r: 8, sombra: true, halo: [2.35, 2.35, 1.0, 0.3] },
      { p: [5.05, 2.45, 2.35], cor: ABAJUR, f: 3.2, r: 8, sombra: true, halo: [2.35, 2.35, 1.0, 0.3] },
      { p: [4.55, 1.45, 2.75], cor: [1, 0.76, 0.42], f: 0.7, r: 3, sempre: true },
    ],
    pecas: {},
  },
  salao: {
    monta: salao, casca: { cor: '#a8583f', portas: [-1, 1] }, parede: 2,
    tapete: [0, 0.35, 2.65, 1.85], tapeteTipo: 2,
    assentos: [[-4.55, 1.04, 0.5], [-4.55, 1.96, 0.5], [4.4, 0.75, 0.74], [4.4, 2.5, 0.74]],
    luzes: [
      { p: [-1.05, 2.5, 0.3], cor: ABAJUR, f: 3.0, r: 7, sombra: true, halo: [2.75, 0.2, 0.8, 0.3] },
      { p: [1.05, 2.5, 0.3], cor: ABAJUR, f: 3.0, r: 7, sombra: true, halo: [2.75, 0.2, 0.8, 0.3] },
      { p: [-4.95, 1.86, 3.15], cor: ABAJUR, f: 2.4, r: 8, sombra: true, halo: [1.88, 3.4, 1.5, 0.3] },
      { p: [4.4, 2.9, -3.3], cor: [1, 0.74, 0.44], f: 1.8, r: 6, sombra: true },
      { p: [-4.45, 1.3, -3.1], cor: [1, 0.42, 0.3], f: 1.1, r: 4.2, sempre: true, halo: [1.2, -3.6, 1.0, 0.3] },
      { p: [0.4, 3.6, -3.4], cor: [1, 0.86, 0.66], f: 1.2, r: 6 },
    ],
    pecas: { sinuca: { x0: -1.5, x1: 1.5, y0: 0.84, y1: 1.02, z: 1.0 }, sintonia: { x0: -0.5, x1: 1.2, y0: 1.82, y1: 2.98, z: -4.4 }, quemsou: { x0: 4.2, x1: 4.9, y0: 1.05, y1: 1.4, z: 1.75 } },
  },
  quarto: {
    monta: quarto, casca: { cor: '#d3d6ee', janelas: [JANELA_E], portas: [1] }, parede: 1,
    tapete: [0.5, 1.35, 2.2, 1.45], tapeteTipo: 1,
    assentos: [[-2.05, -2.2, 0.62], [-0.85, -2.2, 0.62], [4.1, -3.28, 0.52], [-2.25, 1.2, 0.4], [2.75, 1.5, 0.4], [0.5, 3.1, 0.4]],
    luzes: [
      { p: [-2.98, 1.12, -3.8], cor: ABAJUR, f: 2.6, r: 8, sombra: true, halo: [1.0, -3.85, 1.4, 0.32] },
      { p: [0.16, 0.95, -3.75], cor: [1, 0.86, 0.62], f: 1.1, r: 5.5, sombra: true, halo: [0.76, -3.9, 0.9, 0.4] },
      { p: [-4.7, 1.86, 3.35], cor: ABAJUR, f: 2.6, r: 8, sombra: true, halo: [1.88, 3.65, 1.6, 0.3] },
      { p: [0.4, 3.3, -3.7], cor: [1, 0.72, 0.5], f: 1.3, r: 6.5 },
      { p: [3.9, 1.05, -3.5], cor: [0.45, 0.68, 1], f: 0.6, r: 3.2, sempre: true },
    ],
    pecas: { quatro: { x0: 0.49, x1: 1.91, y0: 0.5, y1: 1.71, z: 0.65 }, uno: { x0: -2.15, x1: -0.72, y0: 0.6, y1: 0.95, z: -2.2 }, ludo: { x0: -1.4, x1: -0.1, y0: 0, y1: 0.42, z: 1.9 } },
  },
  biblioteca: {
    monta: biblioteca, casca: { cor: '#44675a', janelas: [JANELA_E], portas: [-1, 1] }, parede: 6,
    tapete: [-0.9, 0.75, 2.25, 1.65], tapeteTipo: 2,
    assentos: [[-1.5, -0.42, 0.5], [-0.3, -0.42, 0.5], [-1.5, 1.68, 0.5], [-0.3, 1.68, 0.5], [3.06, 1.09, 0.5], [3.06, 2.01, 0.5], [4.05, 3.35, 0.4]],
    luzes: [
      { p: [-0.9, 3.2, 1.2], cor: ABAJUR, f: 4.6, r: 10.5, sombra: true },
      { p: [2.05, 1.86, 3.3], cor: ABAJUR, f: 2.4, r: 8, sombra: true, halo: [1.88, 3.6, 1.5, 0.28] },
      { p: [4.88, 1.36, -3.8], cor: ABAJUR, f: 1.8, r: 6, halo: [1.25, -3.85, 1.1, 0.28] },
      { p: [4.75, 0.5, 1.55], cor: [1, 0.42, 0.12], f: 2.2, r: 5.5, sombra: true, treme: true, sempre: true, halo: [0.5, 1.6, 1.1, 0.44] },
      { p: [0, 3.5, -3.4], cor: [1, 0.86, 0.66], f: 1.3, r: 5.5, sempre: true },
    ],
    pecas: { stop: { x0: -2.15, x1: 2.15, y0: 1.38, y1: 3.38, z: -4.38 }, letras: { x0: 3.28, x1: 5.12, y0: 1.5, y1: 3.71, z: -4.42 }, xadrez: { x0: -1.42, x1: -0.42, y0: 0.76, y1: 1.12, z: 0.9 } },
  },
  atelie: {
    monta: atelie, casca: { piso: MAT.cimento, cor: '#efece4', janelas: [JANELA_E, JANELA_D], portas: [-1, 1] }, parede: 2,
    assentos: [[-3.9, 1.24, 0.5], [-3.9, 2.16, 0.5], [2.72, 0.45, 0.6], [2.72, 1.65, 0.6]],
    luzes: [
      { p: [-2.4, 3.1, 2.5], cor: ABAJUR, f: 4.2, r: 9.5, sombra: true, halo: [3.2, 2.6, 1.3, 0.34] },
      { p: [2.4, 3.1, 2.5], cor: ABAJUR, f: 4.2, r: 9.5, sombra: true, halo: [3.2, 2.6, 1.3, 0.34] },
      { p: [0, 3.6, -1.2], cor: [1, 0.9, 0.76], f: 2.2, r: 7, sombra: true },
    ],
    pecas: { rabisco: { x0: -1.1, x1: 1.1, y0: 0.85, y1: 2.5, z: -0.92 }, tinta: { x0: 1.62, x1: 2.98, y0: 0.2, y1: 1.04, z: -2.93 }, telefone: { x0: 3.35, x1: 4.2, y0: 0.82, y1: 1.4, z: 1.3 } },
  },
  cozinha: {
    monta: cozinha, casca: { piso: MAT.ladrilho, cor: '#f1e6d0', janelas: [JANELA_D], portas: [-1, 1] }, parede: 4,
    assentos: [[-2.15, 0.5, 0.52], [2.15, 0.5, 0.52], [-0.9, 1.95, 0.52], [0.9, 1.95, 0.52], [-3.6, 1.42, 0.52], [-4.55, 2.4, 0.52]],
    luzes: [
      { p: [-2.5, 3.05, 2.4], cor: ABAJUR, f: 4, r: 9.5, sombra: true, halo: [3.15, 2.5, 1.3, 0.34] },
      { p: [2.5, 3.05, 2.4], cor: ABAJUR, f: 4, r: 9.5, sombra: true, halo: [3.15, 2.5, 1.3, 0.34] },
      { p: [0.3, 2.9, -3.6], cor: [1, 0.82, 0.6], f: 1.7, r: 6.5 },
      { p: [-1.83, 0.45, -3.2], cor: [1, 0.48, 0.14], f: 0.75, r: 3, treme: true, sempre: true, halo: [0.4, -3.6, 0.6, 0.3] },
    ],
    pecas: { xtudo: { x0: -0.56, x1: 0.56, y0: 0.85, y1: 1.9, z: 0.36 }, cobrinha: { x0: 3.18, x1: 3.82, y0: 1.1, y1: 1.5, z: -3.86 }, domino: { x0: -4.12, x1: -3.08, y0: 0.74, y1: 1.0, z: 2.85 } },
  },
  estudio: {
    monta: estudio, casca: { cor: '#c79a6a', janelas: [JANELA_E], portas: [-1, 1] }, parede: 3,
    tapete: [0, 0.35, 2.4, 1.9], tapeteTipo: 2, vinil: [-4.68, -4.06],
    assentos: [[-3.9, 0.08, 0.5], [-3.9, 1.0, 0.5], [-3.9, 1.92, 0.5], [2.75, 0.2, 0.52], [0, -3.35, 0.56], [1.7, 3.2, 0.4]],
    luzes: [
      { p: [-3.8, 1.3, -3.78], cor: ABAJUR, f: 2.6, r: 8, sombra: true, halo: [1.2, -3.8, 1.4, 0.32] },
      { p: [-4.7, 1.86, 3.5], cor: ABAJUR, f: 3, r: 9, sombra: true, halo: [1.88, 3.8, 1.7, 0.34] },
    ],
    pecas: { batucada: { x0: -2.6, x1: 2.6, y0: 1.0, y1: 3.6, z: -4.38 }, rastro: { x0: 3.9, x1: 5.1, y0: 1.73, y1: 2.47, z: -3.93 }, impostor: { x0: 2.98, x1: 3.78, y0: 2.19, y1: 3.37, z: -4.4 } },
  },
  quintal: {
    monta: quintal, aberto: true, parede: 5,
    assentos: [[-2.0, -3.86, 0.47], [-1.15, -3.86, 0.47], [-0.3, -3.86, 0.47], [1.86, -3.78, 0.5], [3.58, -3.78, 0.5]],
    luzes: [
      { p: [-3, 3.1, -3.6], cor: [1, 0.68, 0.34], f: 2.4, r: 8.5, sombra: true },
      { p: [3, 3.1, -3.6], cor: [1, 0.68, 0.34], f: 2.4, r: 8.5, sombra: true },
      { p: [-4.6, 3, 2], cor: [1, 0.68, 0.34], f: 2, r: 8 },
      { p: [4.6, 3, 2], cor: [1, 0.68, 0.34], f: 2, r: 8 },
      { p: [-4.1, 1.25, -3.6], cor: [1, 0.36, 0.08], f: 1.3, r: 4, treme: true, sempre: true, halo: [1.1, -3.8, 0.9, 0.42] },
    ],
    pecas: { gol: { x0: -0.95, x1: 0.95, y0: 1.75, y1: 2.5, z: -4.38 }, golfe: { x0: 0.1, x1: 1.46, y0: 0, y1: 1.15, z: -3.45 }, truco: { x0: 2.2, x1: 3.24, y0: 0.7, y1: 1.06, z: -3.5 } },
  },
};

// ---------- montar ----------

const prontas = new Map(); // id do cômodo -> { malha, sdf }

function* obra(id) {
  const planta = PLANTAS[id];
  const malha = new Malha();
  if (planta.casca) casca(malha, planta.casca);
  yield;
  planta.monta(malha);
  yield;
  const sdf = yield* assarSdf(malha.solidos);
  return { malha, sdf };
}

// Móveis e campo de distâncias do cômodo, feitos uma vez só.
export function construir(id) {
  if (!prontas.has(id)) {
    const o = obra(id);
    let passo = o.next();
    while (!passo.done) passo = o.next();
    prontas.set(id, passo.value);
  }
  return prontas.get(id);
}

const respirar = () => new Promise((r) => setTimeout(r));

// O mesmo, aos poucos: trabalha 7 ms e devolve a vez para a página.
export async function construirAosPoucos(id) {
  if (prontas.has(id)) return;
  await respirar();
  const o = obra(id);
  for (let passo = o.next(), t = performance.now(); !prontas.has(id); passo = o.next()) {
    if (passo.done) prontas.set(id, passo.value);
    else if (performance.now() - t > 7) {
      await respirar();
      t = performance.now();
    }
  }
}
