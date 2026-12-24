// O minigolfe do quintal: os seis buracos e a conta da bola. O servidor calcula a tacada inteira de uma vez e manda
// o caminho pronto; o app só mostra. O que se mexe (moinho, portão) depende só da hora, igual para todos.
//
// Cada campo cabe em 320 x 200. borda e blocos são polígonos; areia e agua, elipses [x, y, rx, ry];
// setas empurram a bola [x, y, largura, altura, ax, ay]; moinhos [x, y, raio, voltas por segundo];
// portas vão e vêm [x, y, largura, altura, dx, dy, segundos].

export const GOLFE = { largura: 320, altura: 200, bola: 4, buraco: 7, forca: 330, limite: 8, dura: 80_000 };

export const CAMPOS = [
  {
    nome: 'Aquecimento', par: 2, saida: [44, 100], buraco: [274, 100],
    borda: [[16, 62], [304, 62], [304, 138], [16, 138]],
    blocos: [[[150, 82], [168, 100], [150, 118], [132, 100]]],
  },
  {
    nome: 'Cotovelo', par: 2, saida: [48, 44], buraco: [270, 160],
    borda: [[16, 16], [118, 16], [150, 48], [150, 124], [304, 124], [304, 188], [92, 188], [72, 168], [72, 72], [16, 72]],
    blocos: [[[196, 124], [212, 124], [212, 150], [196, 150]]],
    areia: [[112, 160, 22, 14]],
  },
  {
    nome: 'Moinho', par: 3, saida: [40, 100], buraco: [282, 100],
    borda: [[16, 44], [304, 44], [304, 156], [16, 156]],
    blocos: [[[150, 44], [170, 44], [170, 72], [150, 72]], [[150, 128], [170, 128], [170, 156], [150, 156]], [[232, 88], [240, 88], [240, 112], [232, 112]]],
    moinhos: [[160, 100, 25, 0.32]],
  },
  {
    nome: 'Prainha', par: 4, saida: [40, 164], buraco: [280, 40],
    borda: [[16, 16], [304, 16], [304, 188], [16, 188]],
    blocos: [[[16, 110], [96, 110], [96, 122], [16, 122]], [[224, 72], [304, 72], [304, 84], [224, 84]]],
    agua: [[160, 100, 46, 30]], areia: [[242, 34, 16, 20], [128, 168, 26, 13]],
  },
  {
    nome: 'Vaivém', par: 4, saida: [38, 40], buraco: [38, 160],
    borda: [[16, 16], [304, 16], [304, 184], [16, 184]],
    blocos: [[[16, 92], [228, 92], [228, 108], [16, 108]]],
    portas: [[120, 40, 10, 32, 0, 22, 2.6], [180, 160, 10, 32, 0, 22, 3.1], [266, 100, 34, 8, 20, 0, 2.2]],
    areia: [[92, 164, 20, 11]],
  },
  {
    nome: 'Esteira', par: 3, saida: [40, 172], buraco: [160, 100],
    borda: [[16, 16], [304, 16], [304, 188], [16, 188]],
    blocos: [[[64, 60], [256, 60], [256, 70], [74, 70], [74, 148], [64, 148]], [[108, 138], [246, 138], [246, 104], [256, 104], [256, 148], [108, 148]]],
    setas: [[20, 70, 40, 60, 0, -210], [90, 20, 130, 36, 210, 0], [262, 64, 38, 60, 0, 190]],
    agua: [[284, 170, 18, 14]], moinhos: [[214, 100, 20, -0.4]],
  },
];

const dentroDe = (l, x, y) => l?.find(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1);
export const naAreia = (c, x, y) => !!dentroDe(c.areia, x, y);

// As pás do moinho e os portões numa hora t (ms): cada pá é um segmento, cada portão um retângulo.
export const pas = ([x, y, r, v], t) => {
  const a = ((t / 1000) * v * Math.PI * 2) % (Math.PI * 2);
  return [0, 1].map((k) => {
    const [c, s] = [Math.cos(a + (k * Math.PI) / 2) * r, Math.sin(a + (k * Math.PI) / 2) * r];
    return [x - c, y - s, x + c, y + s];
  });
};
export const portao = ([x, y, w, h, dx, dy, T], t) => {
  const k = Math.sin(((t / 1000 / T) % 1) * Math.PI * 2);
  return [x + dx * k - w / 2, y + dy * k - h / 2, w, h];
};

const lados = (p) => p.map((a, i) => [...a, ...p[(i + 1) % p.length]]);
const fixos = new Map();
const paredes = (c) => {
  if (!fixos.has(c)) fixos.set(c, [...lados(c.borda), ...(c.blocos || []).flatMap(lados)]);
  return fixos.get(c);
};

// Dentro do gramado? (para não perder a bola do lado de fora numa quina)
export function noCampo(c, x, y) {
  const par = (p) => {
    let d = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
    return d;
  };
  return par(c.borda) && !(c.blocos || []).some(par);
}

// A bola inteira cabe aqui, sem entrar em parede?
const cabe = (c, x, y) =>
  noCampo(c, x, y) &&
  paredes(c).every(([x1, y1, x2, y2]) => {
    const [dx, dy] = [x2 - x1, y2 - y1];
    const k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - x1 - dx * k, y - y1 - dy * k) > GOLFE.bola - 0.6;
  });

const DT = 1 / 240;
const CADA = 8; // guarda um ponto a cada tantos passos: 30 por segundo

// A tacada inteira. Devolve { cam: [x, y, x, y…], entrou, agua, bate: [índices em que quicou] }.
export function tacada(c, x, y, vx, vy, t0) {
  const { bola: R, buraco: B } = GOLFE;
  const cam = [x, y];
  const bate = [];
  const [bx, by] = c.buraco;
  let [ax, ay] = [x, y]; // o último lugar bom
  for (let n = 1; n < 240 * 9; n++) {
    x += vx * DT;
    y += vy * DT;
    let v = Math.hypot(vx, vy);
    const t = t0 + n * DT * 1000;
    const meche = (c.moinhos || []).flatMap((m) => pas(m, t));
    let quicou = false;
    const colidir = (s, movel) => {
      const [x1, y1, x2, y2] = s;
      const [dx, dy] = [x2 - x1, y2 - y1];
      const k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
      let [nx, ny] = [x - x1 - dx * k, y - y1 - dy * k];
      const d = Math.hypot(nx, ny) || 0.001;
      const larga = movel ? R + 1.5 : R;
      if (d >= larga) return;
      nx /= d;
      ny /= d;
      x += nx * (larga - d);
      y += ny * (larga - d);
      const contra = vx * nx + vy * ny;
      const forca = movel ? 1.72 : 1.74;
      if (contra < 0) [vx, vy, quicou] = [vx - forca * contra * nx, vy - forca * contra * ny, contra < -18];
      // O que se mexe também empurra quem está parado.
      if (movel && contra > -40) [vx, vy] = [vx + nx * 26, vy + ny * 26];
    };
    for (const s of paredes(c)) colidir(s, false);
    for (const s of meche) colidir(s, true);
    // O portão é maciço. Se ele aperta a bola contra a parede, ela escapa pelo lado em vez de ficar presa.
    for (const p of c.portas || []) {
      const [px, py, w, h] = portao(p, t);
      const larga = R + 1.5;
      let [nx, ny] = [x - Math.max(px, Math.min(px + w, x)), y - Math.max(py, Math.min(py + h, y))];
      let d = Math.hypot(nx, ny);
      if (d >= larga) continue;
      let [qx, qy] = [x, y];
      if (d > 0.001) {
        [nx, ny] = [nx / d, ny / d];
        [qx, qy] = [x + nx * (larga - d), y + ny * (larga - d)];
      }
      if (d <= 0.001 || !cabe(c, qx, qy)) {
        const deitado = !!p[4]; // anda de lado: a saída é por cima ou por baixo
        [nx, ny] = deitado ? [0, y < py + h / 2 ? -1 : 1] : [x < px + w / 2 ? -1 : 1, 0];
        [qx, qy] = deitado ? [x, ny < 0 ? py - larga : py + h + larga] : [nx < 0 ? px - larga : px + w + larga, y];
      }
      [x, y] = [qx, qy];
      const contra = vx * nx + vy * ny;
      if (contra < 0) [vx, vy, quicou] = [vx - 1.72 * contra * nx, vy - 1.72 * contra * ny, quicou || contra < -18];
      if (contra > -40) [vx, vy] = [vx + nx * 26, vy + ny * 26];
    }
    if (quicou) bate.push(cam.length / 2);
    if (noCampo(c, x, y)) [ax, ay] = [x, y];
    else [x, y, vx, vy] = [ax, ay, -vx * 0.4, -vy * 0.4];
    for (const [sx, sy, w, h, fx, fy] of c.setas || []) if (x > sx && x < sx + w && y > sy && y < sy + h) [vx, vy] = [vx + fx * DT, vy + fy * DT];
    v = Math.hypot(vx, vy);
    const freia = (naAreia(c, x, y) ? 250 + v * 2.4 : 34 + v * 0.62) * DT;
    if (v > 0) [vx, vy] = v > freia ? [vx - (vx / v) * freia, vy - (vy / v) * freia] : [0, 0];
    const d = Math.hypot(x - bx, y - by);
    if (d < B) {
      if (v < 165) {
        cam.push(bx, by);
        return { cam, bate, entrou: true, agua: false };
      }
      // Rápido demais: passa raspando e entorta um pouco.
      [vx, vy] = [vx * 0.992 + (bx - x) * 0.5, vy * 0.992 + (by - y) * 0.5];
    } else if (d < B + 5 && v < 60) [vx, vy] = [vx + ((bx - x) / d) * 90 * DT, vy + ((by - y) / d) * 90 * DT];
    const agua = dentroDe(c.agua, x, y);
    if (n % CADA === 0 || agua) cam.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
    if (agua) return { cam, bate, entrou: false, agua: true };
    const empurra = (c.setas || []).some(([sx, sy, w, h]) => x > sx && x < sx + w && y > sy && y < sy + h);
    if (Math.hypot(vx, vy) < 1.5 && !empurra) {
      vx = vy = 0;
      // Parada no caminho de uma pá ou de um portão, ela ainda pode levar um empurrão: só acaba longe deles.
      const perto = (c.moinhos || []).some(([mx, my, r]) => Math.hypot(x - mx, y - my) < r + R + 3) || (c.portas || []).some(([px, py, w, h, dx, dy]) => Math.abs(x - px) < w / 2 + Math.abs(dx) + R + 3 && Math.abs(y - py) < h / 2 + Math.abs(dy) + R + 3);
      if (!perto || n > 240 * 5) break;
    }
  }
  cam.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
  return { cam, bate, entrou: false, agua: false };
}
