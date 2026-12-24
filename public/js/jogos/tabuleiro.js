// Xadrez (na mesa de estudo da biblioteca) e damas (na mesa de centro da sala). O tabuleiro é o mesmo: clicar
// ou arrastar a peça, ver para onde ela vai, e o lado de quem joga fica sempre embaixo.
import * as D from './damas-regras.js';
import { bip, el, limpo, semPressa, troca } from './comum.js';
import { Mesa } from './mesa.js';
import * as X from './xadrez-regras.js';

const BASE = '<path d="M12.500 36h23c1.700 0 2.500 1.200 2.500 2.600V42H10v-3.400c0-1.400.8-2.600 2.500-2.600z"/>';
const FIGURAS = {
  p: `<circle cx="24" cy="15.500" r="6.500"/><path d="M17.500 22.500h13c1 0 1.400 1.100.6 1.800-2 1.800-2.300 6.200 1.900 11.700H15c4.200-5.500 3.900-9.900 1.900-11.700-.8-.7-.4-1.800.6-1.800z"/>${BASE}`,
  r: `<path d="M16.500 19h15l1.700 17H14.800z"/><path d="M12.500 8.500h5.800v3.700h2.900V8.500h5.600v3.700h2.900V8.500h5.800V17l-3.700 3.500H16.200L12.500 17z"/>${BASE}`,
  n: `<path d="M14.500 36c-.4-8.500 8.300-11 8-17.300-2.700 2.400-5 3.700-8.700 4.200-2.700.4-4.300-2.200-3.100-4.400 1.900-3.400 4.400-5 5.300-8.700l.9-5 5.100 3.700C31.500 9 36.500 17.500 34.800 36z"/><circle class="olho" cx="20.300" cy="14.300" r="1.500"/><path class="traco" d="M27 12.500c3.400 3.800 4.700 9.300 4.500 16.500"/>${BASE}`,
  b: `<circle cx="24" cy="7.300" r="2.900"/><path d="M24 10c6.300 4.200 9.300 8.800 9.300 13.200 0 3.300-1.900 5.900-4 7.300H18.700c-2.100-1.400-4-4-4-7.300C14.700 18.800 17.700 14.200 24 10z"/><path class="traco" d="M24 16v8.500M20 20h8"/><path d="M17.300 30.500h13.400l1.500 5.500H15.800z"/>${BASE}`,
  q: `<path d="M8.500 14.500 15 23l1.500-12.500L24 21l7.500-10.500L33 23l6.500-8.500L35.300 31H12.700z"/><circle cx="8.300" cy="13" r="2.500"/><circle cx="16.500" cy="8.800" r="2.500"/><circle cx="31.500" cy="8.800" r="2.500"/><circle cx="39.700" cy="13" r="2.500"/><path d="M13 31h22l1 5H12z"/>${BASE}`,
  k: `<path class="traco" d="M24 3.500v10M20 7.300h8"/><path d="M24 14.500c-3.300-4.400-14.500-3.900-14.500 4.300 0 5.900 5 7.500 5.700 12.700h17.600c.7-5.200 5.700-6.800 5.700-12.700 0-8.200-11.200-8.700-14.500-4.300z"/><path class="traco" d="M24 15.500V30"/><path d="M14.500 31.500h19l1 4.500h-21z"/>${BASE}`,
};
const NOMES = { p: 'peão', r: 'torre', n: 'cavalo', b: 'bispo', q: 'dama', k: 'rei' };
const figura = (t) => `<svg viewBox="0 0 48 48" aria-hidden="true">${FIGURAS[t]}</svg>`;

class Tabuleiro {
  constructor(casa, { id, nome, inicio, dica }) {
    this.casa = casa;
    this.dica = dica;
    this.e = { fase: 'mesa', t: inicio, vez: 0, primeiro: 0, j: [null, null], venceu: null, motivo: '', ultimo: null, cobra: 0 };
    this.mesa = new Mesa(casa, { nome, duelo: true, semGente: true });
    this.peca = el('<div class="peca-solta"></div>');
    this.painel = el(`<div class="tb tb-${id}">
      <div class="tb-quem" data-quem="ele"></div>
      <div class="tb-mesa"><div class="tb-casas" role="grid" aria-label="Tabuleiro">${[...Array(64)].map(() => '<button type="button" tabindex="-1"></button>').join('')}</div><div class="tb-pecas"></div><div class="tb-promo" hidden></div></div>
      <div class="tb-quem" data-quem="eu"></div>
      <p class="tb-recado" role="status"></p>
    </div>`);
    this.painel.append(this.mesa.botoes);
    this.q = (s) => this.painel.querySelector(s);
    this.casas = [...this.q('.tb-casas').children];
    this.tab = this.q('.tb-pecas');
    this.figuras = new Map(); // casa -> elemento da peça
    this.sel = -1;
    this.foco = 60;
    const area = this.q('.tb-mesa');
    area.addEventListener('pointerdown', (e) => this.pegar(e));
    area.addEventListener('pointermove', (e) => this.arrastar(e));
    area.addEventListener('pointerup', (e) => this.soltar(e));
    area.addEventListener('pointercancel', () => this.largar());
    this.q('.tb-casas').addEventListener('click', (e) => {
      const k = this.casas.indexOf(e.target.closest('button'));
      if (k >= 0 && !e.detail) this.tocar(this.vista(k)); // Enter ou espaço
    });
    this.q('.tb-promo').addEventListener('click', (e) => {
      const b = e.target.closest('[data-promo]');
      this.q('.tb-promo').hidden = true;
      if (b && this.promove) casa.jogar('jogar', { ...this.promove, promo: b.dataset.promo });
      this.promove = null;
    });
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  // 0 claras, 1 escuras. Quem sai (primeiro) joga com as claras.
  corDe(cadeira) {
    return cadeira === this.e.primeiro ? 0 : 1;
  }

  get minha() {
    return this.lado < 0 ? 0 : this.corDe(this.lado);
  }

  get minhaVez() {
    return this.e.fase === 'jogando' && this.lado >= 0 && this.e.vez === this.lado;
  }

  // A casa do jogo que está no quadradinho k da tela (e vice-versa): as minhas peças ficam embaixo.
  vista(k) {
    return this.minha ? 63 - k : k;
  }

  casaEm(e) {
    const r = this.q('.tb-casas').getBoundingClientRect();
    const [c, l] = [Math.floor(((e.clientX - r.left) / r.width) * 8), Math.floor(((e.clientY - r.top) / r.height) * 8)];
    return c < 0 || l < 0 || c > 7 || l > 7 ? -1 : this.vista(l * 8 + c);
  }

  pegar(e) {
    if (e.button || e.target.closest('.tb-promo')) return;
    const i = this.casaEm(e);
    if (i < 0) return;
    e.preventDefault();
    this.foco = i;
    if (this.sel >= 0 && this.destinos(this.sel).includes(i)) return this.ir(this.sel, i);
    if (!this.minhaVez || !this.destinos(i).length) {
      if (this.minhaVez && this.ehMinha(i)) this.avisarPresa(i);
      return this.escolher(-1);
    }
    this.jaEra = this.sel === i;
    this.escolher(i);
    this.pega = { i, x: e.clientX, y: e.clientY, id: e.pointerId, el: this.figuras.get(i) };
    this.q('.tb-mesa').setPointerCapture?.(e.pointerId);
  }

  arrastar(e) {
    const p = this.pega;
    if (!p || e.pointerId !== p.id) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    if (!p.anda && Math.hypot(dx, dy) < 6) return;
    p.anda = true;
    p.el?.classList.add('no-ar');
    if (p.el) p.el.style.translate = `${dx}px ${dy}px`;
    this.marcarAlvo(this.casaEm(e));
  }

  soltar(e) {
    const p = this.pega;
    if (!p || e.pointerId !== p.id) return;
    this.largar();
    if (!p.anda) return this.jaEra && this.escolher(-1);
    const i = this.casaEm(e);
    if (this.destinos(p.i).includes(i)) this.ir(p.i, i, true);
  }

  largar() {
    if (this.pega?.el) {
      this.pega.el.classList.remove('no-ar');
      this.pega.el.style.translate = '';
    }
    this.pega = null;
    this.marcarAlvo(-1);
  }

  marcarAlvo(i) {
    this.casas.forEach((c, k) => c.classList.toggle('mira', this.vista(k) === i && this.sel >= 0 && this.destinos(this.sel).includes(i)));
  }

  tocar(i) {
    if (this.sel >= 0 && this.destinos(this.sel).includes(i)) this.ir(this.sel, i);
    else this.escolher(this.minhaVez && this.destinos(i).length && this.sel !== i ? i : -1);
  }

  escolher(i) {
    this.sel = i;
    this.pintar();
  }

  avisarPresa() {
    bip(this.casa.som(), 160, 0.08, { vol: 0.04 });
  }

  tecla(e, desceu) {
    const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
    if (!desceu || !passo) return false;
    const k = this.vista(this.foco);
    const n = k + passo;
    if (n < 0 || n > 63 || (Math.abs(passo) === 1 && n >> 3 !== k >> 3)) return true;
    this.foco = this.vista(n);
    this.casas[n].focus();
    return true;
  }

  resumo() {
    return this.mesa.resumo(this.e, this.e.vez);
  }

  receber(msg) {
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    const { e } = this;
    const mudou = this.recebeu && e.t !== antes.t;
    if (mudou || e.fase !== antes.fase || e.vez !== antes.vez) {
      this.sel = -1;
      this.largar();
      this.q('.tb-promo').hidden = true;
      this.promove = null;
    }
    this.conhecer();
    if (mudou && e.ultimo) {
      const comeu = this.contar(e.t) < this.contar(antes.t);
      const vol = this.casa.aberto() ? 0.2 : 0.07;
      bip(this.casa.som(), comeu ? 150 : 210, 0.07, { ate: comeu ? 70 : 120, tipo: 'triangle', vol, atraso: 0.14 });
      if (e.xeque && e.fase === 'jogando') [660, 880].forEach((f, i) => bip(this.casa.som(), f, 0.12, { tipo: 'triangle', vol: 0.08, atraso: 0.25 + i * 0.1 }));
    }
    if (this.recebeu && e.fase === 'fim' && antes.fase === 'jogando' && e.venceu >= 0 && e.venceu === this.lado) {
      [523, 659, 784, 1047].forEach((f, i) => bip(this.casa.som(), f, 0.2, { tipo: 'triangle', vol: 0.1, atraso: 0.35 + i * 0.09 }));
      setTimeout(() => this.casa.festejar(), 450);
    }
    this.recebeu = true;
    this.mostrar();
  }

  contar(t) {
    return [...t].filter((p) => p !== '.').length;
  }

  aoAbrir() {
    clearInterval(this.olha);
    this.olha = setInterval(() => this.recado(), 1000); // o botão de cobrar quem demora
  }

  aoFechar() {
    clearInterval(this.olha);
  }

  aoSair() {
    clearInterval(this.olha);
  }

  mostrar() {
    this.moverPecas();
    this.pintar();
    const { e, lado } = this;
    const embaixo = lado >= 0 ? lado : e.primeiro;
    for (const [q, i] of [['eu', embaixo], ['ele', 1 - embaixo]]) {
      const [p, cor] = [e.j[i], this.corDe(i)];
      const x = this.q(`[data-quem="${q}"]`);
      x.classList.toggle('vez', e.fase === 'jogando' && e.vez === i);
      x.classList.toggle('venceu', e.fase === 'fim' && e.venceu === i);
      troca(x, `<i class="tb-cor" data-cor="${cor}"></i><strong>${p ? limpo(this.mesa.nomeDe(e, i)) : 'Lugar livre'}</strong>${p?.pontos ? `<b title="Vitórias">${p.pontos}</b>` : ''}<span class="tb-comidas" data-cor="${1 - cor}">${this.comidas(1 - cor)}</span>`);
    }
    this.recado();
    this.casa.mudou();
  }

  recado() {
    const { e, lado } = this;
    const demora = e.fase === 'jogando' && lado >= 0 && !this.minhaVez && !e.j[e.vez]?.pinguim && this.casa.agora() > e.cobra;
    this.mesa.mostrar(e, { extras: `${demora ? '<button class="btn" type="button" data-a="cobrar">Encerrar: demorou demais</button>' : ''}` });
    const quem = (i) => (i === lado ? 'Você' : e.j[i]?.nome || 'Quem saiu');
    troca(
      this.q('.tb-recado'),
      limpo(
        e.fase === 'fim'
          ? e.venceu < 0
            ? e.motivo
            : `${e.motivo} ${quem(e.venceu)} ${e.venceu === lado ? 'ganhou!' : 'ganhou.'}`
          : e.fase === 'jogando'
            ? this.minhaVez
              ? this.textoDaVez()
              : `Vez de ${e.j[e.vez]?.nome}${e.xeque ? ', em xeque' : ''}…`
            : lado >= 0
              ? 'Esperando alguém aceitar. Se ninguém vier, o Pinguim topa.'
              : this.dica,
      ),
    );
  }

  pintar() {
    const { e, sel } = this;
    const alvos = sel >= 0 ? this.destinos(sel) : [];
    const mexem = this.minhaVez ? this.obrigadas() : [];
    this.casas.forEach((c, k) => {
      const i = this.vista(k);
      const come = alvos.includes(i) && this.come(sel, i);
      c.className = `${((k >> 3) + (k & 7)) % 2 ? 'escura' : 'clara'}${i === sel ? ' escolhida' : ''}${alvos.includes(i) ? (come ? ' come' : ' vai') : ''}${e.ultimo?.includes(i) ? ' ultima' : ''}${this.perigo(i) ? ' xeque' : ''}${mexem.includes(i) ? ' deve' : ''}`;
      c.tabIndex = i === this.foco ? 0 : -1;
      c.setAttribute('aria-label', `${'abcdefgh'[i & 7]}${8 - (i >> 3)}${e.t[i] === '.' ? '' : `, ${this.nomear(e.t[i])}`}`);
      const [col, lin] = [k & 7, k >> 3];
      c.dataset.l = col === 0 ? 8 - (i >> 3) : '';
      c.dataset.c = lin === 7 ? 'abcdefgh'[i & 7] : '';
    });
    this.q('.tb-mesa').classList.toggle('jogavel', this.minhaVez);
  }

  // Compara com o que está desenhado: a peça que saiu de um lugar e apareceu em outro anda até lá.
  moverPecas() {
    const { t, ultimo } = this.e;
    const virou = this.virado !== this.minha;
    this.virado = this.minha;
    const lugar = (x, i) => {
      const k = this.vista(i);
      x.style.setProperty('--x', k & 7);
      x.style.setProperty('--y', k >> 3);
    };
    const saem = new Map([...this.figuras].filter(([i, x]) => x.dataset.p !== t[i]));
    for (const i of saem.keys()) this.figuras.delete(i);
    if (virou) for (const [i, x] of this.figuras) lugar(x, i);
    const calma = semPressa() || virou || !this.recebeu || !this.painel.isConnected;
    for (let i = 0; i < 64; i++) {
      const p = t[i];
      if (p === '.' || this.figuras.has(i)) continue;
      // Procura de onde veio: a mesma peça, ou o peão que acabou de virar outra coisa.
      const veio = [...saem].find(([de, x]) => x.dataset.p === p && (!ultimo || de === ultimo[0] || i !== ultimo.at(-1))) || (ultimo?.at(-1) === i && saem.has(ultimo[0]) ? [ultimo[0], saem.get(ultimo[0])] : null);
      let x = veio?.[1];
      if (x) saem.delete(veio[0]);
      else {
        x = document.createElement('span');
        x.className = 'tb-peca';
        this.tab.append(x);
      }
      if (x.dataset.p !== p) {
        x.dataset.p = p;
        x.dataset.cor = this.ladoDe(p);
        x.innerHTML = this.desenho(p);
      }
      this.figuras.set(i, x);
      const cam = veio && ultimo?.at(-1) === i && ultimo.length > 2 ? ultimo : veio ? [veio[0], i] : null;
      lugar(x, i);
      if (!cam || calma || this.pulou === i) continue;
      const pt = (c) => {
        const k = this.vista(c);
        return { transform: `translate(${(k & 7) * 100}%, ${(k >> 3) * 100}%)` };
      };
      x.style.zIndex = 3;
      x.animate(cam.map(pt), { duration: 210 + (cam.length - 2) * 170, easing: 'ease-in-out' }).onfinish = () => (x.style.zIndex = '');
    }
    this.pulou = -1;
    for (const x of saem.values()) {
      if (calma) x.remove();
      else {
        (x.firstElementChild || x).animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0, scale: 0.6 }], { duration: 260, fill: 'forwards' });
        setTimeout(() => x.remove(), 260); // pelo relógio: se o painel fechar no meio, a peça some do mesmo jeito
      }
    }
  }

  // O que cada jogo sabe: destinos(i), come(de, para), ir(de, para), ehMinha, ladoDe, desenho, comidas, nomear.
  conhecer() {}
  perigo() {
    return false;
  }
  obrigadas() {
    return [];
  }
}

export class Xadrez extends Tabuleiro {
  constructor(casa) {
    super(casa, { id: 'xadrez', nome: 'xadrez', inicio: X.INICIO.t, dica: 'Para 2 jogadores. Clique na peça para ver aonde ela vai, ou arraste.' });
  }

  conhecer() {
    const { e } = this;
    this.lances = this.minhaVez ? X.lances({ t: [...e.t], vez: this.minha, roque: e.roque, ep: e.ep, meio: 0 }) : [];
  }

  ladoDe(p) {
    return X.ladoDe(p);
  }

  ehMinha(i) {
    return X.ladoDe(this.e.t[i]) === this.minha;
  }

  destinos(i) {
    return (this.lances || []).filter((l) => l.de === i).map((l) => l.para);
  }

  come(de, para) {
    return this.e.t[para] !== '.' || (this.e.t[de].toLowerCase() === 'p' && para === this.e.ep);
  }

  ir(de, para, arrastou = false) {
    const l = this.lances.filter((x) => x.de === de && x.para === para);
    this.escolher(-1);
    if (l.length > 1) {
      // O peão chegou do outro lado: vira o quê?
      this.promove = { de, para };
      const cor = this.minha;
      const x = this.q('.tb-promo');
      x.innerHTML = `<strong>Trocar o peão por</strong><div>${['q', 'n', 'r', 'b'].map((p) => `<button type="button" data-promo="${p}" data-cor="${cor}" aria-label="${NOMES[p]}">${figura(p)}</button>`).join('')}</div>`;
      x.hidden = false;
      x.querySelector('button').focus();
      return;
    }
    if (arrastou) this.pulou = para;
    this.casa.jogar('jogar', { de, para });
  }

  perigo(i) {
    const { e } = this;
    if (!e.xeque || this.contar(e.t) < 2) return false;
    const vez = e.fase === 'jogando' ? this.corDe(e.vez) : e.venceu >= 0 ? 1 - this.corDe(e.venceu) : -1;
    return vez >= 0 && e.t[i] === (vez ? 'k' : 'K');
  }

  textoDaVez() {
    return this.e.xeque ? 'Xeque! Proteja o seu rei.' : this.e.ultimo ? 'Sua vez.' : 'Sua vez: as brancas começam.';
  }

  desenho(p) {
    return figura(p.toLowerCase());
  }

  nomear(p) {
    return `${NOMES[p.toLowerCase()]} ${X.ladoDe(p) ? 'preto' : 'branco'}`;
  }

  comidas(cor) {
    const falta = [];
    let promovidos = 0; // peão que virou outra peça não foi comido
    for (const [p, n] of [['q', 1], ['r', 2], ['b', 2], ['n', 2], ['p', 8]]) {
      const tem = [...this.e.t].filter((x) => x === (cor ? p : p.toUpperCase())).length;
      if (p !== 'p') promovidos += Math.max(0, tem - n);
      for (let k = p === 'p' ? tem + promovidos : tem; k < n; k++) falta.push(figura(p));
    }
    return falta.join('');
  }
}

export class Damas extends Tabuleiro {
  constructor(casa) {
    super(casa, { id: 'damas', nome: 'damas', inicio: D.INICIO, dica: 'Para 2 jogadores, nas regras brasileiras: comer é obrigatório, e sempre o máximo de peças.' });
  }

  conhecer() {
    this.lances = this.minhaVez ? D.lances(this.e.t, this.minha) : [];
  }

  ladoDe(p) {
    return D.ladoDe(p);
  }

  ehMinha(i) {
    return D.ladoDe(this.e.t[i]) === this.minha;
  }

  destinos(i) {
    return (this.lances || []).filter((l) => l.cam[0] === i).map((l) => l.cam.at(-1));
  }

  come(de, para) {
    return !!this.lances.find((l) => l.cam[0] === de && l.cam.at(-1) === para)?.come.length;
  }

  ir(de, para, arrastou = false) {
    const l = this.lances.find((x) => x.cam[0] === de && x.cam.at(-1) === para);
    this.escolher(-1);
    if (arrastou && l.cam.length === 2) this.pulou = para;
    this.casa.jogar('jogar', { cam: l.cam });
  }

  // Quando é obrigado a comer, as peças que podem ficam marcadas.
  obrigadas() {
    return this.lances?.[0]?.come.length ? [...new Set(this.lances.map((l) => l.cam[0]))] : [];
  }

  textoDaVez() {
    const n = this.lances?.[0]?.come.length;
    return n ? `Sua vez: você tem de comer ${n > 1 ? `${n} peças` : 'uma peça'}.` : 'Sua vez.';
  }

  desenho(p) {
    return `<b>${p === 'B' || p === 'P' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 8.500 8 12l4-6.500L16 12l4.500-3.500L19 18H5z"/></svg>' : ''}</b>`;
  }

  nomear(p) {
    return `${p === 'B' || p === 'P' ? 'dama' : 'peça'} ${D.ladoDe(p) ? 'escura' : 'clara'}`;
  }

  comidas(cor) {
    const n = 12 - [...this.e.t].filter((p) => D.ladoDe(p) === cor).length;
    return n ? `<i></i><small>${n}</small>` : '';
  }
}
