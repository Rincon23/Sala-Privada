// A sala de voz como lugar: as pessoas andam, sentam, reagem e acendem a sala quando falam.
// A luz e os móveis são da cena.js (WebGL); rostos, nomes e balões são HTML por cima, para ficarem
// nítidos, clicáveis e legíveis por leitor de tela. Só vai pela rede o destino de cada um:
// cada app calcula o mesmo caminho em volta dos móveis e anima sozinho.

import { ASSENTOS, CABECA, Cena, Projecao, SALA, TV, hexLinear, livre } from './cena.js';
import { CLIMAS, misturar } from './climas.js';
import { parDe, semente } from './azulejo.js';

const PASSO = 3.1; // unidades por segundo
export const EMOTES = ['❤️', '😂', '👏', '🔥', '😮', '💀'];
export const ALCANCE = 2.6; // até aqui a voz chega inteira
const LONGE = 8;
const VOZ_MINIMA = 0.15;

// ---------- por onde dá para andar ----------

const CEL = 0.25;
const NX = 43;
const NZ = 33;
const celula = (x, z) => [Math.max(0, Math.min(NX - 1, Math.round((x + 5.25) / CEL))), Math.max(0, Math.min(NZ - 1, Math.round((z + 3.75) / CEL)))];
const ponto = (i, k) => [i * CEL - 5.25, k * CEL - 3.75];
let mapa = null;

function chaoLivre(i, k) {
  if (!mapa) {
    mapa = new Uint8Array(NX * NZ);
    for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) mapa[b * NX + a] = livre(...ponto(a, b)) ? 1 : 0;
  }
  return i >= 0 && k >= 0 && i < NX && k < NZ && mapa[k * NX + i] === 1;
}

function celulaLivre(x, z) {
  const [ci, ck] = celula(x, z);
  let melhor = null;
  for (let r = 0; r < 12 && !melhor; r++) {
    let dist = Infinity;
    for (let k = ck - r; k <= ck + r; k++) {
      for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(k - ck)) !== r || !chaoLivre(i, k)) continue;
        const [px, pz] = ponto(i, k);
        const d = Math.hypot(px - x, pz - z);
        if (d < dist) [dist, melhor] = [d, [i, k]];
      }
    }
  }
  return melhor || celula(0, 2.5);
}

const retaLivre = (a, b) => {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12);
  for (let k = 1; k < n; k++) if (!livre(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, 0.22)) return false;
  return true;
};

// A* na grade e depois corta as quinas: o caminho sai em linhas retas entre os móveis.
export function caminho(x0, z0, x1, z1) {
  const de = [x0, z0];
  const direto = livre(x1, z1, 0.24);
  const ate = direto ? [x1, z1] : ponto(...celulaLivre(x1, z1));
  if (livre(x0, z0, 0.2) && retaLivre(de, ate)) return [ate];
  const [ai, ak] = celulaLivre(x0, z0);
  const [bi, bk] = celulaLivre(...ate);
  const id = (i, k) => k * NX + i;
  const custo = new Map([[id(ai, ak), 0]]);
  const veio = new Map();
  const abertos = [[0, ai, ak]];
  while (abertos.length) {
    let m = 0;
    for (let q = 1; q < abertos.length; q++) if (abertos[q][0] < abertos[m][0]) m = q;
    const [, i, k] = abertos.splice(m, 1)[0];
    if (i === bi && k === bk) break;
    for (let dk = -1; dk <= 1; dk++) {
      for (let di = -1; di <= 1; di++) {
        if ((!di && !dk) || !chaoLivre(i + di, k + dk) || (di && dk && (!chaoLivre(i + di, k) || !chaoLivre(i, k + dk)))) continue;
        const g = custo.get(id(i, k)) + Math.hypot(di, dk);
        const alvo = id(i + di, k + dk);
        if (g >= (custo.get(alvo) ?? Infinity)) continue;
        custo.set(alvo, g);
        veio.set(alvo, [i, k]);
        abertos.push([g + Math.hypot(bi - i - di, bk - k - dk), i + di, k + dk]);
      }
    }
  }
  const pontos = [ate];
  let c = [bi, bk];
  while (c && !(c[0] === ai && c[1] === ak)) {
    pontos.unshift(ponto(...c));
    c = veio.get(id(...c));
  }
  if (!c) return [ate];
  const liso = [];
  let atual = de;
  let i = 0;
  while (i < pontos.length) {
    let j = pontos.length - 1;
    while (j > i && !retaLivre(atual, pontos[j])) j--;
    liso.push(pontos[j]);
    atual = pontos[j];
    i = j + 1;
  }
  return liso;
}

const triangular = (t) => {
  const u = ((t % 2) + 2) % 2;
  return u < 1 ? u : 2 - u;
};
const CORES_TV = ['#ff6b5e', '#ffc04a', '#6edc9c', '#5aa9ff', '#c58bff', '#ff8fc7'];
const semPressa = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- a sala ----------

export class Sala {
  // ctx: o que a sala precisa do app (ver criarSala em app.js).
  constructor(raiz, ctx) {
    this.raiz = raiz;
    this.ctx = ctx;
    this.canvas = raiz.querySelector('canvas');
    this.camada = raiz.querySelector('.sala-gente');
    this.tvEl = raiz.querySelector('.sala-tv');
    this.logo = raiz.querySelector('.descanso');
    this.gente = new Map();
    this.cena = null;
    this.proj = new Projecao();
    this.visivel = false;
    this.sujo = true;
    this.disco = 0;
    this.teclas = new Set();
    this.marca = { x: 0, z: 0, t: 0 };
    this.anelAte = 0;
    this.capaDe = null;
    this.coresTv = [0, 1, 2].map(() => [0.3, 0.3, 0.35]);
    this.climaId = 'abajur';
    this.luz = { ...CLIMAS.abajur.cena };
    this.luzDe = this.luz;
    this.luzT = 1;
    this.forcaTv = 0;
    this.lento = 0;
    this.media = 16;
    this.ligar();
  }

  ligar() {
    this.raiz.addEventListener('pointerdown', (e) => (this.toque = { x: e.clientX, y: e.clientY }));
    this.raiz.addEventListener('click', (e) => {
      if (e.target.closest('button, a, input, .boneco')) return;
      // Arrastou o dedo ou o mouse: não é um "vá para lá".
      if (this.toque && Math.hypot(e.clientX - this.toque.x, e.clientY - this.toque.y) > 10) return;
      const r = this.canvas.getBoundingClientRect();
      this.irPara(e.clientX - r.left, e.clientY - r.top);
    });
    const digitando = (e) => e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, dialog, [contenteditable]');
    const setas = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd', w: 'w', a: 'a', s: 's', d: 'd' };
    window.addEventListener('keydown', (e) => {
      if (!this.visivel || digitando(e)) return;
      const tecla = setas[e.key.toLowerCase()];
      if (tecla) {
        e.preventDefault();
        this.teclas.add(tecla);
      } else if (e.key === ' ' && !e.target.closest?.('button, a, [role="button"]')) {
        e.preventDefault();
        if (!e.repeat) this.reagir('pulo');
      } else if (/^[1-6]$/.test(e.key) && !e.repeat) {
        this.reagir(EMOTES[e.key - 1]);
      }
    });
    window.addEventListener('keyup', (e) => this.teclas.delete(setas[e.key.toLowerCase()]));
    window.addEventListener('blur', () => this.teclas.clear());
    new ResizeObserver(() => this.medir()).observe(this.raiz);
  }

  // Monta a cena sem travar a página. O app chama isto ao abrir, antes de alguém entrar numa sala de voz.
  async preparar() {
    if (this.cena) return;
    this.raiz.classList.add('abrindo');
    this.cena = new Cena(this.canvas, this.proj);
    const ok = await this.cena.pronta;
    this.raiz.classList.toggle('sem-3d', !ok);
    if (ok) {
      // Sem placa de vídeo (desenho pela CPU): metade da resolução já de saída.
      const info = this.cena.gl.getExtension('WEBGL_debug_renderer_info');
      const nome = info ? this.cena.gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
      if (/swiftshader|llvmpipe|basic render|software/i.test(nome)) this.cena.escala = 0.5;
    }
    this.medir();
    // Um quadro com a sala já desenhada, e só então ela aparece.
    requestAnimationFrame(() => requestAnimationFrame(() => this.raiz.classList.remove('abrindo')));
  }

  mostrar(visivel) {
    if (visivel === this.visivel) return;
    this.visivel = visivel;
    this.teclas.clear();
    if (!visivel) return;
    this.preparar();
    this.medir();
    this.antes = performance.now();
    this.ultimo = 0;
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame((t) => this.quadro(t));
  }

  medir() {
    if (!this.cena || !this.visivel) return;
    const { clientWidth: w, clientHeight: h } = this.raiz;
    if (!w || !h) return;
    const est = getComputedStyle(this.raiz);
    const margens = { topo: parseFloat(est.getPropertyValue('--topo')) || 0, base: parseFloat(est.getPropertyValue('--base')) || 0, lado: w < 600 ? 2 : 14 };
    this.cena.redimensionar(w, h, margens);
    this.porte = Math.max(1, Math.min(1.55, 44 / (2 * CABECA.r * this.proj.tela(0, 0, 0).s)));
    const tv = this.proj.tv();
    Object.assign(this.tvEl.style, { left: `${tv.left}px`, top: `${tv.top}px`, width: `${tv.width}px`, height: `${tv.height}px` });
    this.sujo = true;
  }

  // ---------- clima ----------

  clima(id) {
    if (!CLIMAS[id] || id === this.climaId) return;
    this.climaId = id;
    this.luzDe = this.luz;
    this.luzT = 0;
    this.sujo = true;
  }

  // ---------- quem está aqui ----------

  sincronizar() {
    const lista = this.ctx.pessoas();
    const ids = new Set(lista.map((p) => p.id));
    for (const b of this.gente.values()) if (!ids.has(b.id) && !b.saindo) this.despedir(b);
    for (const p of lista) {
      let b = this.gente.get(p.id);
      if (b?.saindo) {
        b.el.remove();
        this.gente.delete(p.id);
        b = null;
      }
      if (!b) b = this.receber(p);
      const destino = p.pos || { x: 0, z: 2.5, seat: -1 };
      if (b.pos.x !== destino.x || b.pos.z !== destino.z || b.pos.seat !== destino.seat) this.levar(b, destino);
      this.vestir(b, p);
    }
    this.sujo = true;
  }

  receber(p) {
    const pos = p.pos || { x: 0, z: 2.5, seat: -1 };
    const el = document.createElement('div');
    el.className = 'boneco';
    el.dataset.id = p.id;
    el.dataset.speaker = p.id;
    el.innerHTML = `
      <div class="b-corpo"></div>
      <div class="b-cabeca"><div class="b-rosto"><i class="olho"></i><i class="olho"></i><i class="boca"></i></div><div class="b-foto" hidden></div><video autoplay playsinline muted hidden></video></div>
      <div class="b-balao" hidden></div>
      <div class="b-nome"><span class="b-icones"></span><span class="b-texto"></span></div>`;
    const q = (s) => el.querySelector(s);
    const assento = ASSENTOS[pos.seat];
    const b = {
      id: p.id, el, pos: { ...pos }, x: assento ? assento[0] : pos.x, z: assento ? assento[1] : pos.z, y: assento ? assento[2] : 0,
      rota: [], fase: 0, nivel: 0, ar: semPressa() || !this.visivel ? 0 : 2.4, vy: 0, estica: 1, ix: 0, iz: 0, vida: this.visivel ? 0 : 1, cor: hexLinear(p.color), ox: 0, oy: 0,
      cabeca: q('.b-cabeca'), rosto: q('.b-rosto'), foto: q('.b-foto'), video: q('video'), balao: q('.b-balao'), nome: q('.b-texto'), icones: q('.b-icones'), etiqueta: q('.b-nome'),
      olhaPara: null, trocaOlhar: 0,
    };
    el.style.setProperty('--pisca', `${-Math.random() * 5}s`);
    this.camada.append(el);
    this.gente.set(p.id, b);
    return b;
  }

  vestir(b, p) {
    const eu = p.id === this.ctx.euId();
    const cam = this.ctx.camera(p.id);
    b.cor = hexLinear(p.color);
    b.el.style.setProperty('--c', p.color);
    b.el.classList.toggle('eu', eu);
    b.el.classList.toggle('fora', !p.online);
    b.el.classList.toggle('conectando', !!p.connecting && p.online);
    b.el.classList.toggle('com-camera', !!cam);
    b.foto.hidden = !p.avatar || !!cam;
    b.rosto.hidden = !!p.avatar || !!cam;
    if (p.avatar) b.foto.style.backgroundImage = `url("${p.avatar}")`;
    b.video.hidden = !cam;
    b.video.classList.toggle('espelho', !!cam?.espelho);
    if ((cam?.stream || null) !== b.video.srcObject) b.video.srcObject = cam?.stream || null;
    if (cam && b.video.paused) b.video.play().catch(() => {});
    b.nome.textContent = eu ? 'você' : p.name;
    b.el.title = eu ? '' : p.name;
    const ic = this.ctx.icones(p);
    if (b.ic !== ic) b.icones.innerHTML = b.ic = ic;
  }

  despedir(b) {
    b.saindo = true;
    b.el.classList.add('saindo');
  }

  levar(b, pos) {
    b.pos = { ...pos };
    const assento = ASSENTOS[pos.seat];
    const de = [b.x, b.z];
    if (!this.visivel) {
      [b.x, b.z, b.y] = assento ? assento : [pos.x, pos.z, 0];
      b.rota = [];
      return;
    }
    if (assento) b.rota = [...caminho(...de, assento[0], assento[1]).map((p) => [...p, 0]), [...assento]];
    else b.rota = caminho(...de, pos.x, pos.z).map((p) => [...p, 0]);
  }

  // ---------- eu ----------

  eu() {
    return this.gente.get(this.ctx.euId());
  }

  ocupado(seat) {
    return [...this.gente.values()].some((b) => !b.saindo && b.id !== this.ctx.euId() && b.pos.seat === seat);
  }

  irPara(px, py) {
    const b = this.eu();
    if (!b) return;
    // Clicou num assento? O assento fica acima do chão, então a conta é na tela.
    let seat = -1;
    let perto = 1;
    ASSENTOS.forEach(([x, z, y], i) => {
      const t = this.proj.tela(x, y, z);
      const d = Math.hypot((px - t.x) / (0.46 * t.s), (py - t.y) / (0.36 * t.s));
      if (d < perto && !this.ocupado(i)) [perto, seat] = [d, i];
    });
    let { x, z } = this.proj.chao(px, py);
    if (seat < 0 && (Math.abs(x) > SALA.x + 0.4 || z > SALA.z + 0.5 || z < -SALA.z - 1.2)) return;
    if (seat >= 0) [x, z] = ASSENTOS[seat];
    else if (!livre(x, z)) [x, z] = ponto(...celulaLivre(x, z));
    this.mudar(b, { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, seat });
    this.marca = { x, z, t: performance.now() };
  }

  mudar(b, pos, { andar = true } = {}) {
    if (andar) this.levar(b, pos);
    else b.pos = { ...pos };
    this.ctx.mover(pos);
  }

  andarNoTeclado(b, dt) {
    if (!this.teclas.size) {
      if (this.teclando) {
        this.teclando = false;
        this.mudar(b, { x: Math.round(b.x * 100) / 100, z: Math.round(b.z * 100) / 100, seat: -1 }, { andar: false });
      }
      return false;
    }
    let dx = this.teclas.has('d') - this.teclas.has('a');
    let dz = this.teclas.has('s') - this.teclas.has('w');
    const l = Math.hypot(dx, dz);
    if (!l) return false;
    dx /= l;
    dz /= l;
    if (b.y > 0 || !livre(b.x, b.z, 0.16)) {
      const [x, z] = ponto(...celulaLivre(b.x + dx * 0.5, b.z + dz * 0.5));
      [b.x, b.z, b.y] = [x, z, 0];
    }
    b.rota = [];
    const n = PASSO * dt;
    if (livre(b.x + dx * n, b.z, 0.2)) b.x += dx * n;
    if (livre(b.x, b.z + dz * n, 0.2)) b.z += dz * n;
    b.ix += (dx * 0.1 - b.ix) * 0.2;
    b.iz += (dz * 0.1 - b.iz) * 0.2;
    b.fase += dt * 11;
    this.teclando = true;
    if (performance.now() - (this.enviado || 0) > 130) {
      this.enviado = performance.now();
      const limite = (v, m) => Math.max(-m, Math.min(m, v));
      const alvo = [limite(b.x + dx * 0.3, 5.1), limite(b.z + dz * 0.3, 4.1)];
      const [x, z] = livre(...alvo, 0.2) ? alvo : [b.x, b.z];
      this.mudar(b, { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, seat: -1 }, { andar: false });
    }
    return true;
  }

  // ---------- reações, balões e digitando ----------

  reagir(e) {
    const agora = performance.now();
    if (!this.eu() || agora - (this.ultimaReacao || 0) < 220) return;
    this.ultimaReacao = agora;
    this.emote(this.ctx.euId(), e);
    this.ctx.send({ type: 'emote', e });
  }

  emote(id, e) {
    const b = this.gente.get(id);
    if (!b || !this.visivel) return;
    if (e === 'pulo') {
      if (b.ar <= 0.01) [b.ar, b.vy] = [0.02, 5.2];
      return;
    }
    const el = document.createElement('span');
    el.className = 'b-emote';
    el.textContent = e;
    el.style.setProperty('--vai', `${(Math.random() - 0.5) * 60}px`);
    el.style.setProperty('--gira', `${(Math.random() - 0.5) * 40}deg`);
    b.el.append(el);
    el.addEventListener('animationend', () => el.remove());
    setTimeout(() => el.remove(), 2600);
    if (b.ar <= 0.01 && !semPressa()) [b.ar, b.vy] = [0.01, 2.1];
  }

  falarNoBalao(id, texto) {
    const b = this.gente.get(id);
    if (!b || !texto) return;
    b.balao.classList.remove('digitando');
    b.balao.textContent = texto.length > 120 ? `${texto.slice(0, 118)}…` : texto;
    b.balao.hidden = false;
    clearTimeout(b.fechaBalao);
    b.fechaBalao = setTimeout(() => (b.balao.hidden = true), Math.min(9000, 3200 + texto.length * 55));
  }

  digitando(id) {
    const b = this.gente.get(id);
    if (!b || (!b.balao.hidden && !b.balao.classList.contains('digitando'))) return;
    b.balao.classList.add('digitando');
    b.balao.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
    b.balao.hidden = false;
    clearTimeout(b.fechaBalao);
    b.fechaBalao = setTimeout(() => (b.balao.hidden = true), 3000);
  }

  // Quanto da voz dessa pessoa chega em mim: perto, inteira; no outro canto, baixinha.
  vozDe(id) {
    const [a, b] = [this.eu(), this.gente.get(id)];
    if (!a || !b) return 1;
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    return Math.max(VOZ_MINIMA, 1 - Math.max(0, (d - ALCANCE) / (LONGE - ALCANCE)) * (1 - VOZ_MINIMA));
  }

  mostrarAlcance(ms = 2500) {
    this.anelAte = performance.now() + ms;
    this.sujo = true;
  }

  // ---------- TV ----------

  atualizarTv() {
    const atual = this.ctx.musica()?.current;
    this.tvEl.classList.toggle('ligada', !!atual);
    this.tvEl.setAttribute('aria-label', atual ? `TV: ${atual.title}` : 'TV da sala: colocar um vídeo');
    const id = atual?.videoId || null;
    if (id === this.capaDe) return;
    this.capaDe = id;
    this.capaPronta = false;
    this.sujo = true;
    if (!id) return;
    const img = new Image();
    img.onload = () => {
      if (this.capaDe !== id) return;
      this.capaPronta = true;
      this.cena?.mostrarCapa(img);
      // Três faixas da capa viram as três luzes da TV.
      const c = document.createElement('canvas');
      [c.width, c.height] = [3, 1];
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 3, 1);
      const px = g.getImageData(0, 0, 3, 1).data;
      this.coresTv = [0, 1, 2].map((i) => {
        const cor = [0, 1, 2].map((k) => (px[i * 4 + k] / 255) ** 2.2);
        const meio = (cor[0] + cor[1] + cor[2]) / 3;
        const viva = cor.map((v) => Math.max(0.01, meio + (v - meio) * 1.7));
        const pico = Math.max(...viva, 0.08);
        return viva.map((v) => (v / pico) * Math.min(1, 0.35 + pico));
      });
      this.sujo = true;
    };
    img.src = `/api/thumb/${id}`;
  }

  // Sem vídeo, a TV mostra o descanso de tela batendo nas bordas, no mesmo lugar para todo mundo
  // (a conta usa o relógio do servidor). A cada 104 s ele acerta o canto em cheio.
  descanso() {
    const t = this.ctx.agora() / 1000;
    const [ax, ay] = [t / 13, t / 8];
    const cor = CORES_TV[(Math.floor(ax) + Math.floor(ay)) % CORES_TV.length];
    if (cor !== this.corLogo) {
      this.corLogo = cor;
      this.logo.style.color = cor;
      const c = hexLinear(cor);
      this.coresTv = [c, c, c];
      this.sujo = true;
    }
    const caixa = this.proj.tv();
    const [lw, lh] = [caixa.width * 0.24, caixa.width * 0.24 * 0.46];
    this.logo.style.width = `${lw}px`;
    this.logo.style.transform = `translate(${triangular(ax) * (caixa.width - lw)}px, ${triangular(ay) * (caixa.height - lh)}px)`;
    const canto = Math.floor(t / 104);
    if (this.canto !== undefined && canto !== this.canto) this.festejar(triangular(ax) < 0.5 ? caixa.left : caixa.left + caixa.width, triangular(ay) < 0.5 ? caixa.top : caixa.top + caixa.height);
    this.canto = canto;
  }

  festejar(x, y) {
    if (semPressa()) return;
    const aviso = document.createElement('div');
    aviso.className = 'no-canto';
    aviso.textContent = 'No canto!';
    this.tvEl.append(aviso);
    setTimeout(() => aviso.remove(), 2600);
    for (let i = 0; i < 34; i++) {
      const p = document.createElement('i');
      p.className = 'confete';
      Object.assign(p.style, { left: `${x}px`, top: `${y}px`, background: CORES_TV[i % CORES_TV.length] });
      this.camada.append(p);
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 190;
      p.animate(
        [
          { transform: 'translate(0,0) rotate(0)', opacity: 1 },
          { transform: `translate(${Math.cos(a) * v}px, ${Math.sin(a) * v - 60}px) rotate(${v * 3}deg)`, opacity: 1, offset: 0.4 },
          { transform: `translate(${Math.cos(a) * v * 1.3}px, ${Math.sin(a) * v + 260}px) rotate(${v * 7}deg)`, opacity: 0 },
        ],
        { duration: 1900 + Math.random() * 900, easing: 'cubic-bezier(.15,.7,.4,1)' },
      ).onfinish = () => p.remove();
    }
  }

  // ---------- cada quadro ----------

  quadro(agora) {
    if (!this.visivel) return;
    this.raf = requestAnimationFrame((t) => this.quadro(t));
    const passou = agora - this.antes;
    if (passou < 14) return; // telas de 120 ou 144 Hz: 60 já basta
    this.antes = agora;
    const dt = Math.min(0.05, passou / 1000);
    const musica = this.ctx.musica();
    const tocando = !!musica?.current && !!musica.playing;

    let mexeu = false;
    const eu = this.eu();
    if (eu && this.andarNoTeclado(eu, dt)) mexeu = true;
    let alto = null;
    for (const b of this.gente.values()) {
      if (this.animar(b, dt, agora)) mexeu = true;
      if (b.nivel > 0.12 && (!alto || b.nivel > alto.nivel)) alto = b;
    }
    if (mexeu && agora - (this.avisou || 0) > 160) {
      this.avisou = agora;
      this.ctx.aoMover();
    }
    if (!musica?.current) this.descanso();

    // A luz do clima troca aos poucos.
    if (this.luzT < 1) {
      this.luzT = Math.min(1, this.luzT + dt / 1.3);
      const e = this.luzT;
      this.luz = misturar(this.luzDe, CLIMAS[this.climaId].cena, e * e * (3 - 2 * e));
      mexeu = true;
    }
    const alvoTv = (musica?.current ? (tocando ? 1 : 0.5) : 0.42) * this.luz.tv;
    if (Math.abs(alvoTv - this.forcaTv) > 0.01) {
      this.forcaTv += (alvoTv - this.forcaTv) * Math.min(1, dt * 4);
      mexeu = true;
    }
    if (tocando) this.disco += dt * 3.5;

    for (const b of this.gente.values()) this.posicionar(b, alto, agora);

    // Só desenha quando algo muda. Chuva, globo e vídeo pedem poucos quadros; parada, a sala não gasta nada.
    const marca = Math.max(0, 1 - (agora - this.marca.t) / 900);
    const anel = Math.max(0, Math.min(1, (this.anelAte - agora) / 500));
    const ritmo = mexeu || marca > 0 || anel > 0 ? 0 : this.luz.festa > 0.02 ? 33 : this.luz.chuva > 0.02 || tocando ? 60 : Infinity;
    const calma = document.hasFocus() ? 0 : 50; // jogando em outra janela: no máximo 20 por segundo
    if (!this.sujo && agora - this.ultimo < Math.max(ritmo, calma)) return;
    if (mexeu) this.medirRitmo(passou);
    this.sujo = false;
    this.ultimo = agora;
    this.desenhar(agora, marca, anel);
  }

  // Placa fraca: se os quadros atrasam por um tempo, a resolução cai (e não volta, para não ficar indo e vindo).
  medirRitmo(ms) {
    if (ms > 250 || !document.hasFocus() || document.visibilityState !== 'visible') return;
    this.media += (ms - this.media) * 0.08;
    this.lento = this.media > 42 ? this.lento + 1 : 0;
    if (this.lento > 60 && this.cena.escala > 0.55) {
      this.cena.escala *= 0.75;
      this.lento = 0;
      this.media = 20;
      this.medir();
    }
  }

  animar(b, dt, agora) {
    let mexeu = false;
    const vida = b.saindo ? 0 : 1;
    if (b.vida !== vida) {
      b.vida = vida ? Math.min(1, b.vida + dt * 4) : Math.max(0, b.vida - dt * 4);
      mexeu = true;
      if (!b.vida && b.saindo) {
        b.el.remove();
        this.gente.delete(b.id);
        return true;
      }
    }
    const nivel = this.ctx.nivel(b.id, agora);
    const antes = b.nivel;
    b.nivel += (nivel - b.nivel) * Math.min(1, dt * (nivel > b.nivel ? 16 : 7));
    if (b.nivel < 0.004) b.nivel = 0;
    if (Math.abs(b.nivel - antes) > 0.002) mexeu = true;

    let alvoIx = 0;
    let alvoIz = 0;
    if (b.rota.length) {
      const [x, z, y] = b.rota[0];
      const [dx, dz] = [x - b.x, z - b.z];
      const d = Math.hypot(dx, dz);
      const subir = y > 0 || b.y > 0;
      const n = PASSO * dt * (subir ? 0.9 : 1);
      if (d <= n) {
        [b.x, b.z, b.y] = [x, z, y];
        b.rota.shift();
        if (y > 0) b.pouso = 1;
      } else {
        b.x += (dx / d) * n;
        b.z += (dz / d) * n;
        // Sentar é um pulinho até a almofada; levantar, um passo para baixo.
        if (y > 0) b.y = Math.max(b.y, y * Math.min(1, 1.25 - d));
        else if (b.y > 0) b.y = Math.max(0, b.y - dt * 2.4);
        alvoIx = (dx / d) * 0.1;
        alvoIz = (dz / d) * 0.1;
        b.fase += dt * 11;
      }
      mexeu = true;
    } else if (!(b.id === this.ctx.euId() && this.teclas.size)) {
      b.fase = 0;
    }
    if (!(b.id === this.ctx.euId() && this.teclas.size)) {
      b.ix += (alvoIx - b.ix) * Math.min(1, dt * 10);
      b.iz += (alvoIz - b.iz) * Math.min(1, dt * 10);
    }
    if (Math.abs(b.ix) + Math.abs(b.iz) > 0.002) mexeu = true;
    if (b.ar > 0 || b.vy) {
      b.vy -= 16 * dt;
      b.ar += b.vy * dt;
      if (b.ar <= 0) {
        b.pouso = Math.min(1, Math.abs(b.vy) / 6);
        b.ar = 0;
        b.vy = 0;
      }
      mexeu = true;
    }
    if (b.pouso > 0) {
      b.pouso = Math.max(0, b.pouso - dt * 4);
      mexeu = true;
    }
    const passo = b.fase ? Math.abs(Math.sin(b.fase)) : 0;
    // Na festa, com vídeo tocando, todo mundo balança.
    const danca = this.luz.festa > 0.5 && this.ctx.musica()?.playing ? Math.abs(Math.sin(agora / 240 + b.x)) * 0.5 : 0;
    if (danca) mexeu = true;
    b.salto = passo * 0.09 + danca * 0.12;
    b.estica = 1 + passo * 0.05 + b.nivel * 0.07 - Math.sin((b.pouso || 0) * Math.PI) * 0.16 + Math.max(-0.08, Math.min(0.12, b.vy * 0.02));
    return mexeu;
  }

  posicionar(b, alto, agora) {
    const porte = this.porte || 1;
    const alt = b.y + b.ar + b.salto;
    const topo = CABECA.y * porte * b.estica;
    const c = this.proj.tela(b.x + b.ix * topo, alt + topo, b.z + b.iz * topo);
    const pe = this.proj.tela(b.x, b.y, b.z + 0.36 * porte);
    const lado = 2 * CABECA.r * porte * c.s;
    const chave = `${c.x.toFixed(1)}|${c.y.toFixed(1)}|${lado.toFixed(1)}|${pe.y.toFixed(1)}`;
    if (chave !== b.chave) {
      b.chave = chave;
      b.el.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px)`;
      b.el.style.setProperty('--lado', `${lado.toFixed(1)}px`);
      b.el.style.setProperty('--pe', `${(pe.y - c.y).toFixed(1)}px`);
      b.el.style.zIndex = Math.round((b.z + 5) * 100);
      // No sofá ficam um atrás do outro: o nome vai para o lado, senão tampa quem está na frente.
      b.el.classList.toggle('sentado', b.y > 0.05);
    }
    // Os olhos acompanham quem fala; andando, o caminho; no silêncio, a TV ou alguém por perto.
    if (agora > b.trocaOlhar) {
      b.trocaOlhar = agora + 1600 + Math.random() * 3200;
      const outros = [...this.gente.values()].filter((o) => o !== b);
      b.olhaPara = this.ctx.musica()?.playing || !outros.length || Math.random() < 0.25 ? null : outros[Math.floor(Math.random() * outros.length)];
    }
    let [ax, az] = [0, -4.4];
    const foco = b.rota.length ? { x: b.rota[0][0], z: b.rota[0][1] } : alto && alto !== b ? alto : b.olhaPara && this.gente.has(b.olhaPara.id) ? b.olhaPara : null;
    if (foco) [ax, az] = [foco.x, foco.z];
    const l = Math.hypot(ax - b.x, az - b.z) || 1;
    b.ox += ((ax - b.x) / l - b.ox) * 0.12;
    b.oy += (((az - b.z) / l) * 0.7 - b.oy) * 0.12;
    const olhar = `${b.ox.toFixed(2)}|${b.oy.toFixed(2)}|${b.nivel.toFixed(2)}`;
    if (olhar !== b.olhar) {
      b.olhar = olhar;
      b.rosto.style.setProperty('--ox', b.ox.toFixed(2));
      b.rosto.style.setProperty('--oy', b.oy.toFixed(2));
      b.cabeca.style.setProperty('--n', b.nivel.toFixed(2));
    }
  }

  desenhar(agora, marca, anel) {
    if (!this.cena?.ok) return;
    const musica = this.ctx.musica();
    const [cor, claro] = parDe(this.ctx.servidor());
    const eu = this.eu();
    const t = agora / 1000;
    // A luz do vídeo oscila um pouco, como numa sala escura com a TV ligada.
    const vibra = musica?.playing ? 0.86 + 0.14 * Math.sin(t * 2.3) * Math.sin(t * 3.7 + 1) + 0.08 * Math.sin(t * 7.1) : 1;
    const corte = CLIMAS[this.climaId].css['panel-3'];
    this.cena.desenhar({
      t,
      clima: { ...this.luz, claro: !!CLIMAS[this.climaId].claro },
      porte: this.porte,
      pessoas: [...this.gente.values()].map((b) => ({ x: b.x, y: b.y + b.ar + b.salto, z: b.z, cor: b.cor, nivel: b.nivel * b.vida, estica: Math.max(0.05, b.estica * b.vida), ix: b.ix, iz: b.iz })),
      tv: { cores: this.coresTv, forca: this.forcaTv * vibra, capa: !!musica?.current && this.capaPronta },
      azulejo: { semente: semente(this.ctx.servidor()), cor: hexLinear(cor), claro: hexLinear(claro) },
      corte: [1, 3, 5].map((i) => parseInt(corte.slice(i, i + 2), 16) / 255),
      disco: this.disco,
      anel: eu ? [eu.x, eu.z, ALCANCE, anel] : [0, 0, 0, 0],
      marca: [this.marca.x, this.marca.z, 0.16 + (1 - marca) * 0.34, marca],
    });
  }
}

export { TV };
