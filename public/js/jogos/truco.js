// Quintal: Truco na mesa do bar, mano a mano ou em duplas. A sua dupla é quem senta na sua frente.
import { Cameras } from './cameras.js';
import { carta, emVolta, fotoDe, gritar, ladoDaMesa, lugar, minhaMao, nomeDaCarta, torto, verso, voar } from './cartas.js';
import { bip, el, juntar, limpo, semPressa, troca } from './comum.js';
import { Mesa, Relogio } from './mesa.js';
import { META, NOMES_MANILHAS, PEDIDOS, forca, podePedir, proximo, timeDe } from './truco-regras.js';

const NOMES_VALORES = { 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete', Q: 'dama', J: 'valete', K: 'rei', A: 'ás', 2: 'dois', 3: 'três' };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export class Truco {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', modo: 'paulista', j: Array(4).fill(null), venceu: null, passo: '', roda: [], placar: [0, 0], vira: null, manilha: null, valor: 1, pode: -1, pedido: null, onze: -1, ferro: false, vazas: [], mesa: [], levou: -1, vez: -1, pe: -1, qtd: [0, 0, 0, 0], fimMao: null, ate: 0, jogada: null };
    this.mao = [];
    this.dele = null; // as cartas do parceiro, só na mão de onze
    this.virada = false; // a próxima carta vai virada para baixo
    this.peca = el('<div class="peca-solta"></div>');
    this.mesa = new Mesa(casa, { nome: 'Truco', noMeio: true, semGente: true });
    this.relogio = new Relogio(casa);
    this.painel = el(`<div class="mc tr">
      <div class="tr-placar"><div class="tr-time" data-t="0"></div><div class="tr-vale"><span>vale</span><b>1</b><i class="tr-vazas"></i></div><div class="tr-time" data-t="1"></div></div>
      <div class="mc-mesa"><div class="mc-pano"></div><div class="mc-lugares"></div><div class="tr-vira"></div><div class="tr-centro"></div>
        <div class="un-vitrine" aria-hidden="true">${['7d', 'As', '7h', '4c'].map((c, k) => `<span style="--k:${k - 1.5}">${carta(c)}</span>`).join('')}</div>
        <div class="mc-faixa" role="status" hidden></div></div>
      <p class="mc-recado" role="status"></p>
      <div class="tr-dele" hidden></div>
      <div class="mc-mao" role="group" aria-label="Suas cartas"></div>
      <div class="jogo-botoes tr-botoes"><button class="btn tr-pede" type="button" data-a="pedir"></button><button class="btn" type="button" data-a="aceitar">Aceitar</button><button class="btn secondary" type="button" data-a="correr">Correr</button><button class="btn" type="button" data-onze="1">Jogar valendo 3</button><button class="btn secondary" type="button" data-onze="">Correr e dar 1</button><button class="btn secondary" type="button" data-virada aria-pressed="false">Jogar virada</button></div>
      <div class="lu-modo mc-modo" role="group" aria-label="Regra da partida"><button type="button" class="chip" data-modo="paulista">Paulista: com vira</button><button type="button" class="chip" data-modo="mineiro">Mineiro: manilha fixa</button></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.mc-recado').after(this.relogio.el);
    this.cams = new Cameras(casa);
    this.q('.mc-lugares').after(this.cams.el);
    const rodape = el('<div class="mc-rodape"></div>');
    rodape.append(this.q('.tr-botoes'), this.mesa.botoes);
    this.painel.append(rodape);
    this.painel.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b || this.mesa.botoes.contains(b)) return;
      if (b.dataset.k) this.usar(Number(b.dataset.k));
      else if (b.dataset.senta) this.mesa.sentar(this.e, Number(b.dataset.senta));
      else if (b.dataset.modo) casa.jogar('modo', { modo: b.dataset.modo });
      else if ('onze' in b.dataset) casa.jogar('onze', { joga: !!b.dataset.onze });
      else if ('virada' in b.dataset) this.esconder(!this.virada);
      else if (b.dataset.a) casa.jogar(b.dataset.a);
    });
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  get time() {
    return timeDe(this.e, this.lado);
  }

  get minhaVez() {
    return this.e.fase === 'jogando' && this.e.passo === 'vez' && this.lado >= 0 && this.e.vez === this.lado;
  }

  // A outra dupla pediu truco e a resposta é da minha.
  get respondo() {
    return this.e.passo === 'pedido' && this.time >= 0 && this.e.pedido.time !== this.time;
  }

  get decidoOnze() {
    return this.e.passo === 'onze' && this.time >= 0 && this.e.onze === this.time;
  }

  get podeVirar() {
    return this.minhaVez && this.e.vazas.length > 0 && !this.e.ferro;
  }

  esconder(sim) {
    this.virada = sim;
    this.mostrar();
  }

  usar(k) {
    if (!this.minhaVez || !this.mao[k]) return;
    this.casa.jogar('jogar', { k, c: this.mao[k], coberta: this.virada });
    this.virada = false;
  }

  // A câmera de cada um na mesa, para os sinais. As duplas veem o parceiro, e os rivais também.
  cameras() {
    if (!this.casa.aberto()) return this.cams.parar();
    const { e, lado } = this;
    this.cams.mostrar(this.lugares.map(([i, onde]) => ({ p: e.j[i], lado: ladoDaMesa(onde), eu: i === lado })));
  }

  quadro() {
    this.cams.quadro();
  }

  resumo() {
    if (this.respondo) return `${PEDIDOS[this.e.pedido.valor].toLowerCase()}! e aí?`;
    if (this.decidoOnze) return 'mão de onze!';
    return this.mesa.resumo(this.e, this.e.passo === 'vez' ? this.e.vez : -1);
  }

  tecla(ev, desceu) {
    if (!desceu) return false;
    if ('123'.includes(ev.key)) return this.usar(Number(ev.key) - 1), true;
    if (ev.key === 't') return this.casa.jogar('pedir'), true;
    if (ev.key === 'a' && this.respondo) return this.casa.jogar('aceitar'), true;
    if (ev.key === 'c' && this.respondo) return this.casa.jogar('correr'), true;
    if (ev.key === 'v' && this.podeVirar) return this.esconder(!this.virada), true;
    const cartas = [...this.painel.querySelectorAll('.mc-mao button')];
    if (cartas.length && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
      const k = cartas.indexOf(document.activeElement);
      cartas[(k + (ev.key === 'ArrowRight' ? 1 : -1) + cartas.length) % cartas.length]?.focus();
      return true;
    }
    return false;
  }

  receber(msg) {
    const som = this.casa.som();
    const aberto = this.casa.aberto();
    if (msg.ev === 'mao') {
      this.novas = msg.mao.length === 3 && this.mao.length !== 3;
      this.mao = msg.mao;
      this.dele = msg.dele;
      this.mostrarMao();
      this.novas = false;
      return;
    }
    if (msg.ev === 'grito') {
      const forte = !msg.calmo && msg.texto === msg.texto.toUpperCase();
      if (aberto) {
        gritar(this.painel, msg.i, msg.texto, msg.calmo ? 'calmo' : forte ? 'berro' : '');
        if (forte) {
          [196, 262, 330].forEach((f, i) => bip(som, f, 0.26, { ate: f * 1.5, tipo: 'sawtooth', vol: 0.06, atraso: i * 0.05 }));
          this.tremer();
        } else bip(som, msg.calmo ? 300 : 440, 0.12, { ate: msg.calmo ? 220 : 660, tipo: 'triangle', vol: 0.09 });
      }
      return;
    }
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    const { e } = this;
    const j = e.jogada;
    const nova = this.recebeu && j && j.n !== antes.jogada?.n && e.fase === 'jogando';
    if (e.fase === 'mesa' && antes.fase !== 'mesa') this.mao = [];
    if (!this.podeVirar) this.virada = false;
    const foi = nova && 'c' in j ? this.deOnde(j.i) : null;
    this.mostrar();
    if (nova && aberto) {
      if ('c' in j) {
        const alvo = this.q(`.tr-centro [data-de="${j.i}"]`);
        if (foi && alvo) voar(this.painel, j.c === '?' ? verso() : carta(j.c), foi, alvo, { w: alvo.offsetWidth, gira: torto(j.n), alvo, dura: 260 });
        // Manilha bate na mesa mais forte.
        const f = j.c === '?' ? -1 : forca(j.c, e);
        bip(som, f >= 10 ? 210 : 320, f >= 10 ? 0.14 : 0.06, { ate: f >= 10 ? 70 : 180, tipo: 'triangle', vol: f >= 10 ? 0.26 : 0.15, atraso: 0.12 });
        if (f >= 12) this.tremer(120);
      } else for (let k = 0; k < 3; k++) bip(som, 520, 0.04, { ate: 260, tipo: 'triangle', vol: 0.07, atraso: k * 0.09 });
      if (this.minhaVez && antes.vez !== e.vez) bip(som, 587, 0.14, { ate: 784, tipo: 'sine', vol: 0.09, atraso: 0.28 });
    }
    if (this.recebeu && e.passo === 'fim' && antes.passo !== 'fim' && aberto && this.time >= 0 && e.fimMao.time >= 0) {
      const boa = e.fimMao.time === this.time;
      (boa ? [523, 659, 784] : [330, 277]).forEach((f, i) => bip(som, f, 0.16, { tipo: 'triangle', vol: 0.09, atraso: i * 0.09 }));
    }
    if (this.recebeu && e.fase === 'fim' && antes.fase === 'jogando' && e.venceu.includes(this.lado)) {
      [523, 659, 784, 1047].forEach((f, i) => bip(som, f, 0.2, { tipo: 'triangle', vol: 0.1, atraso: i * 0.09 }));
      this.casa.festejar();
    }
    this.recebeu = true;
  }

  // De onde sai a carta: da minha mão ou da cadeira de quem jogou.
  deOnde(i) {
    return i === this.lado ? this.q('.mc-mao') : this.q(`.mc-lugares [data-i="${i}"]`);
  }

  tremer(atraso = 0) {
    if (semPressa()) return;
    this.q('.mc-mesa').animate([{ translate: '0 0' }, { translate: '-6px 3px' }, { translate: '5px -4px' }, { translate: '-3px 2px' }, { translate: '0 0' }], { duration: 260, delay: atraso });
  }

  selo(c) {
    const f = forca(c, this.e);
    return f >= 10 ? `<em class="tr-selo">${NOMES_MANILHAS[f - 10]}</em>` : '';
  }

  mostrarMao() {
    const { e } = this;
    const x = this.q('.mc-mao');
    x.hidden = this.lado < 0 || e.fase !== 'jogando'; // vazia, continua ocupando o lugar: o painel não pula
    const par = this.q('.tr-dele');
    par.hidden = !this.dele || !this.decidoOnze;
    if (!par.hidden) troca(par, `<span>As cartas do seu parceiro</span>${this.dele.map((c) => carta(c)).join('')}`);
    if (x.hidden) return;
    x.style.setProperty('--n', this.mao.length);
    x.classList.toggle('escondendo', this.virada);
    troca(
      x,
      minhaMao(
        this.mao.map((c) => ({
          html: c === '?' ? verso() : this.virada ? `<span class="tr-dois">${carta(c)}${verso()}</span>` : carta(c) + this.selo(c),
          nome: c === '?' ? 'Carta no escuro' : `${nomeDaCarta(c)}${forca(c, e) >= 10 ? ', manilha' : ''}${this.virada ? ', virada para baixo' : ''}`,
          pode: this.minhaVez,
          classe: this.novas ? 'nova' : '',
        })),
      ),
    );
  }

  nomeDoTime(t) {
    const { e, time } = this;
    const mano = e.roda.length === 2;
    if (time >= 0) return t === time ? (mano ? 'Você' : 'Nós') : mano ? e.j[e.roda.find((i) => timeDe(e, i) === t)]?.nome || 'Eles' : 'Eles';
    return juntar(e.roda.filter((i) => timeDe(e, i) === t).map((i) => e.j[i]?.nome || '…'));
  }

  mostrar() {
    const { e, lado, time } = this;
    const jogando = e.fase === 'jogando';
    this.painel.dataset.fase = e.fase;
    const naMesa = e.fase === 'mesa';
    this.painel.classList.toggle('minha-vez', this.minhaVez);
    this.painel.classList.toggle('fim', e.fase === 'fim');

    // O placar: a minha dupla sempre na esquerda, com um tento para cada ponto.
    this.q('.tr-placar').hidden = naMesa;
    if (!naMesa) {
      const [a, b] = time === 1 ? [1, 0] : [0, 1];
      const times = this.painel.querySelectorAll('.tr-time');
      [a, b].forEach((t, k) => {
        const n = e.placar[t];
        times[k].classList.toggle('meu', t === time);
        times[k].classList.toggle('onze', n === META - 1);
        troca(times[k], `<span>${limpo(this.nomeDoTime(t))}</span><b>${n}</b><i class="tr-tentos" aria-hidden="true">${[...Array(META)].map((_, q) => `<s class="${q < n ? 'on' : ''}"></s>`).join('')}</i>`);
      });
      this.q('.tr-vale b').textContent = e.pedido ? `${e.valor}→${e.pedido.valor}` : e.valor;
      this.q('.tr-vale').classList.toggle('quente', e.valor > 1 || !!e.pedido);
      troca(this.q('.tr-vazas'), [0, 1, 2].map((k) => `<s class="${e.vazas[k] === undefined ? '' : e.vazas[k] < 0 ? 'empate' : e.vazas[k] === a ? 'nossa' : 'deles'}"></s>`).join(''));
    }

    const quais = naMesa ? [0, 1, 2, 3] : e.roda;
    const onde = emVolta(quais, lado, true);
    this.lugares = quais.map((i) => [i, onde[i]]);
    troca(
      this.q('.mc-lugares'),
      quais
        .map((i) => {
          const p = e.j[i];
          const eu = i === lado;
          const vago = lado < 0 ? 'Sentar' : (i - lado) % 2 ? 'Rival' : 'Parceiro';
          const decide = (e.passo === 'vez' && e.vez === i) || (e.passo === 'pedido' && timeDe(e, i) !== e.pedido.time) || (e.passo === 'onze' && timeDe(e, i) === e.onze);
          const classe = `${e.fase === 'fim' && e.venceu?.includes(i) ? 'venceu' : ''} ${!naMesa && lado >= 0 && timeDe(e, i) === time ? 'dupla' : ''}`;
          return lugar({ i, p, eu, onde: onde[i], vez: jogando && decide, classe, leque: jogando && !eu ? e.qtd[i] : 0, vago, foto: fotoDe(this.casa, p), conta: jogando && e.pe === i ? '<span title="Deu as cartas">pé</span>' : p?.pontos && !jogando ? `${p.pontos}` : '' });
        })
        .join(''),
    );

    this.cameras();

    // As cartas da vaza, cada uma na frente de quem jogou.
    this.q('.un-vitrine').hidden = !naMesa;
    const passo = { baixo: [0, 1], cima: [0, -1], esq: [-1, 0], dir: [1, 0] };
    troca(
      this.q('.tr-centro'),
      e.mesa
        .map(({ i, c }, k) => {
          const [dx, dy] = passo[ladoDaMesa(onde[i] || [50, 100])];
          const levou = e.passo === 'vaza' || e.passo === 'fim';
          return `<span data-de="${i}" class="${levou && e.levou === i ? 'levou' : levou && e.levou >= 0 ? 'perdeu' : ''}" style="--dx:${dx};--dy:${dy};--gira:${torto(k + i * 3 + e.vazas.length * 5, 9)}deg">${c === '?' ? verso() : carta(c) + this.selo(c)}</span>`;
        })
        .join(''),
    );
    const vira = this.q('.tr-vira');
    vira.hidden = !jogando;
    if (jogando) troca(vira, `${verso()}${e.vira ? carta(e.vira) : ''}<small>${e.vira ? `manilha: <b>${NOMES_VALORES[e.manilha]}</b>` : 'manilhas fixas'}</small>`);

    const faixa = this.q('.mc-faixa');
    faixa.hidden = e.passo !== 'fim';
    if (!faixa.hidden) {
      const { time: t, pontos, motivo } = e.fimMao;
      const mano = e.roda.length === 2;
      const quem = this.nomeDoTime(t);
      const sou = t === time && time >= 0;
      const levou = sou ? (mano ? 'Você levou' : 'Nós levamos') : time >= 0 && !mano ? 'Eles levaram' : mano ? `${quem} levou` : `${quem} levaram`;
      faixa.classList.toggle('boa', sou);
      const comoFoi = { correu: ' na corrida', onze: ': a mão de onze não foi jogada' }[motivo] || '';
      troca(faixa, limpo(t < 0 ? 'Empatou tudo: ninguém pontua' : `${levou} ${plural(pontos, 'ponto', 'pontos')}${comoFoi}`));
    }

    this.mostrarMao();
    const botao = (s, on) => (this.q(`.tr-botoes ${s}`).hidden = !on);
    const pede = lado >= 0 && podePedir(e, lado);
    botao('[data-a="pedir"]', pede);
    if (pede) this.q('.tr-pede').textContent = `${PEDIDOS[proximo(e.pedido ? e.pedido.valor : e.valor)].toUpperCase()}!`;
    botao('[data-a="aceitar"]', this.respondo);
    botao('[data-a="correr"]', this.respondo);
    botao('[data-onze="1"]', this.decidoOnze);
    botao('[data-onze=""]', this.decidoOnze);
    botao('[data-virada]', this.podeVirar);
    this.q('[data-virada]').setAttribute('aria-pressed', this.virada);
    this.q('.tr-botoes').hidden = !jogando || lado < 0;
    this.q('.mc-modo').hidden = jogando || lado < 0;
    for (const b of this.painel.querySelectorAll('[data-modo]')) b.setAttribute('aria-pressed', b.dataset.modo === e.modo);
    troca(this.q('.mc-recado'), limpo(this.recado()));
    this.relogio.mostrar(jogando ? e.ate : 0, e.passo === 'vez' ? 25_000 : 20_000);
    this.mesa.mostrar(e, { vez: e.vez });
    this.casa.mudou();
  }

  recado() {
    const { e, lado, time } = this;
    if (e.fase === 'fim') return e.venceu.includes(lado) ? (e.roda.length === 2 ? 'Você ganhou a partida!' : 'A partida é nossa!') : `${juntar(e.venceu.map((i) => this.mesa.nomeDe(e, i)))} ${e.venceu.length > 1 ? 'ganharam' : 'ganhou'} a partida.`;
    if (e.fase === 'mesa') {
      const aqui = e.j.map((x, i) => (x && !x.foi ? i : -1)).filter((i) => i >= 0);
      if (lado < 0) return `Mano a mano ou em duplas, até ${META} pontos. ${e.modo === 'paulista' ? 'A manilha é a carta seguinte à vira.' : 'As manilhas são sempre as mesmas: zap, copas, espadilha e pica-fumo.'}`;
      if (aqui.length === 1) return 'Só você na mesa: se começar agora, os pinguins completam as duplas.';
      if (aqui.length === 2) return (aqui[0] - aqui[1]) % 2 ? 'Começando assim é mano a mano. Para jogar em dupla, sente na frente do seu parceiro.' : 'Vocês são uma dupla: os pinguins jogam contra.';
      return aqui.length === 3 ? 'Falta um: se começar agora, um pinguim completa.' : 'Mesa cheia. Quem está na sua frente é o seu parceiro.';
    }
    if (e.passo === 'onze') {
      if (this.decidoOnze) return 'Mão de onze: jogue valendo 3, ou corra e dê 1 ponto para eles.';
      return `Mão de onze: ${juntar(e.roda.filter((i) => timeDe(e, i) === e.onze).map((i) => e.j[i]?.nome))} ${e.roda.length > 2 ? 'decidem' : 'decide'} se joga${e.roda.length > 2 ? 'm' : ''}.`;
    }
    if (e.passo === 'pedido') {
      const quem = this.mesa.nomeDe(e, e.pedido.i);
      const pediu = `${quem} pediu ${PEDIDOS[e.pedido.valor].toLowerCase()}`;
      return this.respondo ? `${pediu}! Aceitar vale ${e.pedido.valor}; correr dá ${plural(e.valor, 'ponto', 'pontos')} para ${e.roda.length > 2 ? 'eles' : quem}.` : `${pediu}. Esperando a resposta…`;
    }
    if (e.passo === 'vaza') return e.levou < 0 ? 'Empatou! Quem ganhar a próxima leva a mão.' : `${this.mesa.nomeDe(e, e.levou)} levou esta.`;
    if (e.passo === 'fim') return e.placar.includes(META) ? 'Acabou a partida!' : 'Já vem a próxima mão.';
    if (e.ferro) return this.minhaVez ? 'Mão de ferro: escolha uma carta no escuro.' : `Mão de ferro, todo mundo no escuro. Vez de ${e.j[e.vez]?.nome}.`;
    if (!this.minhaVez) return `Vez de ${e.j[e.vez]?.nome}.`;
    if (this.virada) return 'Escolha a carta que vai virada: ela não vale nada, mas ninguém vê.';
    return e.mesa.length ? 'Sua vez.' : e.vazas.length ? 'Sua vez: você começa esta.' : 'Você começa a mão.';
  }
}
