// A casa como lugar: em cada cômodo as pessoas andam, sentam, reagem e acendem o ambiente quando falam.
// A luz e os móveis são da cena.js (WebGL); rostos, nomes e balões são HTML por cima, para ficarem
// nítidos, clicáveis e legíveis por leitor de tela. Só vai pela rede o destino de cada um:
// cada app calcula o mesmo caminho em volta dos móveis e anima sozinho.

import { CABECA, Cena, PLANTAS, Projecao, SALA, TV, VAO, hexLinear, livre } from './cena.js';
import { CLIMAS, misturar } from './climas.js';
import { parDe, semente } from './azulejo.js';
import { Enquadro } from './enquadro.js';
import { figura, rostoSvg } from './figurino.js';
import { BOLA, COMODOS, PORTA, indiceDe, jogosDe } from './jogos/regras.js';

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
const mapas = new Map(); // cômodo -> a grade de onde dá para pisar

function chaoLivre(comodo, i, k) {
  let mapa = mapas.get(comodo);
  if (!mapa) {
    mapa = new Uint8Array(NX * NZ);
    for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) mapa[b * NX + a] = livre(comodo, ...ponto(a, b)) ? 1 : 0;
    mapas.set(comodo, mapa);
  }
  return i >= 0 && k >= 0 && i < NX && k < NZ && mapa[k * NX + i] === 1;
}

function celulaLivre(comodo, x, z) {
  const [ci, ck] = celula(x, z);
  let melhor = null;
  for (let r = 0; r < 12 && !melhor; r++) {
    let dist = Infinity;
    for (let k = ck - r; k <= ck + r; k++) {
      for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(k - ck)) !== r || !chaoLivre(comodo, i, k)) continue;
        const [px, pz] = ponto(i, k);
        const d = Math.hypot(px - x, pz - z);
        if (d < dist) [dist, melhor] = [d, [i, k]];
      }
    }
  }
  return melhor || celula(0, 2.5);
}

const retaLivre = (comodo, a, b) => {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12);
  for (let k = 1; k < n; k++) if (!livre(comodo, a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, 0.22)) return false;
  return true;
};

// A* na grade e depois corta as quinas: o caminho sai em linhas retas entre os móveis.
export function caminho(comodo, x0, z0, x1, z1) {
  const de = [x0, z0];
  const direto = livre(comodo, x1, z1, 0.24);
  const ate = direto ? [x1, z1] : ponto(...celulaLivre(comodo, x1, z1));
  if (livre(comodo, x0, z0, 0.2) && retaLivre(comodo, de, ate)) return [ate];
  const [ai, ak] = celulaLivre(comodo, x0, z0);
  const [bi, bk] = celulaLivre(comodo, ...ate);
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
        if ((!di && !dk) || !chaoLivre(comodo, i + di, k + dk) || (di && dk && (!chaoLivre(comodo, i + di, k) || !chaoLivre(comodo, i, k + dk)))) continue;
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
    while (j > i && !retaLivre(comodo, atual, pontos[j])) j--;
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

// ---------- a casa ----------

const PASSAGEM = 0.62; // segundos para a câmera ir de um cômodo ao outro
const suave = (t) => t * t * (3 - 2 * t);
const APAGADO = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];

export class Sala {
  // ctx: o que a casa precisa do app (ver criarSala em app.js).
  constructor(raiz, ctx) {
    this.raiz = raiz;
    this.ctx = ctx;
    this.canvas = raiz.querySelector('canvas');
    this.camada = raiz.querySelector('.sala-gente');
    this.tvEl = raiz.querySelector('.sala-tv');
    this.logo = raiz.querySelector('.descanso');
    this.pecas = [...raiz.querySelectorAll('.sala-peca')];
    this.portas = [...raiz.querySelectorAll('.sala-porta')];
    this.feixe = raiz.querySelector('.sala-feixe');
    this.telaoEl = raiz.querySelector('.telao');
    this.comodo = raiz.dataset.comodo = 'sala';
    this.passagem = null; // { de, sinal, t }: a câmera entre dois cômodos
    this.rola = 0; // o telão, de enrolado (0) a aberto (1)
    this.perto = 0; // a câmera chegando perto da TV
    this.penumbra = 0; // a luz baixa quando começa uma tela
    this.bola = { x: 0, y: 0, z: 0, giro: [0, 0, 1, 0], ex: 0, ez: 0 };
    this.gente = new Map();
    this.enquadro = new Enquadro(); // o rosto de quem está com a câmera ligada, no meio da bolinha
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
    // A qualidade do 3D na janela e na casa grande, cada uma com a sua: uma tem bem mais pixels que a outra.
    this.modo = 'janela';
    this.nitidez = { janela: { escala: 1, parou: false }, grande: { escala: 1, parou: false } };
    this.lento = 0;
    this.folga = 0;
    this.prova = null;
    this.media = 16;
    this.ligar();
  }

  ligar() {
    this.raiz.addEventListener('pointerdown', (e) => (this.toque = { x: e.clientX, y: e.clientY }));
    this.raiz.addEventListener('click', (e) => {
      // Um boneco parado na frente do nome de um jogo não pode impedir ninguém de abrir o jogo (nem de calar a Batucada).
      if (e.target.closest('.b-cabeca')) {
        const nome = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.closest('.peca-etiqueta, .bt-parede button'));
        if (nome) {
          e.stopPropagation(); // senão este mesmo toque conta como "fora do painel" e fecha o jogo
          return nome.closest('button').click();
        }
      }
      if (e.target.closest('button, a, input, .boneco, .sala-peca, .jogo, .telao, .casa-barra')) return;
      // Arrastou o dedo ou o mouse: não é um "vá para lá".
      if (this.toque && Math.hypot(e.clientX - this.toque.x, e.clientY - this.toque.y) > 10) return;
      const r = this.canvas.getBoundingClientRect();
      this.irPara(e.clientX - r.left, e.clientY - r.top);
    });
    const digitando = (e) => e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, dialog, [contenteditable]');
    const setas = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd', w: 'w', a: 'a', s: 's', d: 'd' };
    window.addEventListener('keydown', (e) => {
      if (!this.visivel || digitando(e) || this.ctx.jogando()) return;
      const tecla = setas[e.key.toLowerCase()];
      if (tecla) {
        e.preventDefault();
        this.teclas.add(tecla);
      } else if (e.key === ' ' && !e.target.closest?.('button, a, [role="button"]')) {
        e.preventDefault();
        if (!e.repeat && !this.chutar(true)) this.reagir('pulo');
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
    this.cena = new Cena(this.canvas, this.proj, this.comodo);
    const ok = await this.cena.pronta;
    this.raiz.classList.toggle('sem-3d', !ok);
    if (ok) {
      // Sem placa de vídeo (desenho pela CPU): metade da resolução já de saída.
      const info = this.cena.gl.getExtension('WEBGL_debug_renderer_info');
      const nome = info ? this.cena.gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
      if (/swiftshader|llvmpipe|basic render|software/i.test(nome)) for (const n of Object.values(this.nitidez)) Object.assign(n, { escala: 0.5, parou: true });
    }
    this.medir();
    // Um quadro com a sala já desenhada, e só então ela aparece.
    requestAnimationFrame(() => requestAnimationFrame(() => this.raiz.classList.remove('abrindo')));
    if (this.visivel) this.adiantar();
  }

  // Monta os cômodos que faltam, um por vez e começando pelos vizinhos, para a porta abrir sem engasgo.
  async adiantar() {
    if (this.adiantando || !this.cena?.ok) return;
    this.adiantando = true;
    const aqui = indiceDe(this.comodo);
    for (const c of [...COMODOS].sort((a, b) => Math.abs(indiceDe(a.id) - aqui) - Math.abs(indiceDe(b.id) - aqui))) {
      if (!this.visivel) break;
      await this.cena.preparar(c.id);
      chaoLivre(c.id, 0, 0);
      await new Promise((r) => setTimeout(r, 60));
    }
    this.adiantando = false;
  }

  // ---------- cômodos ----------

  // Troca o cômodo à vista. A câmera escorrega para o lado, como numa casa de bonecas cortada ao meio.
  // caindo: veio teleportado, então aparece no lugar em vez de entrar andando pela porta.
  entrarNoComodo(id, caindo = false) {
    if (!PLANTAS[id] || id === this.comodo) return;
    const sinal = Math.sign(indiceDe(id) - indiceDe(this.comodo));
    const de = this.comodo;
    this.comodo = id;
    this.passagem = this.visivel && !semPressa() && this.cena?.ok ? { de, sinal, caindo, t: 0 } : null;
    this.rolaDe = this.rola;
    this.rola = 0;
    this.capaDe = undefined;
    this.anelAte = 0;
    this.marca.t = 0;
    this.raiz.dataset.comodo = id;
    this.raiz.classList.toggle('passando', !!this.passagem);
    this.medir();
    this.sujo = true;
  }

  // Quantos metros para o lado cada cômodo está, enquanto a câmera passa.
  deslocaDe(comodo) {
    const p = this.passagem;
    if (!p) return comodo === this.comodo ? 0 : null;
    const k = suave(p.t);
    if (comodo === this.comodo) return p.sinal * VAO * (1 - k);
    return comodo === p.de ? -p.sinal * VAO * k : null;
  }

  vizinho(lado) {
    return COMODOS[indiceDe(this.comodo) + lado] || null;
  }

  // Vai andando até a porta e passa para o cômodo do lado.
  sairPelaPorta(lado) {
    const b = this.eu();
    const v = this.vizinho(lado);
    if (!b || !v || this.passagem) return;
    const pos = { x: lado * PORTA.x, z: PORTA.z, seat: -1 };
    this.mudar(b, pos);
    b.aoChegar = () => this.ctx.mudarComodo(v.id);
    // Longe da porta, um corridinha: ninguém quer esperar o boneco atravessar o cômodo todo.
    b.pressa = 1.75;
  }

  // Onde aparece quem entra: do lado de dentro da porta, se veio andando do vizinho.
  static lugarNaPorta(sinal, ocupados) {
    const opcoes = [[4.1, -2.3], [3.5, -2.1], [4.2, -1.7], [3.6, -1.6], [3.0, -1.9]].map(([x, z]) => ({ x: -sinal * x, z, seat: -1 }));
    return opcoes.find((o) => ocupados.every((p) => Math.hypot(p.x - o.x, p.z - o.z) > 0.6)) || opcoes[0];
  }

  // Onde aparece quem veio pela aba Jogos: no chão livre mais perto da frente do jogo.
  static lugarDoJogo(comodo, jogo, ocupados) {
    const { x0, x1, z } = PLANTAS[comodo].pecas[jogo];
    const opcoes = [0, 0.8, -0.8, 1.6, -1.6].map((lado) => {
      const [x, zz] = ponto(...celulaLivre(comodo, (x0 + x1) / 2 + lado, z + 0.9));
      return { x, z: zz, seat: -1 };
    });
    return opcoes.find((o) => ocupados.every((p) => Math.hypot(p.x - o.x, p.z - o.z) > 0.6)) || opcoes[0];
  }

  mostrar(visivel) {
    if (visivel === this.visivel) return;
    this.visivel = visivel;
    this.teclas.clear();
    if (!visivel) return;
    if (this.cena) this.adiantar();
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
    const px = (nome) => parseFloat(est.getPropertyValue(nome)) || 0;
    const lado = w < 600 ? 2 : 14;
    this.margens = { topo: px('--topo'), base: px('--base'), esq: px('--esq') || lado, dir: px('--dir') || lado };
    const modo = this.raiz.closest('.grande') ? 'grande' : 'janela';
    if (modo !== this.modo) {
      this.modo = modo;
      this.lento = this.folga = 0;
      this.prova = null;
    }
    this.cena.escala = this.nitidez[modo].escala;
    this.cena.redimensionar(w, h, this.margens);
    this.porte = Math.max(1, Math.min(1.55, 44 / (2 * CABECA.r * this.proj.tela(0, 0, 0).s)));
    this.encaixar();
    this.sujo = true;
  }

  // Põe a TV, a peça do jogo e as portas (que são HTML) em cima do lugar delas no 3D.
  encaixar() {
    const por = (el, r) => Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    por(this.tvEl, this.proj.tv());
    por(this.telaoEl, this.proj.tv());
    const planta = PLANTAS[this.comodo];
    this.pecas.forEach((el, i) => {
      const peca = planta.pecas[jogosDe(this.comodo)[i]];
      if (!peca) return;
      por(el, this.proj.caixa(peca));
      el.style.zIndex = Math.round((peca.z + 5) * 100);
    });
    this.portas.forEach((el, i) => {
      const lado = i ? 1 : -1;
      el.hidden = !this.vizinho(lado);
      // Do lado de fora da porta, sem sair da tela.
      const p = this.proj.tela(lado * SALA.x, 1.25, PORTA.z);
      const { esq, dir } = this.margens;
      const [w, max] = [el.offsetWidth, this.raiz.clientWidth - Math.max(4, dir)];
      el.style.left = `${i ? Math.min(p.x - 8, max - w) : Math.max(p.x + 8 - w, 4, esq)}px`;
      el.style.top = `${p.y}px`;
    });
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
    for (const b of this.gente.values()) if (!ids.has(b.id) && !b.saindo && b.comodo === this.comodo) this.despedir(b);
    for (const p of lista) {
      let b = this.gente.get(p.id);
      if (b?.saindo || (b && b.comodo !== this.comodo)) {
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
      <div class="b-camisa" aria-hidden="true"></div>
      <div class="b-cabeca"><div class="b-rosto"><i class="olho"></i><i class="olho"></i><i class="boca"></i></div><div class="b-lente" hidden><video autoplay playsinline muted></video></div></div>
      <button class="b-assistir" type="button" hidden></button>
      <div class="b-papel" hidden></div>
      <div class="b-balao" hidden></div>
      <div class="b-nome"><span class="b-icones"></span><span class="b-texto"></span></div>`;
    const q = (s) => el.querySelector(s);
    const assento = this.assentos[pos.seat];
    const b = {
      id: p.id, el, comodo: this.comodo, pos: { ...pos }, x: assento ? assento[0] : pos.x, z: assento ? assento[1] : pos.z, y: assento ? assento[2] : 0,
      rota: [], fase: 0, nivel: 0, ar: semPressa() || !this.visivel ? 0 : 2.4, vy: 0, estica: 1, ix: 0, iz: 0, vida: this.visivel ? 0 : 1, cor: hexLinear(p.color), ox: 0, oy: 0,
      cabeca: q('.b-cabeca'), rosto: q('.b-rosto'), camisa: q('.b-camisa'), assistir: q('.b-assistir'), lente: q('.b-lente'), video: q('video'), balao: q('.b-balao'), papel: q('.b-papel'), nome: q('.b-texto'), icones: q('.b-icones'), etiqueta: q('.b-nome'),
      olhaPara: null, trocaOlhar: 0, roupas: [],
    };
    el.style.setProperty('--pisca', `${-Math.random() * 5}s`);
    if (this.passagem && !this.passagem.caindo && p.id === this.ctx.euId()) {
      // Eu passando pela porta: já entro andando, sem cair do teto.
      b.ar = 0;
      b.vida = 1;
      b.x = -this.passagem.sinal * (SALA.x - 0.2);
      b.z = PORTA.z;
      b.rota = [[pos.x, pos.z, 0]];
    }
    q('.b-assistir').addEventListener('click', (e) => {
      e.stopPropagation();
      this.ctx.assistir(p.id);
    });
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
    b.rosto.hidden = !!cam;
    this.arrumar(b, p.roupa, !!cam);
    // A foto de perfil é a estampa da camiseta; sem foto, a inicial, como número de time.
    const estampa = p.avatar || p.name;
    if (b.estampa !== estampa) {
      b.estampa = estampa;
      b.camisa.classList.toggle('com-foto', !!p.avatar);
      b.camisa.style.backgroundImage = p.avatar ? `url("${p.avatar}")` : '';
      b.camisa.textContent = p.avatar ? '' : [...p.name.trim()][0]?.toUpperCase() || '';
    }
    const papel = this.ctx.papel(p.id);
    b.papel.hidden = papel === null;
    b.papel.textContent = papel ?? '';
    const live = this.ctx.live(p.id);
    b.assistir.hidden = !live;
    if (live && b.live !== live.html) {
      b.live = live.html;
      b.larguraBotao = 0;
      b.assistir.innerHTML = live.html;
      b.assistir.classList.toggle('ligado', live.assistindo);
      b.assistir.disabled = live.minha;
    }
    if (!live) b.live = null;
    b.transmite = !!live?.assistindo;
    b.lente.hidden = !cam;
    b.lente.classList.toggle('espelho', !!cam?.espelho);
    if ((cam?.stream || null) !== b.video.srcObject) {
      b.video.srcObject = cam?.stream || null;
      this.enquadro.novo(b);
    }
    if (cam && b.video.paused) b.video.play().catch(() => {});
    b.nome.textContent = eu ? 'você' : p.name;
    b.el.title = eu ? '' : p.name;
    const ic = this.ctx.icones(p);
    if (b.ic !== ic) b.icones.innerHTML = b.ic = ic;
  }

  // O chapéu e a roupa são malhas da cena; os óculos e o resto do rosto, um desenho por cima dos olhos.
  arrumar(b, roupa, camera) {
    const chave = JSON.stringify([roupa || 0, camera]);
    if (b.vestindo === chave) return;
    b.vestindo = chave;
    const [corpo, chapeu] = [figura('corpo', roupa?.corpo), figura('cabeca', roupa?.cabeca, camera)];
    b.roupas = [corpo, chapeu].filter(Boolean);
    b.rosto.querySelector('.b-acess')?.remove();
    b.rosto.insertAdjacentHTML('beforeend', rostoSvg(roupa?.rosto));
    // Roupa com frente própria: a inicial some, e a foto vira um broche.
    b.camisa.classList.toggle('broche', corpo?.letra === null);
    b.camisa.style.color = corpo?.letra || '';
    // Os balões sobem o tanto que o chapéu passa da cabeça.
    b.el.style.setProperty('--alto', (Math.max(0, chapeu?.alto || 0) / (2 * CABECA.r)).toFixed(3));
    b.chave = null;
  }

  // A câmera de alguém para mostrar em outro lugar: { stream, espelho, recorte }, com o rosto no meio como na bolinha.
  camera(pid) {
    const cam = this.ctx.camera(pid);
    return cam && { ...cam, recorte: this.gente.get(pid)?.video.style };
  }

  despedir(b) {
    b.saindo = true;
    b.el.classList.add('saindo');
  }

  get assentos() {
    return PLANTAS[this.comodo].assentos;
  }

  levar(b, pos) {
    b.pos = { ...pos };
    b.aoChegar = null;
    b.pressa = 1;
    const assento = this.assentos[pos.seat];
    const de = [b.x, b.z];
    if (!this.visivel) {
      [b.x, b.z, b.y] = assento ? assento : [pos.x, pos.z, 0];
      b.rota = [];
      return;
    }
    if (assento) b.rota = [...caminho(b.comodo, ...de, assento[0], assento[1]).map((p) => [...p, 0]), [...assento]];
    else b.rota = caminho(b.comodo, ...de, pos.x, pos.z).map((p) => [...p, 0]);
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
    if (!b || this.passagem) return;
    // Clicou na bola: corre até ela e chuta na direção em que vem.
    if (this.ctx.bola()) {
      const t = this.proj.tela(this.bola.x, this.bola.y + BOLA.r, this.bola.z);
      if (Math.hypot(px - t.x, py - t.y) < Math.max(22, t.s * 0.42)) return this.correrNaBola(b);
    }
    // Clicou num assento? O assento fica acima do chão, então a conta é na tela.
    let seat = -1;
    let perto = 1;
    this.assentos.forEach(([x, z, y], i) => {
      const t = this.proj.tela(x, y, z);
      const d = Math.hypot((px - t.x) / (0.46 * t.s), (py - t.y) / (0.36 * t.s));
      if (d < perto && !this.ocupado(i)) [perto, seat] = [d, i];
    });
    let { x, z } = this.proj.chao(px, py);
    if (seat < 0 && (Math.abs(x) > SALA.x + 0.4 || z > SALA.z + 0.5 || z < -SALA.z - 1.2)) return;
    // Clicou no tapete da porta (ou na parede dela): é para sair.
    if (seat < 0 && Math.abs(x) > 4.55 && Math.abs(z - PORTA.z) < PORTA.meia + 0.2 && this.vizinho(Math.sign(x))) return this.sairPelaPorta(Math.sign(x));
    if (seat >= 0) [x, z] = this.assentos[seat];
    else if (!livre(this.comodo, x, z)) [x, z] = ponto(...celulaLivre(this.comodo, x, z));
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
    b.aoChegar = null;
    // Encostou na porta indo para fora: passa.
    if (Math.abs(b.x) > 4.8 && Math.abs(b.z - PORTA.z) < PORTA.meia && dx * b.x > 0 && this.vizinho(Math.sign(dx))) {
      if (!this.passagem) this.ctx.mudarComodo(this.vizinho(Math.sign(dx)).id);
      return true;
    }
    if (b.y > 0 || !livre(b.comodo, b.x, b.z, 0.16)) {
      const [x, z] = ponto(...celulaLivre(b.comodo, b.x + dx * 0.5, b.z + dz * 0.5));
      [b.x, b.z, b.y] = [x, z, 0];
    }
    b.rota = [];
    const n = PASSO * dt;
    if (livre(b.comodo, b.x + dx * n, b.z, 0.2)) b.x += dx * n;
    if (livre(b.comodo, b.x, b.z + dz * n, 0.2)) b.z += dz * n;
    b.ix += (dx * 0.1 - b.ix) * 0.2;
    b.iz += (dz * 0.1 - b.iz) * 0.2;
    b.fase += dt * 11;
    [b.vx, b.vz] = [dx * PASSO, dz * PASSO];
    this.teclando = true;
    if (performance.now() - (this.enviado || 0) > 130) {
      this.enviado = performance.now();
      const limite = (v, m) => Math.max(-m, Math.min(m, v));
      const alvo = [limite(b.x + dx * 0.3, 5.1), limite(b.z + dz * 0.3, 4.1)];
      const [x, z] = livre(b.comodo, ...alvo, 0.2) ? alvo : [b.x, b.z];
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

  // ---------- a bola do quintal ----------

  correrNaBola(b) {
    const { x, z } = this.bola;
    const l = Math.hypot(x - b.x, z - b.z) || 1;
    // O destino passa um pouco da bola: o chute sai na direção da corrida.
    const alvo = { x: Math.max(-4.95, Math.min(4.95, x + ((x - b.x) / l) * 0.35)), z: Math.max(-3.2, Math.min(4.05, z + ((z - b.z) / l) * 0.35)), seat: -1 };
    this.mudar(b, { x: Math.round(alvo.x * 100) / 100, z: Math.round(alvo.z * 100) / 100, seat: -1 });
    b.pressa = 1.35;
  }

  // Encostou, chutou: para longe de mim e na direção em que venho. Com força (Espaço), a bola sobe.
  chutar(forte = false) {
    const b = this.eu();
    const jogo = this.ctx.bola();
    if (!b || !jogo || this.passagem || b.y > 0.05) return false;
    const agora = performance.now();
    const [dx, dz] = [this.bola.x - b.x, this.bola.z - b.z];
    const d = Math.hypot(dx, dz) || 0.01;
    if (d > (forte ? 1.05 : 0.5) || this.bola.y > 0.9 || agora - (this.chutou || 0) < 240) return false;
    this.chutou = agora;
    const [vx, vz] = [b.vx || 0, b.vz || 0];
    const corre = Math.hypot(vx, vz);
    let [ax, az] = [dx / d + (corre ? (vx / corre) * 0.9 : 0), dz / d + (corre ? (vz / corre) * 0.9 : 0)];
    const l = Math.hypot(ax, az) || 1;
    [ax, az] = [ax / l, az / l];
    const forca = forte ? 10.5 : 3.4 + corre * 1.15;
    jogo.chutar({ x: this.bola.x, z: this.bola.z, vx: ax * forca, vz: az * forca, vy: forte ? 4.2 : corre > 1 ? 1.2 : 0 });
    if (forte) b.pouso = 0.7;
    return true;
  }

  // Leva a bola para onde a conta diz que ela está agora. Quando chega um chute novo, a diferença some aos poucos.
  moverBola(dt) {
    const jogo = this.ctx.bola();
    if (!jogo) return false;
    const o = this.bola;
    const p = jogo.onde();
    if (jogo.versao !== o.versao) {
      if (o.versao !== undefined) [o.ex, o.ez] = [o.x - p.x, o.z - p.z];
      o.versao = jogo.versao;
      if (Math.hypot(o.ex, o.ez) > 2.5) o.ex = o.ez = 0;
    }
    const some = Math.exp(-dt * 11);
    [o.ex, o.ez] = [o.ex * some, o.ez * some];
    const [x, z] = [p.x + o.ex, p.z + o.ez];
    const [mx, mz] = [x - o.x, z - o.z];
    const andou = Math.hypot(mx, mz);
    if (andou > 0.0004) {
      // O giro acumulado de verdade pediria uma matriz; o eixo da vez já engana bem.
      const eixo = [mz / andou, 0, -mx / andou];
      o.giro = [...eixo, (o.giro[3] + andou / BOLA.r) % (Math.PI * 2)];
    }
    const mexeu = andou > 0.0004 || Math.abs(p.y - o.y) > 0.0004;
    [o.x, o.y, o.z] = [x, p.y, z];
    return mexeu;
  }

  // ---------- TV e telão ----------

  atualizarTv() {
    const planta = PLANTAS[this.comodo];
    const atual = this.ctx.musica()?.current;
    const live = this.ctx.telao();
    this.abre = planta.tvFixa || live || (atual && this.ctx.videoNaTv()) ? 1 : 0;
    this.tvEl.classList.toggle('ligada', !!atual || live);
    this.tvEl.classList.toggle('enrolada', !this.abre);
    this.tvEl.tabIndex = this.abre ? 0 : -1;
    this.tvEl.setAttribute('aria-label', atual ? `Na tela: ${atual.title}` : 'Tela do Cinema: escolher o filme');
    const id = live ? null : atual?.videoId || null;
    this.sujo = true;
    if (id === this.capaDe) return;
    this.capaDe = id;
    this.capaPronta = false;
    if (!id) return;
    const img = new Image();
    img.onload = () => {
      if (this.capaDe !== id) return;
      this.capaPronta = true;
      this.cena?.mostrarCapa(img);
      this.coresTv = this.tresCores(img) || this.coresTv;
      this.sujo = true;
    };
    img.src = `/api/thumb/${id}`;
  }

  // Três faixas da imagem viram as três luzes da TV.
  tresCores(img) {
    try {
      if (!this.amostra) {
        const c = document.createElement('canvas');
        [c.width, c.height] = [3, 1];
        this.amostra = c.getContext('2d', { willReadFrequently: true });
      }
      this.amostra.drawImage(img, 0, 0, 3, 1);
      const px = this.amostra.getImageData(0, 0, 3, 1).data;
      return [0, 1, 2].map((i) => {
        const cor = [0, 1, 2].map((k) => (px[i * 4 + k] / 255) ** 2.2);
        const meio = (cor[0] + cor[1] + cor[2]) / 3;
        const viva = cor.map((v) => Math.max(0.01, meio + (v - meio) * 1.7));
        const pico = Math.max(...viva, 0.08);
        return viva.map((v) => (v / pico) * Math.min(1, 0.35 + pico));
      });
    } catch {
      return null; // vídeo que o navegador não deixa ler
    }
  }

  // Tela compartilhada: a cor do que está passando ilumina o cômodo, ao vivo.
  iluminarComTela(agora, dt) {
    const video = this.ctx.telao();
    if (!video) return false;
    if (agora - (this.olhouTela || 0) > 180 && video.readyState >= 2) {
      this.olhouTela = agora;
      this.coresAlvo = this.tresCores(video) || this.coresAlvo;
    }
    if (!this.coresAlvo) return false;
    let mudou = 0;
    const k = Math.min(1, dt * 5);
    this.coresTv = this.coresTv.map((c, i) => c.map((v, j) => {
      const d = (this.coresAlvo[i][j] - v) * k;
      mudou = Math.max(mudou, Math.abs(d));
      return v + d;
    }));
    return mudou > 0.0015;
  }

  // Quem está na frente da TV ou da peça do jogo aparece na frente mesmo: o HTML ganha um furo no formato
  // da pessoa, e por ele se vê o boneco em 3D que está embaixo.
  recortar() {
    const furar = (el, r, z) => {
      if (!el) return;
      const furos = [];
      if (!this.passagem) {
        for (const b of this.gente.values()) {
          if (b.z <= z || !b.contorno || b.comodo !== this.comodo) continue;
          for (const [x, y, rx, ry] of b.contorno) {
            if (x + rx < r.left || x - rx > r.left + r.width || y + ry < r.top || y - ry > r.top + r.height) continue;
            furos.push(`radial-gradient(${rx.toFixed(1)}px ${ry.toFixed(1)}px at ${(x - r.left).toFixed(1)}px ${(y - r.top).toFixed(1)}px, transparent 97%, #000)`);
          }
        }
      }
      const mascara = furos.join(',');
      if ((el.furos || '') === mascara) return;
      el.furos = mascara;
      el.style.webkitMaskImage = el.style.maskImage = mascara;
      // Sem isto as camadas se somam, e um furo tapa o outro.
      el.style.webkitMaskComposite = 'source-in';
      el.style.maskComposite = 'intersect';
    };
    // O rosto e a estampa também são HTML: some deles o que está atrás da cabeça ou do chapéu de alguém.
    for (const b of this.gente.values()) {
      if (!b.contorno) continue;
      const [{ x, y, lado }, m] = [b.onde, b.onde.lado * 0.27];
      furar(b.rosto, { left: x - lado / 2, top: y - lado / 2, width: lado, height: lado }, b.z);
      furar(b.camisa, { left: b.onde.px - m, top: b.onde.py - m, width: 2 * m, height: 2 * m }, b.z);
    }
    const tv = this.proj.tv();
    furar(this.tvEl, tv, TV.z);
    furar(this.telaoEl, tv, TV.z);
    furar(this.ctx.videoEl(), tv, TV.z);
    const planta = PLANTAS[this.comodo];
    this.pecas.forEach((el, i) => {
      const peca = planta.pecas[jogosDe(this.comodo)[i]];
      if (!peca) return;
      furar(el.firstElementChild, this.proj.caixa(peca), peca.z);
      // O telão desce na frente do que está na parede do fundo.
      const coberta = peca.z < -4 && peca.x0 < TV.x1 && peca.x1 > TV.x0 && this.rola > 0.1 && !planta.tvFixa;
      el.classList.toggle('coberta', coberta);
      this.raiz.classList.toggle(`coberta-${i}`, coberta);
    });
  }

  // O facho de luz de quem está transmitindo até a tela.
  tracarFeixe() {
    const quem = this.ctx.telao() && !this.passagem && this.rola > 0.9 && [...this.gente.values()].find((b) => b.transmite && !b.saindo);
    this.feixe.classList.toggle('aceso', !!quem);
    if (!quem) return;
    const c = this.proj.tela(quem.x, quem.y + quem.ar + CABECA.y * (this.porte || 1) + 0.3, quem.z);
    const r = this.proj.tv();
    const chave = [c.x, c.y, r.left, r.top, r.width].map((v) => v.toFixed(0)).join();
    if (chave === this.feixeEm) return;
    this.feixeEm = chave;
    this.feixe.firstElementChild.setAttribute('points', `${c.x},${c.y} ${r.left},${r.top + r.height} ${r.left},${r.top} ${r.left + r.width},${r.top} ${r.left + r.width},${r.top + r.height}`);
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
    if (this.canto !== undefined && canto !== this.canto) {
      this.gritar('No canto!', this.tvEl);
      this.festejar(triangular(ax) < 0.5 ? caixa.left : caixa.left + caixa.width, triangular(ay) < 0.5 ? caixa.top : caixa.top + caixa.height);
    }
    this.canto = canto;
  }

  // Um grito grande por cima da TV ou do cômodo.
  gritar(texto, onde = this.raiz) {
    const aviso = document.createElement('div');
    aviso.className = 'no-canto';
    aviso.textContent = texto;
    onde.append(aviso);
    setTimeout(() => aviso.remove(), 2600);
  }

  // Alguém ganhou um jogo: confete a partir da peça (ou, no gol, da rede).
  comemorar(que, jogo) {
    if (!this.visivel) return;
    if (que === 'gol') {
      const p = this.proj.tela(this.bola.x, 0.6, this.bola.z);
      this.gritar('GOOOL!');
      return this.festejar(p.x, p.y);
    }
    const { pecas } = PLANTAS[this.comodo];
    const c = this.proj.caixa(pecas[jogo] || Object.values(pecas)[0]);
    this.festejar(c.left + c.width / 2, c.top + c.height / 2);
  }

  festejar(x, y) {
    if (semPressa()) return;
    for (let i = 0; i < 34; i++) {
      const p = document.createElement('i');
      p.className = 'confete';
      Object.assign(p.style, { left: `${x}px`, top: `${y}px`, background: CORES_TV[i % CORES_TV.length] });
      this.raiz.append(p);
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
    if (this.passagem) {
      this.passagem.t = Math.min(1, this.passagem.t + dt / PASSAGEM);
      mexeu = true;
      if (this.passagem.t >= 1) {
        this.passagem = null;
        this.raiz.classList.remove('passando');
        for (const b of this.gente.values()) if (b.comodo !== this.comodo) this.sumir(b);
        this.adiantar();
      }
    }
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
    const live = this.ctx.telao();
    const fixa = PLANTAS[this.comodo].tvFixa;
    if (!live && !musica?.current && fixa) this.descanso();
    if (this.moverBola(dt)) mexeu = true;
    if (this.ctx.bola()) this.chutar();
    const brilhoJogo = this.ctx.brilhoDoJogo?.(agora);
    if (this.iluminarComTela(agora, dt)) mexeu = true;
    const abre = this.passagem ? 0 : this.abre || 0;
    if (Math.abs(abre - this.rola) > 0.001) {
      this.rola = fixa ? 1 : abre > this.rola ? Math.min(abre, this.rola + dt * 2.1) : Math.max(abre, this.rola - dt * 2.8);
      this.raiz.classList.toggle('tela-aberta', this.rola > 0.98);
      mexeu = true;
    } else this.raiz.classList.toggle('tela-aberta', this.rola > 0.98);
    const vaiPerto = this.ctx.dePerto() && !this.passagem && this.rola > 0.95 ? 1 : 0;
    if (Math.abs(vaiPerto - this.perto) > 0.0005) {
      this.perto += (vaiPerto - this.perto) * Math.min(1, dt * 6);
      if (Math.abs(vaiPerto - this.perto) < 0.002) this.perto = vaiPerto;
      this.proj.perto = suave(this.perto);
      this.medir();
      mexeu = true;
    }
    // No Cinema, apertou o play, a luz apaga.
    const escuro = live || (fixa && tocando) ? 1 : 0;
    if (Math.abs(escuro - this.penumbra) > 0.004) {
      this.penumbra += (escuro - this.penumbra) * Math.min(1, dt * 2.6);
      mexeu = true;
    }

    // A luz do clima troca aos poucos.
    if (this.luzT < 1) {
      this.luzT = Math.min(1, this.luzT + dt / 1.3);
      const e = this.luzT;
      this.luz = misturar(this.luzDe, CLIMAS[this.climaId].cena, e * e * (3 - 2 * e));
      mexeu = true;
    }
    const ligada = fixa || this.rola > 0.5;
    const alvoTv = !ligada ? 0 : live ? 1.15 * Math.max(1, this.luz.tv) : (musica?.current ? (tocando ? 1 : 0.5) : 0.42) * this.luz.tv;
    if (Math.abs(alvoTv - this.forcaTv) > 0.01) {
      this.forcaTv += (alvoTv - this.forcaTv) * Math.min(1, dt * 4);
      mexeu = true;
    }
    if (tocando) this.disco += dt * 3.5;

    for (const b of this.gente.values()) this.posicionar(b, alto, agora);
    this.enquadro.olhar(this.gente.values(), agora);
    this.tracarFeixe();
    this.recortar();

    // Só desenha quando algo muda. Chuva, globo e vídeo pedem poucos quadros; parada, a sala não gasta nada.
    const marca = Math.max(0, 1 - (agora - this.marca.t) / 900);
    const anel = Math.max(0, Math.min(1, (this.anelAte - agora) / 500));
    this.brilhoJogo = brilhoJogo || null;
    const ritmo = mexeu || brilhoJogo || marca > 0 || anel > 0 ? 0 : this.luz.festa > 0.02 ? 33 : this.luz.chuva > 0.02 || tocando ? 60 : Infinity;
    const calma = document.hasFocus() ? 0 : 50; // jogando em outra janela: no máximo 20 por segundo
    if (!this.sujo && agora - this.ultimo < Math.max(ritmo, calma)) return;
    if (mexeu) this.medirRitmo(passou);
    this.sujo = false;
    this.ultimo = agora;
    this.desenhar(agora, marca, anel);
  }

  // Placa fraca: se os quadros atrasam por um tempo, a resolução cai (e não volta, para não ficar indo e vindo).
  // Placa com folga: a resolução sobe um degrau por vez, em prova. Se os quadros atrasarem, desce e fica por ali.
  medirRitmo(ms) {
    if (!this.cena?.ok || ms > 250 || !document.hasFocus() || document.visibilityState !== 'visible') return;
    this.media += (ms - this.media) * 0.08;
    const n = this.nitidez[this.modo];
    const mudar = (escala) => {
      n.escala = escala;
      this.lento = this.folga = 0;
      this.medir();
    };
    this.lento = this.media > 42 ? this.lento + 1 : 0;
    if (this.lento > 60 && n.escala > 0.55) {
      this.prova = null;
      n.parou = true;
      this.media = 20;
      return mudar(n.escala * 0.75);
    }
    if (this.prova) {
      if (--this.prova.faltam) return;
      const { de, media } = this.prova;
      this.prova = null;
      if (this.media < media * 1.2) return;
      n.parou = true;
      return mudar(de);
    }
    this.folga = this.media < 28 ? this.folga + 1 : 0;
    if (this.folga > 90 && !n.parou && n.escala < this.cena.maximo - 0.01) {
      this.prova = { de: n.escala, media: this.media, faltam: 60 };
      mudar(Math.min(this.cena.maximo, n.escala * 1.25));
    }
  }

  sumir(b) {
    b.el.remove();
    if (this.gente.get(b.id) === b) this.gente.delete(b.id);
  }

  animar(b, dt, agora) {
    let mexeu = false;
    const vida = b.saindo ? 0 : 1;
    if (b.vida !== vida) {
      b.vida = vida ? Math.min(1, b.vida + dt * 4) : Math.max(0, b.vida - dt * 4);
      mexeu = true;
    }
    // Fora do "if" de cima: quem saiu antes de aparecer já está em zero, e ficava para sempre como uma mancha no chão.
    if (b.saindo && !b.vida) {
      this.sumir(b);
      return true;
    }
    const nivel = this.ctx.nivel(b.id, agora);
    const antes = b.nivel;
    b.nivel += (nivel - b.nivel) * Math.min(1, dt * (nivel > b.nivel ? 16 : 7));
    if (b.nivel < 0.004) b.nivel = 0;
    if (Math.abs(b.nivel - antes) > 0.002) mexeu = true;

    let alvoIx = 0;
    let alvoIz = 0;
    const [x0, z0] = [b.x, b.z];
    if (b.rota.length) {
      const [x, z, y] = b.rota[0];
      const [dx, dz] = [x - b.x, z - b.z];
      const d = Math.hypot(dx, dz);
      const subir = y > 0 || b.y > 0;
      const n = PASSO * dt * (subir ? 0.9 : 1) * (b.pressa || 1);
      if (d <= n) {
        [b.x, b.z, b.y] = [x, z, y];
        b.rota.shift();
        if (y > 0) b.pouso = 1;
        if (!b.rota.length) {
          b.pressa = 1;
          const chegou = b.aoChegar;
          b.aoChegar = null;
          chegou?.();
        }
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
    if (b.id === this.ctx.euId() && !(this.teclas.size && !b.rota.length)) [b.vx, b.vz] = [(b.x - x0) / Math.max(dt, 0.001), (b.z - z0) / Math.max(dt, 0.001)];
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
    const batida = this.ctx.batida();
    const ginga = batida === null || b.fase || b.comodo !== this.comodo ? 0 : Math.sin(batida * Math.PI);
    if (danca || ginga) mexeu = true;
    b.salto = passo * 0.09 + danca * 0.12 + ginga * 0.07;
    b.estica = 1 + passo * 0.05 + b.nivel * 0.07 - Math.sin((b.pouso || 0) * Math.PI) * 0.16 + ginga * 0.04 + Math.max(-0.08, Math.min(0.12, b.vy * 0.02));
    return mexeu;
  }

  posicionar(b, alto, agora) {
    const porte = this.porte || 1;
    const alt = b.y + b.ar + b.salto;
    const topo = CABECA.y * porte * b.estica;
    const desloca = this.deslocaDe(b.comodo);
    if (desloca === null) return this.sumir(b);
    const c = this.proj.tela(b.x + b.ix * topo, alt + topo, b.z + b.iz * topo, desloca);
    const pe = this.proj.tela(b.x, b.y, b.z + 0.36 * porte, desloca);
    // A estampa fica no peito: entre a cabeça e o chão, acompanhando quem pula ou se inclina.
    const peito = this.proj.tela(b.x + b.ix * 0.42, alt + 0.4 * porte * b.estica, b.z + 0.27 * porte, desloca);
    const lado = 2 * CABECA.r * porte * c.s;
    b.onde = { x: c.x, y: c.y, lado, px: peito.x, py: peito.y };
    // O contorno do boneco na tela: serve para ele aparecer na frente do que é HTML (a TV, o quadro).
    b.contorno = [[c.x, c.y, lado * 0.5, lado * 0.58 * b.estica], [(c.x + pe.x) / 2, c.y + (pe.y - c.y) * 0.62, lado * 0.4, (pe.y - c.y) * 0.44]];
    for (const f of b.roupas) for (const [x, y, rx, ry] of f.contorno) b.contorno.push([c.x + x * porte * c.s, c.y - (y - CABECA.y) * porte * b.estica * c.s, rx * porte * c.s, ry * porte * b.estica * c.s]);
    const chave = `${c.x.toFixed(1)}|${c.y.toFixed(1)}|${lado.toFixed(1)}|${pe.y.toFixed(1)}|${peito.y.toFixed(1)}`;
    if (chave !== b.chave) {
      b.chave = chave;
      b.el.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px)`;
      b.el.style.setProperty('--lado', `${lado.toFixed(1)}px`);
      b.el.style.setProperty('--pe', `${(pe.y - c.y).toFixed(1)}px`);
      b.camisa.style.transform = `translate(-50%, -50%) translate(${(peito.x - c.x).toFixed(1)}px, ${(peito.y - c.y).toFixed(1)}px)`;
      b.el.style.zIndex = Math.round((b.z + 5) * 100);
      // No sofá ficam um atrás do outro: o nome vai para o lado, senão tampa quem está na frente.
      b.el.classList.toggle('sentado', b.y > 0.05);
    }
    // Perto da borda, o botão de assistir encosta nela em vez de ser cortado.
    if (!b.assistir.hidden) {
      const meia = (b.larguraBotao ||= b.assistir.offsetWidth) / 2 + 6;
      const desvia = Math.round(Math.max(meia, Math.min(this.proj.w - meia, c.x)) - c.x);
      if (desvia !== b.desvia) b.assistir.style.setProperty('--desvia', `${(b.desvia = desvia)}px`);
    }
    // Os olhos acompanham quem fala; andando, o caminho; no silêncio, a TV ou alguém por perto.
    if (agora > b.trocaOlhar) {
      b.trocaOlhar = agora + 1600 + Math.random() * 3200;
      const outros = [...this.gente.values()].filter((o) => o !== b && o.comodo === b.comodo);
      b.olhaPara = this.ctx.musica()?.playing || !outros.length || Math.random() < 0.25 ? null : outros[Math.floor(Math.random() * outros.length)];
    }
    let [ax, az] = this.ctx.bola() ? [this.bola.x, this.bola.z] : [0, -4.4];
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
    const vibra = musica?.playing && !this.ctx.telao() ? 0.86 + 0.14 * Math.sin(t * 2.3) * Math.sin(t * 3.7 + 1) + 0.08 * Math.sin(t * 7.1) : 1;
    const corte = CLIMAS[this.climaId].css['panel-3'];
    const vista = (comodo) => {
      const aqui = comodo === this.comodo;
      const i = indiceDe(comodo);
      const planta = PLANTAS[comodo];
      const jogo = aqui && this.rola < 0.5 ? this.brilhoJogo : null;
      const forca = aqui ? this.forcaTv * vibra : planta.tvFixa ? 0.42 * this.luz.tv : 0;
      return {
        comodo,
        desloca: this.deslocaDe(comodo),
        pessoas: [...this.gente.values()]
          .filter((b) => b.comodo === comodo)
          .map((b) => ({ x: b.x, y: b.y + b.ar + b.salto, z: b.z, cor: b.cor, nivel: b.nivel * b.vida, estica: Math.max(0.05, b.estica * b.vida), ix: b.ix, iz: b.iz, roupas: b.roupas })),
        tv: { cores: jogo ? jogo.cores : aqui || planta.tvFixa ? this.coresTv : APAGADO, forca: jogo ? jogo.forca : forca, capa: aqui && !!musica?.current && this.capaPronta && !this.ctx.telao() },
        rola: aqui ? this.rola : this.passagem && !planta.tvFixa ? (this.rolaDe || 0) * (1 - this.passagem.t) : 0,
        // A porta acende quando tem gente do outro lado.
        portas: [i - 1, i + 1].map((k) => (COMODOS[k] && this.ctx.temGente(COMODOS[k].id) ? (this.luz.abajurF > 0.1 ? [0.95, 0.56, 0.24] : [0.85, 0.78, 0.66]) : null)),
        anel: aqui && eu ? [eu.x, eu.z, ALCANCE, anel] : [0, 0, 0, 0],
        marca: aqui ? [this.marca.x, this.marca.z, 0.16 + (1 - marca) * 0.34, marca] : [0, 0, 0, 0],
        bola: comodo === 'quintal' ? this.bola : null,
      };
    };
    // Com uma tela passando, a luz da casa baixa: é a tela que ilumina.
    const k = 1 - 0.62 * this.penumbra;
    const luz = this.luz;
    const baixa = (v) => v.map((x) => x * k);
    this.cena.desenhar({
      t,
      clima: { ...luz, sol: baixa(luz.sol), ambAlto: baixa(luz.ambAlto), ambBaixo: baixa(luz.ambBaixo), abajurF: luz.abajurF * k, claro: !!CLIMAS[this.climaId].claro },
      porte: this.porte,
      azulejo: { semente: semente(this.ctx.servidor()), cor: hexLinear(cor), claro: hexLinear(claro) },
      corte: [1, 3, 5].map((i) => parseInt(corte.slice(i, i + 2), 16) / 255),
      disco: this.disco,
      vistas: this.passagem ? [vista(this.passagem.de), vista(this.comodo)] : [vista(this.comodo)],
    });
  }
}

export { TV };
