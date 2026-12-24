// Cobrinha (cozinha), guerra de tinta (ateliê) e rastro (estúdio): o desenho de cada mundo. Quem decide o que
// acontece é o servidor (server/arena.js), que manda a cada passo só o que mudou.
import { Arcade, folha, mistura } from './arcade.js';
import { bip } from './comum.js';
import { COBRA, CORES_ARENA, RASTRO, TINTA } from './regras.js';

const teclas = (t) => `<span class="so-teclado">${t}</span>`;
const dedo = (t) => `<span class="so-toque">${t}</span>`;

// ---------- cobrinha: uma toalha xadrez, frutas e gente comprida ----------

const Q = 35; // o lado de uma casa, em pontinhos da tela

const FRUTAS = [
  (c) => { // morango
    c.fillStyle = '#e5383b';
    c.beginPath();
    c.moveTo(0, 13);
    c.bezierCurveTo(-15, 3, -13, -9, -5, -9);
    c.quadraticCurveTo(0, -9, 0, -7);
    c.quadraticCurveTo(0, -9, 5, -9);
    c.bezierCurveTo(13, -9, 15, 3, 0, 13);
    c.fill();
    c.fillStyle = '#ffe3a3';
    for (const [x, y] of [[-5, -2], [0, 1], [5, -2], [-3, 5], [3, 5]]) c.fillRect(x - 0.9, y - 1.3, 1.8, 2.6);
    c.fillStyle = '#3f9a48';
    c.beginPath();
    c.moveTo(-8, -10); c.lineTo(0, -6); c.lineTo(8, -10); c.lineTo(3, -12); c.lineTo(0, -16); c.lineTo(-3, -12);
    c.fill();
  },
  (c) => { // banana
    c.fillStyle = '#ffcf33';
    c.beginPath();
    c.moveTo(-12, -7);
    c.quadraticCurveTo(-8, 13, 13, 6);
    c.quadraticCurveTo(14, 9, 12, 11);
    c.quadraticCurveTo(-13, 18, -15, -7);
    c.closePath();
    c.fill();
    c.fillStyle = '#7a5a1e';
    c.fillRect(-16, -11, 5, 5);
    c.fillRect(11.500, 6, 3.500, 4);
  },
  (c) => { // uva
    c.strokeStyle = '#5b8a3a';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, -9); c.lineTo(2, -15);
    c.stroke();
    for (const [x, y] of [[-7, -6], [0, -7], [7, -6], [-3.500, 0], [3.500, 0], [0, 7]]) {
      c.fillStyle = '#7b4bc9';
      c.beginPath(); c.arc(x, y, 5, 0, 6.29); c.fill();
      c.fillStyle = 'rgba(255,255,255,.45)';
      c.beginPath(); c.arc(x - 1.5, y - 1.7, 1.4, 0, 6.29); c.fill();
    }
  },
  (c) => { // kiwi
    c.fillStyle = '#7c5a34';
    c.beginPath(); c.arc(0, 0, 12.500, 0, 6.29); c.fill();
    c.fillStyle = '#8ccf4d';
    c.beginPath(); c.arc(0, 0, 10, 0, 6.29); c.fill();
    c.fillStyle = '#eef7d8';
    c.beginPath(); c.arc(0, 0, 3.600, 0, 6.29); c.fill();
    c.fillStyle = '#26321a';
    for (let k = 0; k < 9; k++) c.fillRect(Math.cos(k * 0.7) * 6 - 0.8, Math.sin(k * 0.7) * 6 - 0.8, 1.7, 1.7);
  },
  (c) => { // melancia: vale quatro
    c.fillStyle = '#2f8a44';
    c.beginPath(); c.arc(0, -5, 17, 0, Math.PI); c.fill();
    c.fillStyle = '#e9f6d6';
    c.beginPath(); c.arc(0, -5, 14, 0, Math.PI); c.fill();
    c.fillStyle = '#ff4d5e';
    c.beginPath(); c.arc(0, -5, 12, 0, Math.PI); c.fill();
    c.fillStyle = '#2b1518';
    for (const [x, y] of [[-6, -1], [0, 1], [6, -1], [-2.500, 4], [3, 4]]) c.fillRect(x - 1, y - 1.5, 2, 3);
  },
  (c) => { // migalha
    c.fillStyle = '#b77a3c';
    c.beginPath(); c.arc(-2, 1, 4.500, 0, 6.29); c.arc(3.500, -1, 3.400, 0, 6.29); c.arc(2, 4, 2.800, 0, 6.29); c.fill();
  },
];

// Com o jogo parado, a tela mostra uma cena pronta, como nos fliperamas.
const andar = (x, y, passos) => {
  const c = [];
  for (const [dx, dy, n] of passos) for (let k = 0; k < n; k++) c.push((y += dy) * COBRA.cols + (x += dx));
  return c.reverse();
};
const VITRINE = {
  cobras: [
    { viva: true, c: andar(2, 14, [[1, 0, 6], [0, -1, 5], [1, 0, 4]]) },
    { viva: true, c: andar(29, 5, [[-1, 0, 7], [0, 1, 3], [-1, 0, 3]]) },
    { viva: true, c: andar(5, 3, [[1, 0, 9], [0, 1, 1]]) },
    { viva: true, c: andar(27, 17, [[-1, 0, 5], [0, -1, 4]]) },
  ],
  frutas: [[9 * COBRA.cols + 16, 4], [5 * COBRA.cols + 19, 0], [16 * COBRA.cols + 15, 1], [3 * COBRA.cols + 24, 2], [13 * COBRA.cols + 28, 3], [7 * COBRA.cols + 4, 0]],
};

export class Cobrinha extends Arcade {
  constructor(casa) {
    super(casa, {
      id: 'cobrinha', nome: 'cobrinha', largura: COBRA.cols * Q, altura: COBRA.lins * Q, inicio: { cobras: [], frutas: [] },
      dica: 'De 2 a 6 jogadores; os pinguins completam. Dois minutos para comer mais que os outros. Quem bate volta, mas deixa migalhas.',
      como: `${teclas('<kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> viram a cobra.')}${dedo('Deslize o dedo na tela para virar.')} Fazer alguém bater em você vale ${COBRA.bote} pontos.`,
    });
    this.tic = 0;
    this.toalha();
  }

  toalha() {
    const [f, c] = folha(this.largura, this.altura);
    c.fillStyle = '#f6ead3';
    c.fillRect(0, 0, f.width, f.height);
    c.fillStyle = 'rgba(214, 92, 72, 0.13)';
    for (let x = 0; x < COBRA.cols; x += 2) c.fillRect(x * Q, 0, Q, f.height);
    for (let y = 0; y < COBRA.lins; y += 2) c.fillRect(0, y * Q, f.width, Q);
    c.strokeStyle = 'rgba(160, 90, 60, 0.05)';
    for (let k = 0; k < f.width; k += 5) {
      c.beginPath(); c.moveTo(k, 0); c.lineTo(k, f.height); c.stroke();
    }
    this.fundo = f;
    this.figuras = FRUTAS.map((d) => {
      const [g, x] = folha(80, 80);
      x.scale(2, 2);
      x.translate(20, 20);
      x.shadowColor = 'rgba(90, 40, 20, 0.35)';
      x.shadowBlur = 4;
      x.shadowOffsetY = 3;
      d(x);
      return g;
    });
  }

  aoEstado() {
    this.tic = performance.now();
  }

  aoTique(m) {
    if (m.ev !== 't') return;
    this.tic = performance.now();
    const { cobras } = this.e;
    const som = this.casa.aberto() && this.casa.som();
    for (const [i, x, n] of m.m) {
      const s = cobras[i];
      if (!s) continue;
      s.c.unshift(x);
      s.rabo = s.c[n]; // a casa que o rabo acabou de deixar
      s.c.length = n;
    }
    for (const [i, x, t] of m.come || []) {
      const [px, py] = this.centro(x);
      this.soltar(px, py, ['#e5383b', '#ffcf33', '#7b4bc9', '#8ccf4d', '#ff4d5e', '#b77a3c'][t], t === 5 ? 4 : 9, 150);
      if (t === 4) this.subir(px, py, '+4');
      if (i === this.lado) bip(som, t === 5 ? 420 : 520, 0.07, { ate: t === 4 ? 1200 : 780, tipo: 'triangle', vol: 0.11 });
    }
    for (const [i, por] of m.morre || []) {
      const s = cobras[i];
      const [px, py] = this.centro(s.c[0]);
      this.soltar(px, py, CORES_ARENA[i], 26, 260);
      if (por !== i) this.subir(px, py, `+${COBRA.bote}`, CORES_ARENA[por]);
      Object.assign(s, { viva: false, c: [] });
      if (i === this.lado) bip(som, 300, 0.35, { ate: 80, tipo: 'sawtooth', vol: 0.08 });
      else if (por === this.lado) bip(som, 660, 0.18, { ate: 990, tipo: 'triangle', vol: 0.12 });
    }
    for (const [i, c, d] of m.nasce || []) {
      cobras[i] = { c, d, viva: true, novinha: this.casa.agora() + 1800 };
      if (i === this.lado) this.virou = undefined;
    }
    if (m.f) this.e.frutas = m.f;
  }

  // A mesma direção pode valer de novo depois de outra virada: não dá para guardar só a última.
  virar(d) {
    this.virou = undefined;
    super.virar(d);
  }

  centro(i) {
    return [((i % COBRA.cols) + 0.5) * Q, (Math.floor(i / COBRA.cols) + 0.5) * Q];
  }

  desenhar(c, agora, dt) {
    c.drawImage(this.fundo, 0, 0);
    const { e } = this;
    const mesa = e.fase === 'mesa';
    for (const [i, t] of mesa ? VITRINE.frutas : e.frutas) {
      const [x, y] = this.centro(i);
      const k = t === 5 ? 1 : 1.12 + Math.sin(agora / 260 + i) * 0.05;
      c.drawImage(this.figuras[t], x - 20 * k, y - 20 * k, 40 * k, 40 * k);
    }
    const p = this.correndo ? Math.min(1, (performance.now() - this.tic) / COBRA.tique) : 1;
    (mesa ? VITRINE.cobras : e.cobras).forEach((s, i) => s?.viva && s.c.length && this.cobra(c, s, i, p, agora));
    this.efeitos(c, dt);
    if (this.jogando) this.marcarTempo(c);
    const eu = e.cobras[this.lado];
    if (this.jogando && !this.correndo && eu?.c.length) this.apontar(c, ...this.centro(eu.c[0]), agora);
  }

  cobra(c, s, i, p, agora) {
    const { cols, lins } = COBRA;
    // Desdobra a volta pelas bordas: os pontos saem em linha contínua, mesmo passando de um lado para o outro.
    const casas = s.rabo === undefined ? s.c : [...s.c, s.rabo];
    const pts = [];
    let [x, y] = [s.c[0] % cols, Math.floor(s.c[0] / cols)];
    pts.push([x, y]);
    for (let k = 1; k < casas.length; k++) {
      let [dx, dy] = [(casas[k] % cols) - (casas[k - 1] % cols), Math.floor(casas[k] / cols) - Math.floor(casas[k - 1] / cols)];
      if (Math.abs(dx) > 1) dx -= Math.sign(dx) * cols;
      if (Math.abs(dy) > 1) dy -= Math.sign(dy) * lins;
      [x, y] = [x + dx, y + dy];
      pts.push([x, y]);
    }
    const [h, v] = [pts[0], pts[1] || pts[0]];
    const [ang, cabeca] = [Math.atan2(h[1] - v[1], h[0] - v[0]), [v[0] + (h[0] - v[0]) * p, v[1] + (h[1] - v[1]) * p]];
    pts[0] = cabeca;
    if (s.rabo !== undefined && pts.length > 2) {
      const [a, b] = [pts.at(-2), pts.at(-1)];
      pts[pts.length - 1] = [b[0] + (a[0] - b[0]) * p, b[1] + (a[1] - b[1]) * p];
    }
    const cor = CORES_ARENA[i];
    const novinha = this.casa.agora() < s.novinha;
    const [xs, ys] = [pts.map((k) => k[0]), pts.map((k) => k[1])];
    for (const ox of [0, cols, -cols]) for (const oy of [0, lins, -lins]) {
      if (Math.max(...xs) + ox < -1 || Math.min(...xs) + ox > cols || Math.max(...ys) + oy < -1 || Math.min(...ys) + oy > lins) continue;
      c.save();
      c.translate((ox + 0.5) * Q, (oy + 0.5) * Q);
      if (novinha) c.globalAlpha = 0.55 + Math.sin(agora / 70) * 0.25;
      c.lineCap = c.lineJoin = 'round';
      const risco = (larg, tinta, tracos = []) => {
        c.beginPath();
        pts.forEach(([a, b], k) => (k ? c.lineTo(a * Q, b * Q) : c.moveTo(a * Q, b * Q)));
        c.setLineDash(tracos);
        c.lineWidth = larg;
        c.strokeStyle = tinta;
        c.stroke();
        c.setLineDash([]);
      };
      c.translate(0, 4);
      risco(26, 'rgba(90, 45, 25, 0.22)');
      c.translate(0, -4);
      risco(28, mistura(cor, '#1b1020', 0.45));
      risco(22, cor);
      risco(9, mistura(cor, '#ffffff', 0.42), [0.1, 17]);
      // A cabeça olha para onde vai.
      c.translate(cabeca[0] * Q, cabeca[1] * Q);
      c.rotate(ang);
      if (Math.sin(agora / 300 + i * 2) > 0.55) {
        c.strokeStyle = '#d3263a';
        c.lineWidth = 3;
        c.beginPath(); c.moveTo(14, 0); c.lineTo(24, 0); c.moveTo(24, 0); c.lineTo(29, -4); c.moveTo(24, 0); c.lineTo(29, 4); c.stroke();
      }
      c.fillStyle = mistura(cor, '#1b1020', 0.45);
      c.beginPath(); c.ellipse(1, 0, 19, 17, 0, 0, 6.29); c.fill();
      c.fillStyle = cor;
      c.beginPath(); c.ellipse(1, 0, 16, 14, 0, 0, 6.29); c.fill();
      for (const q of [-1, 1]) {
        c.fillStyle = '#fff';
        c.beginPath(); c.arc(6, q * 7.500, 5.200, 0, 6.29); c.fill();
        c.fillStyle = '#1a1420';
        c.beginPath(); c.arc(7.800, q * 7.500, 2.700, 0, 6.29); c.fill();
      }
      c.restore();
    }
    const [nx, ny] = [((cabeca[0] + cols) % cols + 0.5) * Q, ((cabeca[1] + lins) % lins + 0.5) * Q];
    if (this.e.fase !== 'mesa' && i !== this.lado) this.escrever(c, this.e.j[i]?.nome || '', Math.max(50, Math.min(this.largura - 50, nx)), ny < 50 ? ny + 34 : ny - 32, 18);
  }
}

// ---------- guerra de tinta ----------

const T = 40;
const NOMES_ITENS = ['Balde!', 'Rolo largo!', 'Rapidez!'];

export class GuerraDeTinta extends Arcade {
  constructor(casa) {
    super(casa, {
      id: 'tinta', nome: 'guerra de tinta', largura: TINTA.cols * T, altura: TINTA.lins * T, inicio: { chao: '', gente: [], itens: [] },
      dica: 'Para 4 jogadores; os pinguins completam. Pinte o chão inteiro da sua cor em 75 segundos, inclusive por cima dos outros.',
      como: `${teclas('<kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> viram.')}${dedo('Deslize o dedo na tela para virar.')} Pegue o balde, o rolo e o raio.`,
    });
    this.q('.ar-barra').hidden = false;
    this.lisa();
    this.tic = 0;
    // Quatro manchas de tinta para a tela parada.
    [[4, 4], [23, 4], [5, 13], [22, 12]].forEach(([x, y], dono) => {
      for (let k = 0; k < TINTA.cols * TINTA.lins; k++) {
        const [dx, dy] = [(k % TINTA.cols) - x, Math.floor(k / TINTA.cols) - y];
        if (Math.hypot(dx, dy * 1.2) < 4.4 + Math.sin(Math.atan2(dy, dx) * 5 + dono) * 1.3) this.pincelar(k, dono);
      }
    });
  }

  lisa() {
    const { cols, muros } = TINTA;
    [this.fundo, this.f] = folha(this.largura, this.altura);
    [this.cima, this.g] = folha(this.largura, this.altura);
    const g = this.g;
    // Os móveis cobertos com lona, por cima da tinta.
    for (const m of muros) {
      const [x, y] = [(m % cols) * T, Math.floor(m / cols) * T];
      g.fillStyle = 'rgba(40, 30, 50, 0.28)';
      g.fillRect(x + 4, y + 8, T, T);
    }
    for (const m of muros) {
      const [x, y] = [(m % cols) * T, Math.floor(m / cols) * T];
      g.fillStyle = '#8a5f3c';
      g.fillRect(x, y, T, T);
      g.fillStyle = '#b98354';
      g.fillRect(x, y, T, T - 9);
      g.fillStyle = 'rgba(255, 255, 255, 0.16)';
      g.fillRect(x, y + 3, T, 3);
      g.fillStyle = 'rgba(80, 45, 20, 0.22)';
      g.fillRect(x + T / 2 - 1, y, 2, T - 9);
    }
    this.limparChao();
  }

  limparChao() {
    const c = this.f;
    c.fillStyle = '#efe9dc';
    c.fillRect(0, 0, this.largura, this.altura);
    c.fillStyle = 'rgba(120, 100, 80, 0.07)';
    for (let y = 0; y < TINTA.lins; y++) for (let x = 0; x < TINTA.cols; x++) if ((x + y) % 2) c.fillRect(x * T, y * T, T, T);
  }

  // Cada casa pintada passa um pouco da borda, com uns pingos: de perto, parece tinta de verdade.
  pincelar(i, dono) {
    const c = this.f;
    const [x, y] = [(i % TINTA.cols) * T, Math.floor(i / TINTA.cols) * T];
    const cor = CORES_ARENA[dono];
    c.fillStyle = cor;
    c.beginPath();
    c.roundRect(x - 4, y - 4, T + 8, T + 8, 14);
    c.fill();
    if ((i * 7) % 5 < 2) {
      const a = i * 2.4;
      c.beginPath();
      c.arc(x + T / 2 + Math.cos(a) * T * 0.7, y + T / 2 + Math.sin(a) * T * 0.7, 4 + (i % 4), 0, 6.29);
      c.fill();
    }
    c.fillStyle = 'rgba(255, 255, 255, 0.13)';
    c.beginPath();
    c.ellipse(x + T * (0.3 + ((i * 3) % 5) / 12), y + T * (0.3 + ((i * 5) % 7) / 16), 8, 3, 0.4, 0, 6.29);
    c.fill();
  }

  aoEstado() {
    const { chao, gente } = this.e;
    this.tic = performance.now();
    if (chao === this.pintado || (!chao && !this.pintado)) return;
    this.pintado = chao;
    this.dono = [...chao];
    this.limparChao();
    this.dono.forEach((d, i) => d !== '.' && this.pincelar(i, Number(d)));
    this.onde = gente.map((g) => [g.i, g.i, 0]);
    this.medir();
  }

  aoTique(m) {
    if (m.ev !== 't' || !this.dono) return;
    this.tic = performance.now();
    this.pintado = null;
    const som = this.casa.aberto() && this.casa.som();
    for (let k = 0; k < (m.t?.length || 0); k += 2) {
      this.dono[m.t[k]] = String(m.t[k + 1]);
      this.pincelar(m.t[k], m.t[k + 1]);
    }
    for (let k = 0; k < m.g.length; k += 2) {
      const o = this.onde[k / 2];
      if (o) this.onde[k / 2] = [o[1], m.g[k], m.g[k + 1]];
    }
    for (const [i, x, t] of m.pegou || []) {
      const [px, py] = this.centro(x);
      this.subir(px, py, NOMES_ITENS[t], '#fff');
      this.soltar(px, py, CORES_ARENA[i], t === 0 ? 34 : 14, t === 0 ? 340 : 190);
      if (i === this.lado) bip(som, 440, 0.16, { ate: 990, tipo: 'triangle', vol: 0.12 });
      else if (t === 0) bip(som, 200, 0.12, { ate: 110, tipo: 'triangle', vol: 0.08 });
    }
    if (m.it) this.e.itens = m.it;
    if (m.t) this.medir();
  }

  // Quanto cada cor tem do chão, na barra embaixo da tela e do lado de cada nome.
  medir() {
    const n = [0, 0, 0, 0];
    for (const d of this.dono) if (d !== '.') n[d]++;
    this.partes = n;
    const total = TINTA.cols * TINTA.lins - TINTA.muros.length;
    const barra = this.q('.ar-barra');
    if (!barra.children.length) barra.innerHTML = CORES_ARENA.slice(0, 4).map((c) => `<i style="background:${c}"></i>`).join('');
    n.forEach((v, i) => (barra.children[i].style.flexGrow = v));
    barra.style.setProperty('--resto', total - n.reduce((a, b) => a + b, 0));
    this.painel.querySelectorAll('.ms-lugar b').forEach((b, i) => (b.textContent = `${Math.round((n[i] / total) * 100)}%`));
  }

  conta(p) {
    const i = this.e.j.indexOf(p);
    return `${Math.round(((this.partes?.[i] ?? p.pontos) / (TINTA.cols * TINTA.lins - TINTA.muros.length)) * 100)}%`;
  }

  get unidade() {
    return '%';
  }

  noPodio(p, i) {
    return Math.round(((this.partes?.[i] ?? p.pontos) / (TINTA.cols * TINTA.lins - TINTA.muros.length)) * 100);
  }

  centro(i) {
    return [((i % TINTA.cols) + 0.5) * T, (Math.floor(i / TINTA.cols) + 0.5) * T];
  }

  desenhar(c, agora, dt) {
    c.drawImage(this.fundo, 0, 0);
    c.drawImage(this.cima, 0, 0);
    const { e } = this;
    for (const [i, t] of e.itens) this.item(c, ...this.centro(i), t, agora);
    const p = this.correndo ? Math.min(1, (performance.now() - this.tic) / TINTA.tique) : 1;
    if (this.jogando) (this.onde || []).forEach(([a, b, poder], i) => {
      const [[ax, ay], [bx, by]] = [this.centro(a), this.centro(b)];
      this.pintor(c, ax + (bx - ax) * p, ay + (by - ay) * p, i, poder, agora, a === b ? null : Math.atan2(by - ay, bx - ax));
    });
    this.efeitos(c, dt);
    if (this.jogando) this.marcarTempo(c);
    if (this.jogando && !this.correndo && this.onde?.[this.lado]) this.apontar(c, ...this.centro(this.onde[this.lado][1]), agora);
  }

  pintor(c, x, y, i, poder, agora, ang) {
    this.angs ||= [];
    if (ang !== null) this.angs[i] = ang;
    const a = this.angs[i] ?? (i % 2 ? Math.PI : 0);
    const cor = CORES_ARENA[i];
    c.save();
    c.translate(x, y);
    if (poder & 2) {
      c.globalAlpha = 0.35;
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(-Math.cos(a) * 20, -Math.sin(a) * 20, 14, 0, 6.29); c.fill();
      c.globalAlpha = 1;
    }
    c.fillStyle = 'rgba(30, 20, 40, 0.45)';
    c.beginPath(); c.ellipse(2, 8, 23, 20, 0, 0, 6.29); c.fill();
    c.rotate(a);
    // O rolo de pintura na frente (largo, quando pegou o item).
    const w = poder & 1 ? 54 : 24;
    c.fillStyle = '#5b6270';
    c.fillRect(12, -2.500, 12, 5);
    c.fillStyle = mistura(cor, '#1b1020', 0.3);
    c.beginPath(); c.roundRect(21, -w / 2, 11, w, 5); c.fill();
    c.fillStyle = mistura(cor, '#ffffff', 0.35);
    c.fillRect(23, -w / 2 + 3, 3, w - 6);
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(0, 0, 18.500, 0, 6.29); c.fill();
    c.fillStyle = mistura(cor, '#1b1020', 0.42); // mais escuro que a tinta dele, para não sumir no próprio chão
    c.beginPath(); c.arc(0, 0, 15, 0, 6.29); c.fill();
    for (const q of [-1, 1]) {
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(6, q * 6, 4.600, 0, 6.29); c.fill();
      c.fillStyle = '#1a1420';
      c.beginPath(); c.arc(7.500, q * 6, 2.400, 0, 6.29); c.fill();
    }
    c.restore();
    const nome = i === this.lado ? '' : this.e.j[i]?.nome;
    if (nome) this.escrever(c, nome, Math.max(46, Math.min(this.largura - 46, x)), y < 56 ? y + 36 : y - 34, 18);
  }

  item(c, x, y, t, agora) {
    c.save();
    c.translate(x, y + Math.sin(agora / 220 + x) * 3);
    c.fillStyle = 'rgba(30, 20, 40, 0.28)';
    c.beginPath(); c.arc(0, 5, 18, 0, 6.29); c.fill();
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(0, 0, 18, 0, 6.29); c.fill();
    c.fillStyle = c.strokeStyle = '#2b2740';
    c.lineWidth = 3;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    if (t === 0) {
      c.moveTo(-8, -4); c.lineTo(8, -4); c.lineTo(6, 9); c.lineTo(-6, 9); c.closePath(); c.fill();
      c.beginPath(); c.arc(0, -4, 7.500, Math.PI, 0); c.stroke();
    } else if (t === 1) {
      c.roundRect(-10, -10, 20, 8, 3); c.fill();
      c.beginPath(); c.moveTo(0, -2); c.lineTo(0, 10); c.stroke();
    } else {
      c.moveTo(3, -11); c.lineTo(-7, 2); c.lineTo(-0.500, 2); c.lineTo(-3, 11); c.lineTo(7, -2.500); c.lineTo(0.500, -2.500); c.closePath(); c.fill();
    }
    c.restore();
  }
}

// ---------- rastro ----------

const E = 2.4; // pontinhos da tela por unidade da arena

export class Rastro extends Arcade {
  constructor(casa) {
    super(casa, {
      id: 'rastro', nome: 'rastro', giro: true, largura: RASTRO.largura * E, altura: RASTRO.altura * E, inicio: { rodada: 0, meta: 0, pilotos: [], itens: [], entre: 0, venceu: -1 },
      dica: 'De 2 a 6 jogadores; os pinguins completam. Não encoste em linha nenhuma, nem na sua. A cada um que bate, quem está de pé ganha um ponto. Para vencer, chegue à meta com 2 pontos de folga.',
      como: `${teclas('<kbd>←</kbd> <kbd>→</kbd> fazem a curva.')}${dedo('Segure o lado esquerdo ou direito da tela para fazer a curva.')} As falhas nas linhas são passagens.`,
    });
    [this.riscos, this.r] = folha(this.largura, this.altura);
    this.pos = [];
    this.tic = 0;
    for (const [i, x, y, a, giro] of [[0, 40, 150, -0.9, 0.05], [1, 440, 70, 2.6, 0.042], [2, 120, 260, 0.1, -0.028], [3, 300, 40, 1.2, 0.06]]) {
      let [px, py, r] = [x, y, a];
      for (let k = 0; k < 120; k++) {
        r += giro * Math.sin(k / 17 + i);
        const [nx, ny] = [px + Math.cos(r) * 2.6, py + Math.sin(r) * 2.6];
        if (nx < 8 || ny < 8 || nx > RASTRO.largura - 8 || ny > RASTRO.altura - 8) break;
        if (k % 40 > 4) this.riscar(i, px, py, nx, ny);
        [px, py] = [nx, ny];
      }
    }
  }

  aoEstado(antes, msg) {
    const { e } = this;
    if (e.rodada !== antes.rodada || e.comeca !== antes.comeca || (e.pilotos.length && !this.pos.length) || msg.linhas) {
      this.r.clearRect(0, 0, this.largura, this.altura);
      this.pos = e.pilotos.map((p) => p && { x: p.x, y: p.y, ax: p.x, ay: p.y, a: p.a, vivo: p.vivo, risca: msg.linhas && p.vivo && !p.furo && !p.limpo ? 1 : 0, riscava: 0, limpo: p.limpo > 0 });
      for (const [i, ...l] of msg.linhas || []) for (let k = 2; k < l.length; k += 2) this.riscar(i, l[k - 2], l[k - 1], l[k], l[k + 1]);
      // Voltou no meio: soltou ou trocou a tecla enquanto estava sem internet.
      if (msg.linhas && this.jogando && this.lado >= 0) this.virar(this.quer || 0);
    }
    this.tic = performance.now();
    if (e.entre && !antes.entre && e.venceu >= 0 && this.casa.aberto()) bip(this.casa.som(), 523, 0.2, { ate: 784, tipo: 'triangle', vol: 0.1 });
  }

  riscar(i, x0, y0, x1, y1, c = this.r) {
    const cor = CORES_ARENA[i];
    c.lineCap = 'round';
    for (const [larg, tinta, alfa] of [[15, cor, 0.14], [9, cor, 0.3], [RASTRO.raio * 2 * E + 1, cor, 1], [2.2, '#ffffff', 0.55]]) {
      c.globalAlpha = alfa;
      c.strokeStyle = tinta;
      c.lineWidth = larg;
      c.beginPath();
      c.moveTo(x0 * E, y0 * E);
      c.lineTo(x1 * E, y1 * E);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  aoTique(m) {
    const som = this.casa.aberto() && this.casa.som();
    if (m.ev === 'item') {
      this.e.itens = m.itens;
      if (m.tipo === 0) {
        this.r.clearRect(0, 0, this.largura, this.altura);
        for (const p of this.pos) if (p) p.risca = p.riscava = 0;
      }
      if (m.i !== undefined) {
        const p = this.pos[m.i];
        if (p) this.subir(p.x * E, p.y * E - 20, m.tipo ? 'Fantasma!' : 'Apagou tudo!', CORES_ARENA[m.i]);
        bip(som, 440, 0.2, { ate: 1100, tipo: 'sine', vol: 0.1 });
      }
      return;
    }
    if (m.ev !== 't') return;
    this.tic = performance.now();
    for (const [i, x, y, risca, limpo] of m.q) {
      const p = this.pos[i];
      if (!p) continue;
      // Só liga dois pontos riscados: o primeiro de cada trecho ainda é falha, igual no servidor.
      if (p.risca && p.riscava) this.riscar(i, p.ax, p.ay, p.x, p.y);
      Object.assign(p, { ax: p.x, ay: p.y, x, y, riscava: p.risca, risca, limpo });
      if (p.x !== p.ax || p.y !== p.ay) p.a = Math.atan2(p.y - p.ay, p.x - p.ax);
    }
    for (const i of m.morre || []) {
      const p = this.pos[i];
      if (!p) continue;
      p.vivo = false;
      if (p.risca && p.riscava) this.riscar(i, p.ax, p.ay, p.x, p.y);
      p.risca = 0;
      this.soltar(p.x * E, p.y * E, CORES_ARENA[i], 30, 300);
      bip(som, i === this.lado ? 260 : 180, 0.3, { ate: 60, tipo: 'sawtooth', vol: i === this.lado ? 0.09 : 0.05 });
    }
  }

  conta(p) {
    return `${p.pontos}/${this.e.meta}`;
  }

  desenhar(c, agora, dt) {
    const [W, H] = [this.largura, this.altura];
    c.fillStyle = '#10121d';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(130, 150, 220, 0.13)';
    c.lineWidth = 2;
    c.beginPath();
    for (let x = 48; x < W; x += 48) c.moveTo(x, 0), c.lineTo(x, H);
    for (let y = 48; y < H; y += 48) c.moveTo(0, y), c.lineTo(W, y);
    c.stroke();
    const { e } = this;
    for (const [x, y, t] of e.itens) this.item(c, x * E, y * E, t, agora);
    c.drawImage(this.riscos, 0, 0);
    const passo = RASTRO.tique * 2;
    const p = this.correndo && !e.entre ? Math.min(1, (performance.now() - this.tic) / passo) : 1;
    this.pos.forEach((q, i) => {
      if (!q) return;
      const [x, y] = [q.ax + (q.x - q.ax) * p, q.ay + (q.y - q.ay) * p];
      if (q.risca && q.riscava && q.vivo) this.riscar(i, q.ax, q.ay, x, y, c);
      if (q.vivo) this.piloto(c, x * E, y * E, q, i, agora);
    });
    c.strokeStyle = 'rgba(150, 170, 255, 0.35)';
    c.lineWidth = 6;
    c.strokeRect(3, 3, W - 6, H - 6);
    this.efeitos(c, dt);
    if (this.jogando && e.entre) this.escrever(c, e.venceu >= 0 ? `${this.mesa.nomeDe(e, e.venceu)} venceu a rodada` : 'Ninguém sobrou', W / 2, H / 2, 46, e.venceu >= 0 ? CORES_ARENA[e.venceu] : '#fff');
    if (this.jogando && !this.correndo && this.pos[this.lado]) this.apontar(c, this.pos[this.lado].x * E, this.pos[this.lado].y * E, agora);
  }

  piloto(c, x, y, q, i, agora) {
    const cor = CORES_ARENA[i];
    c.globalAlpha = q.limpo ? 0.5 + Math.sin(agora / 80) * 0.25 : 1;
    c.fillStyle = cor;
    c.shadowColor = cor;
    c.shadowBlur = 18;
    c.beginPath(); c.arc(x, y, 9, 0, 6.29); c.fill();
    c.shadowBlur = 0;
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(x + Math.cos(q.a) * 3, y + Math.sin(q.a) * 3, 4, 0, 6.29); c.fill();
    if (!this.correndo) {
      c.strokeStyle = cor;
      c.lineWidth = 4;
      c.beginPath(); c.moveTo(x + Math.cos(q.a) * 14, y + Math.sin(q.a) * 14); c.lineTo(x + Math.cos(q.a) * 40, y + Math.sin(q.a) * 40); c.stroke();
    }
    c.globalAlpha = 1;
    if (i !== this.lado) this.escrever(c, this.e.j[i]?.nome || '', Math.max(46, Math.min(this.largura - 46, x)), y < 44 ? y + 28 : y - 24, 17);
  }

  item(c, x, y, t, agora) {
    const r = 20 + Math.sin(agora / 200) * 2;
    c.fillStyle = t ? '#8fe3ff' : '#ffd76a';
    c.globalAlpha = 0.22;
    c.beginPath(); c.arc(x, y, r + 8, 0, 6.29); c.fill();
    c.globalAlpha = 1;
    c.beginPath(); c.arc(x, y, r, 0, 6.29); c.fill();
    c.fillStyle = '#1a1c2b';
    c.strokeStyle = '#1a1c2b';
    c.lineWidth = 3;
    if (t) {
      c.beginPath(); c.arc(x, y - 2, 9, Math.PI, 0); c.lineTo(x + 9, y + 10); c.lineTo(x + 4.500, y + 6); c.lineTo(x, y + 10); c.lineTo(x - 4.500, y + 6); c.lineTo(x - 9, y + 10); c.closePath(); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(x - 3.500, y - 2, 2.200, 0, 6.29); c.arc(x + 3.500, y - 2, 2.200, 0, 6.29); c.fill();
    } else {
      c.save();
      c.translate(x, y);
      c.rotate(-0.6);
      c.beginPath(); c.roundRect(-11, -6, 22, 12, 3); c.stroke();
      c.fillRect(-11, -6, 9, 12);
      c.restore();
    }
  }
}
