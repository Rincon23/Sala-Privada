// O que o app e o servidor calculam igual na sinuca: o tamanho da mesa e o caminho das bolas. A tacada sai do
// servidor em números prontos (velocidade e giro) e a conta daqui para a frente só soma, multiplica e tira raiz,
// que dão o mesmo resultado em qualquer máquina: todo mundo vê as bolas pararem no mesmo lugar.

// Tudo em centímetros e segundos. r: raio da bola (um tico maior que a de verdade, para enxergar no celular).
export const SINUCA = { w: 224, h: 112, r: 3.2, forca: 800, saida: 56, pe: 168, dura: 45_000, passo: 1 / 400 };
const { w: W, h: H, r: R } = SINUCA;

// As caçapas: [x, y, até que distância a bola cai].
export const CACAPAS = [[-1.8, -1.8, 6.3], [W / 2, -4.3, 5.5], [W + 1.8, -1.8, 6.3], [-1.8, H + 1.8, 6.3], [W / 2, H + 4.3, 5.5], [W + 1.8, H + 1.8, 6.3]];

// As tabelas (com as quinas que levam para dentro da caçapa): [x0, y0, x1, y1].
const [C, M] = [9, 6.9]; // onde a tabela começa, contando do canto e do meio
export const TABELAS = [];
for (const y of [0, H]) {
  const fora = y ? 5 : -5;
  TABELAS.push([C, y, W / 2 - M, y], [W / 2 + M, y, W - C, y]);
  TABELAS.push([C, y, C - 5, y + fora], [W - C, y, W - C + 5, y + fora]);
  TABELAS.push([W / 2 - M, y, W / 2 - M + 1.6, y + fora], [W / 2 + M, y, W / 2 + M - 1.6, y + fora]);
}
for (const x of [0, W]) {
  const fora = x ? 5 : -5;
  TABELAS.push([x, C, x, H - C], [x, C, x + fora, C - 5], [x, H - C, x + fora, H - C + 5]);
}

const DESLIZA = 200; // o pano segurando a bola que ainda não rola
const ROLA = 22; // e a que já está rolando
const [CHOQUE, QUICA] = [0.95, 0.76]; // quanto sobra da batida entre duas bolas e na tabela
const LIMITE = 20 / SINUCA.passo;

// Uma tacada correndo. bolas: [x, y] de cada uma, ou null para as que já caíram (a 0 é a branca).
// v é para onde a bola vai; w é a velocidade do giro: quando as duas são iguais ela rola, e a diferença é o que
// faz a branca seguir, parar ou voltar depois de bater.
export class Rolagem {
  constructor(bolas, { v, w, s }) {
    this.b = bolas.map((p) => p && { x: p[0], y: p[1], vx: 0, vy: 0, wx: 0, wy: 0, s: 0, anda: false });
    Object.assign(this.b[0], { vx: v[0], vy: v[1], wx: w[0], wy: w[1], s, anda: true });
    this.n = 0; // quantos passos já deu
    this.fim = false;
    this.eventos = []; // { n, tipo: 'choque' | 'tabela' | 'caiu', a, b, f: força }
  }

  passo() {
    if (this.fim) return;
    const { b, eventos } = this;
    const dt = SINUCA.passo;
    this.n++;
    let vivas = false;
    for (let i = 0; i < 16; i++) {
      const p = b[i];
      if (!p || !p.anda) continue;
      const [ux, uy] = [p.wx - p.vx, p.wy - p.vy];
      const u = Math.sqrt(ux * ux + uy * uy);
      if (u > 3.5 * DESLIZA * dt) {
        const k = (DESLIZA * dt) / u;
        p.vx += ux * k;
        p.vy += uy * k;
        p.wx -= ux * k * 2.5;
        p.wy -= uy * k * 2.5;
      } else {
        const [rx, ry] = [(5 * p.vx + 2 * p.wx) / 7, (5 * p.vy + 2 * p.wy) / 7];
        const v = Math.sqrt(rx * rx + ry * ry);
        const k = v > ROLA * dt ? 1 - (ROLA * dt) / v : 0;
        p.vx = p.wx = rx * k;
        p.vy = p.wy = ry * k;
      }
      p.s *= 1 - 0.4 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (!p.vx && !p.vy && !p.wx && !p.wy) p.anda = false;
      else vivas = true;
    }
    for (let i = 0; i < 15; i++) {
      const p = b[i];
      if (!p) continue;
      for (let j = i + 1; j < 16; j++) {
        const q = b[j];
        if (!q || (!p.anda && !q.anda)) continue;
        const [dx, dy] = [q.x - p.x, q.y - p.y];
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R || !d2) continue;
        const d = Math.sqrt(d2);
        const [nx, ny] = [dx / d, dy / d];
        const sobra = (2 * R - d) / 2;
        p.x -= nx * sobra;
        p.y -= ny * sobra;
        q.x += nx * sobra;
        q.y += ny * sobra;
        const vn = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
        if (vn <= 0) continue;
        const f = (vn * (1 + CHOQUE)) / 2;
        p.vx -= f * nx;
        p.vy -= f * ny;
        q.vx += f * nx;
        q.vy += f * ny;
        p.anda = q.anda = vivas = true;
        eventos.push({ n: this.n, tipo: 'choque', a: i, b: j, f: vn });
      }
    }
    for (let i = 0; i < 16; i++) {
      const p = b[i];
      if (!p || !p.anda) continue;
      if (p.x > R + 1 && p.x < W - R - 1 && p.y > R + 1 && p.y < H - R - 1) continue; // no meio do pano
      let caiu = p.x < -9 || p.x > W + 9 || p.y < -9 || p.y > H + 9;
      for (const [x, y, r] of CACAPAS) if ((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < r * r) caiu = true;
      if (caiu) {
        eventos.push({ n: this.n, tipo: 'caiu', a: i, f: Math.sqrt(p.vx * p.vx + p.vy * p.vy) });
        b[i] = null;
        continue;
      }
      for (const [x0, y0, x1, y1] of TABELAS) {
        const [ex, ey] = [x1 - x0, y1 - y0];
        let t = ((p.x - x0) * ex + (p.y - y0) * ey) / (ex * ex + ey * ey);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const [dx, dy] = [p.x - x0 - ex * t, p.y - y0 - ey * t];
        const d2 = dx * dx + dy * dy;
        if (d2 >= R * R || !d2) continue;
        const d = Math.sqrt(d2);
        const [nx, ny] = [dx / d, dy / d];
        p.x += nx * (R - d);
        p.y += ny * (R - d);
        const vn = p.vx * nx + p.vy * ny;
        if (vn >= 0) continue;
        const wn = p.wx * nx + p.wy * ny;
        // O efeito de lado empurra a bola ao longo da tabela.
        p.vx += -(1 + QUICA) * vn * nx + ny * p.s * 0.5;
        p.vy += -(1 + QUICA) * vn * ny - nx * p.s * 0.5;
        p.wx -= 1.4 * wn * nx;
        p.wy -= 1.4 * wn * ny;
        p.s *= 0.5;
        eventos.push({ n: this.n, tipo: 'tabela', a: i, f: -vn });
      }
    }
    if (!vivas || this.n >= LIMITE) this.fim = true;
  }

  ate(n) {
    while (!this.fim && this.n < n) this.passo();
    return this;
  }

  get bolas() {
    return this.b.map((p) => p && [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4]);
  }
}

// Do gesto para os números da tacada. forca: 0 a 1. efeito: [lado, alto], de -1 a 1 (onde o taco pega na branca).
export function tacada(ang, forca, [lado, alto]) {
  const v = SINUCA.forca * (0.03 + 0.97 * forca * (0.35 + 0.65 * forca));
  const [c, s] = [Math.cos(ang), Math.sin(ang)];
  return { v: [c * v, s * v], w: [c * v * alto * 1.1, s * v * alto * 1.1], s: lado * v * 0.75 };
}

// A primeira coisa que a branca encontra indo reto: { d, bola (ou -1), x, y } com o centro dela na hora da batida.
export function mirar(bolas, x, y, ang) {
  const [c, s] = [Math.cos(ang), Math.sin(ang)];
  let d = Math.min(c > 0 ? (W - R - x) / c : c < 0 ? (R - x) / c : Infinity, s > 0 ? (H - R - y) / s : s < 0 ? (R - y) / s : Infinity);
  let bola = -1;
  bolas.forEach((p, i) => {
    if (!i || !p) return;
    const [dx, dy] = [p[0] - x, p[1] - y];
    const perto = dx * c + dy * s;
    const lado2 = dx * dx + dy * dy - perto * perto;
    if (perto <= 0 || lado2 >= 4 * R * R) return;
    const t = perto - Math.sqrt(4 * R * R - lado2);
    if (t < d) [d, bola] = [Math.max(0, t), i];
  });
  return { d, bola, x: x + c * d, y: y + s * d };
}

const cabeAqui = (bolas, x, y) => bolas.every((p, i) => !i || !p || (p[0] - x) ** 2 + (p[1] - y) ** 2 >= 4 * R * R + 0.05);
// Bola na mão: o lugar livre mais perto de onde a pessoa soltou (na saída, só atrás da linha).
export function lugarDaBranca(bolas, x, y, saida) {
  const [ax, ay] = [Math.max(R + 0.1, Math.min((saida ? SINUCA.saida : W - R) - 0.1, x)), Math.max(R + 0.1, Math.min(H - R - 0.1, y))];
  if (cabeAqui(bolas, ax, ay)) return [ax, ay];
  for (let raio = 1; raio < W; raio += 1) {
    for (let k = 0; k < 24; k++) {
      const [px, py] = [ax + Math.cos(k * 0.2618) * raio, ay + Math.sin(k * 0.2618) * raio];
      if (px > R && px < (saida ? SINUCA.saida : W - R) && py > R && py < H - R && cabeAqui(bolas, px, py)) return [px, py];
    }
  }
  return [SINUCA.saida, H / 2];
}

// Lisas de 1 a 7, listradas de 9 a 15; a 8 é de quem limpar as suas primeiro.
export const grupoDe = (n) => (n === 8 ? 'oito' : n > 8 ? 'listradas' : 'lisas');
export const restam = (bolas, grupo) => bolas.flatMap((p, i) => (p && i && grupoDe(i) === grupo ? [i] : []));
export const CORES_BOLAS = ['#f7f2e6', '#f2bd27', '#2457c5', '#d8322a', '#5a2d91', '#ee7420', '#157a46', '#8a1f2d', '#17171b'];
export const corDaBola = (n) => CORES_BOLAS[n > 8 ? n - 8 : n];
