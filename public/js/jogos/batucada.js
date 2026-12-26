// Estúdio: a batida que o cômodo inteiro monta junto num painel de luzes. O som nasce aqui mesmo
// (nada de arquivo) e toca na mesma hora para todo mundo, porque o compasso segue o relógio do servidor.
import { icon } from '../icons.js';
import { el, limpo } from './comum.js';
import { INSTRUMENTOS, PASSOS } from './regras.js';

const LINHAS = INSTRUMENTOS.length;
const RITMOS = [['samba', 'Samba'], ['funk', 'Funk'], ['baiao', 'Baião'], ['rock', 'Rock'], ['lofi', 'Lo-fi'], ['vazio', 'Do zero']];
// A harmonia dá uma volta a cada quatro compassos: baixo e teclado sempre combinam.
const ACORDES = [[45, [57, 60, 64, 67]], [50, [57, 60, 62, 66]], [43, [55, 59, 62, 66]], [40, [56, 59, 62, 64]]];
const VOLUME = 60; // o volume de quem nunca mexeu
const nota = (m) => 440 * 2 ** ((m - 69) / 12);

let chiado = null;
function ruido(ctx) {
  if (chiado?.sampleRate !== ctx.sampleRate) {
    chiado = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = chiado.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource();
  s.buffer = chiado;
  s.loop = true;
  return s;
}

function envelope(ctx, t, vol, dura, ataque = 0.002) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ataque + dura);
  return g;
}

function tom(ctx, saida, t, { f, ate = f, tipo = 'sine', vol = 0.3, dura = 0.2, desce = dura, corta = 0, ataque }) {
  const o = ctx.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(f, t);
  if (ate !== f) o.frequency.exponentialRampToValueAtTime(ate, t + desce);
  const g = envelope(ctx, t, vol, dura, ataque);
  let fim = o.connect(g);
  if (corta) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = corta;
    fim = g.connect(lp);
  }
  fim.connect(saida);
  o.start(t);
  o.stop(t + dura + 0.05);
}

function sopro(ctx, saida, t, { tipo = 'highpass', f = 5000, q = 0.7, vol = 0.2, dura = 0.08, ataque }) {
  const s = ruido(ctx);
  const b = ctx.createBiquadFilter();
  b.type = tipo;
  b.frequency.value = f;
  b.Q.value = q;
  const g = envelope(ctx, t, vol, dura, ataque);
  s.connect(b).connect(g).connect(saida);
  s.start(t, Math.random() * 0.8);
  s.stop(t + dura + 0.05);
}

// i: instrumento; n: passo contado desde o começo (escolhe o acorde e a variação).
function bater(ctx, saida, i, t, n = 0) {
  const [baixo, acorde] = ACORDES[Math.floor(n / PASSOS) % 4];
  const s = n % PASSOS;
  if (i === 0) tom(ctx, saida, t, { f: 105, ate: 48, vol: 0.85, dura: 0.38, desce: 0.13 });
  if (i === 1) {
    sopro(ctx, saida, t, { tipo: 'bandpass', f: 2600, q: 0.5, vol: 0.42, dura: 0.13 });
    tom(ctx, saida, t, { f: 210, ate: 160, tipo: 'triangle', vol: 0.3, dura: 0.08 });
  }
  if (i === 2) sopro(ctx, saida, t, { f: 7200, vol: s % 4 === 0 ? 0.17 : 0.1, dura: 0.055, ataque: 0.012 });
  if (i === 3) {
    tom(ctx, saida, t, { f: 860, ate: 620, tipo: 'triangle', vol: 0.3, dura: 0.07 });
    sopro(ctx, saida, t, { tipo: 'bandpass', f: 1900, q: 1.4, vol: 0.2, dura: 0.05 });
  }
  if (i === 4) {
    const f = s % 8 < 4 ? 1010 : 760;
    tom(ctx, saida, t, { f, tipo: 'square', vol: 0.07, dura: 0.2, corta: 3600 });
    tom(ctx, saida, t, { f: f * 1.51, vol: 0.09, dura: 0.16 });
  }
  if (i === 5) tom(ctx, saida, t, { f: s % 4 < 2 ? 420 : 640, ate: s % 4 < 2 ? 690 : 390, tipo: 'sawtooth', vol: 0.12, dura: 0.17, corta: 1500, ataque: 0.02 });
  if (i === 6) tom(ctx, saida, t, { f: nota(baixo + (s % 8 >= 6 ? 7 : 0)), tipo: 'triangle', vol: 0.5, dura: 0.24, corta: 700 });
  if (i === 7) for (const m of acorde) tom(ctx, saida, t, { f: nota(m), tipo: 'triangle', vol: 0.09, dura: 0.34, corta: 2400, ataque: 0.008 });
}

export class Batucada {
  constructor(casa) {
    this.casa = casa;
    this.e = { grade: Array(LINHAS).fill(0), bpm: 96, tocando: false, desde: 0, ritmo: null, por: null };
    this.pulso = Array(LINHAS).fill(0);
    this.peca = el('<div class="bt-peca"><canvas width="832" height="416"></canvas></div>');
    this.painel = el(`<div class="bt">
      <div class="bt-ritmos">${RITMOS.map(([id, n]) => `<button class="chip-btn ghost" type="button" data-ritmo="${id}">${n}</button>`).join('')}</div>
      <div class="bt-mesa"><ol class="bt-nomes">${INSTRUMENTOS.map((x) => `<li style="--c:${x.cor}">${x.nome}</li>`).join('')}</ol><canvas width="1152" height="576" aria-label="Grade da batida: cada quadrado é um passo"></canvas></div>
      <div class="bt-barra"><button class="btn" type="button" data-a="tocar"></button>
        <label title="Andamento, para todo mundo"><span class="bt-bpm"></span><input type="range" min="60" max="180" data-bpm aria-label="Andamento"></label>
        <div class="bt-vol"><button class="icon-btn sm" type="button" data-mudo></button><label title="Volume (só para você)"><span>Volume</span><input type="range" min="0" max="100" data-vol aria-label="Volume da batida (só para você)"></label></div></div>
      <div class="bt-pads">${INSTRUMENTOS.map((x, i) => `<button type="button" data-pad="${i}" style="--c:${x.cor}"><kbd>${i + 1}</kbd>${x.nome}</button>`).join('')}</div>
      <p class="hint bt-por"></p>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    // O volume de cada um também fica na parede, ao lado do painel de luzes. Com o telão na frente, vai para os botões de cima.
    this.parede = el('<div class="bt-parede" title="Volume (só para você)"><input type="range" min="0" max="100" data-vol aria-label="Volume da Batucada (só para você)"><button type="button" data-mudo></button></div>');
    this.botao = el('<button class="distancia btn-mudo" type="button" data-mudo></button>');
    for (const onde of [this.painel, this.parede, this.botao]) this.ligarVolume(onde);
    this.mostrarVolume();
    this.telas = [this.peca.querySelector('canvas'), this.q('canvas')];
    const grade = this.telas[1];
    let pinta = null;
    const casaEm = (e, tela) => {
      const r = tela.getBoundingClientRect();
      const [s, i] = [Math.floor(((e.clientX - r.left) / r.width) * PASSOS), Math.floor(((e.clientY - r.top) / r.height) * LINHAS)];
      return s >= 0 && i >= 0 && s < PASSOS && i < LINHAS ? { s, i } : null;
    };
    // Arrastar pinta (ou apaga) vários de uma vez.
    grade.addEventListener('pointerdown', (e) => {
      const p = casaEm(e, grade);
      if (!p) return;
      e.preventDefault();
      grade.setPointerCapture?.(e.pointerId);
      pinta = { on: !this.tem(p.i, p.s) };
      this.passo(p, pinta.on);
    });
    grade.addEventListener('pointermove', (e) => {
      const p = pinta && casaEm(e, grade);
      if (p && this.tem(p.i, p.s) !== pinta.on) this.passo(p, pinta.on);
    });
    for (const t of ['pointerup', 'pointercancel']) grade.addEventListener(t, () => (pinta = null));
    this.casaEm = casaEm;
    this.painel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.ritmo) casa.jogar('ritmo', { ritmo: b.dataset.ritmo });
      if (b?.dataset.a === 'tocar') casa.jogar('tocar', { on: !this.e.tocando });
    });
    this.painel.addEventListener('pointerdown', (e) => {
      const i = e.target.closest('[data-pad]')?.dataset.pad;
      if (i !== undefined) this.tocarPad(Number(i));
    });
    this.q('[data-bpm]').addEventListener('input', (e) => {
      this.q('.bt-bpm').textContent = `${e.target.value} bpm`;
      clearTimeout(this.bpmTimer);
      this.bpmTimer = setTimeout(() => casa.jogar('bpm', { bpm: Number(e.target.value) }), 120);
    });
    this.mostrar();
  }

  tem(i, s) {
    return !!(this.e.grade[i] & (1 << (PASSOS - 1 - s)));
  }

  passo({ i, s }, on) {
    const bit = 1 << (PASSOS - 1 - s);
    this.e.grade[i] = on ? this.e.grade[i] | bit : this.e.grade[i] & ~bit;
    this.casa.jogar('passo', { i, s, on });
    if (on && !this.e.tocando) this.soar(i, s);
    this.suja = true;
  }

  // No painel de luzes da parede dá para acender os quadrados direto, se eles estiverem num tamanho clicável.
  naPeca(e) {
    const tela = this.telas[0];
    const p = this.casaEm(e, tela);
    if (!p || tela.getBoundingClientRect().width / PASSOS < 17) return false;
    this.passo(p, !this.tem(p.i, p.s));
    return true;
  }

  soar(i, n = 0) {
    const som = this.casa.som();
    if (som) bater(som.ctx, this.mesaDe(som), i, som.ctx.currentTime + 0.004, n);
    this.pulso[i] = performance.now();
    this.suja = true;
  }

  // Um compressor na saída, para oito instrumentos juntos não estourarem, e depois dele o volume de cada um.
  mesaDe({ ctx, saida }) {
    if (this.mesa?.context !== ctx) {
      this.mesa = ctx.createDynamicsCompressor();
      this.mesa.threshold.value = -16;
      this.ganho = ctx.createGain();
      this.ganho.gain.value = this.forca();
      this.mesa.connect(this.ganho).connect(saida);
    }
    return this.mesa;
  }

  // O volume é só de quem mexe: a batida segue tocando para os outros.
  forca() {
    const { vol, mudo } = this.casa.volume();
    return mudo ? 0 : (vol / VOLUME) ** 1.5;
  }

  ligarVolume(onde) {
    onde.addEventListener('click', (e) => {
      if (onde !== this.painel) e.stopPropagation(); // na parede, um clique aqui não abre o jogo
      if (!e.target.closest('[data-mudo]')) return;
      const { vol, mudo } = this.casa.volume();
      this.mudarVolume(mudo || !vol ? { vol: vol || VOLUME, mudo: false } : { vol, mudo: true });
    });
    const barra = onde.querySelector('[data-vol]');
    barra?.addEventListener('input', () => this.mudarVolume({ vol: Number(barra.value), mudo: false }));
    barra?.addEventListener('pointerup', () => barra.blur()); // senão as setas mexem no volume em vez de andar
  }

  mudarVolume(v) {
    this.casa.volume(v);
    this.ganho?.gain.setTargetAtTime(this.forca(), this.ganho.context.currentTime, 0.015);
    this.mostrarVolume();
  }

  mostrarVolume() {
    const { vol, mudo } = this.casa.volume();
    const calado = mudo || !vol;
    const dica = calado ? 'Ouvir a Batucada' : 'Silenciar a Batucada (só para você)';
    for (const onde of [this.painel, this.parede, this.botao]) {
      const b = onde.matches('[data-mudo]') ? onde : onde.querySelector('[data-mudo]');
      b.innerHTML = icon(calado ? 'volume-off' : 'volume');
      b.title = dica;
      b.setAttribute('aria-label', dica);
      b.classList.toggle('calado', calado);
      const barra = onde.querySelector('[data-vol]');
      if (barra) barra.value = calado ? 0 : vol;
    }
  }

  tocarPad(i) {
    this.soar(i, this.posicao()?.n || 0);
    this.casa.jogar('bater', { i });
    this.painel.querySelector(`[data-pad="${i}"]`)?.animate([{ filter: 'brightness(1.7)' }, { filter: 'none' }], 240);
  }

  receber(msg) {
    if (msg.ev === 'bater') return this.soar(msg.i, this.posicao()?.n || 0);
    if (!msg.estado) return;
    if (msg.estado.tocando && (!this.e.tocando || msg.estado.desde !== this.e.desde)) this.agendado = null;
    this.e = msg.estado;
    this.mostrar();
  }

  // Em que passo a batida está agora (com fração), ou null parada.
  posicao(t = this.casa.agora()) {
    if (!this.e.tocando) return null;
    const n = (t - this.e.desde) / (60_000 / this.e.bpm / 4);
    return n < 0 ? null : { n, s: Math.floor(n) % PASSOS };
  }

  // Para os bonecos dançarem: de 0 a 1 dentro de cada tempo.
  batida() {
    const p = this.posicao();
    return p && this.e.grade.some(Boolean) ? (p.n / 4) % 1 : null;
  }

  // Agenda no relógio do áudio o que toca nos próximos instantes.
  agendar() {
    const som = this.casa.som();
    if (!this.e.tocando || !som || som.ctx.state !== 'running') return;
    const passo = 60_000 / this.e.bpm / 4;
    const agora = this.casa.agora();
    const n0 = (agora - this.e.desde) / passo;
    const ate = n0 + 160 / passo;
    let n = Math.max(0, this.agendado === null || this.agendado === undefined || this.agendado < n0 - 1 ? Math.ceil(n0) : this.agendado + 1);
    for (; n <= ate; n++) {
      const t = som.ctx.currentTime + Math.max(0, (this.e.desde + n * passo - agora) / 1000);
      for (let i = 0; i < LINHAS; i++) if (this.tem(i, n % PASSOS)) bater(som.ctx, this.mesaDe(som), i, t, n);
      this.agendado = n;
    }
  }

  aoEntrar() {
    this.relogio = setInterval(() => this.agendar(), 40);
  }

  aoSair() {
    clearInterval(this.relogio);
    this.mesa?.disconnect();
    this.ganho?.disconnect();
  }

  resumo() {
    return this.e.tocando ? `${this.e.bpm} bpm` : '';
  }

  mostrar() {
    const { tocando, bpm, ritmo, por } = this.e;
    this.q('[data-a="tocar"]').textContent = tocando ? 'Parar' : 'Tocar';
    if (document.activeElement !== this.q('[data-bpm]')) this.q('[data-bpm]').value = bpm;
    this.q('.bt-bpm').textContent = `${bpm} bpm`;
    for (const b of this.painel.querySelectorAll('[data-ritmo]')) b.setAttribute('aria-pressed', String(b.dataset.ritmo === ritmo));
    this.q('.bt-por').innerHTML = por ? `Última mexida: <b>${limpo(por)}</b>. Todo mundo do estúdio ouve e mexe junto.` : 'Acenda os quadrados e aperte Tocar. Todo mundo do estúdio ouve e mexe junto.';
    this.suja = true;
    this.casa.mudou();
  }

  get anima() {
    return this.e.tocando || this.suja || this.pulso.some((p) => performance.now() - p < 260);
  }

  quadro(agora) {
    const s = this.posicao()?.s ?? -1;
    const aceso = this.pulso.some((p) => agora - p < 260);
    if (s === this.passoVisto && !this.suja && !aceso) return;
    this.passoVisto = s;
    this.suja = aceso;
    this.telas.forEach((tela, k) => (k === 0 || this.casa.aberto()) && this.pintar(tela, s, agora));
  }

  pintar(tela, passo, agora) {
    const c = tela.getContext('2d');
    const [w, h] = [tela.width / PASSOS, tela.height / LINHAS];
    c.clearRect(0, 0, tela.width, tela.height);
    for (let i = 0; i < LINHAS; i++) {
      const cor = INSTRUMENTOS[i].cor;
      const pad = Math.max(0, 1 - (agora - this.pulso[i]) / 260);
      for (let s = 0; s < PASSOS; s++) {
        const on = this.tem(i, s);
        const bate = on && s === passo;
        c.globalAlpha = bate ? 1 : on ? 0.72 : s === passo ? 0.26 : (s % 4 === 0 ? 0.15 : 0.09) + pad * 0.4;
        c.fillStyle = bate ? '#ffffff' : on || pad ? cor : '#ffffff';
        c.shadowColor = cor;
        c.shadowBlur = bate ? w * 0.7 : on ? w * 0.22 : 0;
        c.beginPath();
        c.roundRect(s * w + w * 0.1, i * h + h * 0.1, w * 0.8, h * 0.8, w * 0.16);
        c.fill();
      }
    }
    c.globalAlpha = 1;
    c.shadowBlur = 0;
  }

  // A luz do painel no cômodo: três cores, da esquerda para a direita, conforme o que está batendo.
  brilho() {
    const p = this.posicao();
    if (!p) return null;
    const cores = [[0.02, 0.02, 0.03], [0.02, 0.02, 0.03], [0.02, 0.02, 0.03]];
    const lado = Math.min(2, Math.floor((p.s / PASSOS) * 3));
    const some = 1 - (p.n % 1) * 0.6;
    for (let i = 0; i < LINHAS; i++) {
      if (!this.tem(i, p.s)) continue;
      const hex = INSTRUMENTOS[i].cor;
      const cor = [1, 3, 5].map((k) => (parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2);
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) cores[k][j] += cor[j] * some * (k === lado ? 0.9 : 0.3);
    }
    return { cores, forca: 0.7 };
  }

  tecla(e, desceu) {
    const n = Number(e.key);
    if (e.key === ' ') {
      if (desceu && !e.repeat) this.casa.jogar('tocar', { on: !this.e.tocando });
      return true;
    }
    if (!(n >= 1 && n <= LINHAS)) return false;
    if (desceu && !e.repeat) this.tocarPad(n - 1);
    return true;
  }
}
