// A conta da bola do minigolfe. O servidor calcula a tacada inteira de uma vez e manda o caminho pronto; o app só
// mostra. O que se mexe (moinho, portão, bola de neve, alçapão...) depende só da hora, igual para todos.
// Os campos, e o que cada peça deles quer dizer, estão em golfe-campos.js.

export const GOLFE = { largura: 320, altura: 200, bola: 4, buraco: 7, forca: 330, limite: 10, dura: 100_000 };

const PULO = 84; // com que força a rampa joga a bola para cima
const PESO = 400; // e com que força ela cai de volta
const BAIXO = 4; // acima disto a bola passa por cima dos blocos e do que se mexe
const LADOS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // para onde a rampa aponta: direita, baixo, esquerda, cima
const CANO = 6.5; // a boca do cano e do portal

const naElipse = (x, y) => ([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
const noRetangulo = (x, y) => ([a, b, w, h]) => x > a && x < a + w && y > b && y < b + h;
const noPoligono = (p, x, y) => {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  return d;
};
const algum = (l, x, y) => !!l && l.some((p) => noPoligono(p, x, y));

export const naAreia = (c, x, y) => !!c.areia?.some(naElipse(x, y));
const noGelo = (c, x, y) => !!c.liso || algum(c.gelo, x, y);
const noDisco = (c, x, y) => c.discos?.find(([dx, dy, r]) => (x - dx) ** 2 + (y - dy) ** 2 < r * r);
// Água, lava, chocolate ou o nada do espaço. Pontes e discos passam por cima dos rios, não das poças.
export const molhado = (c, x, y) => !!c.agua?.some(naElipse(x, y)) || (algum(c.rios, x, y) && !algum(c.pontes, x, y) && !noDisco(c, x, y));

// ---------- o que se mexe, numa hora t (ms) ----------

const VOLTA = Math.PI * 2;
// As pás do moinho: cada uma é um segmento.
export const pas = ([x, y, r, v], t) => {
  const a = ((t / 1000) * v * VOLTA) % VOLTA;
  return [0, 1].map((k) => {
    const [c, s] = [Math.cos(a + (k * Math.PI) / 2) * r, Math.sin(a + (k * Math.PI) / 2) * r];
    return [x - c, y - s, x + c, y + s];
  });
};
export const portao = ([x, y, w, h, dx, dy, T], t) => {
  const k = Math.sin(((t / 1000 / T) % 1) * VOLTA);
  return [x + dx * k - w / 2, y + dy * k - h / 2, w, h];
};
// A bola que rola: vai e vem ou, com volta, dá voltas em torno do ponto.
export const rolante = ([x, y, , dx, dy, T, volta, fase = 0], t) => {
  const a = ((t / 1000 / T + fase) % 1) * VOLTA;
  return [x + dx * (volta ? Math.cos(a) : Math.sin(a)), y + dy * Math.sin(a)];
};
// O alçapão: 0 fechado, entre 0 e 1 tremendo (vai abrir), 1 aberto.
export const alcapao = ([, , , , T, fase = 0], t) => {
  const k = (t / 1000 / T + fase) % 1;
  return k < 0.42 ? 0 : k < 0.6 ? (k - 0.42) / 0.181 : 1;
};

// ---------- as paredes ----------

const lados = (p) =>
  p.map(([x1, y1], i) => {
    const [x2, y2] = p[(i + 1) % p.length];
    const [dx, dy] = [x2 - x1, y2 - y1];
    return { x1, y1, dx, dy, q: dx * dx + dy * dy, a: Math.min(x1, x2) - 6, b: Math.max(x1, x2) + 6, c: Math.min(y1, y2) - 6, d: Math.max(y1, y2) + 6 };
  });
const fixos = new Map();
const paredes = (c) => {
  if (!fixos.has(c)) fixos.set(c, { borda: c.aberto ? [] : lados(c.borda), blocos: (c.blocos || []).flatMap(lados) });
  return fixos.get(c);
};

// Dentro do gramado? (para não perder a bola do lado de fora numa quina)
export const naBorda = (c, x, y) => noPoligono(c.borda, x, y);
export const noCampo = (c, x, y) => naBorda(c, x, y) && !algum(c.blocos, x, y);

// Quanto falta da parede até o ponto.
export const daParede = ({ x1, y1, dx, dy, q }, x, y) => {
  const k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / q));
  return Math.hypot(x - x1 - dx * k, y - y1 - dy * k);
};
export const ateBorda = (c, x, y) => Math.min(...lados(c.borda).map((s) => daParede(s, x, y)));
// A bola inteira cabe aqui, sem entrar em parede?
const cabe = (c, x, y) => {
  const { borda, blocos } = paredes(c);
  return noCampo(c, x, y) && [borda, blocos].every((l) => l.every((s) => daParede(s, x, y) > GOLFE.bola - 0.6));
};

const DT = 1 / 240;
const CADA = 8; // guarda um ponto a cada tantos passos: 30 por segundo
const arredonda = (v) => Math.round(v * 10) / 10;

// A tacada inteira. Devolve:
//   cam: [x, y, x, y…], 30 pontos por segundo. alto: a altura em cada ponto, só quando a bola voou.
//   some: [[de, até]…], os pontos em que ela está dentro de um cano.
//   fatos: [[ponto, qual]…], para os sons: b quicou, m mola, r levou uma bolada, v voou, c caiu no chão, t entrou no cano.
//   entrou: acertou o buraco. caiu: 'agua', 'alcapao' ou ''.
export function tacada(c, x, y, vx, vy, t0) {
  const { bola: R, buraco: B } = GOLFE;
  const { borda, blocos } = paredes(c);
  const cam = [arredonda(x), arredonda(y)];
  const alto = [0];
  const fatos = [];
  const some = [];
  const [bx, by] = c.buraco;
  const portais = (c.portais || []).flatMap(([a, b, d, e]) => [[a, b, d, e], [d, e, a, b]]);
  let [ax, ay] = [x, y]; // o último lugar bom
  let [z, vz, voou] = [0, 0, false];
  let espera = 0; // passos que faltam dentro do cano
  let livre = portais.find(([a, b]) => Math.hypot(x - a, y - b) < CANO + 2) || null; // acabou de sair deste portal: não entra de novo
  let quieta = 0;
  const fim = (entrou, caiu) => ({ cam, ...(voou && { alto }), ...(some.length && { some }), fatos, entrou, caiu });
  const ponto = () => {
    cam.push(arredonda(x), arredonda(y));
    alto.push(Math.round(z));
  };
  const fato = (qual) => {
    const k = cam.length / 2;
    if (!fatos.some(([a, b]) => a === k && b === qual)) fatos.push([k, qual]);
  };

  for (let n = 1; n < 240 * 12; n++) {
    if (espera) {
      if (!--espera) some.at(-1)[1] = cam.length / 2;
      if (n % CADA === 0) ponto();
      continue;
    }
    const [antesX, antesY] = [x, y];
    x += vx * DT;
    y += vy * DT;
    if (z > 0 || vz > 0) {
      vz -= PESO * (c.leve || 1) * DT;
      z += vz * DT;
      // Caiu em cima de um bloco: segue por cima dele até a beirada.
      if (z < BAIXO + 0.1 && z > BAIXO - 1 && algum(c.blocos, x, y)) [z, vz] = [BAIXO + 0.1, 0];
      if (z <= 0) {
        if (vz < -50) {
          fato('c');
          [vx, vy, z, vz] = [vx * 0.78, vy * 0.78, 0, -vz * 0.28];
        } else [z, vz] = [0, 0];
      }
    }
    const chao = z <= 0;
    const passa = z > BAIXO;
    const t = t0 + n * DT * 1000;
    let quicou = false;
    // Tira a bola de dentro do que ela encostou e devolve a velocidade. nx, ny: para onde é o lado de fora.
    const quicar = (nx, ny, falta, volta, ux = 0, uy = 0) => {
      x += nx * falta;
      y += ny * falta;
      const contra = (vx - ux) * nx + (vy - uy) * ny;
      if (contra < 0) [vx, vy] = [vx - volta * contra * nx, vy - volta * contra * ny];
      return contra;
    };
    const parede = (s) => {
      if (x < s.a || x > s.b || y < s.c || y > s.d) return;
      const k = Math.max(0, Math.min(1, ((x - s.x1) * s.dx + (y - s.y1) * s.dy) / s.q));
      const [nx, ny] = [x - s.x1 - s.dx * k, y - s.y1 - s.dy * k];
      const d = Math.hypot(nx, ny) || 0.001;
      if (d < R && quicar(nx / d, ny / d, R - d, 1.74) < -18) quicou = true;
    };
    borda.forEach(parede);
    if (!passa) {
      blocos.forEach(parede);
      for (const m of c.moinhos || []) {
        if (Math.hypot(x - m[0], y - m[1]) > m[2] + R + 2) continue;
        for (const [x1, y1, x2, y2] of pas(m, t)) {
          const [dx, dy] = [x2 - x1, y2 - y1];
          const k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
          let [nx, ny] = [x - x1 - dx * k, y - y1 - dy * k];
          const d = Math.hypot(nx, ny) || 0.001;
          if (d >= R + 1.5) continue;
          [nx, ny] = [nx / d, ny / d];
          const contra = quicar(nx, ny, R + 1.5 - d, 1.72);
          if (contra < -18) quicou = true;
          // A pá também empurra quem está parado.
          if (contra > -40) [vx, vy] = [vx + nx * 26, vy + ny * 26];
        }
      }
      // O portão é maciço. Se ele aperta a bola contra a parede, ela escapa pelo lado em vez de ficar presa.
      for (const p of c.portas || []) {
        const [px, py, w, h] = portao(p, t);
        const larga = R + 1.5;
        let [nx, ny] = [x - Math.max(px, Math.min(px + w, x)), y - Math.max(py, Math.min(py + h, y))];
        const d = Math.hypot(nx, ny);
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
        const contra = quicar(nx, ny, 0, 1.72);
        if (contra < -18) quicou = true;
        if (contra > -40) [vx, vy] = [vx + nx * 26, vy + ny * 26];
      }
      for (const o of c.rolantes || []) {
        const [ox, oy] = rolante(o, t);
        const d = Math.hypot(x - ox, y - oy) || 0.001;
        if (d >= o[2] + R) continue;
        const [px, py] = rolante(o, t - 4);
        const contra = quicar((x - ox) / d, (y - oy) / d, o[2] + R - d, 1.7, (ox - px) * 250, (oy - py) * 250);
        if (contra < -18) fato('r');
      }
      for (const [mx, my, r] of c.molas || []) {
        const d = Math.hypot(x - mx, y - my) || 0.001;
        if (d >= r + R) continue;
        const [nx, ny] = [(x - mx) / d, (y - my) / d];
        const contra = quicar(nx, ny, r + R - d, 1);
        if (contra > -8) continue;
        const sai = Math.max(150, -contra * 0.95);
        [vx, vy] = [vx + nx * sai, vy + ny * sai];
        fato('m');
      }
    }
    if (quicou) fato('b');
    // Escapou por uma quina: volta para o último lugar bom.
    if (c.aberto ? passa || !algum(c.blocos, x, y) : passa ? naBorda(c, x, y) : noCampo(c, x, y)) [ax, ay] = [x, y];
    else [x, y, vx, vy] = [ax, ay, -vx * 0.4, -vy * 0.4];

    for (const [mx, my, r, f] of c.morros || []) {
      const d = Math.hypot(x - mx, y - my);
      if (d >= r || d < 0.01) continue;
      const k = (Math.sin((d / r) * Math.PI) * f * DT) / d;
      [vx, vy] = [vx + (x - mx) * k, vy + (y - my) * k];
    }

    if (chao) {
      for (const [rx, ry, w, h, lado] of c.rampas || []) {
        const [dx, dy] = LADOS[lado];
        // O meio da beirada alta, quanto a bola passou dela e quanto está para o lado.
        const [ex, ey] = [rx + w / 2 + (dx * w) / 2, ry + h / 2 + (dy * h) / 2];
        const passou = (x - ex) * dx + (y - ey) * dy;
        const foi = (antesX - ex) * dx + (antesY - ey) * dy;
        const [fundo, larga] = dx ? [w, h] : [h, w];
        const desvio = Math.abs((x - ex) * dy + (y - ey) * dx);
        const v = vx * dx + vy * dy;
        if (desvio > larga / 2) continue;
        if (passou <= 0 && passou > -fundo) [vx, vy] = [vx - dx * 200 * DT, vy - dy * 200 * DT];
        else if (passou > 0 && foi <= 0 && v > 0) {
          [z, vz, voou] = [0.2, PULO, true];
          fato('v');
        } else if (passou > 0 && passou < R && v < 0) {
          // Pela frente a rampa é uma parede.
          if (v < -18) fato('b');
          quicar(dx, dy, R - passou, 1.6);
        }
      }
    }

    if (chao && !vz) {
      for (const [sx, sy, w, h, fx, fy] of c.setas || []) if (x > sx && x < sx + w && y > sy && y < sy + h) [vx, vy] = [vx + fx * DT, vy + fy * DT];
      const disco = noDisco(c, x, y);
      if (disco) {
        // Em cima do disco ela é levada junto, e aos poucos escorrega para fora.
        const w = disco[3] * VOLTA;
        const k = 1.5 * DT;
        [vx, vy] = [vx + (-w * (y - disco[1]) - vx) * k, vy + (w * (x - disco[0]) - vy) * k];
      } else {
        const v = Math.hypot(vx, vy);
        const freia = (naAreia(c, x, y) ? 250 + v * 2.4 : noGelo(c, x, y) ? 13 + v * 0.26 : 34 + v * 0.62) * DT;
        if (v > 0) [vx, vy] = v > freia ? [vx - (vx / v) * freia, vy - (vy / v) * freia] : [0, 0];
      }

      const d = Math.hypot(x - bx, y - by);
      if (d < B) {
        if (Math.hypot(vx, vy) < 165) {
          cam.push(bx, by);
          alto.push(0);
          return fim(true, '');
        }
        // Rápido demais: passa raspando e entorta um pouco.
        [vx, vy] = [vx * 0.992 + (bx - x) * 0.5, vy * 0.992 + (by - y) * 0.5];
      } else if (d < B + 5 && Math.hypot(vx, vy) < 60) [vx, vy] = [vx + ((bx - x) / d) * 90 * DT, vy + ((by - y) / d) * 90 * DT];

      for (const [ex, ey, sx, sy, ang, forca, salta] of c.canos || []) {
        if (Math.hypot(x - ex, y - ey) >= CANO) continue;
        const v = Math.max(forca || 120, salta ? 0 : Math.min(230, Math.hypot(vx, vy) * 0.9));
        const a = (ang * Math.PI) / 180;
        fato('t');
        some.push([cam.length / 2 - 1, 0]);
        [x, y, ax, ay, vx, vy, espera] = [sx, sy, sx, sy, Math.cos(a) * v, Math.sin(a) * v, 96];
        if (salta) [z, vz, voou] = [0.2, PULO * salta, true];
        break;
      }
      if (livre && Math.hypot(x - livre[0], y - livre[1]) > CANO + 2) livre = null;
      for (const p of portais) {
        if (espera || p === livre || Math.hypot(x - p[0], y - p[1]) >= CANO) continue;
        const v = Math.hypot(vx, vy) || 1;
        const k = Math.max(1, 70 / v); // sai com força para não ficar parada na boca
        fato('t');
        some.push([cam.length / 2 - 1, 0]);
        [x, y, ax, ay, vx, vy, espera] = [p[2], p[3], p[2], p[3], vx * k, vy * k, 40];
        livre = portais.find(([a, b]) => a === p[2] && b === p[3]);
        break;
      }
      if (espera) continue;
    }

    const caiu = z > 0 ? '' : molhado(c, arredonda(x), arredonda(y)) || (c.aberto && !naBorda(c, x, y)) ? 'agua' : c.alcapoes?.some((a) => noRetangulo(x, y)(a) && alcapao(a, t) === 1) ? 'alcapao' : '';
    if (n % CADA === 0 || caiu) ponto();
    if (caiu) return fim(false, caiu);

    // Parou de vez? Na virada de uma subida ela também fica lenta, mas só por um instante.
    quieta = z <= 0 && Math.hypot(vx, vy) < 1.5 ? quieta + 1 : 0;
    if (quieta > 24) {
      // Parada no caminho do que se mexe, ela ainda pode levar um empurrão (ou cair): só acaba longe deles.
      const perto =
        c.moinhos?.some(([mx, my, r]) => Math.hypot(x - mx, y - my) < r + R + 3) ||
        c.portas?.some(([px, py, w, h, dx, dy]) => Math.abs(x - px) < w / 2 + Math.abs(dx) + R + 3 && Math.abs(y - py) < h / 2 + Math.abs(dy) + R + 3) ||
        c.rolantes?.some(([ox, oy, r, dx, dy]) => Math.abs(x - ox) < Math.abs(dx) + r + R + 2 && Math.abs(y - oy) < Math.abs(dy) + r + R + 2) ||
        c.alcapoes?.some(noRetangulo(x, y));
      if (!perto || n > 240 * 5) break;
    }
  }
  z = 0;
  ponto();
  return fim(false, '');
}
