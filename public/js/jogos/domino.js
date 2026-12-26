// Cozinha: dominó na mesinha do canto. As pedras ficam numa fileira que cresce para os dois lados e faz a curva
// na borda da mesa. Toque numa pedra para jogar; se ela serve nas duas pontas, escolha em qual.
import { fotoDe, gritar, lugar } from './cartas.js';
import { bip, el, juntar, limpo, numero, semPressa, troca } from './comum.js';
import { Mesa, Relogio } from './mesa.js';
import { ehCarroca, encaixa, ladosDa, pontosDa } from './regras.js';

const VEZ_MS = 30_000;
// Os adversários ficam todos na borda de cima, para a fileira ter a mesa inteira. Quem olha senta embaixo.
const NO_ALTO = { 1: [], 2: [50], 3: [27, 73], 4: [17, 50, 83] };

// ---------- a pedra ----------

const [A, B, C] = [27, 50, 73];
const PINTAS = { 0: [], 1: [[B, B]], 2: [[C, A], [A, C]], 3: [[C, A], [B, B], [A, C]], 4: [[A, A], [C, A], [A, C], [C, C]], 5: [[A, A], [C, A], [B, B], [A, C], [C, C]], 6: [[A, 24], [C, 24], [A, B], [C, B], [A, 76], [C, 76]] };
const metade = (n, y) => PINTAS[n].map(([a, b]) => `<circle cx="${a}" cy="${b + y}" r="9.500"/>`).join('');
// Sempre em pé, com o primeiro número em cima; quem usa é que gira.
export const pedra = (p, classe = '') => `<span class="pd ${classe}"><svg viewBox="0 0 100 200" aria-hidden="true"><path d="M14 100h72"/><circle class="pino" cx="50" cy="100" r="5.500"/>${metade(p[0], 0)}${metade(p[1], 100)}</svg></span>`;
const dito = (n) => (n === '0' ? 'branco' : n);
const nomeDa = (p) => (ehCarroca(p) ? `carroça de ${dito(p[0])}` : `${dito(p[0])} e ${dito(p[1])}`);
const chaveDa = (p) => (p[0] >= p[1] ? p : p[1] + p[0]);

// ---------- a fileira ----------

// Onde fica cada pedra, em metades de pedra (cada uma ocupa 2 por 1), com a primeira jogada no meio: [{ x, y, gira }].
// As da direita vão até a borda, descem uma pedra e voltam por baixo; as da esquerda sobem e voltam por cima. As
// carroças ficam atravessadas. meia: até onde a fileira vai para cada lado antes da curva.
export function arrumar(linha, meio, meia) {
  const onde = Array(linha.length);
  if (!linha.length) return onde;
  const primeira = ehCarroca(linha[meio]);
  onde[meio] = { x: 0, y: 0, gira: primeira ? 0 : -90 };
  for (const lado of [1, -1]) {
    let dx = lado; // para onde a fileira anda
    let [x, y] = [lado * (primeira ? 0.5 : 1), 0]; // o meio da beirada livre da última pedra
    let desceu = false; // a última foi a da curva
    for (let k = meio + lado; linha[k]; k += lado) {
      const carroca = ehCarroca(linha[k]);
      const gira = (dx === lado ? -90 : 90) + (carroca ? 90 : 0);
      if (desceu) {
        // A primeira da volta entra embaixo (ou em cima) da pedra da curva.
        dx = -dx;
        y += lado * 0.5;
        onde[k] = carroca ? { x, y, gira: 90 } : { x: x + dx * 0.5, y, gira: dx === lado ? -90 : 90 };
        x += dx * (carroca ? 1 : 1.5);
        desceu = false;
      } else if (carroca || (x + dx * 2) * dx <= meia) {
        onde[k] = { x: x + (dx * (carroca ? 1 : 2)) / 2, y, gira };
        x += dx * (carroca ? 1 : 2);
      } else {
        onde[k] = { x: x + dx * 0.5, y: y + lado * 0.5, gira: 0 };
        x += dx * 0.5;
        y += lado * 1.5;
        desceu = true;
      }
    }
  }
  return onde;
}

// O maior tamanho de pedra em que as 28 cabem na mesa, mesmo se a fileira crescer toda para um lado só.
function medir(w, h) {
  for (let u = 34; u > 11; u -= 0.5) {
    const meia = w / u / 2 - 1;
    const filas = 1 + Math.ceil((49 - meia) / (2 * meia + 1));
    if (filas * 2 * u <= h) return { u, meia };
  }
  return { u: 11, meia: w / 22 - 1 };
}

export class Domino {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', j: Array(4).fill(null), venceu: [], fechou: false, restos: null, passo: '', vez: -1, abre: null, qtd: [0, 0, 0, 0], monte: 0, linha: [], meio: 0, ate: 0, jogada: null };
    this.mao = [];
    this.marcada = null; // a pedra que serve nas duas pontas, esperando a escolha
    this.naMesa = new Map(); // pedra -> elemento, para elas deslizarem quando a fileira se ajeita
    this.peca = el('<div class="peca-solta"></div>');
    this.mesa = new Mesa(casa, { nome: 'dominó', noMeio: true, semGente: true });
    this.relogio = new Relogio(casa);
    this.painel = el(`<div class="mc dm">
      <div class="mc-mesa"><div class="mc-pano"></div><div class="dm-linha"></div><div class="mc-lugares"></div>
        <button class="dm-monte" type="button" data-a="comprar" hidden></button>
        <div class="dm-vitrine" aria-hidden="true">${['66', '63', '31', '15', '55'].map((p, k) => `<span style="--k:${k - 2}">${pedra(p)}</span>`).join('')}</div></div>
      <p class="mc-recado" role="status"></p>
      <div class="dm-mao" role="group" aria-label="Suas pedras"></div>
      <div class="jogo-botoes dm-botoes"><button class="btn" type="button" data-a="comprar">Comprar uma pedra</button></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.mc-recado').after(this.relogio.el);
    const rodape = el('<div class="mc-rodape"></div>');
    rodape.append(this.q('.dm-botoes'), this.mesa.botoes);
    this.painel.append(rodape);
    this.painel.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b || this.mesa.botoes.contains(b)) return;
      if (b.dataset.p) this.escolher(b.dataset.p);
      else if (b.dataset.lado && this.marcada) this.jogar(this.marcada, Number(b.dataset.lado));
      else if (b.dataset.senta) this.mesa.sentar(this.e, Number(b.dataset.senta));
      else if (b.dataset.a === 'comprar') this.comprar();
    });
    new ResizeObserver(() => this.fileira()).observe(this.q('.dm-linha'));
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  get minhaVez() {
    return this.e.fase === 'jogando' && this.lado >= 0 && this.e.vez === this.lado;
  }

  serve(p) {
    const { linha, abre } = this.e;
    return linha.length ? ladosDa(linha, p).length > 0 : p === abre;
  }

  escolher(p) {
    if (!this.minhaVez || this.e.passo !== 'vez' || !this.serve(p)) return;
    const { linha } = this.e;
    const lados = ladosDa(linha, p);
    // Nas duas pontas iguais tanto faz o lado; diferentes, quem joga escolhe.
    if (lados.length < 2 || linha[0][0] === linha[linha.length - 1][1]) return this.jogar(p, lados[lados.length - 1]);
    this.marcada = this.marcada === p ? null : p;
    bip(this.casa.som(), 420, 0.04, { ate: 520, tipo: 'triangle', vol: 0.07 });
    this.mostrar();
    this.painel.querySelector(this.marcada ? '.dm-alvo[data-lado="1"]' : `.dm-mao [data-p="${p}"]`)?.focus({ preventScroll: true });
  }

  jogar(p, lado) {
    this.marcada = null;
    this.casa.jogar('jogar', { p, lado });
  }

  comprar() {
    if (this.minhaVez && this.e.passo === 'compra') this.casa.jogar('comprar');
  }

  resumo() {
    return this.mesa.resumo(this.e, this.e.vez);
  }

  tecla(ev, desceu) {
    if (!desceu) return false;
    if (ev.key.toLowerCase() === 'c') return this.comprar(), true;
    const passo = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (!passo) return false;
    const botoes = this.marcada ? [0, 1].map((l) => this.q(`.dm-alvo[data-lado="${l}"]`)) : [...this.painel.querySelectorAll('.dm-mao button.boa')];
    if (!botoes.length) return false;
    const k = botoes.indexOf(document.activeElement);
    botoes[k < 0 ? (passo > 0 ? 0 : botoes.length - 1) : (k + passo + botoes.length) % botoes.length]?.focus();
    return true;
  }

  receber(msg) {
    const som = this.casa.som();
    const aberto = this.casa.aberto();
    if (msg.ev === 'mao') {
      // Quem comprou vê a pedra nova chegar; na distribuição, chegam todas.
      this.novas = msg.mao.filter((p) => !this.mao.includes(p));
      this.mao = msg.mao;
      if (!this.mao.includes(this.marcada)) this.marcada = null;
      this.mostrarMao();
      this.novas = null;
      return;
    }
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    const { e } = this;
    const j = e.jogada;
    const nova = this.recebeu && j && j.n !== antes.jogada?.n && e.fase !== 'mesa';
    if (e.fase === 'mesa') this.mao = [];
    if (!this.minhaVez) this.marcada = null;
    // De onde sai a pedra que acabou de ser jogada: guarda antes de redesenhar os lugares.
    const de = nova && aberto && j.p ? (j.i === this.lado ? this.q('.dm-mao') : this.q(`.mc-lugares [data-i="${j.i}"]`))?.getBoundingClientRect() : null;
    this.mostrar(de);
    if (nova && aberto) {
      if (j.deu) for (let k = 0; k < 5; k++) this.estalo(som, k * 0.07, 0.5);
      else if (j.p) this.estalo(som, 0.2);
      else if (j.comprou) {
        gritar(this.painel, j.i, j.comprou > 1 ? `Comprou ${j.comprou}` : 'Comprou', 'calmo');
        bip(som, 300, 0.07, { ate: 420, tipo: 'triangle', vol: 0.1 });
      } else if (j.passou) {
        gritar(this.painel, j.i, 'Passo!', 'calmo');
        bip(som, 262, 0.16, { ate: 175, tipo: 'triangle', vol: 0.12 });
      }
      if (this.minhaVez && antes.vez !== e.vez) bip(som, 587, 0.14, { ate: 784, tipo: 'sine', vol: 0.09, atraso: 0.35 });
    }
    if (this.recebeu && e.fase === 'fim' && antes.fase === 'jogando') {
      if (aberto && !e.fechou) gritar(this.painel, e.venceu[0], 'Bati!');
      if (e.venceu.includes(this.lado)) {
        [523, 659, 784, 1047].forEach((f, i) => bip(som, f, 0.2, { tipo: 'triangle', vol: 0.1, atraso: 0.3 + i * 0.09 }));
        this.casa.festejar();
      }
    }
    this.recebeu = true;
  }

  // A pedra batendo na mesa.
  estalo(som, atraso = 0, forca = 1) {
    bip(som, 1700, 0.025, { ate: 600, tipo: 'square', vol: 0.07 * forca, atraso });
    bip(som, 230, 0.07, { ate: 110, tipo: 'triangle', vol: 0.2 * forca, atraso });
  }

  // de: o retângulo de onde sai a pedra nova.
  fileira(de = null) {
    const { e } = this;
    const area = this.q('.dm-linha');
    const [w, h] = [area.clientWidth, area.clientHeight];
    if (!w || !h) return;
    const linha = e.fase === 'mesa' ? [] : e.linha;
    // As vagas onde a pedra marcada pode entrar são calculadas como se ela já estivesse lá.
    const [p0, p1] = this.marcada && linha.length ? [0, 1].map((l) => encaixa(linha, this.marcada, l)) : [null, null];
    const todas = [...(p0 ? [p0] : []), ...linha, ...(p1 ? [p1] : [])];
    const { u, meia } = medir(w, h);
    const onde = arrumar(todas, e.meio + (p0 ? 1 : 0), meia);
    // No meio da mesa e, se precisar, um pouco menor.
    const deitada = (o) => o.gira % 180 !== 0;
    const lim = (eixo, comp) => [Math.min(...onde.map((o) => o[eixo] - comp(o))), Math.max(...onde.map((o) => o[eixo] + comp(o)))];
    const [x0, x1] = onde.length ? lim('x', (o) => (deitada(o) ? 1 : 0.5)) : [0, 0];
    const [y0, y1] = onde.length ? lim('y', (o) => (deitada(o) ? 0.5 : 1)) : [0, 0];
    const k = u * Math.min(1, w / ((x1 - x0) * u || 1), h / ((y1 - y0) * u || 1));
    area.style.setProperty('--u', `${k.toFixed(2)}px`);
    const por = (x, o) => {
      x.style.translate = `${((o.x - (x0 + x1) / 2) * k).toFixed(1)}px ${((o.y - (y0 + y1) / 2) * k).toFixed(1)}px`;
      x.style.rotate = `${o.gira}deg`;
    };
    const vistas = new Set();
    todas.forEach((p, i) => {
      const alvo = (p0 && i === 0) || (p1 && i === todas.length - 1);
      const chave = alvo ? `alvo${i ? 1 : 0}` : chaveDa(p);
      vistas.add(chave);
      let x = this.naMesa.get(chave);
      if (!x) {
        x = alvo ? el(`<button type="button" class="dm-pedra dm-alvo" data-lado="${i ? 1 : 0}" aria-label="Jogar na ponta ${i ? 'direita' : 'esquerda'}"></button>`) : el('<span class="dm-pedra"></span>');
        x.innerHTML = pedra(p);
        this.naMesa.set(chave, x);
        area.append(x);
        por(x, onde[i]);
        if (de && !alvo && !semPressa()) {
          const r = area.getBoundingClientRect();
          x.animate([{ translate: `${de.left + de.width / 2 - r.left - w / 2}px ${de.top + de.height / 2 - r.top - h / 2}px`, rotate: `${onde[i].gira - 50}deg`, scale: 1.25 }, {}], { duration: 300, easing: 'cubic-bezier(.25,.75,.3,1)' });
        }
      } else {
        if (alvo) troca(x, pedra(p));
        por(x, onde[i]);
      }
      x.classList.toggle('ultima', !alvo && e.fase === 'jogando' && e.jogada?.p === chave);
    });
    for (const [chave, x] of this.naMesa) {
      if (vistas.has(chave)) continue;
      x.remove();
      this.naMesa.delete(chave);
    }
  }

  mostrarMao() {
    const { e } = this;
    const x = this.q('.dm-mao');
    const mao = e.fase === 'fim' ? e.restos?.[this.lado] || [] : this.mao;
    x.hidden = this.lado < 0 || e.fase === 'mesa' || !mao.length;
    if (x.hidden) return troca(x, '');
    const joga = this.minhaVez && e.passo === 'vez';
    x.dataset.n = mao.length > 14 ? 'demais' : mao.length > 7 ? 'muitas' : '';
    troca(
      x,
      mao
        .map((p) => {
          const boa = joga && this.serve(p);
          return `<button type="button" class="${boa ? 'boa' : ''} ${p === this.marcada ? 'marcada' : ''} ${this.novas?.includes(p) ? 'nova' : ''}" data-p="${p}" aria-label="${limpo(nomeDa(p))}${boa ? ', pode jogar' : ''}" ${boa ? '' : 'aria-disabled="true"'}>${pedra(p)}</button>`;
        })
        .join(''),
    );
  }

  mostrar(de = null) {
    const { e, lado } = this;
    const jogando = e.fase === 'jogando';
    const fim = e.fase === 'fim';
    this.painel.dataset.fase = e.fase;
    this.painel.classList.toggle('fim', fim);
    this.painel.classList.toggle('minha-vez', this.minhaVez);
    const quais = e.j.map((p, i) => (p || e.fase === 'mesa' ? i : -1)).filter((i) => i >= 0);
    // A vez roda para a esquerda: o próximo a jogar é o primeiro da borda de cima.
    const base = Math.max(0, quais.indexOf(lado));
    const volta = [...quais.slice(base + 1), ...quais.slice(0, base)];
    const onde = Object.fromEntries(volta.map((i, k) => [i, [NO_ALTO[quais.length][k], 0, 0]]));
    if (quais.length) onde[quais[base]] = [50, 100, 0];
    troca(
      this.q('.mc-lugares'),
      quais
        .map((i) => {
          const p = e.j[i];
          const eu = i === lado;
          const sobra = fim && !eu && e.restos?.[i]?.length ? `<span class="dm-sobra">${e.restos[i].map((x) => pedra(x)).join('')}</span>` : '';
          const costas = jogando && !eu ? `<span class="dm-costas" aria-hidden="true">${'<i></i>'.repeat(Math.min(e.qtd[i], 14))}</span>` : '';
          return lugar({ i, p, eu, onde: onde[i], vez: jogando && e.vez === i, classe: fim && e.venceu.includes(i) ? 'venceu' : '', foto: fotoDe(this.casa, p), vago: lado < 0 ? 'Sentar' : 'livre', extra: costas + sobra, conta: jogando ? e.qtd[i] : p?.pontos ? numero(p.pontos) : '' });
        })
        .join(''),
    );
    this.q('.dm-vitrine').hidden = e.fase !== 'mesa';
    const compra = this.minhaVez && e.passo === 'compra';
    const monte = this.q('.dm-monte');
    monte.hidden = !jogando || !e.monte;
    monte.disabled = !compra;
    monte.setAttribute('aria-label', `Monte com ${e.monte} pedra${e.monte === 1 ? '' : 's'}${compra ? ': comprar uma' : ''}`);
    troca(monte, `<i></i><i></i><i></i><b>${e.monte}</b>`);
    this.q('.dm-botoes').hidden = !compra;
    this.mostrarMao();
    this.fileira(de);
    troca(this.q('.mc-recado'), limpo(this.recado()));
    this.relogio.mostrar(jogando ? e.ate : 0, VEZ_MS);
    this.mesa.mostrar(e, { vez: e.vez });
    this.casa.mudou();
  }

  recado() {
    const { e, lado } = this;
    const nome = (i) => this.mesa.nomeDe(e, i);
    const soma = (i) => (e.restos?.[i] || []).reduce((n, p) => n + pontosDa(p), 0);
    const pontos = (n) => `${n} ponto${n === 1 ? '' : 's'}`;
    if (e.fase === 'mesa') {
      const n = e.j.filter((x) => x && !x.foi).length;
      if (lado < 0) return 'De 2 a 4 jogadores, com sete pedras cada um. Encaixe nas pontas e fique sem nenhuma primeiro.';
      return n > 1 ? `${n} na mesa. Pode começar ou esperar mais gente.` : 'Só você na mesa: se começar agora, três pinguins completam.';
    }
    if (e.fase === 'fim') {
      const quem = juntar(e.venceu.map(nome));
      if (!e.fechou) return e.venceu[0] === lado ? 'Você bateu! Ficou sem nenhuma pedra.' : `${quem} bateu.${lado >= 0 ? ` Você ficou com ${pontos(soma(lado))} na mão.` : ''}`;
      return `A mesa fechou: ninguém tinha como jogar. ${e.venceu.length > 1 ? `Empate de ${quem}` : `${quem} ganhou`}, com ${pontos(soma(e.venceu[0]))} na mão.`;
    }
    if (!this.minhaVez) return !e.linha.length ? `${nome(e.vez)} abre com o ${e.abre[0]}-${e.abre[1]}.` : e.passo === 'passa' ? `${nome(e.vez)} não tem pedra que sirva.` : `Vez de ${nome(e.vez)}.`;
    if (!e.linha.length) return `Você abre com o ${e.abre[0]}-${e.abre[1]}.`;
    if (this.marcada) return 'Ela serve nas duas pontas. Em qual vai?';
    const pontas = [...new Set([e.linha[0][0], e.linha[e.linha.length - 1][1]])].map(dito).join(' ou ');
    if (e.passo === 'compra') return `Você não tem ${pontas}. Compre até achar.`;
    if (e.passo === 'passa') return `Você não tem ${pontas}, e o monte acabou: passou a vez.`;
    return `Sua vez: jogue ${pontas}.`;
  }
}
