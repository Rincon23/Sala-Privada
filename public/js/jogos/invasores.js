// Sala: o fliperama. Os bichos descem pela parede e a única defesa da casa é o chinelo. De uma a quatro
// pessoas defendem juntas a mesma tela, e dá para entrar no meio da partida. Quem manda é o servidor
// (server/jogos.js); aqui a gente desenha o último retrato, adiantando um tiquinho o que se move, e o
// meu boneco e o meu chinelo respondem na hora.
import { bip, el, limpo, numero, semPressa } from './comum.js';
import { ARENA } from './regras.js';

const { largura: L, altura: A } = ARENA;
const BICHOS = [
  { cor: '#8fd3ff', asa: [['XX........XX', 'XXX......XXX', '.XXX.XX.XXX.', '..XXXXXXXX..', '....XXXX....', '...X.XX.X...', '..X..XX..X..', '.....XX.....', '......X.....'], ['............', '.....XX.....', '....XXXX....', '..XXXXXXXX..', '.XXX.XX.XXX.', 'XXXX.XX.XXXX', 'XX..X..X..XX', '...X....X...', '......X.....']] },
  { cor: '#ffb15e', asa: [['X..........X', '.X...XX...X.', '..X.XXXX.X..', 'X..XXXXXX..X', '.XXXX..XXXX.', '...XXXXXX...', '.XXXX..XXXX.', 'X..XXXXXX..X', '....XXXX....'], ['.X........X.', '..X..XX..X..', '...XXXXXX...', '.XXXXXXXXXX.', 'X..XX..XX..X', '..XXXXXXXX..', 'XXXXX..XXXXX', '...XXXXXX...', '....XXXX....']] },
  { cor: '#c79bff', asa: [['..X......X..', '.X.X....X.X.', 'X..X.XX.X..X', '...XXXXXX...', 'XXXX.XX.XXXX', '...XXXXXX...', 'XXX.XXXX.XXX', 'X....XX....X', 'X..........X'], ['X..........X', 'X.X......X.X', '.X.X.XX.X.X.', '...XXXXXX...', '.XXX.XX.XXX.', 'X..XXXXXX..X', '..X.XXXX.X..', '.X...XX...X.', '.X........X.']] },
];
const ALMOFADAS = ['#ff6b5e', '#ffc04a', '#6edc9c', '#5aa9ff'];

const pintar = (mapa, cor) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [mapa[0].length, mapa.length];
  const x = c.getContext('2d');
  x.fillStyle = cor;
  mapa.forEach((l, j) => [...l].forEach((v, i) => v === 'X' && x.fillRect(i, j, 1, 1)));
  return c;
};
const linha = (x) => `<li style="--c:${limpo(x.cor)}"><span>${limpo(x.nome)}</span><b>${numero(x.pontos)}</b></li>`;
const toque = () => matchMedia('(pointer: coarse)').matches;

export class Invasores {
  constructor(casa) {
    this.casa = casa;
    this.e = { recordes: [], jogando: {}, onda: 0, pontos: 0 };
    this.r = null; // o último retrato
    this.fim = null;
    this.teclas = {};
    this.t = 0;
    this.x = L / 2;
    this.meus = []; // chinelos que já joguei e o servidor ainda não mostrou
    this.n = 0;
    this.outros = new Map(); // onde cada um aparece, alisado
    this.cacos = [];
    this.textos = [];
    this.tremor = 0;
    this.figuras = BICHOS.map((b) => b.asa.map((m) => pintar(m, b.cor)));
    this.peca = el('<div class="iv-peca"></div>');
    this.painel = el(`<div class="iv">
      <div class="iv-tela"><canvas width="${L * 3}" height="${A * 3}" aria-label="Invasores"></canvas></div>
      <div class="iv-lado">
        <ul class="iv-agora"></ul>
        <button class="btn block" type="button" data-a="entrar"></button>
        <h3 class="section-title">Recordes da casa</h3><ol class="iv-recordes"></ol>
        <p class="hint"><span class="so-teclado"><kbd>←</kbd> <kbd>→</kbd> andam, <kbd>Espaço</kbd> joga o chinelo.</span><span class="so-toque">Arraste o dedo na tela: você anda e o chinelo voa.</span> Até quatro defendem a casa juntos.</p>
      </div>
    </div>`);
    this.tela = this.painel.querySelector('canvas');
    this.c = this.tela.getContext('2d');
    this.painel.querySelector('[data-a="entrar"]').addEventListener('click', () => this.entrar());
    this.tela.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.tela.setPointerCapture?.(e.pointerId);
      if (!this.jogo) return this.entrar();
      this.mira = this.xDe(e);
    });
    this.tela.addEventListener('pointermove', (e) => this.mira !== undefined && (this.mira = this.xDe(e)));
    for (const t of ['pointerup', 'pointercancel']) this.tela.addEventListener(t, () => (this.mira = undefined));
    this.mostrar();
  }

  xDe(e) {
    const r = this.tela.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * L;
  }

  get eu() {
    return this.casa.eu()?.id;
  }

  // Estou na partida?
  get jogo() {
    return !!this.e.jogando[this.eu];
  }

  get aoVivo() {
    return !!this.r && Object.keys(this.e.jogando).length > 0;
  }

  resumo() {
    const gente = Object.values(this.e.jogando);
    if (gente.length) return `${gente.length === 1 ? gente[0].nome : `${gente.length} pessoas`} jogando`;
    return this.e.recordes[0] ? `recorde ${numero(this.e.recordes[0].pontos)}` : '';
  }

  entrar() {
    if (this.jogo || (this.fim && this.t - this.fim.t < 0.8)) return;
    this.fim = null;
    this.casa.jogar('entrar');
    bip(this.casa.som(), 330, 0.12, { ate: 660 });
  }

  receber(msg) {
    if (msg.ev === 'q') return this.retrato(msg);
    if (msg.ev === 'fim') {
      this.r = null;
      this.meus = [];
      this.fim = { ...msg, t: this.t };
      if (this.casa.aberto()) [330, 262, 208, 165].forEach((f, i) => bip(this.casa.som(), f, 0.22, { atraso: i * 0.16 }));
      if (msg.recorde) this.casa.aviso(`${msg.nome}: recorde do fliperama, ${numero(msg.pontos)} pontos!`);
      if (msg.recorde && this.casa.aberto()) this.casa.festejar();
    }
    if (!msg.estado) return;
    if (msg.chegou && this.casa.aberto()) this.casa.jogar('olhar', { on: true });
    const estava = this.jogo;
    this.e = msg.estado;
    if (!estava && this.jogo) {
      this.fim = null;
      this.x = null;
    }
    this.mostrar();
  }

  retrato(q) {
    const antes = this.r;
    this.r = { ...q, em: performance.now() };
    const som = this.casa.som();
    if (antes && q.asa !== antes.asa) bip(som, q.asa ? 92 : 78, 0.06, { vol: 0.03 });
    if (antes && q.onda > antes.onda) {
      this.textos.push({ x: L / 2, y: A / 2, t: 1.6, texto: `Onda ${q.onda}` });
      [523, 659, 784].forEach((f, i) => bip(som, f, 0.12, { atraso: i * 0.08 }));
    }
    for (const [x, y, que, pontos] of q.ex) {
      const alguem = typeof que === 'string';
      const cor = alguem ? this.e.jogando[que]?.cor || '#fff' : BICHOS[que].cor;
      this.estourar(x, y, cor, alguem || pontos ? 24 : 10);
      if (pontos) this.textos.push({ x, y, t: 1, texto: `+${pontos}` });
      if (alguem) {
        if (que === this.eu) this.tremor = 0.35;
        bip(som, 220, 0.45, { ate: 40, tipo: 'sawtooth', vol: 0.08 });
      } else bip(som, pontos ? 500 : 260, pontos ? 0.3 : 0.12, { ate: pontos ? 1500 : 60, tipo: pontos ? 'square' : 'sawtooth', vol: 0.05 });
    }
    // Chinelo meu que já apareceu no retrato deixa de ser palpite daqui.
    const vistos = new Set(q.t.filter((t) => t[0] === this.eu).map((t) => t[1]));
    this.meus = this.meus.filter((t) => !vistos.has(t.n) && this.r.em - t.em < 350);
    const eu = q.j.find((j) => j[0] === this.eu);
    if (eu && this.x === null) this.x = eu[1];
    // O placar de cada um, ao vivo.
    const pontos = q.j.map((j) => j[4]).join();
    if (pontos === this.placar) return;
    this.placar = pontos;
    for (const j of q.j) if (this.e.jogando[j[0]]) this.e.jogando[j[0]].pontos = j[4];
    this.mostrarGente();
  }

  mostrar() {
    const r = this.e.recordes;
    this.painel.querySelector('.iv-recordes').innerHTML = r.length ? r.map(linha).join('') : '<li class="vazio">Ainda sem recordes. O primeiro é seu?</li>';
    this.mostrarGente();
    const gente = Object.values(this.e.jogando);
    const b = this.painel.querySelector('[data-a="entrar"]');
    b.hidden = this.jogo || gente.length >= 4;
    b.textContent = gente.length ? 'Entrar na partida' : 'Jogar';
    this.casa.mudou();
  }

  mostrarGente() {
    const gente = Object.values(this.e.jogando);
    this.painel.querySelector('.iv-agora').innerHTML = gente.length > 1 || (gente.length && !this.jogo) ? gente.map(linha).join('') : '';
  }

  estourar(x, y, cor, n) {
    if (semPressa()) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const v = 20 + Math.random() * 60;
      this.cacos.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.5, cor });
    }
  }

  // O meu boneco anda aqui, sem esperar o servidor; ele fica sabendo até nove vezes por segundo.
  andar(dt, agora) {
    const eu = this.r?.j.find((j) => j[0] === this.eu);
    if (!eu || eu[2] <= 0 || this.x === null) return;
    const antes = this.x;
    if (this.mira !== undefined) this.x += Math.max(-150 * dt, Math.min(150 * dt, this.mira - this.x));
    else this.x += ((this.teclas.ArrowRight || this.teclas.d ? 1 : 0) - (this.teclas.ArrowLeft || this.teclas.a ? 1 : 0)) * 125 * dt;
    this.x = Math.max(10, Math.min(L - 10, this.x));
    if (this.x !== antes) this.falta = true;
    const x = Math.round(this.x * 10) / 10;
    const noAr = this.meus.length + this.r.t.filter((t) => t[0] === this.eu).length;
    if ((this.teclas[' '] || this.mira !== undefined) && agora - (this.atirou || 0) > 290 && noAr < 2) {
      this.atirou = this.mandou = agora;
      this.falta = false;
      this.meus.push({ n: ++this.n, x: this.x, y: A - 34, em: agora });
      this.casa.jogar('tiro', { x, n: this.n });
      bip(this.casa.som(), 700, 0.09, { ate: 240, vol: 0.035 });
    } else if (this.falta && agora - (this.mandou || 0) > 115) {
      this.mandou = agora;
      this.falta = false;
      this.casa.jogar('mover', { x });
    }
  }

  quadro(agora) {
    const dt = Math.min(0.05, (agora - (this.antes || agora)) / 1000);
    this.antes = agora;
    this.t += dt;
    this.andar(dt, agora);
    for (const k of this.cacos) [k.x, k.y, k.t] = [k.x + k.vx * dt, k.y + k.vy * dt, k.t - dt];
    this.cacos = this.cacos.filter((k) => k.t > 0);
    for (const k of this.textos) [k.y, k.t] = [k.y - 12 * dt, k.t - dt];
    this.textos = this.textos.filter((k) => k.t > 0);
    this.tremor = Math.max(0, this.tremor - dt);
    this.pintar(dt, agora);
  }

  get anima() {
    return this.casa.aberto();
  }

  // ---------- desenho ----------

  texto(s, x, y, tam, cor, alinha = 'center') {
    const { c } = this;
    c.font = `700 ${tam}px ui-monospace, Consolas, monospace`;
    c.textAlign = alinha;
    c.fillStyle = cor;
    c.fillText(s, x, y);
  }

  figura(tipo, x, y, asa) {
    this.c.drawImage(this.figuras[tipo][asa], Math.round(x - 6), Math.round(y - 4.5), 12, 9);
  }

  boneco(x, cor, eu) {
    const { c } = this;
    c.fillStyle = cor;
    c.beginPath();
    c.ellipse(x, A - 18, 5.4, 5.6, 0, 0, 7);
    c.fill();
    c.beginPath();
    c.arc(x, A - 27, 6.6, 0, 7);
    c.fill();
    c.fillStyle = '#1d1216';
    c.fillRect(x - 3.4, A - 29.5, 1.8, 3);
    c.fillRect(x + 1.6, A - 29.5, 1.8, 3);
    c.fillRect(x - 1.5, A - 24.6, 3, 1.3);
    if (!eu) return;
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(x - 3, A - 40);
    c.lineTo(x + 3, A - 40);
    c.lineTo(x, A - 36.5);
    c.fill();
  }

  chinelo(x, y, giro) {
    const { c } = this;
    c.save();
    c.translate(x, y);
    c.rotate(giro);
    c.fillStyle = '#fff';
    c.beginPath();
    c.ellipse(0, 0, 2.6, 5, 0, 0, 7);
    c.fill();
    c.strokeStyle = '#2f7de1';
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(-2, 1);
    c.lineTo(0, -2.6);
    c.lineTo(2, 1);
    c.stroke();
    c.restore();
  }

  pintar(dt, agora) {
    const { c, t } = this;
    const k = this.tela.width / L;
    const treme = this.tremor && !semPressa() ? this.tremor * 8 : 0;
    c.setTransform(k, 0, 0, k, (Math.random() - 0.5) * treme * k, (Math.random() - 0.5) * treme * k);
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#0d0f1a';
    c.fillRect(-8, -8, L + 16, A + 16);
    // O papel de parede da casa, bem escuro, e o rodapé.
    c.fillStyle = '#141829';
    for (let i = 0; i < 9; i++) c.fillRect(i * 26, 0, 13, A - 16);
    c.fillStyle = '#2b2136';
    c.fillRect(0, A - 14, L, 14);
    c.fillStyle = '#3c2e4a';
    c.fillRect(0, A - 14, L, 1.5);
    if (this.aoVivo) this.partida(dt, agora);
    else if (this.fim) this.placarFinal();
    else this.abertura();
    for (const q of this.cacos) {
      c.globalAlpha = Math.min(1, q.t * 3);
      c.fillStyle = q.cor;
      c.fillRect(q.x - 1, q.y - 1, 2, 2);
    }
    c.globalAlpha = 1;
    for (const q of this.textos) this.texto(q.texto, q.x, q.y, 11, '#fff');
    if (this.aoVivo && !this.jogo && Math.floor(t * 1.6) % 3) this.texto(Object.keys(this.e.jogando).length < 4 ? (toque() ? 'TOQUE PARA ENTRAR' : 'ESPAÇO PARA ENTRAR') : 'PARTIDA CHEIA', L / 2, A - 4, 8.5, '#ffc04a');
  }

  abertura() {
    const { t } = this;
    this.texto('INVASORES', L / 2, 62, 27, '#ffc04a');
    this.texto('de 1 a 4 defensores da casa', L / 2, 78, 8, '#9aa3c0');
    BICHOS.forEach((b, i) => {
      this.figura(i, L / 2 - 34, 108 + i * 19, Math.floor(t * 3) % 2);
      this.texto(`= ${ARENA.pontos[i]}`, L / 2 - 14, 111 + i * 19, 10, b.cor, 'left');
    });
    this.chinelo(L / 2 - 34, 168, t * 5);
    this.texto('= paz', L / 2 - 14, 171, 10, '#fff', 'left');
    if (Math.floor(t * 1.8) % 3) this.texto(toque() ? 'TOQUE PARA JOGAR' : 'ESPAÇO PARA JOGAR', L / 2, 214, 11, '#fff');
  }

  placarFinal() {
    const { fim } = this;
    this.texto('Os bichos venceram', L / 2, 74, 13, '#ffc04a');
    this.texto(`${numero(fim.pontos)} pontos`, L / 2, 98, 17, '#fff');
    this.texto(`onda ${fim.onda}${fim.recorde ? ' · recorde!' : ''}`, L / 2, 112, 8.5, '#9aa3c0');
    if (fim.placar.length > 1) {
      fim.placar.forEach((j, i) => {
        this.texto(j.nome.slice(0, 16), 52, 136 + i * 14, 9, j.cor, 'left');
        this.texto(numero(j.pontos), L - 52, 136 + i * 14, 9, '#fff', 'right');
      });
    }
    this.texto(toque() ? 'toque para tentar de novo' : 'espaço para tentar de novo', L / 2, 212, 8.5, '#9aa3c0');
  }

  partida(dt, agora) {
    const { c, r, t } = this;
    // O retrato tem uns milissegundos: chinelos e gotas já andaram um pouco desde então.
    const passou = Math.min(0.15, (agora - r.em) / 1000);
    ARENA.muros.forEach(([x, y, m], i) => {
      if (r.m[i] === '0') return;
      c.globalAlpha = r.m[i] === '2' ? 1 : 0.5;
      c.fillStyle = ALMOFADAS[m];
      c.fillRect(x, y, 4, 4);
    });
    c.globalAlpha = 1;
    for (let i = 0; i < r.b.length; i++) {
      const [col, fila] = [i % ARENA.cols, Math.floor(i / ARENA.cols)];
      if (r.b[i] === '0' || r.nasce + passou < 0.05 * (col + fila)) continue;
      this.figura(ARENA.tipos[fila], ARENA.x0 + col * ARENA.dx + r.bx, ARENA.y0 + fila * ARENA.dy + r.by, r.asa);
    }
    if (r.voa !== null) {
      c.save();
      c.translate(r.voa, 18 + Math.sin(t * 14) * 1.5);
      c.scale(1.35, 1.35);
      c.drawImage(this.figuras[1][Math.floor(t * 14) % 2], -6, -4.5, 12, 9);
      c.restore();
    }
    for (const [, n, x, y] of r.t) this.chinelo(x, y - ARENA.chinelo * passou, t * 16 + n);
    for (const s of this.meus) this.chinelo(s.x, s.y - (ARENA.chinelo * (agora - s.em)) / 1000, t * 16 + s.n);
    c.fillStyle = '#b6ff7a';
    for (const [x, y, v] of r.c) c.fillRect(x - 1, y - 3 + v * passou, 2, 6);
    let vidas = 0;
    // Eu por último, para ficar na frente de quem estiver no mesmo lugar.
    for (const [id, x, vida, inv] of [...r.j].sort((a, b) => (a[0] === this.eu) - (b[0] === this.eu))) {
      const eu = id === this.eu;
      if (eu) vidas = vida;
      const antes = this.outros.get(id) ?? x;
      const liso = eu && this.x !== null ? this.x : antes + (x - antes) * Math.min(1, dt * 14);
      this.outros.set(id, liso);
      if (vida <= 0 || (inv && Math.floor(t * 10) % 2)) continue;
      this.boneco(liso, this.e.jogando[id]?.cor || '#fff', eu && r.j.length > 1);
    }
    this.texto(numero(r.p), 6, 11, 10, '#fff', 'left');
    this.texto(`onda ${r.onda}`, L / 2, 11, 8, '#9aa3c0');
    if (this.jogo) this.texto(vidas ? '♥'.repeat(vidas) : 'volta na próxima onda', L - 6, 11, vidas ? 10 : 7.5, '#ff6b5e', 'right');
  }

  tecla(e, desceu) {
    const t = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!['ArrowLeft', 'ArrowRight', 'a', 'd', ' ', 'Enter'].includes(t)) return false;
    if (desceu && !e.repeat && (t === ' ' || t === 'Enter') && !this.jogo) {
      this.entrar();
      return true;
    }
    this.teclas[t] = desceu;
    return true;
  }

  soltar() {
    this.teclas = {};
  }

  aoAbrir() {
    this.casa.jogar('olhar', { on: true });
  }

  // Fechou o painel: sai da partida (os pontos valem) e para de receber os retratos.
  aoFechar() {
    this.teclas = {};
    this.mira = undefined;
    this.r = null;
    this.casa.jogar('olhar', { on: false });
  }
}
