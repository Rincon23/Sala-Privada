// Quarto: Uno em cima da cama, de 2 a 6. As minhas cartas ficam embaixo; dos outros só se vê quantas têm.
import { icon } from '../icons.js';
import { bip, el, limpo, numero, semPressa, troca } from './comum.js';
import { Mesa, Relogio } from './mesa.js';
import { CORES, META, NOMES_CORES, nomeDaCarta, serve, valorDe } from './uno-regras.js';

const RODA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12V2a10 10 0 0 1 10 10z" fill="#3478e0"/><path d="M12 12h10a10 10 0 0 1-10 10z" fill="#35a862"/><path d="M12 12v10A10 10 0 0 1 2 12z" fill="#f2b91f"/><path d="M12 12H2A10 10 0 0 1 12 2z" fill="#e5484d"/></svg>';
const SIMBOLOS = {
  P: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.200" aria-hidden="true"><circle cx="12" cy="12" r="8.500"/><path d="m6 6 12 12"/></svg>',
  I: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.500h13l-4-5M20 14.500H7l4 5"/></svg>',
  C: RODA,
};
const face = (c) => {
  const v = valorDe(c);
  const s = SIMBOLOS[v] || v;
  return `<b>${s}</b><i>${s}</i>${v === '+4' ? `<em>${RODA}</em>` : ''}`;
};
const carta = (c, extra = '') => `<span class="un-carta ${extra}" data-cor="${c[0]}" data-v="${valorDe(c)}">${face(c)}</span>`;
const VERSO = '<span class="un-carta verso"><b></b></span>';

export class Uno {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', modo: 'oficial', desafio: null, abriu: null, ganhou: 0, j: Array(6).fill(null), vez: -1, dir: 1, topo: null, cor: 'r', acum: 0, qtd: [], monte: 0, falta: -1, comprou: -1, ate: 0, venceu: null, jogada: null };
    this.mao = [];
    this.peca = el('<div class="peca-solta"></div>');
    this.mesa = new Mesa(casa, { nome: 'Uno', noMeio: true, semGente: true });
    this.relogio = new Relogio(casa);
    this.painel = el(`<div class="un">
      <div class="un-outros"></div>
      <div class="un-centro"><button type="button" class="un-monte" data-a="comprar" aria-label="Comprar uma carta">${VERSO}<small></small></button><div class="un-roda" aria-hidden="true">${icon('desfazer')}</div><div class="un-topo"></div><span class="un-acum" hidden></span>
        <div class="un-cores" hidden><span><strong>Qual cor agora?</strong><small></small></span><button class="btn secondary small" type="button" data-desiste>Voltar</button><div>${Object.entries(CORES).map(([k, c]) => `<button type="button" data-cor-nova="${k}" style="--c:${c}">${NOMES_CORES[k]}</button>`).join('')}</div></div></div>
      <div class="un-vitrine" aria-hidden="true">${['r7', 'yI', 'x+4', 'gP', 'b2'].map((c, k) => `<span style="--k:${k - 2}">${carta(c)}</span>`).join('')}</div>
      <p class="un-recado" role="status"></p>
      <div class="un-mao" role="group" aria-label="Suas cartas"></div>
      <div class="jogo-botoes un-botoes"><button class="btn" type="button" data-a="uno">UNO!</button><button class="btn" type="button" data-a="desafiar">Desafiar</button><button class="btn secondary" type="button" data-a="comprar">Comprar 4</button><button class="btn secondary" type="button" data-a="passar">Passar a vez</button></div>
      <div class="lu-modo un-modo" role="group" aria-label="Regra da partida"><button type="button" class="chip" data-modo="oficial">Regra oficial</button><button type="button" class="chip" data-modo="caseiro">Empilhar +2 e +4</button></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.un-recado').after(this.relogio.el);
    this.painel.append(this.mesa.botoes);
    this.painel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || this.mesa.botoes.contains(b)) return;
      if (b.dataset.k) this.usar(Number(b.dataset.k));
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
    const cartas = [...this.painel.querySelectorAll('.un-mao button')];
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
    const debaixo = this.q('.un-topo').innerHTML;
    this.mostrar();
    if (nova) this.voar(j, debaixo);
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

  ondeEsta(i) {
    return i === this.lado ? this.q('.un-mao') : this.q(`.un-outros [data-i="${i}"]`);
  }

  // A carta sai de quem jogou e cai na mesa; quem compra recebe do monte.
  voar({ i, c, comprou }, debaixo) {
    const quem = this.ondeEsta(i);
    if (!quem || !this.casa.aberto() || semPressa()) return;
    const [a, b, base] = [c ? quem : this.q('.un-monte'), c ? this.q('.un-topo') : quem, this.painel].map((x) => x.getBoundingClientRect());
    const x = el(`<div class="un-voa">${c ? carta(c) : VERSO}</div>`);
    Object.assign(x.style, { left: `${b.left + b.width / 2 - base.left}px`, top: `${b.top + b.height / 2 - base.top}px` });
    x.style.setProperty('--w', c ? `${this.q('.un-topo').offsetWidth}px` : '80px'); // chega do tamanho da mesa, sem pulo
    this.painel.append(x);
    const de = `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px)`;
    const topo = c && this.q('.un-topo').lastElementChild;
    let velha = null;
    if (topo) {
      topo.style.opacity = 0;
      velha = el(`<div class="un-embaixo">${debaixo}</div>`); // a carta anterior fica até a nova cair
      velha.querySelector('.un-embaixo')?.remove();
      topo.before(velha);
    }
    x.animate([{ transform: `translate(-50%, -50%) ${de} rotate(${c ? -12 : 0}deg) scale(0.75)` }, { transform: `translate(-50%, -50%) rotate(${c ? 4 : 0}deg)` }], { duration: comprou > 1 ? 420 : 260, easing: 'cubic-bezier(.3,.7,.3,1)', iterations: comprou > 1 ? 2 : 1 }).onfinish = () => {
      x.remove();
      velha?.remove();
      if (topo) topo.style.opacity = '';
    };
  }

  gritar(i, texto) {
    const quem = this.ondeEsta(i);
    if (!quem || !this.casa.aberto()) return;
    const x = el(`<span class="un-grito">${texto}</span>`);
    quem.append(x);
    setTimeout(() => x.remove(), 1500);
  }

  mostrarMao() {
    const { e } = this;
    const mostra = this.lado >= 0 && e.fase !== 'mesa';
    const x = this.q('.un-mao');
    x.hidden = !mostra || !this.mao.length;
    if (!mostra) return;
    x.style.setProperty('--n', Math.max(1, this.mao.length));
    const n = this.mao.length;
    troca(
      x,
      this.mao
        .map((c, k) => {
          const boa = this.serve(k);
          return `<button type="button" class="${boa ? 'boa' : ''} ${k >= n - (this.novas || 0) ? 'nova' : ''}" data-k="${k}" style="--k:${k - (n - 1) / 2}" aria-label="${nomeDaCarta(c)}${boa ? ', pode jogar' : ''}" ${boa ? '' : 'aria-disabled="true"'}>${carta(c)}</button>`;
        })
        .join(''),
    );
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
    this.painel.classList.toggle('minha-vez', this.minhaVez);
    this.painel.classList.toggle('parada', e.fase === 'mesa');
    // Os outros, na ordem em que jogam depois de mim.
    const n = e.j.length;
    const ordem = [...Array(n)].map((_, k) => (Math.max(lado, 0) + k + (lado >= 0 ? 1 : 0)) % n).filter((i) => i !== lado);
    troca(
      this.q('.un-outros'),
      ordem
        .map((i) => {
          const p = e.j[i];
          if (!p) return jogando ? '' : '<div class="un-outro livre"><span>livre</span></div>';
          const q = e.qtd[i] || 0;
          const leque = jogando ? `<div class="un-leque">${Array(Math.min(q, 7)).fill('<i></i>').join('')}</div>` : '';
          const acao = jogando && e.falta === i && lado >= 0 ? '<button class="btn small" type="button" data-a="pegar" title="Não falou UNO: compra duas">Pegar!</button>' : '';
          return `<div class="un-outro ${jogando && e.vez === i ? 'vez' : ''} ${e.fase === 'fim' && e.venceu === i ? 'venceu' : ''}" data-i="${i}" style="--c:${limpo(p.cor)}">${leque}<span>${limpo(p.nome)}</span><b>${jogando ? `${q} ${q === 1 ? 'carta' : 'cartas'}` : p.pontos ? `${numero(p.pontos)} ${p.pontos === 1 ? 'ponto' : 'pontos'}` : e.fase === 'mesa' ? '' : `ficou com ${q}`}</b>${acao}</div>`;
        })
        .join(''),
    );
    const centro = this.q('.un-centro');
    centro.hidden = e.fase === 'mesa';
    this.q('.un-vitrine').hidden = !centro.hidden;
    this.painel.classList.toggle('fim', e.fase === 'fim');
    centro.style.setProperty('--c', CORES[e.cor]);
    centro.dataset.dir = e.dir;
    if (e.topo) troca(this.q('.un-topo'), carta(e.topo, e.topo[0] === 'x' ? 'pintada' : ''));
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
    troca(this.q('.un-recado'), limpo(this.recado()));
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
