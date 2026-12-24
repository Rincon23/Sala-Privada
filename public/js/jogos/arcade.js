// O que os jogos de correr dividem: a tela (grande no painel, pequena na peça do cômodo), a contagem, os
// controles de teclado e de dedo e o pódio. Cada jogo herda daqui e desenha o seu mundo.
import { bip, el, limpo, minutos, podio, semPressa, troca } from './comum.js';
import { Mesa } from './mesa.js';
import { CORES_ARENA } from './regras.js';

const DIRECOES = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3, W: 0, D: 1, S: 2, A: 3 };
const SETAS = ['m6 15 6-6 6 6', 'm9 6 6 6-6 6', 'm6 9 6 6 6-6', 'm15 6-6 6 6 6'];
const seta = (d) => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${SETAS[d]}"/></svg>`;

export const folha = (w, h) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  return [c, c.getContext('2d')];
};
export const mistura = (cor, outra, k) => {
  const [a, b] = [cor, outra].map((x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)));
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};

export class Arcade {
  // giro: só esquerda e direita (rastro); os outros usam as quatro direções.
  constructor(casa, { id, nome, largura, altura, dica, como, giro = false, inicio }) {
    Object.assign(this, { casa, nome, largura, altura, dica, giro });
    this.e = { fase: 'mesa', j: [], comeca: 0, acaba: 0, ...inicio };
    [this.folha, this.c] = folha(largura, altura);
    this.peca = el('<div class="ar-peca"><canvas width="336" height="210"></canvas></div>');
    this.mini = this.peca.firstElementChild.getContext('2d');
    this.mesa = new Mesa(casa, { nome, cores: CORES_ARENA, noMeio: true });
    const pad = giro
      ? `<div class="ar-pad giro">${[3, 1].map((d) => `<button type="button" data-d="${d}" aria-label="${d === 3 ? 'Esquerda' : 'Direita'}">${seta(d)}</button>`).join('')}</div>`
      : `<div class="ar-pad">${[0, 3, 1, 2].map((d) => `<button type="button" data-d="${d}" aria-label="${['Cima', 'Direita', 'Baixo', 'Esquerda'][d]}">${seta(d)}</button>`).join('')}</div>`;
    this.painel = el(`<div class="ar ar-${id}">
      <div class="ar-tela" style="--r:${largura / altura}"><div class="ar-conta" aria-live="polite"></div><div class="ar-capa"></div></div>
      <div class="ar-barra" hidden></div>
      <p class="ar-dica">${como}</p>
      ${pad}
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.folha.setAttribute('aria-label', nome);
    this.q('.ar-tela').prepend(this.folha);
    this.q('.ar-barra').after(this.mesa.gente);
    this.painel.append(this.mesa.botoes);
    this.ligarToque();
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  get jogando() {
    return this.e.fase === 'jogando';
  }

  get correndo() {
    return this.jogando && this.casa.agora() >= this.e.comeca;
  }

  virar(d) {
    this.quer = d; // vale até sem internet: na volta, o servidor fica sabendo
    if (!this.jogando || this.lado < 0 || this.virou === d) return;
    this.virou = d;
    this.casa.jogar('virar', { d });
  }

  // Rastro no dedo: cada dedo segura um lado; soltar um devolve a curva do que ficou.
  dedos = new Map();

  segurar(id, d) {
    this.dedos.delete(id);
    if (d) this.dedos.set(id, d);
    this.virar([...this.dedos.values()].at(-1) || 0);
  }

  ligarToque() {
    let dedo = null;
    const alvo = this.q('.ar-tela');
    alvo.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      alvo.setPointerCapture?.(e.pointerId);
      dedo = { x: e.clientX, y: e.clientY };
      if (!this.giro) return;
      const r = alvo.getBoundingClientRect();
      this.segurar(e.pointerId, e.clientX < r.left + r.width / 2 ? -1 : 1);
    });
    // Arrastar o dedo vira para aquele lado, quantas vezes quiser sem levantar.
    alvo.addEventListener('pointermove', (e) => {
      if (!dedo || this.giro) return;
      const [dx, dy] = [e.clientX - dedo.x, e.clientY - dedo.y];
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
      dedo = { x: e.clientX, y: e.clientY };
      this.virar(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
    });
    for (const t of ['pointerup', 'pointercancel']) alvo.addEventListener(t, (e) => {
      dedo = null;
      if (this.giro) this.segurar(e.pointerId, 0);
    });
    const pad = this.q('.ar-pad');
    pad.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-d]');
      if (!b) return;
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      const d = Number(b.dataset.d);
      if (this.giro) this.segurar(e.pointerId, d === 3 ? -1 : 1);
      else this.virar(d);
    });
    if (this.giro) for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, (e) => this.segurar(e.pointerId, 0));
  }

  tecla(e, desceu) {
    const d = DIRECOES[e.key];
    if (d === undefined || !this.jogando || this.lado < 0) return false;
    if (!this.giro) {
      if (desceu && !e.repeat) this.virar(d); // tecla segurada não enche a fila de viradas
      return true;
    }
    if (d !== 1 && d !== 3) return true;
    this.segura ||= new Set();
    if (desceu) this.segura.add(d);
    else this.segura.delete(d);
    const l = [...this.segura];
    this.virar(l.length ? (l.at(-1) === 3 ? -1 : 1) : 0);
    return true;
  }

  soltar() {
    this.segura?.clear();
    this.dedos.clear();
    if (this.giro) this.virar(0);
  }

  aoFechar() {
    this.soltar();
  }

  resumo() {
    return this.mesa.resumo(this.e);
  }

  receber(msg) {
    if (msg.estado) {
      const antes = this.e;
      this.e = msg.estado;
      this.virou = undefined; // quem caiu e voltou, ou sentou agora, pode repetir a mesma direção
      if (this.e.fase !== antes.fase || this.e.comeca !== antes.comeca) {
        this.virou = undefined;
        this.contou = -1;
        if (this.jogando) this.fim = null;
      }
      if (this.e.fase === 'fim') {
        const pts = this.e.j.map((x) => x?.pontos ?? -1);
        this.e.venceu = pts.flatMap((n, i) => (n === Math.max(...pts) ? [i] : [])); // empate: ganham todos
      }
      this.aoEstado(antes, msg);
      if (this.recebeu && this.e.fase === 'fim' && antes.fase === 'jogando') this.acabou();
      this.recebeu = true;
      this.mostrar();
    } else {
      if (msg.p) {
        this.e.j.forEach((x, i) => x && (x.pontos = msg.p[i]));
        this.mostrar();
      }
      this.aoTique(msg);
    }
    this.suja = true;
  }

  acabou() {
    if (this.casa.aberto()) [392, 523, 659, 784].forEach((f, i) => bip(this.casa.som(), f, 0.18, { tipo: 'triangle', vol: 0.1, atraso: i * 0.1 }));
    if (this.e.venceu.includes(this.lado)) this.casa.festejar();
  }

  mostrar() {
    const { e, lado } = this;
    this.painel.dataset.fase = e.fase;
    this.painel.classList.toggle('dentro', lado >= 0);
    const lista = e.j.map((x, i) => x && { nome: i === lado ? 'Você' : x.nome, cor: CORES_ARENA[i], n: this.noPodio(x, i) }).filter(Boolean);
    troca(this.q('.ar-capa'), e.fase === 'mesa' ? `<p>${limpo(this.dica)}</p>` : e.fase === 'fim' ? podio(lista, this.unidade) : '');
    this.mesa.mostrar(e, { conta: (p) => (e.fase === 'mesa' ? '' : this.conta(p)) });
    this.casa.mudou();
  }

  conta(p) {
    return p.pontos;
  }

  noPodio(p) {
    return p.pontos;
  }

  // 3, 2, 1 antes de valer, com a cor de cada um.
  contagem() {
    const falta = this.jogando ? Math.ceil((this.e.comeca - this.casa.agora()) / 1000) : 0;
    const n = falta > 0 && falta < 5 ? Math.min(falta, 3) : 0;
    if (n === this.contou) return;
    const x = this.q('.ar-conta');
    if (n) {
      const eu = this.lado;
      x.innerHTML = `<b>${n}</b>${eu >= 0 ? `<span style="--c:${CORES_ARENA[eu]}">Esta é a sua cor</span>` : ''}`;
      if (this.casa.aberto()) bip(this.casa.som(), 440, 0.09, { tipo: 'triangle', vol: 0.1 });
    } else {
      x.innerHTML = '';
      if (this.contou > 0 && this.casa.aberto()) bip(this.casa.som(), 880, 0.2, { tipo: 'triangle', vol: 0.12 });
    }
    this.contou = n;
  }

  tempo() {
    return minutos(Math.ceil((this.e.acaba - Math.max(this.casa.agora(), this.e.comeca)) / 1000));
  }

  quadro(agora) {
    const aberto = this.casa.aberto();
    // Fechado, a telinha do cômodo só precisa de uns quadros por segundo; parado, de nenhum.
    if (!aberto && (agora - (this.pintou || 0) < 200 || (!this.jogando && !this.suja))) return;
    if (aberto && !this.jogando && !this.suja && agora - (this.pintou || 0) < 60) return;
    const dt = Math.min(0.1, (agora - (this.pintou || agora)) / 1000);
    this.pintou = agora;
    this.suja = false;
    // No celular a tela encolhe três vezes: as letras crescem para continuarem legíveis.
    this.k = aberto ? Math.max(1, this.largura / (this.folha.clientWidth || this.largura) / 1.7) : 1.6;
    this.contagem();
    this.desenhar(this.c, agora, dt);
    if (!aberto) this.mini.drawImage(this.folha, 0, 0, 336, 210);
  }

  // ---------- respingos, estrelas e textos que sobem ----------

  soltar(x, y, cor, n, forca = 200) {
    if (semPressa()) return;
    this.cacos ||= [];
    for (let k = 0; k < n && this.cacos.length < 260; k++) {
      const [a, v] = [Math.random() * 6.28, forca * (0.3 + Math.random())];
      this.cacos.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2.5 + Math.random() * 5, t: 0.35 + Math.random() * 0.45, cor });
    }
  }

  subir(x, y, texto, cor = '#fff') {
    (this.textos ||= []).push({ x, y, texto, cor, t: 0.9 });
  }

  efeitos(c, dt) {
    this.cacos = (this.cacos || []).filter((k) => (k.t -= dt) > 0);
    for (const k of this.cacos) {
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      k.vx *= 1 - 3 * dt;
      k.vy *= 1 - 3 * dt;
      c.globalAlpha = Math.min(1, k.t * 3);
      c.fillStyle = k.cor;
      c.beginPath();
      c.arc(k.x, k.y, k.r, 0, 6.29);
      c.fill();
    }
    this.textos = (this.textos || []).filter((k) => (k.t -= dt) > 0);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const k of this.textos) {
      c.globalAlpha = Math.min(1, k.t * 2);
      this.escrever(c, k.texto, k.x, k.y - (0.9 - k.t) * 46, 30, k.cor);
    }
    c.globalAlpha = 1;
  }

  escrever(c, texto, x, y, tam, cor = '#fff') {
    tam *= this.k || 1;
    c.font = `750 ${tam}px Gabarito, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = tam * 0.24;
    c.strokeStyle = 'rgba(16, 20, 30, 0.82)';
    c.strokeText(texto, x, y);
    c.fillStyle = cor;
    c.fillText(texto, x, y);
  }

  // O tempo numa pílula escura no alto: não se mistura com quem passa por baixo.
  marcarTempo(c) {
    const k = this.k || 1;
    c.fillStyle = 'rgba(14, 16, 26, 0.8)';
    c.beginPath(); c.roundRect(this.largura / 2 - 50 * k, 7, 100 * k, 42 * k, 21 * k); c.fill();
    this.escrever(c, this.tempo(), this.largura / 2, 7 + 22 * k, 30);
  }

  // Um triângulo pulando em cima de mim, enquanto a partida não começa.
  apontar(c, x, y, agora) {
    const lado = y < 100 ? -1 : 1; // perto do teto, aponta por baixo
    const p = y - lado * (34 + Math.abs(Math.sin(agora / 180)) * 12);
    c.fillStyle = '#fff';
    c.strokeStyle = 'rgba(16, 20, 30, 0.8)';
    c.lineWidth = 5;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(x - 14, p - 18 * lado);
    c.lineTo(x + 14, p - 18 * lado);
    c.lineTo(x, p);
    c.closePath();
    c.stroke();
    c.fill();
  }

  aoEstado() {}
  aoTique() {}
  desenhar() {}
}
