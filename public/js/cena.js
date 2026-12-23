// A sala em 3D, em WebGL2 puro (sem biblioteca). É uma maquete vista de frente: a parede do fundo é
// paralela à tela, então a TV é um retângulo exato e o player do YouTube encaixa em cima dela.
//
// A luz é de verdade: cada pessoa é uma lâmpada da cor dela, a TV ilumina com as cores do vídeo e o
// sol entra pelas janelas e pelo cobogó. As sombras saem de um campo de distâncias (SDF) dos móveis,
// calculado uma vez no navegador e guardado numa textura 3D; o mesmo campo diz por onde dá para andar.

export const SALA = { x: 5.5, z: 4.5, y: 4.3 };
export const TV = { x0: -2.9, x1: 2.9, y0: 0.72, y1: 3.98, z: -4.4 };
export const CAMERA = { y: 16, z: 26 };
// Onde dá para sentar: [x, z, altura do assento].
export const ASSENTOS = [
  [-2.9, -0.52, 0.5], [-2.9, 0.4, 0.5], [-2.9, 1.32, 0.5], // sofá
  [2.86, -0.78, 0.46], [2.86, 1.38, 0.46], // poltronas
  [3.66, 2.18, 0.74], [3.66, 3.16, 0.74], // banquetas do balcão
  [-4.3, 2.2, 0.4], // pufe
];

const MAX_LUZES = 18;
const MAX_PESSOAS = 16;
const SDF = { nx: 100, ny: 30, nz: 82, cx: 0.11, cy: 0.1, cz: 0.11, max: 1.2 };

const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export function hexLinear(hex) {
  const n = parseInt(String(hex || '#888888').slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => linear(v / 255));
}

// ---------- modelagem ----------

const MAT = { liso: 0, chao: 1, tapete: 2, janela: 3, tv: 4, abajur: 5, fliper: 6, parede: 7, folha: 8, vinil: 9, couro: 10, corte: 11, cobogo: 12, vela: 13, globo: 14 };

function girar([x, y, z], { rx = 0, ry = 0, rz = 0 }) {
  if (rz) [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  if (rx) [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  if (ry) [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  return [x, y, z];
}

const norma = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((k) => k / l);
};

class Malha {
  constructor() {
    this.v = [];
    this.i = [];
    this.solidos = []; // o que faz sombra e ocupa lugar, para o SDF
  }

  vertice(p, n, cor, mat) {
    this.v.push(...p, ...n, ...cor, mat);
    return this.v.length / 10 - 1;
  }

  quad(a, b, c, d) {
    this.i.push(a, b, c, a, c, d);
  }

  // Caixa de cantos arredondados: h são as meias medidas, r o raio do canto.
  caixa(c, h, r, cor, { mat = MAT.liso, rx = 0, ry = 0, rz = 0, solido = true } = {}) {
    const rot = { rx, ry, rz };
    cor = typeof cor === 'string' ? hexLinear(cor) : cor;
    const passos = r > 0 ? [[-1, -1], [-0.5, -1], [0, -1], [0, 1], [0.5, 1], [1, 1]] : [[-1, -1], [1, 1]];
    for (let eixo = 0; eixo < 3; eixo++) {
      for (const lado of [-1, 1]) {
        const u = (eixo + 1) % 3;
        const w = (eixo + 2) % 3;
        const ids = passos.map(([pu, su]) =>
          passos.map(([pw, sw]) => {
            let n = [0, 0, 0];
            n[eixo] = lado;
            const s = [0, 0, 0];
            s[eixo] = lado;
            s[u] = su;
            s[w] = sw;
            if (r > 0) {
              n[u] = pu;
              n[w] = pw;
              n = norma(n);
            }
            const p = s.map((sk, k) => sk * (h[k] - r) + (r > 0 ? r * n[k] : 0));
            const q = girar(p, rot).map((k, j) => k + c[j]);
            return this.vertice(q, girar(n, rot), cor, mat);
          }),
        );
        for (let a = 0; a < ids.length - 1; a++) for (let b = 0; b < ids.length - 1; b++) this.quad(ids[a][b], ids[a + 1][b], ids[a + 1][b + 1], ids[a][b + 1]);
      }
    }
    if (solido) this.solidos.push({ tipo: 'caixa', c, h, r, ry });
    return this;
  }

  // Peça torneada: o perfil [raio, altura] girado em volta do eixo.
  torno(c, perfil, cor, { mat = MAT.liso, seg = 24, rx = 0, rz = 0, solido = true } = {}) {
    cor = typeof cor === 'string' ? hexLinear(cor) : cor;
    const normais = perfil.slice(1).map(([r, y], k) => norma([y - perfil[k][1], perfil[k][0] - r]));
    for (let k = 0; k < perfil.length - 1; k++) {
      const n = normais[k];
      const junta = (outro) => (outro && outro[0] * n[0] + outro[1] * n[1] > 0.6 ? norma([n[0] + outro[0], n[1] + outro[1]]) : n);
      const n0 = junta(normais[k - 1]);
      const n1 = junta(normais[k + 1]);
      let antes = null;
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const ponto = ([r, y], [nr, ny]) =>
          this.vertice(girar([r * ca, y, r * sa], { rx, rz }).map((v, j) => v + c[j]), girar([nr * ca, ny, nr * sa], { rx, rz }), cor, mat);
        const par = [ponto(perfil[k], n0), ponto(perfil[k + 1], n1)];
        if (antes) this.quad(antes[0], par[0], par[1], antes[1]);
        antes = par;
      }
    }
    if (solido) {
      const ys = perfil.map((p) => p[1]);
      const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
      this.solidos.push({ tipo: 'cil', c: [c[0], c[1] + (lo + hi) / 2, c[2]], r: Math.max(...perfil.map((p) => p[0])), h: (hi - lo) / 2 });
    }
    return this;
  }

  cilindro(c, r, alt, cor, opcoes) {
    return this.torno(c, [[0, 0], [r, 0], [r, alt], [0, alt]], cor, opcoes);
  }

  esfera(c, r, cor, { achatar = 1, seg = 24, ...opcoes } = {}) {
    const perfil = Array.from({ length: 13 }, (_, k) => {
      const a = -Math.PI / 2 + (k / 12) * Math.PI;
      return [Math.max(0, Math.cos(a) * r), Math.sin(a) * r * achatar];
    });
    return this.torno(c, perfil, cor, { seg, ...opcoes });
  }

  // Uma folha: tira curva que afina na ponta.
  folha(base, ang, comp, larg, curva, cor, subida = 1) {
    cor = typeof cor === 'string' ? hexLinear(cor) : cor;
    const [ca, sa] = [Math.cos(ang), Math.sin(ang)];
    const passos = 6;
    let antes = null;
    for (let k = 0; k <= passos; k++) {
      const t = k / passos;
      const fora = comp * t * (0.55 + 0.45 * t);
      const y = comp * subida * t - curva * t * t;
      const l = larg * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.8;
      const dy = subida * comp - 2 * curva * t;
      const n = norma([-ca * dy, comp, -sa * dy]);
      const p = [base[0] + ca * fora, base[1] + y, base[2] + sa * fora];
      const par = [-1, 1].map((s) => this.vertice([p[0] - sa * l * s, p[1] + Math.abs(l) * 0.12, p[2] + ca * l * s], n, cor.map((v) => v * (0.7 + 0.5 * t)), MAT.folha));
      if (antes) this.quad(antes[0], par[0], par[1], antes[1]);
      antes = par;
    }
    return this;
  }

  placa(p0, p1, p2, p3, n, cor, mat) {
    cor = typeof cor === 'string' ? hexLinear(cor) : cor;
    this.quad(...[p0, p1, p2, p3].map((p) => this.vertice(p, n, cor, mat)));
    return this;
  }
}

// Sorteio com semente, para a sala ser igual para todo mundo.
function sorteio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Uma casa brasileira moderna: chão de taco, azulejo, cobogó, poltrona mole, samambaia e filtro de barro.
function mobiliar() {
  const m = new Malha();
  const rnd = sorteio(23);
  const { x: X, z: Z, y: Y } = SALA;
  const jacaranda = '#5a3322';
  const madeira = '#9a6238';

  // ---- casca ----
  m.placa([-X, 0, Z], [X, 0, Z], [X, 0, -Z], [-X, 0, -Z], [0, 1, 0], '#a56a3c', MAT.chao);
  const parede = (x0, x1, y0, y1) => m.placa([x0, y0, -Z], [x1, y0, -Z], [x1, y1, -Z], [x0, y1, -Z], [0, 0, 1], '#e9dfcf', MAT.parede);
  parede(-X, -5, 0, Y);
  parede(5, X, 0, Y);
  parede(-3.5, 3.5, 0, Y);
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-5, -3.5] : [3.5, 5];
    parede(a, b, 0, 1.15);
    parede(a, b, 3.49, Y);
    m.placa([a, 1.15, -Z - 0.14], [b, 1.15, -Z - 0.14], [b, 3.49, -Z - 0.14], [a, 3.49, -Z - 0.14], [0, 0, 1], '#ffffff', MAT.janela);
    const vao = '#f3ede0';
    m.placa([a, 1.15, -Z], [b, 1.15, -Z], [b, 1.15, -Z - 0.14], [a, 1.15, -Z - 0.14], [0, 1, 0], vao, MAT.liso);
    m.placa([a, 1.15, -Z], [a, 3.49, -Z], [a, 3.49, -Z - 0.14], [a, 1.15, -Z - 0.14], [1, 0, 0], vao, MAT.liso);
    m.placa([b, 1.15, -Z], [b, 3.49, -Z], [b, 3.49, -Z - 0.14], [b, 1.15, -Z - 0.14], [-1, 0, 0], vao, MAT.liso);
    const cx = (a + b) / 2;
    const quadro = { solido: false };
    m.caixa([cx, 1.12, -Z + 0.05], [0.86, 0.035, 0.1], 0.012, '#f6f1e6', quadro);
    m.caixa([cx, 3.52, -Z + 0.02], [0.82, 0.035, 0.04], 0.01, '#f6f1e6', quadro);
    m.caixa([a, 2.32, -Z + 0.02], [0.035, 1.2, 0.04], 0.01, '#f6f1e6', quadro);
    m.caixa([b, 2.32, -Z + 0.02], [0.035, 1.2, 0.04], 0.01, '#f6f1e6', quadro);
    m.caixa([cx, 2.32, -Z - 0.06], [0.022, 1.17, 0.025], 0, '#f6f1e6', quadro);
    m.caixa([cx, 2.72, -Z - 0.06], [0.75, 0.022, 0.025], 0, '#f6f1e6', quadro);
  }
  m.placa([-X, 0, Z], [-X, 0, -Z], [-X, Y, -Z], [-X, Y, Z], [1, 0, 0], '#e9dfcf', MAT.cobogo);
  m.placa([X, 0, Z], [X, 0, -Z], [X, Y, -Z], [X, Y, Z], [-1, 0, 0], '#e9dfcf', MAT.parede);
  // O corte da maquete: a espessura das paredes e do piso.
  const corte = { mat: MAT.corte, solido: false };
  m.caixa([-X - 0.11, Y / 2 - 0.14, 0], [0.1, Y / 2 + 0.14, Z + 0.21], 0, '#ffffff', corte);
  m.caixa([X + 0.11, Y / 2 - 0.14, 0], [0.1, Y / 2 + 0.14, Z + 0.21], 0, '#ffffff', corte);
  m.caixa([0, Y + 0.02, -Z - 0.1], [X + 0.21, 0.02, 0.1], 0, '#ffffff', corte);
  m.caixa([0, -0.15, 0], [X + 0.21, 0.14, Z + 0.21], 0, '#ffffff', corte);

  // ---- TV ----
  const [tx, ty] = [(TV.x0 + TV.x1) / 2, (TV.y0 + TV.y1) / 2];
  m.caixa([tx, ty, -4.45], [(TV.x1 - TV.x0) / 2 + 0.06, (TV.y1 - TV.y0) / 2 + 0.06, 0.04], 0.02, '#141416', { solido: false });
  m.placa([TV.x0, TV.y0, TV.z], [TV.x1, TV.y0, TV.z], [TV.x1, TV.y1, TV.z], [TV.x0, TV.y1, TV.z], [0, 0, 1], '#000000', MAT.tv);
  m.caixa([0, 0.27, -4.18], [2.3, 0.18, 0.24], 0.03, jacaranda);
  for (const x of [-1.5, 0, 1.5]) m.caixa([x, 0.27, -3.935], [0.72, 0.13, 0.008], 0.004, '#744530', { solido: false });

  // ---- tapete (calçadão de Copacabana) ----
  m.caixa([0, 0.012, 0.42], [2.12, 0.014, 1.72], 0.01, '#ece3d2', { mat: MAT.tapete, solido: false });

  // ---- sofá, de costas para o cobogó ----
  const verde = '#2f6b58';
  m.caixa([-3.05, 0.25, 0.4], [0.5, 0.15, 1.5], 0.05, '#28594a');
  for (const z of [-0.52, 0.4, 1.32]) m.caixa([-2.94, 0.46, z], [0.46, 0.1, 0.45], 0.075, verde);
  for (const z of [-0.52, 0.4, 1.32]) m.caixa([-3.4, 0.76, z], [0.15, 0.3, 0.45], 0.1, verde, { rz: 0.13 });
  for (const z of [-1.16, 1.96]) m.caixa([-3.03, 0.46, z], [0.5, 0.26, 0.13], 0.09, '#28594a');
  m.caixa([-3.14, 0.74, -0.72], [0.09, 0.21, 0.23], 0.08, '#e2a52b', { ry: 0.25, rz: 0.35, solido: false });
  m.caixa([-3.13, 0.73, 1.6], [0.09, 0.2, 0.22], 0.08, '#d8593b', { ry: -0.2, rz: 0.35, solido: false });

  // ---- poltronas moles ----
  for (const z of [-0.78, 1.38]) {
    const couro = '#9c4f27';
    m.caixa([2.94, 0.4, z], [0.44, 0.13, 0.42], 0.11, couro, { mat: MAT.couro });
    m.caixa([3.34, 0.7, z], [0.15, 0.33, 0.45], 0.12, couro, { mat: MAT.couro, rz: -0.22 });
    for (const s of [-1, 1]) {
      m.caixa([2.98, 0.58, z + s * 0.48], [0.42, 0.055, 0.1], 0.05, '#8a4421', { mat: MAT.couro });
      m.caixa([2.98, 0.27, z + s * 0.48], [0.44, 0.045, 0.045], 0.02, jacaranda, { solido: false });
      for (const x of [2.6, 3.38]) m.caixa([x, 0.27, z + s * 0.48], [0.045, 0.27, 0.045], 0.02, jacaranda, { solido: false });
    }
  }

  // ---- mesa de centro ----
  m.torno([0, 0, 0.42], [[0, 0.36], [0.74, 0.36], [0.78, 0.39], [0.78, 0.42], [0.74, 0.45], [0, 0.45]], '#7a4a2c', { seg: 40 });
  for (const a of [0.5, 2.6, 4.7]) m.cilindro([Math.cos(a) * 0.46, 0, 0.42 + Math.sin(a) * 0.46], 0.045, 0.37, jacaranda, { seg: 10 });
  m.torno([0.05, 0.45, 0.3], [[0, 0], [0.07, 0], [0.075, 0.15], [0.06, 0.15], [0, 0.13]], '#ffdfae', { mat: MAT.vela, seg: 16, solido: false });
  m.torno([-0.36, 0.45, 0.56], [[0, 0.01], [0.09, 0], [0.2, 0.1], [0.19, 0.11], [0.08, 0.04], [0, 0.04]], '#d9cdb8', { solido: false });
  for (let k = 0; k < 8; k++) m.esfera([-0.36 + Math.cos(k * 2.4) * 0.08, 0.53 + (k % 3) * 0.02, 0.56 + Math.sin(k * 2.4) * 0.08], 0.04, k % 2 ? '#f1c24b' : '#e7ae35', { seg: 8, solido: false });
  for (const [x, z, cor] of [[0.42, 0.62, '#3f6fb5'], [0.3, 0.86, '#efe7d8']]) m.torno([x, 0.45, z], [[0, 0], [0.055, 0], [0.062, 0.12], [0.05, 0.12], [0.045, 0.03], [0, 0.03]], cor, { seg: 16, solido: false });
  m.caixa([-0.28, 0.465, 0.02], [0.2, 0.014, 0.14], 0.005, '#c9553a', { ry: 0.4, solido: false });
  m.caixa([-0.27, 0.49, 0.03], [0.17, 0.012, 0.12], 0.005, '#e8dcc4', { ry: 0.15, solido: false });

  // ---- aparador com a vitrola e o abajur, embaixo da janela da esquerda ----
  m.caixa([-4.25, 0.5, -4.08], [0.98, 0.26, 0.33], 0.02, '#6b3d27');
  for (const [x, z] of [[-5.1, -4.3], [-3.4, -4.3], [-5.1, -3.86], [-3.4, -3.86]]) m.cilindro([x, 0, z], 0.03, 0.25, jacaranda, { seg: 8, solido: false });
  for (const x of [-4.74, -3.76]) m.caixa([x, 0.5, -3.745], [0.44, 0.2, 0.008], 0.004, '#855136', { solido: false });
  m.caixa([-4.62, 0.82, -4.06], [0.36, 0.06, 0.27], 0.015, '#c98d4e', { solido: false });
  m.cilindro([-4.68, 0.88, -4.06], 0.225, 0.018, '#0c0c0e', { mat: MAT.vinil, seg: 40, solido: false });
  m.caixa([-4.36, 0.91, -4.02], [0.012, 0.012, 0.14], 0.004, '#d9d9d9', { ry: 0.35, solido: false });
  m.torno([-3.62, 0.76, -4.1], [[0, 0], [0.11, 0], [0.13, 0.04], [0.05, 0.16], [0.03, 0.34], [0, 0.34]], '#c65a34', { seg: 20, solido: false });
  m.torno([-3.62, 1.06, -4.1], [[0.24, 0], [0.13, 0.27]], '#ffe2b0', { mat: MAT.abajur, seg: 28, solido: false });
  for (let k = 0; k < 6; k++) m.caixa([-4.08 + k * 0.052, 0.76 + 0.13, -4.16], [0.021, 0.12 + rnd() * 0.03, 0.09], 0.004, ['#2f5d8a', '#e2a52b', '#e9e0cf', '#c9553a', '#3c7a5e', '#23303d'][k], { solido: false });

  // ---- samambaia e costela-de-adão, embaixo da janela da direita ----
  m.torno([4.62, 0, -3.9], [[0, 0], [0.2, 0], [0.27, 0.42], [0.24, 0.42], [0.22, 0.36], [0, 0.36]], '#b9562f', { seg: 24 });
  for (let k = 0; k < 15; k++) {
    const a = k * 2.399 + rnd();
    m.folha([4.62, 0.36, -3.9], a, 0.55 + rnd() * 0.4, 0.12 + rnd() * 0.06, 0.1 + rnd() * 0.5, k % 3 ? '#3f8a4a' : '#5fa650', 1.5 + rnd() * 1.1);
  }
  m.cilindro([3.62, 0, -4.05], 0.2, 0.6, madeira, { seg: 20 });
  m.torno([3.62, 0.6, -4.05], [[0, 0], [0.13, 0], [0.18, 0.2], [0.15, 0.2], [0, 0.17]], '#efe6d6', { seg: 20, solido: false });
  for (let k = 0; k < 34; k++) {
    const a = k * 2.399 + rnd() * 0.6;
    const c = 0.32 + rnd() * 0.42;
    m.folha([3.62, 0.76, -4.05], a, c, 0.028 + rnd() * 0.02, c * (1.3 + rnd() * 1.1), k % 2 ? '#4d9a4b' : '#6db455', 0.7 + rnd() * 0.7);
  }

  // ---- fliperama ----
  m.caixa([5.0, 0.5, -1.95], [0.42, 0.5, 0.42], 0.02, '#1d3a6b');
  m.caixa([5.14, 1.38, -1.95], [0.28, 0.42, 0.42], 0.02, '#1d3a6b');
  m.caixa([4.72, 1.0, -1.95], [0.2, 0.05, 0.4], 0.02, '#e2a52b', { rz: 0.25, solido: false });
  m.caixa([4.98, 1.9, -1.95], [0.36, 0.11, 0.42], 0.02, '#f0563f', { solido: false });
  m.placa([4.84, 1.1, -2.28], [4.84, 1.1, -1.62], [4.92, 1.72, -1.62], [4.92, 1.72, -2.28], norma([-1, 0.13, 0]), '#000000', MAT.fliper);
  m.placa([4.58, 0.16, -1.52], [4.58, 0.9, -1.52], [4.58, 0.9, -2.38], [4.58, 0.16, -2.38], [-1, 0, 0], '#2c57a0', MAT.liso);
  m.cilindro([4.68, 1.06, -2.12], 0.014, 0.12, '#dddddd', { seg: 8, solido: false });
  m.esfera([4.68, 1.2, -2.12], 0.04, '#f0563f', { seg: 10, solido: false });
  for (const [z, cor] of [[-1.92, '#5fd38d'], [-1.8, '#ff5c5c'], [-1.68, '#5aa2ff']]) m.cilindro([4.68, 1.05, z], 0.035, 0.03, cor, { seg: 10, solido: false });

  // ---- balcão, banquetas e o filtro de barro ----
  m.caixa([4.72, 0.52, 2.66], [0.32, 0.52, 1.3], 0.015, '#7c4a2e');
  for (let k = 0; k < 16; k++) m.caixa([4.39, 0.53, 1.44 + k * 0.163], [0.02, 0.47, 0.05], 0.01, '#a9693f', { solido: false });
  m.caixa([4.62, 1.08, 2.66], [0.48, 0.035, 1.38], 0.02, '#efe7da');
  const barro = '#c0643a';
  m.torno([4.7, 1.115, 3.55], [[0, 0], [0.2, 0], [0.22, 0.05], [0.22, 0.34], [0.2, 0.37], [0.21, 0.4], [0.21, 0.66], [0.17, 0.71], [0.05, 0.75], [0.05, 0.79], [0, 0.8]], barro, { seg: 28 });
  m.caixa([4.46, 1.24, 3.55], [0.05, 0.018, 0.018], 0.008, '#e9e1d2', { solido: false });
  for (const [x, z] of [[4.4, 2.05], [4.5, 2.24], [4.42, 2.9]]) m.torno([x, 1.115, z], [[0, 0], [0.045, 0], [0.055, 0.14], [0.047, 0.14], [0.04, 0.02], [0, 0.02]], '#a9d3cf', { seg: 14, solido: false });
  m.torno([4.8, 1.115, 1.72], [[0, 0], [0.07, 0], [0.075, 0.22], [0.03, 0.32], [0.03, 0.4], [0, 0.4]], '#2c6e4f', { seg: 16, solido: false });
  m.torno([4.86, 1.115, 1.98], [[0, 0], [0.06, 0], [0.065, 0.2], [0.025, 0.3], [0.025, 0.38], [0, 0.38]], '#b5472f', { seg: 16, solido: false });
  for (const z of [2.18, 3.16]) {
    m.torno([3.66, 0.66, z], [[0, 0], [0.2, 0], [0.22, 0.03], [0.22, 0.06], [0.19, 0.09], [0, 0.09]], '#e2a52b', { seg: 24 });
    m.cilindro([3.66, 0, z], 0.035, 0.66, '#2a2a2d', { seg: 10, solido: false });
    m.torno([3.66, 0, z], [[0, 0], [0.19, 0], [0.18, 0.03], [0, 0.05]], '#2a2a2d', { seg: 20, solido: false });
  }

  // ---- canto de leitura: pufe e luminária de pé ----
  m.torno([-4.3, 0, 2.2], [[0, 0], [0.42, 0], [0.55, 0.13], [0.54, 0.26], [0.4, 0.4], [0.16, 0.44], [0, 0.43]], '#d8593b', { seg: 28 });
  m.torno([-4.95, 0, 3.75], [[0, 0], [0.22, 0], [0.21, 0.03], [0, 0.05]], '#2a2a2d', { seg: 20, solido: false });
  m.cilindro([-4.95, 0, 3.75], 0.022, 1.95, '#2a2a2d', { seg: 8, solido: false });
  m.torno([-4.95, 1.72, 3.75], [[0.32, 0], [0.18, 0.34]], '#ffe2b0', { mat: MAT.abajur, seg: 28, solido: false });
  for (let k = 0; k < 4; k++) m.caixa([-4.98 + (k % 2) * 0.03, 0.03 + k * 0.05, 2.98], [0.17, 0.024, 0.13], 0.005, ['#2f5d8a', '#e9e0cf', '#e2a52b', '#3c7a5e'][k], { ry: k * 0.35, solido: false });
  return m;
}

// Quem está na sala: um peão de corpo e cabeça redondos (o rosto é desenhado em cima, na página).
function pessoa() {
  const m = new Malha();
  m.torno([0, 0, 0], [[0, 0], [0.2, 0.01], [0.27, 0.07], [0.3, 0.22], [0.28, 0.42], [0.2, 0.62], [0.12, 0.74], [0, 0.78]], [1, 1, 1], { seg: 28 });
  m.esfera([0, 1.1, 0], 0.4, [1.35, 1.35, 1.35], { seg: 32 });
  return m;
}

export const CABECA = { y: 1.1, r: 0.4 };

function globo() {
  const m = new Malha();
  m.esfera([0, 0, 0], 0.42, [1, 1, 1], { mat: MAT.globo, seg: 36 });
  return m;
}

// ---------- campo de distâncias dos móveis ----------

function distancia(s, x, y, z) {
  let dx = x - s.c[0];
  const dy = y - s.c[1];
  let dz = z - s.c[2];
  if (s.tipo === 'cil') {
    const a = Math.hypot(dx, dz) - s.r;
    const b = Math.abs(dy) - s.h;
    return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0));
  }
  if (s.ry) [dx, dz] = [dx * Math.cos(-s.ry) + dz * Math.sin(-s.ry), -dx * Math.sin(-s.ry) + dz * Math.cos(-s.ry)];
  const r = s.r || 0;
  const qx = Math.abs(dx) - s.h[0] + r;
  const qy = Math.abs(dy) - s.h[1] + r;
  const qz = Math.abs(dz) - s.h[2] + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

// Mede, para cada ponto da sala, a distância até o móvel mais perto. É um gerador para poder ser feito em
// fatias: de uma vez, travava a página justo na hora de conectar a voz.
function* assarSdf(solidos) {
  const { nx, ny, nz, cx, cy, cz, max } = SDF;
  const dados = new Float32Array(nx * ny * nz).fill(max);
  const faixa = (centro, meia, origem, passo, n) => [
    Math.max(0, Math.floor((centro - meia - max - origem) / passo)),
    Math.min(n - 1, Math.ceil((centro + meia + max - origem) / passo)),
  ];
  for (const s of solidos) {
    const raio = s.tipo === 'cil' ? s.r : Math.max(s.h[0], s.ry ? Math.hypot(s.h[0], s.h[2]) : 0);
    const fundo = s.tipo === 'cil' ? s.r : Math.max(s.h[2], s.ry ? Math.hypot(s.h[0], s.h[2]) : 0);
    const alto = s.tipo === 'cil' ? s.h : s.h[1];
    const [i0, i1] = faixa(s.c[0], raio, -SALA.x, cx, nx);
    const [j0, j1] = faixa(s.c[1], alto, 0, cy, ny);
    const [k0, k1] = faixa(s.c[2], fundo, -SALA.z, cz, nz);
    for (let k = k0; k <= k1; k++) {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const o = (k * ny + j) * nx + i;
          const d = distancia(s, -SALA.x + (i + 0.5) * cx, (j + 0.5) * cy, -SALA.z + (k + 0.5) * cz);
          if (d < dados[o]) dados[o] = d;
        }
      }
      yield;
    }
  }
  return dados;
}

let planta = null; // móveis e SDF, feitos uma vez só

function construir() {
  if (!planta) {
    const malha = mobiliar();
    const obra = assarSdf(malha.solidos);
    let passo = obra.next();
    while (!passo.done) passo = obra.next();
    planta = { malha, sdf: passo.value };
  }
  return planta;
}

const respirar = () => new Promise((r) => setTimeout(r));

// O mesmo, aos poucos: trabalha 7 ms e devolve a vez para a página.
async function construirAosPoucos() {
  if (planta) return;
  await respirar();
  const malha = mobiliar();
  const obra = assarSdf(malha.solidos);
  for (let passo = obra.next(), t = performance.now(); !planta; passo = obra.next()) {
    if (passo.done) planta = { malha, sdf: passo.value };
    else if (performance.now() - t > 7) {
      await respirar();
      t = performance.now();
    }
  }
}

// Dá para ficar em pé aqui? Usa o mesmo campo que faz as sombras.
export function livre(x, z, folga = 0.27) {
  if (Math.abs(x) > SALA.x - 0.38 || z > SALA.z - 0.35 || z < -SALA.z + 0.8) return false;
  const { sdf } = construir();
  const { nx, ny, cx, cz } = SDF;
  const i = Math.max(0, Math.min(nx - 1, Math.floor((x + SALA.x) / cx)));
  const k = Math.max(0, Math.min(SDF.nz - 1, Math.floor((z + SALA.z) / cz)));
  for (const j of [1, 3, 6, 10]) if (sdf[(k * ny + j) * nx + i] < folga) return false;
  return true;
}

// ---------- projeção ----------
// Câmera de maquete: olha reto para o fundo, com a lente deslocada para baixo.

export class Projecao {
  constructor() {
    this.w = this.h = 1;
    this.f = 1;
    this.cx = this.cy = 0;
  }

  ajustar(w, h, { topo = 0, base = 0, lado = 10 } = {}) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    const alto = (SALA.y + 0.1 - CAMERA.y) / (CAMERA.z + SALA.z); // topo da parede do fundo
    const baixo = (-0.35 - CAMERA.y) / (CAMERA.z - SALA.z - 0.2); // frente do piso
    const meia = (SALA.x + 0.25) / (CAMERA.z - SALA.z - 0.2);
    const util = Math.max(80, h - topo - base);
    this.f = Math.min((w - lado * 2) / (2 * meia), util / (alto - baixo));
    const sobra = util - this.f * (alto - baixo);
    this.cx = w / 2;
    this.cy = topo + sobra * 0.5 + this.f * alto;
  }

  tela(x, y, z) {
    const d = CAMERA.z - z;
    return { x: this.cx + (this.f * x) / d, y: this.cy - (this.f * (y - CAMERA.y)) / d, s: this.f / d };
  }

  // O ponto do chão embaixo do cursor.
  chao(px, py) {
    const d = (this.f * CAMERA.y) / Math.max(1, py - this.cy);
    return { x: ((px - this.cx) * d) / this.f, z: CAMERA.z - d };
  }

  tv() {
    const a = this.tela(TV.x0, TV.y1, TV.z);
    const b = this.tela(TV.x1, TV.y0, TV.z);
    return { left: a.x, top: a.y, width: b.x - a.x, height: b.y - a.y };
  }
}

// ---------- shaders ----------

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec3 aC;
layout(location=3) in float aM;
uniform vec4 uLente;    // f, cx, cy, _
uniform vec2 uTela;
uniform vec4 uModelo;   // x, y, z, escala vertical
uniform vec2 uInclina;
uniform vec3 uTinta;
uniform float uPorte;   // em telas pequenas as pessoas ficam maiores
out vec3 vP; out vec3 vN; out vec3 vC; out vec3 vLocal; flat out float vM;
void main(){
  vec3 p = aP * uPorte;
  p.y *= uModelo.w;
  p.xz /= sqrt(max(uModelo.w, .2)); // estica e afina, como uma bolinha de borracha
  p.xz += uInclina * p.y;
  p += uModelo.xyz;
  vP = p; vN = aN; vC = aC * uTinta; vM = aM; vLocal = aP;
  float d = ${CAMERA.z.toFixed(1)} - p.z;
  vec2 px = vec2(uLente.y*d + uLente.x*p.x, uLente.z*d - uLente.x*(p.y - ${CAMERA.y.toFixed(1)}));
  const float n = 15., f = 36.;
  gl_Position = vec4(2.*px.x/uTela.x - d, d - 2.*px.y/uTela.y, (f+n)/(f-n)*d - 2.*f*n/(f-n), d);
}`;

const COMUM = `
uniform vec3 uSolDir;
uniform vec3 uSolCor;
const vec3 CAM = vec3(0., ${CAMERA.y.toFixed(1)}, ${CAMERA.z.toFixed(1)});
const vec3 S = vec3(${SALA.x.toFixed(1)}, ${SALA.y.toFixed(1)}, ${SALA.z.toFixed(1)});
// Como o smoothstep, mas aceita os limites invertidos (no GLSL isso é indefinido).
float suave(float a, float b, float x){ float t = clamp((x-a)/(b-a), 0., 1.); return t*t*(3.-2.*t); }
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float furo(vec2 zy){ // o cobogo: 1 onde a luz passa
  vec2 q = (zy - vec2(-.1,.58)) / .47;
  vec2 lim = step(vec2(0.), q) * step(q, vec2(9.,6.));
  vec2 f = fract(q) - .5;
  float circulo = suave(.40,.34, length(f));
  float miolo = suave(.10,.15, abs(abs(f.x)-abs(f.y)) + .06*step(length(f),.0));
  return lim.x*lim.y*circulo*mix(.25,1.,miolo);
}
// Quanto do sol (ou da lua) chega nesse ponto pelas janelas e pelo cobogo.
float abertura(vec3 p){
  float tz = (-S.z - p.z)/uSolDir.z;
  float tx = uSolDir.x < -.001 ? (-S.x - p.x)/uSolDir.x : 1e3;
  if (tz < tx) {
    vec3 h = p + uSolDir*tz;
    vec2 q = vec2(abs(h.x)-4.25, h.y-2.32);
    vec2 d = abs(q) - vec2(.75,1.17);
    float b = .02 + .012*tz;
    return suave(b,-b, max(d.x,d.y)) * suave(.02-b*.3,.04+b, abs(q.x)) * suave(.02-b*.3,.04+b, abs(q.y-.4));
  }
  vec3 h = p + uSolDir*tx;
  return furo(h.zy);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec3 vP; in vec3 vN; in vec3 vC; in vec3 vLocal; flat in float vM;
out vec4 cor;
uniform sampler3D uSdf;
uniform sampler2D uCapa;
uniform float uT, uTv, uChuva, uFesta, uBrilho, uExpo, uDisco, uNoite, uPropria, uLuzAbajur;
uniform vec3 uCeuAlto, uCeuBaixo, uAmbAlto, uAmbBaixo, uCorte, uAzul, uClaro, uCorAbajur;
uniform vec3 uTvCor[3];
uniform vec4 uL[${MAX_LUZES}];
uniform vec4 uLC[${MAX_LUZES}];
uniform int uNL, uNP, uSemente;
uniform vec4 uP[${MAX_PESSOAS}];
uniform vec4 uAnel, uMarca;
${COMUM}
float sdf(vec3 p){
  if (p.y > 2.95) return .5;
  return texture(uSdf, (p + vec3(S.x,0.,S.z))/vec3(${(SDF.nx * SDF.cx).toFixed(2)},${(SDF.ny * SDF.cy).toFixed(2)},${(SDF.nz * SDF.cz).toFixed(2)})).r;
}
float grao(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))); }
float sombra(vec3 a, vec3 b, float g){
  vec3 dir = b-a; float L = length(dir); dir /= L;
  float t = .10 + g*.08, r = 1.;
  for (int i=0;i<13;i++){
    if (t > L-.3) break;
    float h = sdf(a+dir*t);
    r = min(r, 7.*(h+.03)/t);
    if (r < .03) break;
    t += clamp(h, .09, .8);
  }
  return suave(0.,1.,r);
}
// Sombra das pessoas: esferas para o corpo e a cabeca.
float vultos(vec3 a, vec3 b){
  vec3 dir = b-a; float L = length(dir); dir /= L;
  float s = 1.;
  for (int i=0;i<uNP;i++){
    if (float(i) == uPropria) continue;
    vec4 q = uP[i];
    for (int k=0;k<2;k++){
      vec3 oc = vec3(q.x, q.y + (k==0?.42:1.1), q.z) - a;
      float t = dot(oc,dir);
      if (t < .05 || t > L) continue;
      float d = length(oc-dir*t) - (k==0?.27:.37);
      s = min(s, suave(-.12-.03*t, .03+.09*t, d));
    }
  }
  return s;
}
vec3 taco(vec2 p, out float brilho){ // espinha de peixe
  const float w=.19, L=4.;
  vec2 q = mat2(.7071,-.7071,.7071,.7071)*p/w;
  vec2 c = floor(q), f = fract(q);
  float k = mod(c.x-c.y, 2.*L);
  vec2 id, uv;
  if (k < L) { id = vec2(c.x-k, c.y); uv = vec2((k+f.x)/L, f.y); }
  else { float j = 2.*L-1.-k; id = vec2(c.x, c.y-j)+.5; uv = vec2((j+f.y)/L, f.x); }
  float h = hash(id*.731);
  vec2 borda = min(uv, 1.-uv)*vec2(L,1.);
  float aa = max(fwidth(q.x), fwidth(q.y));
  float junta = suave(0., .035+aa, min(borda.x,borda.y));
  float veio = ruido(vec2(uv.x*3.+h*40., uv.y*9.+h*90.))*.6 + ruido(vec2(uv.x*9.+h*11., uv.y*34.))*.4;
  brilho = .55+.45*h;
  vec3 a = mix(vec3(.30,.135,.055), vec3(.50,.26,.115), h);
  return a*(.72+.5*veio)*mix(.45,1.,junta);
}
vec3 azulejo(vec2 p, float semente){ // quartos de circulo girados ao acaso, como os do Athos Bulcao
  vec2 q = p/.36, c = floor(q), f = fract(q);
  float h = floor(hash(c+semente)*4.);
  if (h==1.) f = vec2(1.-f.y, f.x); else if (h==2.) f = 1.-f; else if (h==3.) f = vec2(f.y, 1.-f.x);
  float aa = fwidth(q.x)+fwidth(q.y);
  float d = length(f), k = hash(c*1.7+semente+3.);
  float a = suave(.98+aa,.98-aa,d) * (k > .55 ? 1.-suave(.52+aa,.52-aa,d)*step(.0,k) : 1.);
  vec3 r = mix(uClaro, uAzul, a);
  vec2 b = min(fract(q), 1.-fract(q));
  return r * mix(.72, 1., suave(.0,.03+aa, min(b.x,b.y)));
}
vec3 paisagem(vec2 p){ // o que se ve pela janela: ceu, morros e a cidade
  vec3 c = mix(uCeuBaixo, uCeuAlto, suave(1.2,3.6,p.y));
  float est = step(.9965, hash(floor(p*46.))) * suave(2.,3.,p.y) * uNoite;
  c += est*.9*(1.-uChuva);
  vec2 l = p - vec2(4.62,3.02);
  c += uNoite*(1.-uChuva)*vec3(.9,.88,.75)*suave(.17,.155,length(l))*(1.-.35*ruido(l*14.));
  vec2 s = p - vec2(-4.5,2.05);
  c += (1.-uNoite)*(1.-uChuva)*uSolCor*.05*exp(-dot(s,s)*5.);
  float morro = 1.62 + .62*exp(-pow((p.x-4.1)*2.1,2.)) + .2*sin(p.x*2.2+1.) + .34*exp(-pow((p.x+3.95)*1.9,2.));
  vec3 serra = mix(uCeuBaixo, uCeuAlto, .5)*.42;
  c = mix(c, serra, suave(.012,-.012, p.y-morro));
  float col = floor(p.x*7.), predio = 1.3+.42*hash(vec2(col,3.));
  if (p.y < predio) {
    vec2 j = vec2(p.x*42., p.y*26.);
    float acesa = step(.62, hash(floor(j)+col)) * step(.25,fract(j.x))*step(.3,fract(j.y));
    c = serra*.55 + uNoite*acesa*vec3(1.,.62,.22)*.9;
  }
  if (uChuva > .01) {
    vec2 g = p*vec2(11., 2.2); g.y += uT*(1.6+hash(vec2(floor(g.x),1.))*1.4) + hash(vec2(floor(g.x),7.))*9.;
    float gota = step(.55,hash(floor(g)))*suave(.22,.0,abs(fract(g.x)-.5))*suave(.0,.9,fract(g.y))*suave(1.,.92,fract(g.y));
    c = mix(c, c*1.25+.05, gota*uChuva);
  }
  return c;
}
void main(){
  vec3 P = vP, N = normalize(vN), V = normalize(CAM-P);
  if (dot(N,V) < 0.) N = -N;
  int m = int(vM+.5);
  float g = grao();
  vec3 alb = vC, emi = vec3(0.);
  float esp = .04, lustro = 24., espelho = 0.;

  if (m==1) { float b; alb = taco(P.xz, b); esp=.10*b; lustro=60.; espelho=.55*b; }
  else if (m==2) {
    float v = (P.z-.42)*2.3 + .55*sin(P.x*3.1);
    float o = abs(fract(v*.5)-.5)*2., aa = fwidth(v)*1.2;
    alb = mix(vec3(.045,.05,.06), vec3(.74,.68,.56), suave(.5-aa,.5+aa,o));
    vec2 b = abs(P.xz-vec2(0.,.42)) - vec2(2.02,1.62);
    if (max(b.x,b.y) > 0.) alb = vec3(.74,.68,.56);
    alb *= .82+.3*ruido(P.xz*60.); esp = 0.;
  }
  else if (m==3) { cor = vec4(pow(1.-exp(-paisagem(P.xy)*uExpo), vec3(1./2.2)), 1.); return; }
  else if (m==4) {
    vec2 uv = vec2((P.x-(${TV.x0.toFixed(2)}))/${(TV.x1 - TV.x0).toFixed(2)}, 1.-(P.y-${TV.y0.toFixed(2)})/${(TV.y1 - TV.y0).toFixed(2)});
    alb = vec3(.01);
    emi = uTv > .5 ? pow(texture(uCapa, uv).rgb, vec3(2.2))*.95*uBrilho : mix(vec3(.006,.007,.010), uTvCor[1]*.02, .5);
  }
  else if (m==5) { emi = uCorAbajur*uLuzAbajur*(.55+.25*abs(N.y)); alb = vec3(.75,.62,.42); }
  else if (m==6) {
    vec2 uv = vec2((P.z+2.28)/.66, (P.y-1.1)/.62); vec2 px = floor(uv*vec2(15.,17.));
    float inv = step(.5, hash(vec2(min(mod(px.x+floor(sin(uT*.7)*2.),5.), 4.-mod(px.x+floor(sin(uT*.7)*2.),5.)), mod(px.y,4.)+3.)))*step(5.,px.y)*step(px.y,13.)*step(.5,mod(px.y,4.));
    float nave = step(abs(px.x-7.-floor(sin(uT*.9)*5.)), 1.-step(1.5,px.y))*step(px.y,2.)*step(1.,px.y+.5);
    float tiro = step(abs(px.x-7.-floor(sin(uT*.9)*5.)),.1)*step(abs(px.y-mod(uT*9.,17.)),.6);
    emi = vec3(.01,.02,.05) + inv*mix(vec3(.1,1.,.4), vec3(1.,.25,.5), step(9.,px.y))*.9 + nave*vec3(.3,.8,1.) + tiro*vec3(1.,.9,.3);
    alb = vec3(.01);
  }
  else if (m==7 || m==12) {
    vec2 q = m==12 || abs(N.x) > .5 ? P.zy : P.xy;
    if (P.y < 1.08) { alb = azulejo(q, float(uSemente)); esp=.09; lustro=90.; }
    else if (P.y < 1.13) alb = vec3(.20,.085,.04);
    else { alb = vC*(.95+.08*ruido(q*7.)); esp=.0; }
    if (m==12) {
      vec2 c = (q-vec2(-.1,.58))/.47;
      if (c.x>-.08 && c.x<9.08 && c.y>-.08 && c.y<6.08) {
        alb = vec3(.52,.215,.10)*(.85+.3*hash(floor(c)));
        vec2 b = min(fract(c),1.-fract(c)); alb *= mix(.6,1.,suave(0.,.05,min(b.x,b.y)));
        float f = furo(q);
        vec3 fora = mix(uCeuBaixo,uCeuAlto,.45);
        emi = fora*f*.9*uExpo*.6; alb *= 1.-f; esp = .02;
      }
    }
  }
  else if (m==8) { esp=.05; lustro=18.; }
  else if (m==9) {
    vec2 r = vLocal.xz-vec2(-4.68,-4.06); float d=length(r), a=atan(r.y,r.x)+uDisco;
    alb = d<.075 ? vec3(.75,.12,.06)*(.6+.4*step(0.,sin(a*2.))) : vec3(.012)+.05*pow(abs(cos(atan(r.y,r.x)*1.-.6)),30.)*vec3(1.);
    alb *= d<.012 ? 0.:1.; esp=.12; lustro=40.;
  }
  else if (m==10) { esp=.10; lustro=22.; alb *= .85+.25*ruido(P.xz*22.+P.y*17.); }
  else if (m==11) { cor = vec4(uCorte, 1.); return; }
  else if (m==13) { emi = vec3(1.,.42,.10)*uLuzAbajur*(.35+1.5*suave(.02,.15,vLocal.y-.45))*(.9+.1*sin(uT*9.)*sin(uT*5.3)); }
  else if (m==14) {
    vec3 n = normalize(vLocal); float a = atan(n.z,n.x)+uT*.5;
    vec2 q = vec2(a*7., asin(n.y)*7.*1.2), c = floor(q);
    float k = hash(c+floor(uT*2.)); vec2 b=min(fract(q),1.-fract(q));
    alb = vec3(.6); emi = (k>.72? mix(vec3(1.,.2,.7),vec3(.3,1.,.9),hash(c+9.))*2.2 : vec3(.10,.08,.16))*suave(0.,.08,min(b.x,b.y));
  }

  // Oclusao: cantos da sala e em volta dos moveis.
  float ao = 1.;
  for (int i=1;i<=3;i++) {
    float h = .11*float(i*i);
    vec3 q = P+N*h;
    float d = min(sdf(q)+.02, min(min(q.y, S.x-abs(q.x)), q.z+S.z));
    ao -= clamp(h-d, 0., h)*(1.05/float(i));
  }
  ao = clamp(ao, .18, 1.);
  if (P.y < .5 && uPropria < 0.) for (int i=0;i<uNP;i++) {
    vec2 d = P.xz-uP[i].xz; ao *= 1.-.55*exp(-dot(d,d)*7.)*suave(.6,.0,uP[i].y);
  }

  vec3 luz = mix(uAmbBaixo, uAmbAlto, N.y*.5+.5)*ao;
  vec3 bri = vec3(0.);
  vec3 O = P+N*.05;
  for (int i=0;i<uNL;i++) {
    if (uL[i].w == uPropria+100.) continue;
    vec3 L = uL[i].xyz-P; float d2 = dot(L,L), d = sqrt(d2); L /= d;
    float nl = dot(N,L); if (m==8) nl = nl*.6+.4;
    float R = uLC[i].w, a = max(0.,1.-pow(d/R,4.)); a = a*a/(1.+d2*.85);
    float at = max(nl,0.)*a;
    float pico = at*max(uLC[i].x,max(uLC[i].y,uLC[i].z));
    if (pico < .004) continue;
    float s = sombra(O, uL[i].xyz, g);
    if (uL[i].w < 0.) s *= vultos(O, uL[i].xyz);
    luz += uLC[i].rgb*at*s;
    vec3 H = normalize(L+V);
    bri += uLC[i].rgb*a*s*pow(max(dot(N,H),0.),lustro)*esp*3.;
  }
  if (uSolCor.x+uSolCor.y+uSolCor.z > .01) {
    float nl = max(dot(N,uSolDir),0.); if (m==8) nl = nl*.6+.3;
    if (nl > 0.) {
      float s = abertura(P);
      if (s > .01) { vec3 b = P+uSolDir*6.; s *= sombra(O,b,g)*vultos(O,b); luz += uSolCor*nl*s; }
    }
  }
  if (uFesta > .01) { // pontos do globo girando pela sala
    vec3 d = P-vec3(-3.3,3.5,2.7); vec3 n = normalize(d);
    vec2 q = vec2((atan(n.z,n.x)+uT*.35)*5., asin(clamp(n.y,-1.,1.))*6.), c = floor(q);
    float k = hash(c), p = suave(.36,.2,length(fract(q)-.5))*step(.45,k);
    vec3 cc = .5+.5*cos(6.28318*(k*3.+vec3(0.,.33,.67)));
    luz += uFesta*p*cc*1.5*max(.25,dot(N,-n));
  }

  vec3 c = alb*luz + bri + emi;
  if (uPropria >= 0.) { // quem fala acende por dentro
    float nivel = uP[int(uPropria)].w;
    float contra = pow(1.-max(dot(N,V),0.),2.5);
    c += vC*(.05+.38*nivel) + vC*contra*(.25+.6*nivel);
  }
  if (espelho > 0.) { // o taco encerado reflete a TV e as janelas
    vec3 R = reflect(-V,N); float t = (${TV.z.toFixed(2)}-P.z)/R.z; vec3 h = P+R*t;
    float bl = .06+.10*t, fr = .05+.5*pow(1.-max(dot(N,V),0.),4.);
    vec2 d = abs(h.xy-vec2(0.,${((TV.y0 + TV.y1) / 2).toFixed(2)}))-vec2(2.9,${((TV.y1 - TV.y0) / 2).toFixed(2)});
    float tv = suave(bl,-bl,d.x)*suave(bl,-bl,d.y);
    vec3 ct = mix(mix(uTvCor[0],uTvCor[1],suave(-2.6,-.4,h.x)),uTvCor[2],suave(.4,2.6,h.x));
    vec2 e = abs(vec2(abs(h.x)-4.25,h.y-2.32))-vec2(.75,1.17);
    float jan = suave(bl,-bl,e.x)*suave(bl,-bl,e.y);
    float livre = sombra(O, h, g);
    c += (ct*tv*1.1 + mix(uCeuBaixo,uCeuAlto,.5)*jan)*fr*espelho*livre;
  }
  if (m==1 || m==2) { // alcance da voz e o destino do clique, desenhados no chao
    float d = length(P.xz-uAnel.xy);
    float tr = suave(.05,.0,abs(d-uAnel.z))*step(.35,fract(atan(P.z-uAnel.y,P.x-uAnel.x)*6.366+uT*.15));
    c += tr*uAnel.w*vec3(.9,.8,.6)*.5;
    float e = length(P.xz-uMarca.xy);
    c += suave(.045,.0,abs(e-uMarca.z))*uMarca.w*vec3(1.,.8,.45)*.9;
  }
  // Feixes de luz no ar: soma do sol que atravessa o caminho ate a camera.
  if (uSolCor.x+uSolCor.y+uSolCor.z > .35) {
    vec3 ro = P, rd = V;
    vec3 t3 = max((S*vec3(1.,1.,1.)-ro)/rd, (vec3(-S.x,0.,-S.z)-ro)/rd);
    float tm = min(min(t3.x,t3.y),t3.z), soma = 0.;
    for (int i=0;i<14;i++) soma += abertura(ro+rd*tm*((float(i)+g)/14.));
    c += uSolCor*soma/14.*tm*.0095;
  }
  c = 1.-exp(-c*uExpo);
  c = pow(c, vec3(1./2.2));
  cor = vec4(c + (g-.5)/160., 1.);
}`;

const HALO_VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQ;
uniform vec4 uLente; uniform vec2 uTela; uniform vec4 uHalo;
out vec2 vQ;
void main(){
  vQ = aQ;
  float d = ${CAMERA.z.toFixed(1)} - uHalo.z;
  vec2 px = vec2(uLente.y + uLente.x*(uHalo.x+aQ.x*uHalo.w)/d, uLente.z - uLente.x*(uHalo.y+aQ.y*uHalo.w - ${CAMERA.y.toFixed(1)})/d);
  const float n=15., f=36.; float dz = d-.45;
  gl_Position = vec4(2.*px.x/uTela.x-1., 1.-2.*px.y/uTela.y, ((f+n)/(f-n)*dz - 2.*f*n/(f-n))/dz, 1.);
}`;
const HALO_FRAG = `#version 300 es
precision highp float;
in vec2 vQ; out vec4 cor; uniform vec3 uCor;
void main(){ float d = length(vQ); float a = pow(max(0.,1.-d),2.4); float g = fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
  cor = vec4(uCor*a + (g-.5)/255.*step(.001,a), 0.); }`;

// ---------- a cena ----------

export class Cena {
  constructor(canvas, proj = new Projecao()) {
    this.canvas = canvas;
    this.proj = proj;
    this.escala = 1; // qualidade: cai sozinha em placas de vídeo fracas
    this.capa = null;
    this.ok = false;
    this.pronta = this.abrir(); // vira true quando dá para desenhar, false se a placa não tem 3D
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.ok = false;
    });
    canvas.addEventListener('webglcontextrestored', async () => {
      this.capa = null;
      await this.abrir();
      this.redimensionar(this.proj.w, this.proj.h, this.margens);
    });
  }

  async abrir() {
    await construirAosPoucos();
    this.ok = await this.iniciar();
    return this.ok;
  }

  async iniciar() {
    const gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return false;
    this.gl = gl;
    try {
      const [casa, halo] = [this.compilar(VERT, FRAG), this.compilar(HALO_VERT, HALO_FRAG)];
      // Perguntar "ficou pronto?" antes da hora faz o navegador parar tudo e esperar a placa de vídeo.
      const paralelo = gl.getExtension('KHR_parallel_shader_compile');
      const pronto = (x) => gl.isContextLost() || gl.getProgramParameter(x.p, paralelo.COMPLETION_STATUS_KHR);
      gl.flush();
      await new Promise((r) => setTimeout(r, 400));
      if (paralelo) while (!pronto(casa) || !pronto(halo)) await new Promise((r) => setTimeout(r, 30));
      if (gl.isContextLost()) return false;
      this.prog = this.conferir(casa);
      this.halo = this.conferir(halo);
    } catch (err) {
      console.warn('[sala] o 3D não abriu nesta placa de vídeo:', err.message);
      return false;
    }
    const { malha, sdf } = construir();
    this.casa = this.enviar(malha);
    this.peao = this.enviar(pessoa());
    this.bola = this.enviar(globo());
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R16F, SDF.nx, SDF.ny, SDF.nz, 0, gl.RED, gl.FLOAT, sdf);
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['WRAP_R', 'CLAMP_TO_EDGE']]) {
      gl.texParameteri(gl.TEXTURE_3D, gl[`TEXTURE_${k}`], gl[v]);
    }
    this.texCapa = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texCapa);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    this.quadVao = gl.createVertexArray();
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return true;
  }

  compilar(vs, fs) {
    const { gl } = this;
    const p = gl.createProgram();
    const partes = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([tipo, fonte]) => {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, fonte);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    return { p, partes };
  }

  conferir({ p, partes }) {
    const { gl } = this;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(partes.map((s) => gl.getShaderInfoLog(s)).join(' ') + gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const nome = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[nome] = gl.getUniformLocation(p, nome);
    }
    return { p, u };
  }

  enviar(malha) {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(malha.v), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]].forEach(([loc, tam, off]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, tam, gl.FLOAT, false, 40, off);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(malha.i), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, n: malha.i.length };
  }

  redimensionar(w, h, margens = {}) {
    this.margens = margens;
    this.proj.ajustar(w, h, margens);
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.escala;
    const [cw, ch] = [Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr))];
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
  }

  // A capa do vídeo, para a TV mostrar enquanto o player não está em cima dela.
  mostrarCapa(img) {
    this.capa = img;
    if (!this.ok || !img) return;
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texCapa);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
  }

  // e: { t, clima, pessoas, tv: { cores, forca, capa }, azulejo: { semente, cor, claro }, corte, disco, anel, marca }
  desenhar(e) {
    if (!this.ok) return;
    const { gl, proj } = this;
    const { p, u } = this.prog;
    const c = e.clima;
    const lente = [proj.f, proj.cx, proj.cy, 0];
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(p);

    // Luzes: [x, y, z, marca] e [r, g, b, alcance]. Marca negativa faz sombra das pessoas; 100+i é a luz da pessoa i.
    const luzes = [];
    const luz = (x, y, z, cor, forca, alcance, marca = 0) => {
      if (forca > 0.004 && luzes.length < MAX_LUZES) luzes.push([x, y, z, marca, cor[0] * forca, cor[1] * forca, cor[2] * forca, alcance]);
    };
    const treme = 1 + 0.05 * Math.sin(e.t * 9) * Math.sin(e.t * 5.3);
    luz(-3.62, 1.3, -3.78, c.abajur, c.abajurF * 3.1, 9, -1);
    luz(-4.7, 1.86, 3.5, c.abajur, c.abajurF * 3.3, 9, -1);
    luz(0.05, 0.82, 0.32, [1, 0.5, 0.17], c.abajurF * 1.15 * treme, 4.5, -1);
    const tv = e.tv;
    if (tv.forca > 0.01) [-1.9, 0, 1.9].forEach((x, i) => luz(x, 2.2, -4.05, tv.cores[i], tv.forca * 1.9, 11, i === 1 ? -1 : 0));
    luz(4.45, 1.45, -1.95, [0.25, 0.75, 1], 0.55, 3.2);
    const gente = e.pessoas.slice(0, MAX_PESSOAS);
    gente.forEach((q, i) => luz(q.x, q.y + 1.3, q.z + 0.12, q.cor, c.gente * (0.42 + 2.4 * q.nivel), 4.6 + 3 * q.nivel, 100 + i));

    gl.uniform4fv(u.uLente, lente);
    gl.uniform2f(u.uTela, proj.w, proj.h);
    gl.uniform1i(u.uSdf, 0);
    gl.uniform1i(u.uCapa, 1);
    gl.uniform4fv(u.uL, luzes.flatMap((l) => l.slice(0, 4)));
    gl.uniform4fv(u.uLC, luzes.flatMap((l) => l.slice(4)));
    gl.uniform1i(u.uNL, luzes.length);
    gl.uniform1i(u.uNP, gente.length);
    if (gente.length) gl.uniform4fv(u.uP, gente.flatMap((q) => [q.x, q.y, q.z, q.nivel]));
    gl.uniform1i(u.uSemente, e.azulejo.semente % 97);
    gl.uniform3fv(u.uAzul, e.azulejo.cor);
    gl.uniform3fv(u.uClaro, e.azulejo.claro);
    gl.uniform3fv(u.uTvCor, tv.cores.flatMap((x) => x.map((v) => v * tv.forca)));
    gl.uniform3fv(u.uCorte, e.corte);
    gl.uniform3fv(u.uSolDir, norma(c.solDir));
    gl.uniform3fv(u.uSolCor, c.sol);
    gl.uniform3fv(u.uCeuAlto, c.ceuAlto);
    gl.uniform3fv(u.uCeuBaixo, c.ceuBaixo);
    gl.uniform3fv(u.uAmbAlto, c.ambAlto);
    gl.uniform3fv(u.uAmbBaixo, c.ambBaixo);
    gl.uniform3fv(u.uCorAbajur, c.abajur);
    for (const [nome, v] of [['uT', e.t % 3600], ['uTv', tv.capa ? 1 : 0], ['uBrilho', tv.forca], ['uChuva', c.chuva], ['uFesta', c.festa], ['uExpo', c.expo], ['uDisco', e.disco], ['uNoite', c.noite], ['uLuzAbajur', c.abajurF], ['uPropria', -1]]) {
      if (u[nome]) gl.uniform1f(u[nome], v);
    }
    gl.uniform4fv(u.uAnel, e.anel);
    gl.uniform4fv(u.uMarca, e.marca);

    const parado = () => {
      gl.uniform4f(u.uModelo, 0, 0, 0, 1);
      gl.uniform2f(u.uInclina, 0, 0);
      gl.uniform3f(u.uTinta, 1, 1, 1);
      gl.uniform1f(u.uPorte, 1);
    };
    // As pessoas primeiro: o que elas cobrem da casa nem é calculado.
    gl.bindVertexArray(this.peao.vao);
    gente.forEach((q, i) => {
      gl.uniform4f(u.uModelo, q.x, q.y, q.z, q.estica);
      gl.uniform2f(u.uInclina, q.ix, q.iz);
      gl.uniform3fv(u.uTinta, q.cor);
      gl.uniform1f(u.uPropria, i);
      gl.uniform1f(u.uPorte, e.porte || 1);
      gl.drawElements(gl.TRIANGLES, this.peao.n, gl.UNSIGNED_INT, 0);
    });
    gl.uniform1f(u.uPropria, -1);
    parado();
    if (c.festa > 0.02) {
      gl.bindVertexArray(this.bola.vao);
      gl.uniform4f(u.uModelo, -3.3, 3.5 + (1 - c.festa) * 2.5, 2.7, 1);
      gl.drawElements(gl.TRIANGLES, this.bola.n, gl.UNSIGNED_INT, 0);
      parado();
    }
    gl.bindVertexArray(this.casa.vao);
    gl.drawElements(gl.TRIANGLES, this.casa.n, gl.UNSIGNED_INT, 0);

    // Halos: o brilho em volta das lâmpadas e de quem fala.
    gl.useProgram(this.halo.p);
    gl.uniform4fv(this.halo.u.uLente, lente);
    gl.uniform2f(this.halo.u.uTela, proj.w, proj.h);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.depthMask(false);
    gl.bindVertexArray(this.quadVao);
    const halo = (x, y, z, r, cor, forca) => {
      if (forca < 0.01) return;
      gl.uniform4f(this.halo.u.uHalo, x, y, z, r);
      gl.uniform3fv(this.halo.u.uCor, cor.map((v) => Math.sqrt(v) * forca));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const brilho = c.claro ? 0.35 : 1;
    halo(-3.62, 1.2, -3.8, 1.5, c.abajur, 0.34 * c.abajurF * brilho);
    halo(-4.95, 1.88, 3.8, 1.7, c.abajur, 0.34 * c.abajurF * brilho);
    halo(0.05, 0.66, 0.35, 0.55, [1, 0.45, 0.14], 0.4 * c.abajurF * treme * brilho);
    halo(4.7, 1.45, -1.9, 0.9, [0.2, 0.6, 1], 0.16 * brilho);
    if (c.festa > 0.02) halo(-3.3, 3.5, 2.9, 1.3, [1, 0.35, 0.8], 0.3 * c.festa);
    for (const q of gente) halo(q.x, q.y + 1.05, q.z, 1.25 + q.nivel * 0.7, q.cor, (0.05 + 0.42 * q.nivel) * brilho);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }
}
