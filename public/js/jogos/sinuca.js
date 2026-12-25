// Salão: a sinuca. A mesa vista de cima, com as bolas girando de verdade: cada uma é uma esfera pintada ponto a
// ponto, com o número rolando junto. Quem está na vez mira, puxa o taco e solta; a conta da tacada é a mesma do
// servidor (sinuca-regras.js), então todo mundo vê a mesma coisa.
import { folha } from './arcade.js';
import { el, juntar, limpo, semPressa, troca } from './comum.js';
import { Mesa, Relogio } from './mesa.js';
import { CACAPAS, Rolagem, SINUCA, TABELAS, corDaBola, grupoDe, lugarDaBranca, mirar, restam } from './sinuca-regras.js';

const { w: W, h: H, r: R } = SINUCA;
const BORDA = 15; // a madeira em volta do pano
const [LW, LH] = [W + BORDA * 2, H + BORDA * 2];
const PUXADA = 62; // quanto puxar (em centímetros da mesa) para a força toda
const linear = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const entre = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- os sons: bola na bola, taco, tabela e caçapa ----------

const sons = new Map();
// notas: [frequência, quanto dura, força]. chiado: [força, quanto dura].
const RECEITAS = {
  choque: { notas: [[2350, 0.012, 0.5], [3900, 0.008, 0.35], [6100, 0.005, 0.2]], chiado: [0.4, 0.0025], dura: 0.09 },
  taco: { notas: [[760, 0.02, 0.5], [1500, 0.012, 0.4], [2900, 0.006, 0.2]], chiado: [0.35, 0.004], dura: 0.12 },
  tabela: { notas: [[118, 0.05, 0.8], [240, 0.03, 0.3]], chiado: [0.12, 0.012], dura: 0.25 },
  caiu: { notas: [[150, 0.07, 0.7], [310, 0.05, 0.35], [820, 0.02, 0.2]], chiado: [0.2, 0.03], dura: 0.5, quica: [0.09, 0.17, 0.23] },
};
function tocar(som, qual, vol) {
  if (!som || vol < 0.01) return;
  const { ctx, saida } = som;
  let b = sons.get(qual);
  if (b?.sampleRate !== ctx.sampleRate) {
    const { notas, chiado, dura, quica = [] } = RECEITAS[qual];
    b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dura), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (const [k, atraso] of [0, ...quica].entries()) {
      for (let i = Math.floor(atraso * ctx.sampleRate), z = 0; i < d.length; i++, z++) {
        const t = z / ctx.sampleRate;
        let v = (Math.random() * 2 - 1) * chiado[0] * Math.exp(-t / chiado[1]);
        for (const [f, cai, forca] of notas) v += Math.sin(6.2832 * f * t) * forca * Math.exp(-t / cai);
        d[i] += v * 0.55 ** k;
      }
    }
    sons.set(qual, b);
  }
  const [n, g] = [ctx.createBufferSource(), ctx.createGain()];
  n.buffer = b;
  n.playbackRate.value = 0.94 + Math.random() * 0.12;
  g.gain.value = vol;
  n.connect(g).connect(saida);
  n.start();
}

// ---------- as bolas ----------

const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const numeros = new Map();
function numeroDa(n) {
  if (!numeros.has(n)) {
    const [f, c] = folha(48, 48);
    c.font = `800 ${n > 9 ? 33 : 40}px Gabarito, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(n, 24, 26);
    const d = c.getImageData(0, 0, 48, 48).data;
    numeros.set(n, Float32Array.from({ length: 48 * 48 }, (_, i) => d[i * 4 + 3] / 255));
  }
  return numeros.get(n);
}

// Uma bola na tela: guarda para onde o número aponta e se repinta quando rola.
class Bola {
  constructor(n) {
    this.n = n;
    const a = n * 2.4;
    // O número começa quase de frente para quem olha.
    this.eixo = [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.8045];
    const cima = [0.1, -1, 0];
    const k = cima[0] * this.eixo[0] + cima[1] * this.eixo[1];
    const u = cima.map((v, i) => v - k * this.eixo[i]);
    const l = Math.hypot(...u);
    this.cima = u.map((v) => v / l);
    [this.f, this.c] = folha(8, 8);
    this.suja = true;
  }

  // Andou (dx, dy) na tela: gira em volta do eixo deitado, como toda bola que rola.
  rolar(dx, dy) {
    const d = Math.hypot(dx, dy);
    if (d < 1e-4) return;
    const [nx, ny, a] = [dx / d, dy / d, d / R];
    const [c, s] = [Math.cos(a), Math.sin(a)];
    for (const v of [this.eixo, this.cima]) {
      const k = v[0] * nx + v[1] * ny;
      const novo = k * c + v[2] * s;
      v[2] = v[2] * c - k * s;
      v[0] += nx * (novo - k);
      v[1] += ny * (novo - k);
    }
    this.suja = true;
  }

  pintar(raio) {
    if (!this.suja && this.raio === raio) return this.f;
    this.suja = false;
    this.raio = raio;
    const lado = Math.ceil(raio) * 2 + 2;
    if (this.f.width !== lado) this.f.width = this.f.height = lado;
    const img = this.c.createImageData(lado, lado);
    const d = img.data;
    const { n, eixo, cima } = this;
    const lateral = cruz(eixo, cima);
    const cor = linear(corDaBola(n));
    const marfim = [250, 245, 232];
    const desenho = n ? numeroDa(n) : null;
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        const [px, py] = [(x + 0.5 - lado / 2) / raio, (y + 0.5 - lado / 2) / raio];
        const q = px * px + py * py;
        const borda = (1 - Math.sqrt(q)) * raio + 0.5;
        if (borda <= 0) continue;
        const pz = Math.sqrt(Math.max(0, 1 - q));
        const [e, c, l] = [px * eixo[0] + py * eixo[1] + pz * eixo[2], px * cima[0] + py * cima[1] + pz * cima[2], px * lateral[0] + py * lateral[1] + pz * lateral[2]];
        let t = cor;
        if (n) {
          const roda = Math.sqrt(c * c + l * l);
          if (roda < 0.47) {
            const [u, v] = [Math.floor(((e > 0 ? l : -l) / 0.94 + 0.5) * 48), Math.floor((0.5 - c / 0.94) * 48)];
            const tinta = desenho[v * 48 + u] || 0;
            t = marfim.map((m) => m * (1 - tinta) + 22 * tinta);
          } else if (n > 8 && Math.abs(c) > 0.6) t = marfim;
        } else if (Math.abs(e) > 0.985) t = [214, 60, 52]; // o pontinho da branca mostra o giro
        // Luz da luminária, de cima e um pouco para a esquerda, e o brilho dela no verniz.
        const luz = Math.max(0, -0.34 * px - 0.5 * py + 0.796 * pz);
        const claro = 0.5 + 0.62 * luz;
        const bri = Math.max(0, 2 * luz * pz - 0.796) ** 26 * 235 + Math.max(0, 0.25 - pz) * 26;
        const o = (y * lado + x) * 4;
        for (let k = 0; k < 3; k++) d[o + k] = Math.min(255, t[k] * claro + bri);
        d[o + 3] = Math.min(1, borda) * 255;
      }
    }
    this.c.putImageData(img, 0, 0);
    return this.f;
  }
}

const bolinha = (n, classe = '') => `<i class="sn-b ${n > 8 ? 'l' : ''} ${classe}" style="--c:${corDaBola(n)}">${n}</i>`;

export class Sinuca {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', j: Array(4).fill(null), roda: [], vez: -1, grupos: [null, null], bolas: [], passo: '', n: 0 };
    this.peca = el('<div class="peca-solta"></div>');
    this.mesa = new Mesa(casa, { nome: 'sinuca', noMeio: true, semGente: true });
    this.relogio = new Relogio(casa);
    this.painel = el(`<div class="sn">
      <div class="sn-placar"><div data-t="0"></div><p class="sn-recado" aria-live="polite"></p><div data-t="1"></div></div>
      <div class="sn-meio">
        <div class="sn-tela"><canvas aria-label="Mesa de sinuca"></canvas><div class="sn-cadeiras"></div></div>
        <div class="sn-lado">
          <button class="sn-efeito" type="button" title="Efeito: onde o taco pega na branca. Dois cliques voltam para o meio." aria-label="Efeito: onde o taco pega na branca"><i></i></button>
          <div class="sn-forca" role="slider" aria-label="Força: puxe e solte" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i><svg viewBox="0 0 20 200" preserveAspectRatio="none" aria-hidden="true"><path d="M7.500 0h5l3 200h-11z" fill="#d9a868"/><path d="M7.500 0h5l.2 8h-5.400z" fill="#3f86c9"/><path d="M5.900 110h8.200l1.400 90h-11z" fill="#3a1f16"/></svg></div>
        </div>
      </div>
      <p class="ar-dica"><span class="so-teclado">Mire com o mouse, segure, puxe para trás e solte. Ou use as setas e bata com espaço.</span><span class="so-toque">Arraste na mesa para mirar. Puxe o taco ao lado e solte para bater.</span></p>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.sn-placar').after(this.relogio.el);
    this.painel.append(this.mesa.botoes);
    this.tela = this.q('canvas');
    this.c = this.tela.getContext('2d');
    this.bolas = Array.from({ length: 16 }, (_, n) => new Bola(n));
    this.mira = { ang: 0, forca: 0 };
    this.efeito = [0, 0];
    this.caindo = [];
    this.q('.sn-cadeiras').addEventListener('click', (e) => {
      const b = e.target.closest('[data-senta]');
      if (b) this.mesa.sentar(this.e, Number(b.dataset.senta));
    });
    new ResizeObserver(() => this.medir()).observe(this.q('.sn-tela'));
    this.controles();
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  // É a minha vez e nada está rolando?
  get minha() {
    const { e } = this;
    return e.fase === 'jogando' && e.passo === 'mira' && !this.rola && e.vez === this.lado && this.lado >= 0 && !!e.bolas[0];
  }

  timeDe(i) {
    return this.e.roda.indexOf(i) % 2;
  }

  // As bolas que o time pode acertar primeiro.
  alvos(t) {
    const { e } = this;
    if (e.saida) return null;
    const g = e.grupos[t];
    if (!g) return e.bolas.flatMap((p, i) => (p && i && i !== 8 ? [i] : []));
    const l = restam(e.bolas, g);
    return l.length ? l : [8];
  }

  // ---------- a mira ----------

  controles() {
    const alvo = this.q('.sn-tela');
    let gesto = null; // o que o dedo ou o mouse está fazendo
    const solta = () => {
      const g = gesto;
      gesto = null;
      if (g?.tipo === 'puxa') this.soltar();
      if (g?.tipo === 'mira' && !g.andou) this.apontar(g.de);
    };
    alvo.addEventListener('pointerdown', (e) => {
      if (e.button || !this.minha || e.target.closest('button')) return;
      e.preventDefault();
      alvo.setPointerCapture?.(e.pointerId);
      const p = this.ponto(e);
      const b = this.e.bolas[0];
      const perto = Math.hypot(p[0] - b[0], p[1] - b[1]);
      if (this.e.mao && perto < (e.pointerType === 'mouse' ? 6 : 13)) gesto = { tipo: 'leva' };
      else if (e.pointerType === 'mouse') {
        this.apontar(p);
        gesto = { tipo: 'puxa', de: p };
      } else gesto = { tipo: 'mira', de: p, antes: Math.atan2(p[1] - b[1], p[0] - b[0]), andou: false };
    });
    alvo.addEventListener('pointermove', (e) => {
      if (!this.minha) return void (gesto = null);
      const p = this.ponto(e);
      const b = this.e.bolas[0];
      if (!gesto) {
        this.sobre = this.e.mao && Math.hypot(p[0] - b[0], p[1] - b[1]) < 6;
        this.tela.style.cursor = this.sobre ? 'grab' : 'crosshair';
        if (e.pointerType === 'mouse' && !this.sobre && !this.barra) this.apontar(p);
      } else if (gesto.tipo === 'leva') {
        // Vai no lugar livre mais perto do dedo, sem passar por cima de outra bola.
        this.e.bolas[0] = lugarDaBranca(this.e.bolas, ...p, this.e.saida);
        this.contar();
      } else if (gesto.tipo === 'puxa') {
        const [c, s] = [Math.cos(this.mira.ang), Math.sin(this.mira.ang)];
        this.puxar((-(p[0] - gesto.de[0]) * c - (p[1] - gesto.de[1]) * s) / PUXADA);
      } else {
        if (!gesto.andou && Math.hypot(p[0] - gesto.de[0], p[1] - gesto.de[1]) < 3) return;
        gesto.andou = true;
        const a = Math.atan2(p[1] - b[1], p[0] - b[0]);
        const d = Math.atan2(Math.sin(a - gesto.antes), Math.cos(a - gesto.antes));
        gesto.antes = a;
        this.mira.ang += d * 0.7;
        this.contar();
      }
      this.suja = true;
    });
    alvo.addEventListener('pointerup', solta);
    alvo.addEventListener('pointercancel', () => {
      gesto = null;
      this.puxar(0);
    });

    const forca = this.q('.sn-forca');
    forca.addEventListener('pointerdown', (e) => {
      if (e.button || !this.minha) return;
      e.preventDefault();
      forca.setPointerCapture?.(e.pointerId);
      const r = forca.getBoundingClientRect();
      const deitada = r.width > r.height;
      this.barra = { de: deitada ? e.clientX : e.clientY, deitada, comp: Math.max(r.width, r.height) * 0.78 };
    });
    forca.addEventListener('pointermove', (e) => this.barra && this.puxar(((this.barra.deitada ? e.clientX : e.clientY) - this.barra.de) / this.barra.comp));
    forca.addEventListener('pointerup', () => {
      if (!this.barra) return;
      this.barra = null;
      this.soltar();
    });
    forca.addEventListener('pointercancel', () => {
      this.barra = null;
      this.puxar(0);
    });

    const ef = this.q('.sn-efeito');
    const por = (e) => {
      const r = ef.getBoundingClientRect();
      let [x, y] = [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
      const l = Math.hypot(x, y) / 0.72;
      if (l > 1) [x, y] = [x / l, y / l];
      this.darEfeito(x / 0.72, y / 0.72);
    };
    ef.addEventListener('pointerdown', (e) => {
      if (!this.minha) return;
      ef.setPointerCapture?.(e.pointerId);
      this.poe = true;
      por(e);
    });
    ef.addEventListener('pointermove', (e) => this.poe && por(e));
    for (const x of ['pointerup', 'pointercancel']) ef.addEventListener(x, () => (this.poe = false));
    ef.addEventListener('dblclick', () => this.darEfeito(0, 0));
  }

  darEfeito(x, y) {
    this.efeito = [x, y];
    const i = this.q('.sn-efeito i');
    i.style.left = `${50 + x * 36}%`;
    i.style.top = `${50 - y * 36}%`;
  }

  apontar([x, y]) {
    const b = this.e.bolas[0];
    if (!b || Math.hypot(x - b[0], y - b[1]) < 1) return;
    this.mira.ang = Math.atan2(y - b[1], x - b[0]);
    this.suja = true;
    this.contar();
  }

  puxar(f) {
    this.mira.forca = entre(f, 0, 1);
    this.suja = true;
    const x = this.q('.sn-forca');
    x.style.setProperty('--f', this.mira.forca);
    x.setAttribute('aria-valuenow', Math.round(this.mira.forca * 100));
    if (this.minha) this.contar();
  }

  soltar() {
    const { forca } = this.mira;
    if (!this.minha || forca < 0.05) return this.puxar(0); // puxou pouco: desistiu
    const b = this.e.bolas[0];
    this.casa.jogar('bater', { ang: this.mira.ang, forca, lado: this.efeito[0], alto: this.efeito[1], ...(this.e.mao && { x: b[0], y: b[1] }) });
    this.bateu = { ang: this.mira.ang, forca, t: performance.now() };
    this.puxar(0);
  }

  // Quem está assistindo vê a mira andar, umas oito vezes por segundo.
  contar() {
    if (this.espera) return;
    this.espera = setTimeout(() => {
      this.espera = null;
      if (!this.minha) return;
      const b = this.e.bolas[0];
      const m = { ang: Math.round(this.mira.ang * 1e4) / 1e4, forca: Math.round(this.mira.forca * 100) / 100, ...(this.e.mao && { x: b[0], y: b[1] }) };
      const chave = JSON.stringify(m);
      if (chave === this.contou) return;
      this.contou = chave;
      this.casa.jogar('mira', m);
    }, 125);
  }

  tecla(ev, desceu) {
    if (!this.minha) return false;
    const { mira } = this;
    if (ev.key === ' ' || ev.key === 'Enter') {
      if (desceu && !ev.repeat) {
        if (mira.forca < 0.05) this.puxar(0.45);
        this.soltar();
      }
      return true;
    }
    if (!desceu) return false;
    if (ev.key === 'ArrowLeft') mira.ang -= ev.shiftKey ? 0.002 : 0.012;
    else if (ev.key === 'ArrowRight') mira.ang += ev.shiftKey ? 0.002 : 0.012;
    else if (ev.key === 'ArrowUp') this.puxar(mira.forca + 0.04);
    else if (ev.key === 'ArrowDown') this.puxar(mira.forca - 0.04);
    else return false;
    this.suja = true;
    this.contar();
    return true;
  }

  // ---------- estado ----------

  resumo() {
    return this.mesa.resumo(this.e, this.e.passo === 'mira' ? this.e.vez : -1);
  }

  receber(msg) {
    if (msg.ev === 'mira') {
      const { e } = this;
      if (e.passo !== 'mira' || msg.i !== e.vez) return;
      this.deles = { ang: msg.ang, forca: msg.forca };
      if (msg.x !== undefined && e.mao) e.bolas[0] = lugarDaBranca(e.bolas, msg.x, msg.y, e.saida);
      this.suja = true;
      return;
    }
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    const { e } = this;
    const novaTacada = e.tacada && e.tacada.n !== antes.tacada?.n;
    if (novaTacada) {
      this.rola = new Rolagem(e.bolas, e.tacada);
      this.lido = 0; // quantas batidas já fizeram barulho
      this.soou = false;
      if (e.vez !== this.lado || !this.bateu) this.bateu = { ang: Math.atan2(e.tacada.v[1], e.tacada.v[0]), forca: this.deles?.forca || 0.5, t: performance.now() };
      // Quem chegou no meio da tacada pega as bolas onde elas estão.
      if (!this.recebeu) {
        this.lido = this.rola.ate(this.passoDe(e.tacada)).eventos.length;
        this.soou = true;
      }
    } else if (!e.tacada && this.rola) this.alcancar = true; // o servidor já julgou: a conta daqui termina logo
    if (e.fase !== antes.fase && e.fase !== 'fim') {
      this.rola = null;
      this.caindo = [];
    }
    if (e.vez !== antes.vez || novaTacada || (antes.passo !== e.passo && e.passo === 'mira')) {
      this.deles = null;
      this.puxar(0);
      this.darEfeito(0, 0);
      if (e.vez === this.lado && e.passo === 'mira') this.apontarSozinho();
    }
    if (this.recebeu && e.fase === 'fim' && antes.fase === 'jogando') this.festa = e.venceu.includes(this.lado);
    this.recebeu = true;
    this.suja = true;
    if (!this.rola) return this.mostrar();
    // Rolando: o relógio e a vez saem da tela, e o resultado só aparece quando tudo parar.
    this.relogio.mostrar(0, SINUCA.dura);
    this.painel.classList.remove('minha');
    troca(this.q('.sn-recado'), '');
    this.casa.mudou();
  }

  // Na sua vez, o taco já começa apontado para uma bola que vale.
  apontarSozinho() {
    const { e } = this;
    const b = e.bolas[0];
    if (!b) return;
    if (e.saida) return void (this.mira.ang = Math.atan2(H / 2 - b[1], SINUCA.pe - b[0]));
    const l = this.alvos(this.timeDe(this.lado)).map((n) => e.bolas[n]).sort((p, q) => Math.hypot(p[0] - b[0], p[1] - b[1]) - Math.hypot(q[0] - b[0], q[1] - b[1]));
    if (l[0]) this.mira.ang = Math.atan2(l[0][1] - b[1], l[0][0] - b[0]);
  }

  passoDe(t) {
    return Math.max(0, (this.casa.agora() - t.t) / 1000 / SINUCA.passo);
  }

  nomeDoTime(t) {
    const { e } = this;
    return juntar(e.roda.filter((_, k) => k % 2 === t).sort((a, b) => (b === this.lado) - (a === this.lado)).map((i) => this.mesa.nomeDe(e, i)));
  }

  recado() {
    const { e, lado } = this;
    const r = e.recado;
    const nome = r && this.mesa.nomeDe(e, r.i);
    if (e.fase === 'mesa') return 'Lisas contra listradas. Quem limpar as suas mata a 8 e ganha.';
    if (e.fase === 'fim') {
      const nossa = e.venceu.includes(lado);
      const quem = nossa ? 'Você ganhou!' : `${this.nomeDoTime(this.timeDe(e.venceu[0]))} ${e.venceu.length > 1 ? 'ganharam' : 'ganhou'}!`;
      return r.tipo === 'oito' ? quem : `${nome} derrubou a 8 fora de hora. ${nossa && e.venceu.length > 1 ? 'Vocês ganharam!' : quem}`;
    }
    const faltas = { suicidio: 'derrubou a branca', nada: 'não acertou nenhuma bola', errada: 'acertou primeiro a bola errada', tabela: 'não levou nenhuma bola até a tabela', tempo: 'deixou o tempo acabar' };
    const vez = e.vez === lado ? 'Sua vez' : `Vez de ${this.mesa.nomeDe(e, e.vez)}`;
    const g = e.grupos[this.timeDe(e.vez)];
    const alvo = e.saida ? 'dar a saída' : !g ? 'mesa aberta, vale qualquer uma menos a 8' : restam(e.bolas, g).length ? `matar as ${g}` : 'matar a 8';
    const mao = e.mao && !e.saida ? (e.vez === lado ? ' Arraste a branca para onde quiser.' : ' Bola na mão.') : '';
    if (r && faltas[r.tipo]) return `${nome} ${faltas[r.tipo]}. ${vez}: ${alvo}.${mao}`;
    if (r?.tipo === 'grupo') return `${nome} ficou com as ${r.grupo}. ${vez} de novo.`;
    return `${vez}: ${alvo}.${mao}`;
  }

  mostrar() {
    const { e, lado } = this;
    const jogando = e.fase === 'jogando';
    this.painel.dataset.fase = e.fase;
    this.painel.classList.toggle('minha', this.minha);
    troca(this.q('.sn-recado'), limpo(this.recado()));
    for (const t of [0, 1]) {
      const donos = e.roda.length ? e.roda.filter((_, k) => k % 2 === t) : [];
      const g = e.grupos[t];
      const falta = g ? restam(e.bolas, g) : [];
      const bolas = !g ? '<small>sem grupo ainda</small>' : falta.length ? falta.map((n) => bolinha(n)).join('') : bolinha(8);
      const caixa = this.q(`.sn-placar [data-t="${t}"]`);
      caixa.classList.toggle('vez', jogando && donos.includes(e.vez));
      caixa.classList.toggle('venceu', e.fase === 'fim' && donos.includes(e.venceu?.[0]));
      troca(caixa, donos.length ? `<strong>${donos.map((i) => `<span class="${jogando && i === e.vez ? 'dele' : ''}" style="--c:${limpo(e.j[i]?.cor || '#888')}">${limpo(this.mesa.nomeDe(e, i))}</span>`).join('')}</strong><div>${bolas}</div>` : '');
    }
    const cheias = e.j.filter((x) => x && !x.foi).length;
    troca(
      this.q('.sn-cadeiras'),
      jogando
        ? ''
        : e.j
            .map((p, i) => (p ? `<span class="sn-cad" style="--c:${limpo(p.cor)}" data-l="${i}"><i></i>${limpo(this.mesa.nomeDe(e, i))}</span>` : `<button class="sn-cad" type="button" data-l="${i}" data-senta="${i}"><i>+</i>${lado < 0 ? 'Sentar' : 'Passar para cá'}</button>`))
            .join('') + (cheias > 2 ? '<p>Em duplas, quem está do mesmo lado joga junto.</p>' : ''),
    );
    this.relogio.mostrar(jogando && e.passo === 'mira' ? e.ate : 0, SINUCA.dura);
    this.mesa.mostrar(e, { vez: e.vez });
    this.casa.mudou();
    this.suja = true;
  }

  // ---------- desenho ----------

  // No celular em pé a mesa fica em pé também: as bolas saem bem maiores.
  medir() {
    const caixa = this.q('.sn-tela');
    const w = caixa.clientWidth;
    if (!w) return;
    this.pe = caixa.clientHeight > w;
    const k = Math.min(2, window.devicePixelRatio || 1);
    const [a, b] = this.pe ? [LH, LW] : [LW, LH];
    const larg = entre(Math.round(w * k), 300, 1800);
    if (this.tela.width !== larg) [this.tela.width, this.tela.height] = [larg, Math.round((larg * b) / a)];
    this.E = larg / a;
    this.fundo = null;
    for (const x of this.bolas) x.suja = true;
    this.suja = true;
  }

  // Da mesa para a tela e de volta. Em pé, a saída fica embaixo.
  px(x, y) {
    return this.pe ? [(y + BORDA) * this.E, (W - x + BORDA) * this.E] : [(x + BORDA) * this.E, (y + BORDA) * this.E];
  }

  ponto(e) {
    const r = this.tela.getBoundingClientRect();
    const [a, b] = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    return this.pe ? [W + BORDA - b * LW, a * LH - BORDA] : [a * LW - BORDA, b * LH - BORDA];
  }

  // Deixa o pincel em centímetros da mesa.
  naMesa(c) {
    const { E } = this;
    if (this.pe) c.setTransform(0, -E, E, 0, BORDA * E, (W + BORDA) * E);
    else c.setTransform(E, 0, 0, E, BORDA * E, BORDA * E);
  }

  // Madeira, pano, tabelas e caçapas, pintados uma vez só.
  pintarFundo() {
    const [f, c] = folha(this.tela.width, this.tela.height);
    this.naMesa(c);
    const acaso = (i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const caixa = (x, y, w, h, r) => {
      c.beginPath();
      c.roundRect(x, y, w, h, r);
    };
    // a madeira, com veio
    caixa(-BORDA, -BORDA, LW, LH, 11);
    const m = c.createLinearGradient(0, -BORDA, 0, H + BORDA);
    m.addColorStop(0, '#7d4423');
    m.addColorStop(0.5, '#5c2f18');
    m.addColorStop(1, '#6d3a1e');
    c.fillStyle = m;
    c.fill();
    c.save();
    c.clip();
    c.lineWidth = 0.35;
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = i % 2 ? 'rgba(30, 12, 4, 0.28)' : 'rgba(255, 190, 120, 0.10)';
      const y = -BORDA + acaso(i) * LH;
      c.beginPath();
      c.moveTo(-BORDA, y);
      c.bezierCurveTo(W * 0.3, y + acaso(i + 90) * 4 - 2, W * 0.6, y - acaso(i + 7) * 4 + 2, W + BORDA, y + 1);
      c.stroke();
    }
    c.restore();
    c.lineWidth = 0.9;
    c.strokeStyle = 'rgba(255, 205, 140, 0.35)';
    caixa(-BORDA + 1, -BORDA + 1, LW - 2, LH - 2, 10);
    c.stroke();
    // o pano por baixo das tabelas
    caixa(-6.4, -6.4, W + 12.8, H + 12.8, 5);
    c.fillStyle = '#0d3f28';
    c.fill();
    c.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    c.stroke();
    // as caçapas, com aro de couro
    for (const [x, y, r] of CACAPAS) {
      c.fillStyle = '#2b1a10';
      c.beginPath(); c.arc(x, y, r + 1.9, 0, 6.29); c.fill();
      c.fillStyle = '#c99a45';
      c.beginPath(); c.arc(x, y, r + 1.1, 0, 6.29); c.fill();
      const g = c.createRadialGradient(x, y, 1, x, y, r + 0.6);
      g.addColorStop(0, '#000');
      g.addColorStop(1, '#17100b');
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r + 0.6, 0, 6.29); c.fill();
    }
    // o pano: a luz da luminária cai no meio
    const dentro = () => {
      c.beginPath();
      c.rect(0, 0, W, H);
    };
    const luz = c.createRadialGradient(W / 2, H / 2, 12, W / 2, H / 2, W * 0.62);
    luz.addColorStop(0, '#2f9c66');
    luz.addColorStop(0.55, '#22824f');
    luz.addColorStop(1, '#125534');
    c.save();
    dentro();
    c.clip();
    c.fillStyle = luz;
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 2 ? 'rgba(255, 255, 255, 0.035)' : 'rgba(0, 0, 0, 0.05)';
      c.fillRect(acaso(i) * W, acaso(i + 4000) * H, 0.9, 0.35);
    }
    c.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    c.lineWidth = 0.4;
    c.beginPath(); c.moveTo(SINUCA.saida, 0); c.lineTo(SINUCA.saida, H); c.stroke();
    c.fillStyle = 'rgba(255, 255, 255, 0.4)';
    for (const x of [SINUCA.saida, SINUCA.pe]) {
      c.beginPath(); c.arc(x, H / 2, 0.8, 0, 6.29); c.fill();
    }
    // a boca das caçapas avança no pano
    for (const [x, y, r] of CACAPAS) {
      const g = c.createRadialGradient(x, y, r * 0.55, x, y, r + 0.4);
      g.addColorStop(0, '#000');
      g.addColorStop(0.9, '#0c0a08');
      g.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r + 0.4, 0, 6.29); c.fill();
    }
    c.restore();
    // as tabelas: seis barras de borracha, com as quinas cortadas, e a sombra delas no pano
    for (const [x0, y0, x1, y1] of TABELAS.filter(([a, b, d, g]) => Math.abs(d - a) + Math.abs(g - b) > 20)) {
      const deitada = y0 === y1;
      const fora = (deitada ? y0 : x0) ? 5.6 : -5.6;
      const quina = (v) => (deitada ? (Math.abs(v - W / 2) < 10 ? 1.8 : 5.6) : 5.6);
      const [a, b] = deitada ? [x0, x1] : [y0, y1];
      const p = [[a, 0], [b, 0], [b + quina(b), fora], [a - quina(a), fora]].map(([v, o]) => (deitada ? [v, y0 + o] : [x0 + o, v]));
      const traca = (dx, dy) => {
        c.beginPath();
        p.forEach(([x, y], i) => (i ? c.lineTo(x + dx, y + dy) : c.moveTo(x + dx, y + dy)));
        c.closePath();
      };
      c.save();
      dentro();
      c.clip();
      c.filter = `blur(${Math.max(1, this.E * 0.8)}px)`;
      c.fillStyle = 'rgba(0, 20, 10, 0.55)';
      const s = fora < 0 ? 2.2 : -0.9;
      traca(deitada ? 0 : s, deitada ? s : 0);
      c.fill();
      c.restore();
      traca(0, 0);
      const g = deitada ? c.createLinearGradient(0, y0, 0, y0 + fora) : c.createLinearGradient(x0, 0, x0 + fora, 0);
      g.addColorStop(0, '#3fb27a');
      g.addColorStop(0.28, '#23875a');
      g.addColorStop(1, '#17633f');
      c.fillStyle = g;
      c.fill();
    }
    // os losangos de marfim na madeira
    c.fillStyle = '#f1e4c4';
    const losango = (x, y) => {
      c.beginPath(); c.moveTo(x - 1.1, y); c.lineTo(x, y - 0.9); c.lineTo(x + 1.1, y); c.lineTo(x, y + 0.9); c.fill();
    };
    for (let i = 1; i < 8; i++) if (i !== 4) for (const y of [-10.7, H + 10.7]) losango((W / 8) * i, y);
    for (let i = 1; i < 4; i++) for (const x of [-10.7, W + 10.7]) losango(x, (H / 4) * i);
    return f;
  }

  quadro(agora) {
    if (!this.casa.aberto()) {
      // Fechado, a tacada termina sem desenhar nada.
      if (this.rola) this.terminar();
      return;
    }
    if (!this.E) this.medir();
    if (!this.E) return;
    const { rola } = this;
    if (rola) {
      const antes = rola.b.map((p) => p && [p.x, p.y]);
      rola.ate(this.alcancar ? Infinity : this.passoDe(this.e.tacada));
      antes.forEach((p, i) => {
        const q = rola.b[i];
        if (p && q) this.bolas[i].rolar(...(this.pe ? [q.y - p[1], p[0] - q.x] : [q.x - p[0], q.y - p[1]]));
        else if (p) this.caindo.push({ i, x: p[0], y: p[1], t: agora });
      });
      this.ouvir();
      if (rola.fim && (this.alcancar || !this.e.tacada)) this.terminar();
      this.suja = true;
    }
    if (this.caindo.length) {
      this.caindo = this.caindo.filter((x) => agora - x.t < 260);
      this.suja = true;
    }
    if (this.bateu && agora - this.bateu.t < 420) this.suja = true;
    if (!this.suja) return;
    this.suja = false;
    this.pintar(agora);
  }

  // Acabou de rolar: valem as posições do servidor e aparece o que foi julgado.
  terminar() {
    this.rola = null;
    this.alcancar = false;
    this.bateu = null;
    this.mostrar();
    if (this.festa) this.casa.festejar();
    this.festa = false;
  }

  ouvir() {
    const { eventos } = this.rola;
    if (!this.soou) tocar(this.casa.som(), 'taco', 0.16 + (this.bateu?.forca || 0.4) * 0.3);
    this.soou = true;
    for (let n = 0; this.lido < eventos.length; this.lido++) {
      const x = eventos[this.lido];
      if (++n > 5) continue; // na saída são dezenas de batidas no mesmo instante
      tocar(this.casa.som(), x.tipo, x.tipo === 'choque' ? Math.min(0.5, (x.f / 420) ** 1.2 * 0.6) : x.tipo === 'tabela' ? Math.min(0.4, x.f / 700) : 0.42);
    }
  }

  pintar(agora) {
    const { c, e, E } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.fundo ||= this.pintarFundo();
    c.drawImage(this.fundo, 0, 0);
    const bolas = this.rola ? this.rola.b.map((p) => p && [p.x, p.y]) : e.bolas;
    const raio = R * E;
    for (const x of this.caindo) {
      const k = (agora - x.t) / 260;
      const boca = CACAPAS.reduce((a, b) => (Math.hypot(b[0] - x.x, b[1] - x.y) < Math.hypot(a[0] - x.x, a[1] - x.y) ? b : a));
      const [px, py] = this.px(x.x + (boca[0] - x.x) * Math.min(1, k * 1.6), x.y + (boca[1] - x.y) * Math.min(1, k * 1.6));
      const f = this.bolas[x.i].pintar(raio);
      const l = f.width * (1 - k * 0.45);
      c.globalAlpha = 1 - k;
      c.drawImage(f, px - l / 2, py - l / 2, l, l);
      c.globalAlpha = 1;
    }
    const mirando = e.fase === 'jogando' && e.passo === 'mira' && !this.rola && e.bolas[0];
    const m = mirando && (this.minha ? this.mira : this.deles);
    if (m) this.pintarMira(c, bolas, m);
    c.setTransform(1, 0, 0, 1, 0, 0);
    // sombra de todas primeiro: uma não cai em cima da outra
    c.fillStyle = 'rgba(0, 22, 10, 0.38)';
    for (const p of bolas) {
      if (!p) continue;
      const [x, y] = this.px(...p);
      c.beginPath(); c.ellipse(x + raio * 0.24, y + raio * 0.36, raio * 1.02, raio * 0.98, 0, 0, 6.29); c.fill();
    }
    bolas.forEach((p, i) => {
      if (!p) return;
      const [x, y] = this.px(...p);
      const f = this.bolas[i].pintar(raio);
      c.drawImage(f, x - f.width / 2, y - f.height / 2);
    });
    if (mirando && e.mao && this.minha) {
      const [x, y] = this.px(...e.bolas[0]);
      c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      c.lineWidth = E * 0.5;
      c.setLineDash([E * 2.2, E * 1.6]);
      c.beginPath(); c.arc(x, y, raio + E * 2, 0, 6.29); c.stroke();
      c.setLineDash([]);
    }
    if (m) this.pintarTaco(c, e.bolas[0], m.ang, 2 + m.forca * 30, 1);
    // A pancada: o taco anda para a frente e some.
    if (this.rola && this.bateu) {
      const k = (agora - this.bateu.t) / 420;
      const de = this.e.tacada && this.e.bolas[0];
      if (k < 1 && de && !semPressa()) this.pintarTaco(c, de, this.bateu.ang, k < 0.16 ? (1 - k / 0.16) * (2 + this.bateu.forca * 30) : 0, k < 0.3 ? 1 : 1 - (k - 0.3) / 0.7);
    }
  }

  // Para onde a branca vai, onde ela bate e o rumo das duas depois.
  pintarMira(c, bolas, { ang }) {
    const { e } = this;
    const [x, y] = e.bolas[0];
    const alvo = mirar(bolas, x, y, ang);
    const [cs, sn] = [Math.cos(ang), Math.sin(ang)];
    this.naMesa(c);
    c.lineCap = 'round';
    c.lineWidth = 0.55;
    c.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    if (alvo.d > R * 2) {
      c.beginPath(); c.moveTo(x + cs * R * 1.3, y + sn * R * 1.3); c.lineTo(alvo.x - cs * R, alvo.y - sn * R); c.stroke();
    }
    const alvos = this.alvos(this.timeDe(e.vez));
    const errada = alvo.bola > 0 && alvos && !alvos.includes(alvo.bola);
    c.strokeStyle = errada ? '#ff6b5e' : 'rgba(255, 255, 255, 0.9)';
    c.beginPath(); c.arc(alvo.x, alvo.y, R - 0.2, 0, 6.29); c.stroke();
    if (errada) {
      c.beginPath(); c.moveTo(alvo.x - 1.6, alvo.y - 1.6); c.lineTo(alvo.x + 1.6, alvo.y + 1.6); c.moveTo(alvo.x + 1.6, alvo.y - 1.6); c.lineTo(alvo.x - 1.6, alvo.y + 1.6); c.stroke();
    } else if (alvo.bola > 0) {
      const [bx, by] = bolas[alvo.bola];
      const [nx, ny] = [(bx - alvo.x) / (2 * R), (by - alvo.y) / (2 * R)];
      const cheia = Math.max(0, cs * nx + sn * ny); // de frente a outra leva quase tudo; de raspão, quase nada
      c.strokeStyle = '#ffd76a';
      c.beginPath(); c.moveTo(bx + nx * R, by + ny * R); c.lineTo(bx + nx * (R + 5 + 26 * cheia), by + ny * (R + 5 + 26 * cheia)); c.stroke();
      const [tx, ty] = [cs - nx * cheia, sn - ny * cheia];
      const l = Math.hypot(tx, ty);
      if (l > 0.08) {
        c.strokeStyle = 'rgba(255, 255, 255, 0.6)';
        c.beginPath(); c.moveTo(alvo.x + (tx / l) * R, alvo.y + (ty / l) * R); c.lineTo(alvo.x + (tx / l) * (R + 20 * l), alvo.y + (ty / l) * (R + 20 * l)); c.stroke();
      }
    }
  }

  pintarTaco(c, [x, y], ang, longe, alfa) {
    c.save();
    c.globalAlpha = alfa;
    this.naMesa(c);
    c.translate(x, y);
    c.rotate(ang + Math.PI);
    c.translate(R + 0.6 + longe, 0);
    const corpo = (de, ate, cor) => {
      const meia = (v) => 0.62 + (v / 150) * 1.05;
      c.fillStyle = cor;
      c.beginPath(); c.moveTo(de, -meia(de)); c.lineTo(ate, -meia(ate)); c.lineTo(ate, meia(ate)); c.lineTo(de, meia(de)); c.fill();
    };
    c.save();
    c.translate(1.2, 2.4);
    corpo(0, 150, 'rgba(0, 15, 8, 0.3)');
    c.restore();
    const g = c.createLinearGradient(0, -1.6, 0, 1.6);
    g.addColorStop(0, '#f3cf95');
    g.addColorStop(0.5, '#d9a45f');
    g.addColorStop(1, '#9c6a34');
    corpo(2.4, 96, g);
    const h = c.createLinearGradient(0, -1.6, 0, 1.6);
    h.addColorStop(0, '#6b3a26');
    h.addColorStop(1, '#241009');
    corpo(96, 150, h);
    corpo(92, 96, '#f1e4c4');
    corpo(0.8, 2.6, '#f7f1e2');
    corpo(0, 0.9, '#3f86c9');
    c.restore();
  }
}
