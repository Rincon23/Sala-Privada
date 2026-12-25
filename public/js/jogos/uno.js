// Quarto: Uno em cima da cama, de 2 a 6. As minhas cartas ficam embaixo; dos outros só se vê quantas têm.
import { cartaUno, emVolta, fotoDe, gritar, lugar, minhaMao, torto, versoUno, voar } from './cartas.js';
import { bip, el, limpo, numero, semPressa, troca } from './comum.js';
import { Mesa, Relogio } from './mesa.js';
import { CORES, META, NOMES_CORES, nomeDaCarta, serve, valorDe } from './uno-regras.js';

// As setas em volta da mesa, que correm para o lado em que o jogo anda.
const GIRO = '<svg viewBox="0 0 400 200" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"><path d="M62 78C92 30 150 14 214 16"/><path d="M338 122c-30 48-88 64-152 62"/></g><g fill="currentColor"><path d="M210 0l34 17-35 15Z"/><path d="M190 200l-34-17 35-15Z"/></g></svg>';
const PILHA = 5; // quantas cartas da pilha continuam à vista, tortas, embaixo da última

export class Uno {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', modo: 'oficial', desafio: null, abriu: null, ganhou: 0, j: Array(6).fill(null), vez: -1, dir: 1, topo: null, cor: 'r', acum: 0, qtd: [], monte: 0, falta: -1, comprou: -1, ate: 0, venceu: null, jogada: null };
    this.mao = [];
    this.peca = el('<div class="peca-solta"></div>');
    this.mesa = new Mesa(casa, { nome: 'Uno', noMeio: true, semGente: true });
    this.relogio = new Relogio(casa);
    this.pilha = []; // as últimas cartas jogadas: [{ c, cor, n }]
    this.painel = el(`<div class="mc un">
      <div class="mc-mesa"><div class="mc-pano"></div><div class="un-giro">${GIRO}</div><div class="mc-lugares"></div>
      <div class="un-centro"><button type="button" class="un-monte" data-a="comprar" aria-label="Comprar uma carta">${versoUno()}<small></small></button><div class="un-topo"></div><span class="un-acum" hidden></span></div>
      <div class="un-vitrine" aria-hidden="true">${['r7', 'yI', 'x+4', 'gP', 'b2'].map((c, k) => `<span style="--k:${k - 2}">${cartaUno(c)}</span>`).join('')}</div>
        <div class="un-cores" hidden><span><strong>Qual cor agora?</strong><small></small></span><button class="btn secondary small" type="button" data-desiste>Voltar</button><div>${Object.entries(CORES).map(([k, c]) => `<button type="button" data-cor-nova="${k}" style="--c:${c}">${NOMES_CORES[k]}</button>`).join('')}</div></div></div>
      <p class="mc-recado" role="status"></p>
      <div class="mc-mao" role="group" aria-label="Suas cartas"></div>
      <div class="jogo-botoes un-botoes"><button class="btn" type="button" data-a="uno">UNO!</button><button class="btn" type="button" data-a="desafiar">Desafiar</button><button class="btn secondary" type="button" data-a="comprar">Comprar 4</button><button class="btn secondary" type="button" data-a="passar">Passar a vez</button></div>
      <div class="lu-modo un-modo" role="group" aria-label="Regra da partida"><button type="button" class="chip" data-modo="oficial">Regra oficial</button><button type="button" class="chip" data-modo="caseiro">Empilhar +2 e +4</button></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.mc-recado').after(this.relogio.el);
    const rodape = el('<div class="mc-rodape"></div>');
    rodape.append(this.q('.un-botoes'), this.mesa.botoes);
    this.painel.append(rodape);
    this.painel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || this.mesa.botoes.contains(b)) return;
      if (b.dataset.k) this.usar(Number(b.dataset.k));
      else if (b.dataset.senta) this.mesa.sentar(this.e, Number(b.dataset.senta));
      else if (b.dataset.corNova) this.pintarCoringa(b.dataset.corNova);
      else if (b.dataset.modo) casa.jogar('modo', { modo: b.dataset.modo });
      else if (b.dataset.a) {
        this.largarCoringa();
        casa.jogar(b.dataset.a);
      } else if ('desiste' in b.dataset) this.largarCoringa();
    });
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  get minhaVez() {
    return this.e.fase === 'jogando' && this.lado >= 0 && this.e.vez === this.lado;
  }

  serve(k) {
    if (!this.minhaVez) return false;
    if (this.e.comprou === this.lado && k !== this.mao.length - 1) return false; // comprou: só pode a que veio
    return serve(this.mao[k], this.e);
  }

  usar(k) {
    const c = this.mao[k];
    if (!c || !this.serve(k)) return;
    const denovo = this.coringa?.k === k;
    this.largarCoringa();
    if (denovo) return; // clicar de novo no coringa desiste dele
    if (c[0] !== 'x') return this.casa.jogar('jogar', { k, c });
    this.coringa = { k, c };
    const blefe = c === 'x+4' && this.e.modo === 'oficial' && this.mao.some((x) => x[0] === this.e.cor);
    this.q('.un-cores small').textContent = blefe ? `Você tem carta da cor da mesa (${NOMES_CORES[this.e.cor]}): é blefe. Se desafiarem, você compra 4.` : '';
    this.q('.un-cores').hidden = false;
    this.q('[data-cor-nova]').focus({ preventScroll: true });
  }

  pintarCoringa(cor) {
    if (this.coringa) this.casa.jogar('jogar', { ...this.coringa, cor });
    this.largarCoringa();
  }

  largarCoringa() {
    this.q('.un-cores').hidden = true;
    this.coringa = null;
  }

  resumo() {
    return this.mesa.resumo(this.e, this.e.vez);
  }

  tecla(e, desceu) {
    if (!desceu) return false;
    if (!this.q('.un-cores').hidden && '1234'.includes(e.key)) return this.pintarCoringa(Object.keys(CORES)[e.key - 1]), true;
    const cartas = [...this.painel.querySelectorAll('.mc-mao button')];
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const k = cartas.indexOf(document.activeElement);
      cartas[(k + (e.key === 'ArrowRight' ? 1 : -1) + cartas.length) % cartas.length]?.focus();
      return true;
    }
    if (e.key === 'c') return this.casa.jogar('comprar'), true;
    if (e.key === 'u') return this.casa.jogar('uno'), true;
    return false;
  }

  receber(msg) {
    const som = this.casa.som();
    if (msg.ev === 'mao') {
      this.novas = Math.max(0, msg.mao.length - this.mao.length);
      this.mao = msg.mao;
      this.mostrarMao();
      this.novas = 0;
      return;
    }
    if (msg.ev === 'uno') {
      this.gritar(msg.i, 'UNO!');
      if (this.casa.aberto()) [660, 990].forEach((f, i) => bip(som, f, 0.12, { tipo: 'triangle', vol: 0.12, atraso: i * 0.09 }));
    } else if (msg.ev === 'pegou') {
      this.gritar(msg.i, 'Pego! +2');
      if (this.casa.aberto()) bip(som, 240, 0.3, { ate: 110, tipo: 'sawtooth', vol: 0.06 });
    } else if (msg.ev === 'desafio') {
      this.gritar(msg.blefe ? msg.de : msg.i, msg.blefe ? 'Era blefe! +4' : 'Não era blefe! +6');
      if (this.casa.aberto()) bip(som, 240, 0.3, { ate: 110, tipo: 'sawtooth', vol: 0.06 });
    }
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    const { e } = this;
    const j = e.jogada;
    const nova = this.recebeu && j && j.n !== antes.jogada?.n && e.fase !== 'mesa';
    if (e.fase === 'mesa' && antes.fase !== 'mesa') this.mao = [];
    if (e.vez !== antes.vez || e.fase !== antes.fase || j?.n !== antes.jogada?.n) this.largarCoringa();
    this.empilhar();
    this.mostrar();
    if (nova) this.mandar(j);
    if (nova && this.casa.aberto()) {
      if (j.c) bip(som, 320, 0.06, { ate: 180, tipo: 'triangle', vol: 0.15 });
      else bip(som, 200, 0.05 + j.comprou * 0.03, { ate: 260, tipo: 'triangle', vol: 0.08 });
      if (this.minhaVez && antes.vez !== e.vez) bip(som, 587, 0.14, { ate: 784, tipo: 'sine', vol: 0.09, atraso: 0.18 });
    }
    if (this.recebeu && e.fase === 'fim' && antes.fase === 'jogando' && e.venceu === this.lado) {
      [523, 659, 784, 1047].forEach((f, i) => bip(som, f, 0.2, { tipo: 'triangle', vol: 0.1, atraso: i * 0.09 }));
      this.casa.festejar();
    }
    this.recebeu = true;
  }

  // Guarda as últimas cartas da mesa, para a pilha parecer uma pilha.
  empilhar() {
    const { e } = this;
    if (!e.topo) return (this.pilha = []);
    const n = e.jogada?.n || 0;
    const topo = this.pilha.at(-1);
    if (topo?.c === e.topo && topo.cor === e.cor && !(e.jogada?.c && n !== topo.n)) return;
    if (topo && n < topo.n) this.pilha = []; // partida nova
    this.pilha.push({ c: e.topo, cor: e.cor, n });
    this.pilha = this.pilha.slice(-PILHA);
  }

  ondeEsta(i) {
    return i === this.lado && this.mao.length ? this.q('.mc-mao') : this.q(`.mc-lugares [data-i="${i}"]`);
  }

  // A carta sai de quem jogou e cai na mesa; quem compra recebe do monte.
  mandar({ i, c, comprou }) {
    const quem = this.ondeEsta(i);
    if (!quem || !this.casa.aberto()) return;
    const topo = this.q('.un-topo');
    const w = topo.offsetWidth || 90;
    if (c) voar(this.painel, cartaUno(c, c[0] === 'x' ? this.e.cor : ''), quem, topo, { w, gira: torto(this.pilha.at(-1)?.n || 0), alvo: topo.lastElementChild });
    else voar(this.painel, versoUno(), this.q('.un-monte'), quem, { w: 60, wDe: w, dura: 300, vezes: Math.min(3, comprou) });
  }

  gritar(i, texto) {
    if (this.casa.aberto()) gritar(this.painel, i, texto);
  }

  mostrarMao() {
    const { e } = this;
    const mostra = this.lado >= 0 && e.fase !== 'mesa';
    const x = this.q('.mc-mao');
    x.hidden = !mostra || !this.mao.length;
    if (!mostra) return;
    x.style.setProperty('--n', Math.max(1, this.mao.length));
    const n = this.mao.length;
    troca(x, minhaMao(this.mao.map((c, k) => ({ html: cartaUno(c), nome: nomeDaCarta(c), pode: this.serve(k), classe: k >= n - (this.novas || 0) ? 'nova' : '' }))));
    this.rolar(x);
  }

  // Mão cheia no celular: a carta que chegou, ou a primeira que serve, vem para a tela sozinha.
  rolar(x) {
    const sobra = x.scrollWidth - x.clientWidth;
    if (sobra < 4) return;
    const vista = (b) => b.offsetLeft >= x.scrollLeft - 4 && b.offsetLeft + b.offsetWidth <= x.scrollLeft + x.clientWidth + 4;
    const boas = [...x.querySelectorAll('.boa')];
    const alvo = this.novas ? [...x.querySelectorAll('.nova')].at(-1) : this.minhaVez && !boas.some(vista) ? boas[0] : null;
    if (alvo && !vista(alvo)) x.scrollTo({ left: alvo.offsetLeft - x.clientWidth / 2, behavior: semPressa() ? 'auto' : 'smooth' });
  }

  mostrar() {
    const { e, lado } = this;
    const jogando = e.fase === 'jogando';
    this.painel.dataset.fase = e.fase;
    this.painel.classList.toggle('minha-vez', this.minhaVez);
    this.painel.classList.toggle('parada', e.fase === 'mesa');
    // Todo mundo em volta da mesa, na ordem em que joga depois de mim.
    const quais = e.j.map((p, i) => (p || !jogando ? i : -1)).filter((i) => i >= 0);
    const onde = emVolta(quais, lado);
    troca(
      this.q('.mc-lugares'),
      quais
        .map((i) => {
          const p = e.j[i];
          const eu = i === lado;
          const q = e.qtd[i] || 0;
          const pontos = p?.pontos ? numero(p.pontos) : '';
          const extra = jogando && e.falta === i && lado >= 0 && !eu ? '<button class="btn small mc-pega" type="button" data-a="pegar" title="Não falou UNO: compra duas">Pegar!</button>' : '';
          return lugar({ i, p, eu, onde: onde[i], vez: jogando && e.vez === i, classe: `${e.fase === 'fim' && e.venceu === i ? 'venceu' : ''} ${jogando && q === 1 ? 'uma' : ''}`, leque: jogando && !eu ? q : 0, costas: versoUno, conta: jogando ? q : pontos, extra, foto: fotoDe(this.casa, p), vago: lado < 0 ? 'Sentar' : 'livre' });
        })
        .join(''),
    );
    const centro = this.q('.un-centro');
    centro.hidden = e.fase === 'mesa';
    this.q('.un-giro').hidden = !jogando;
    this.q('.un-vitrine').hidden = !centro.hidden;
    this.painel.classList.toggle('fim', e.fase === 'fim');
    this.q('.mc-mesa').style.setProperty('--luz-mesa', centro.hidden ? '#5b8fd8' : CORES[e.cor]);
    this.q('.mc-mesa').dataset.dir = e.dir;
    if (e.topo) troca(this.q('.un-topo'), this.pilha.map(({ c, cor, n }) => `<span style="rotate:${torto(n)}deg;translate:${torto(n + 3, 7)}px ${torto(n + 5, 5)}px">${cartaUno(c, c[0] === 'x' ? cor : '')}</span>`).join(''));
    this.q('.un-monte small').textContent = e.monte;
    this.q('.un-monte').disabled = !this.minhaVez || e.comprou === lado;
    this.q('.un-monte').classList.toggle('chama', this.minhaVez && e.comprou !== lado && !this.mao.some((_, k) => this.serve(k)));
    const ac = this.q('.un-acum');
    ac.hidden = !e.acum;
    ac.textContent = `+${e.acum}`;
    this.mostrarMao();
    const botao = (a, on) => (this.q(`.un-botoes [data-a="${a}"]`).hidden = !on);
    botao('uno', jogando && lado >= 0 && (e.falta === lado || (this.minhaVez && this.mao.length === 2 && this.mao.some((_, k) => this.serve(k)))));
    botao('passar', this.minhaVez && e.comprou === lado);
    botao('desafiar', this.minhaVez && !!e.desafio);
    botao('comprar', this.minhaVez && !!e.desafio);
    this.q('.un-modo').hidden = jogando || lado < 0;
    for (const b of this.painel.querySelectorAll('[data-modo]')) b.setAttribute('aria-pressed', b.dataset.modo === e.modo);
    this.q('.un-botoes').hidden = !jogando || lado < 0;
    troca(this.q('.mc-recado'), limpo(this.recado()));
    this.relogio.mostrar(jogando ? e.ate : 0, 25_000);
    this.mesa.mostrar(e, { vez: e.vez });
    this.casa.mudou();
  }

  recado() {
    const { e, lado } = this;
    const cor = NOMES_CORES[e.cor];
    if (e.fase === 'fim') {
      const total = e.j[e.venceu]?.pontos || 0;
      const conta = ` As cartas que sobraram valem ${numero(e.ganhou)} ${e.ganhou === 1 ? 'ponto' : 'pontos'}${total >= META ? `: passou de ${META} e levou a mesa!` : '.'}`;
      return (e.venceu === lado ? 'Você ganhou!' : `${this.mesa.nomeDe(e, e.venceu)} ganhou.`) + conta;
    }
    if (e.fase === 'mesa') {
      const n = e.j.filter(Boolean).length;
      if (lado < 0) return `De 2 a 6 jogadores. Combine a cor ou o número, e grite UNO antes de ficar com uma carta. ${e.modo === 'oficial' ? 'Na regra oficial, +2 e +4 não se empilham, e dá para desafiar quem joga +4.' : 'Nesta mesa dá para empilhar +2 e +4.'}`;
      return n > 1 ? `${n} na mesa. Pode começar ou esperar mais gente.` : 'Só você na mesa: se começar agora, três pinguins completam.';
    }
    if (lado >= 0 && e.falta === lado) return 'Rápido, grite UNO!';
    const dele = this.mesa.nomeDe(e, e.abriu?.i);
    const abriu = e.abriu ? `A primeira carta ${{ P: 'pulou', I: 'inverteu o sentido', '+2': 'deu duas cartas a' }[e.abriu.v]}${e.abriu.v === 'I' ? '' : ` ${dele === 'Você' ? 'você' : dele}`}. ` : '';
    const oficial = e.modo === 'oficial';
    if (!this.minhaVez) {
      const nome = e.j[e.vez]?.nome;
      if (e.desafio) return `${nome} levou +4: vai comprar ou desafiar?`;
      if (e.acum && oficial) return `${nome} compra ${e.acum} e perde a vez.`;
      return `${abriu}Vez de ${nome}. A cor é ${cor}.`;
    }
    if (e.desafio) {
      const quem = this.mesa.nomeDe(e, e.desafio.de);
      return `${quem} jogou +4, e isso só vale para quem não tem ${NOMES_CORES[e.desafio.cor]}. Desafie se achar que é blefe: acertou, ${quem} compra as 4; errou, você compra 6.`;
    }
    if (e.acum && oficial) return `Você compra ${e.acum} e perde a vez.`;
    const pode = this.mao.some((_, k) => this.serve(k));
    if (e.acum) return pode ? `Vêm ${e.acum} cartas para você: responda com outra de comprar ou pegue do monte.` : `Pegue ${e.acum} cartas do monte.`;
    if (e.comprou === lado) return 'A carta que você comprou serve. Jogar ou passar?';
    return abriu + (pode ? `Sua vez: ${cor}${e.topo[0] === 'x' ? '' : /^\d$/.test(valorDe(e.topo)) ? ` ou ${valorDe(e.topo)}` : ' ou o mesmo símbolo'}.` : 'Nenhuma serve: compre do monte.');
  }
}
