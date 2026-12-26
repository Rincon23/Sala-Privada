// As peças da casa em 3D: formas simples (caixa, peça torneada, folha, placa) que viram a malha desenhada pela
// placa de vídeo, e o campo de distâncias dos móveis, que faz as sombras e diz por onde dá para andar.

export const SALA = { x: 5.5, z: 4.5, y: 4.3 }; // meia largura, meio fundo e altura de todo cômodo
// A tela do Cinema (ou o telão, nos outros cômodos): um retângulo exato na parede do fundo.
export const TV = { x0: -2.9, x1: 2.9, y0: 0.72, y1: 3.98, z: -4.4 };
export const SDF = { nx: 100, ny: 30, nz: 82, cx: 0.11, cy: 0.1, cz: 0.11, max: 1.2 };

const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export function hexLinear(hex) {
  const n = parseInt(String(hex || '#888888').slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => linear(v / 255));
}

export const MAT = {
  liso: 0, chao: 1, tapete: 2, janela: 3, tv: 4, abajur: 5, fliper: 6, parede: 7, folha: 8, vinil: 9, couro: 10, corte: 11, cobogo: 12, vela: 13, globo: 14,
  ladrilho: 15, cimento: 16, grama: 17, porta: 18, lampadinha: 19, quadro: 20, bola: 21,
};

export function girar([x, y, z], { rx = 0, ry = 0, rz = 0 }) {
  if (rz) [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  if (rx) [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  if (ry) [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  return [x, y, z];
}

export const norma = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((k) => k / l);
};

export class Malha {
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

  // Só ocupa lugar (faz sombra e ninguém atravessa), sem aparecer: para peças feitas de muitos pedacinhos.
  bloco(c, h) {
    this.solidos.push({ tipo: 'caixa', c, h, r: 0, ry: 0 });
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

  esfera(c, r, cor, { achatar = 1, seg = 24, aneis = 12, ...opcoes } = {}) {
    const perfil = Array.from({ length: aneis + 1 }, (_, k) => {
      const a = -Math.PI / 2 + (k / aneis) * Math.PI;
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

// Sorteio com semente, para a casa ser igual para todo mundo.
export function sorteio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

// Mede, para cada ponto do cômodo, a distância até o móvel mais perto. É um gerador para poder ser feito em
// fatias: de uma vez, travava a página justo na hora de conectar a voz.
export function* assarSdf(solidos) {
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
