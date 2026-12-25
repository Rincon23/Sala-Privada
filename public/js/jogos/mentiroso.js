// Sala: Mentiroso, no balcão do bar. Blefe no estilo do Liar's Bar: baixe cartas viradas, jure que são da mesa
// e torça para ninguém duvidar. Quem erra puxa o gatilho: uma das seis câmaras tem bala.
import { prepararArma, tocarArma } from './arma.js';
import { carta, emVolta, fotoDe, gritar, lugar, minhaMao, nomeDaCarta, torto, verso, voar } from './cartas.js';
import { bip, el, limpo, semPressa, troca } from './comum.js';
import { Mesa, Relogio } from './mesa.js';

const UM = { A: 'ás', K: 'rei', Q: 'dama' };
const VARIOS = { A: 'ases', K: 'reis', Q: 'damas' };
const TAMBOR = 6;
const quantas = (n, c) => `${n} ${n === 1 ? UM[c] : VARIOS[c]}`;
const costas = (classe) => verso(`ct-bar ${classe || ''}`);

// O tambor de cada um: as câmaras que já passaram ficam apagadas.
const tambor = (tiros, fora) =>
  `<svg class="mt-tambor ${fora ? 'fora' : ''}" viewBox="-21 -21 42 42" role="img" aria-label="${tiros} de ${TAMBOR} tiros dados"><circle r="19" fill="#5b616c"/><circle r="19" fill="none" stroke="#23262d" stroke-width="2"/><circle r="3" fill="#23262d"/>${[...Array(TAMBOR)]
    .map((_, k) => {
      const a = ((k * 60 - 90) * Math.PI) / 180;
      return `<circle cx="${(Math.cos(a) * 11.5).toFixed(2)}" cy="${(Math.sin(a) * 11.5).toFixed(2)}" r="4.600" fill="${k >= tiros ? '#e9b64a' : fora && k === tiros - 1 ? '#e5484d' : '#17181d'}"/>`;
    })
    .join('')}</svg>`;

const REVOLVER = `<svg viewBox="0 0 300 170" aria-hidden="true"><g stroke="#17181d" stroke-width="4" stroke-linejoin="round">
  <path d="M190 74c26 4 44 18 52 42l14 42c2 6-2 10-8 10h-34c-6 0-9-3-11-9l-14-43-16-10Z" fill="#8a4a27"/><path d="M212 104l18 52M226 104l16 50" stroke="#5d2f17" stroke-width="3"/>
  <path d="M150 96h38c4 20-4 36-24 36-16 0-20-14-14-36Z" fill="none" stroke-width="7"/><path d="M170 98c4 10 2 18-6 24" fill="none" stroke-width="6"/>
  <path d="M18 42h112v30H18c-4 0-6-2-6-6V48c0-4 2-6 6-6Z" fill="#aab2bf"/><path d="M22 42l4-10h10l2 10Z" fill="#7d8592"/><path d="M30 72h96v12H40c-6 0-10-4-10-12Z" fill="#7d8592"/>
  <path d="M126 34h72c14 0 22 10 20 24l-6 38h-86Z" fill="#8f98a6"/><path d="M200 34l16-16c6-4 12 2 8 8l-10 16Z" fill="#7d8592"/></g>
  <g class="mt-gira"><rect x="134" y="42" width="56" height="48" rx="9" fill="#c6ccd6" stroke="#17181d" stroke-width="4"/><g class="mt-riscos" stroke="#7d8592" stroke-width="5" stroke-linecap="round"><path d="M146 50v32M162 50v32M178 50v32"/></g></g></svg>`;

// O clarão na boca do cano e a fumaça que sobe depois.
const DISPARO = `<svg class="mt-clarao" viewBox="0 0 200 160" aria-hidden="true"><path d="M200 80 150 97 160 132 118 106 84 158 82 103 26 128 60 89 0 80 60 71 26 32 82 57 84 2 118 54 160 28 150 63Z" fill="#ff9a2e"/><path d="M200 80 146 90 148 110 112 95 84 122 82 93 46 104 70 85 28 80 70 75 46 56 82 67 84 38 112 65 148 50 146 70Z" fill="#ffd866"/><ellipse cx="138" cy="80" rx="56" ry="13" fill="#fffbe8"/></svg><span class="mt-fumaca">${'<i></i>'.repeat(6)}</span>`;

export class Mentiroso {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', j: Array(4).fill(null), venceu: null, passo: '', carta: null, vez: -1, qtd: [0, 0, 0, 0], tiros: [0, 0, 0, 0], fora: [], ultima: null, monte: 0, vira: null, gatilho: null, ate: 0, jogada: null };
    this.mao = [];
    this.marcadas = new Set();
    this.peca = el('<div class="peca-solta"></div>');
    this.mesa = new Mesa(casa, { nome: 'Mentiroso', noMeio: true, semGente: true });
    this.relogio = new Relogio(casa);
    this.painel = el(`<div class="mc mt">
      <div class="mc-mesa"><div class="mc-pano"></div><div class="mc-lugares"></div>
        <div class="mt-centro"><div class="mt-pede"></div><div class="mt-monte"></div></div>
        <div class="un-vitrine" aria-hidden="true">${['Ks', 'Qh', 'X', 'Ad', 'Kc'].map((c, k) => `<span style="--k:${k - 2}">${k % 4 ? carta(c) : costas()}</span>`).join('')}</div>
        <div class="mt-palco" hidden></div></div>
      <p class="mc-recado" role="status"></p>
      <div class="mc-mao" role="group" aria-label="Suas cartas"></div>
      <div class="jogo-botoes mt-botoes"><button class="btn" type="button" data-a="jogar"></button><button class="btn mt-duvida" type="button" data-a="duvidar">Mentiroso!</button><button class="btn mt-duvida" type="button" data-a="puxar">Puxar o gatilho</button></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.mc-recado').after(this.relogio.el);
    const rodape = el('<div class="mc-rodape"></div>');
    rodape.append(this.q('.mt-botoes'), this.mesa.botoes);
    this.painel.append(rodape);
    this.painel.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b || this.mesa.botoes.contains(b)) return;
      if (b.dataset.k) this.marcar(Number(b.dataset.k));
      else if (b.dataset.senta) this.mesa.sentar(this.e, Number(b.dataset.senta));
      else if (b.dataset.a === 'jogar') this.baixar();
      else if (b.dataset.a) casa.jogar(b.dataset.a);
    });
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  get minhaVez() {
    return this.e.passo === 'vez' && this.lado >= 0 && this.e.vez === this.lado;
  }

  get meuGatilho() {
    return this.e.passo === 'gatilho' && this.lado >= 0 && this.e.gatilho.i === this.lado;
  }

  marcar(k) {
    if (!this.minhaVez || this.e.obrigado || !this.mao[k]) return;
    if (this.marcadas.has(k)) this.marcadas.delete(k);
    else if (this.marcadas.size < 3) this.marcadas.add(k);
    else return;
    bip(this.casa.som(), 420, 0.04, { ate: 520, tipo: 'triangle', vol: 0.07 });
    this.mostrar();
    this.painel.querySelector(`.mc-mao [data-k="${k}"]`)?.focus({ preventScroll: true });
  }

  baixar() {
    if (!this.minhaVez || !this.marcadas.size) return;
    this.casa.jogar('jogar', { ks: [...this.marcadas] });
  }

  resumo() {
    if (this.meuGatilho) return 'puxe o gatilho!';
    return this.mesa.resumo(this.e, this.e.vez);
  }

  tecla(ev, desceu) {
    if (!desceu) return false;
    if ('12345'.includes(ev.key)) return this.marcar(Number(ev.key) - 1), true;
    if (ev.key === 'Enter') return this.meuGatilho ? this.casa.jogar('puxar') : this.baixar(), true;
    if (ev.key === 'm') return this.casa.jogar('duvidar'), true;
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
      this.novas = msg.mao.length > this.mao.length;
      this.mao = msg.mao;
      this.marcadas.clear();
      this.mostrarMao();
      this.novas = false;
      return;
    }
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    const { e } = this;
    const j = e.jogada;
    const nova = this.recebeu && j && j.n !== antes.jogada?.n && e.fase === 'jogando';
    if (e.fase === 'mesa' && antes.fase !== 'mesa') this.mao = [];
    if (!this.minhaVez) this.marcadas.clear();
    this.mostrar();
    if (aberto && e.passo === 'gatilho') for (const qual of ['disparo', 'emFalso']) prepararArma(som, qual);
    if (nova && aberto) {
      if (j.deu) for (let k = 0; k < 4; k++) bip(som, 520, 0.04, { ate: 260, tipo: 'triangle', vol: 0.07, atraso: k * 0.08 });
      else if ('duvidou' in j) {
        gritar(this.painel, j.i, 'Mentiroso!', 'berro');
        bip(som, 196, 0.35, { ate: 392, tipo: 'sawtooth', vol: 0.08 });
      } else if ('bang' in j) this.tiro(j.bang, som);
      else if (j.baixou) this.mandar(j.i, j.baixou, som);
      if (this.minhaVez && antes.vez !== e.vez) bip(som, 587, 0.14, { ate: 784, tipo: 'sine', vol: 0.09, atraso: 0.3 });
    }
    if (this.recebeu && e.fase === 'fim' && antes.fase === 'jogando' && e.venceu === this.lado) {
      [523, 659, 784, 1047].forEach((f, i) => bip(som, f, 0.2, { tipo: 'triangle', vol: 0.1, atraso: i * 0.09 }));
      this.casa.festejar();
    }
    this.recebeu = true;
  }

  // As cartas saem viradas da mão de quem jogou e caem no monte.
  mandar(i, n, som) {
    const de = i === this.lado ? this.q('.mc-mao') : this.q(`.mc-lugares [data-i="${i}"]`);
    const caiu = [...this.painel.querySelectorAll('.mt-monte > span')].slice(-n);
    caiu.forEach((alvo, k) => {
      voar(this.painel, costas(), de, alvo, { w: alvo.offsetWidth, gira: 20 - k * 20, dura: 280, atraso: k * 70, alvo });
      bip(som, 320, 0.06, { ate: 180, tipo: 'triangle', vol: 0.13, atraso: 0.1 + k * 0.07 });
    });
    gritar(this.painel, i, `${quantas(n, this.e.carta)}!`, 'calmo');
  }

  tiro(bang, som) {
    if (!bang) {
      tocarArma(som, 'emFalso');
      return;
    }
    tocarArma(som, 'disparo');
    if (!semPressa()) this.q('.mc-mesa').animate([{ translate: '0 0' }, { translate: '13px -7px' }, { translate: '-9px 6px' }, { translate: '6px -4px' }, { translate: '-3px 2px' }, { translate: '0 0' }], { duration: 380 });
  }

  mostrarMao() {
    const { e } = this;
    const x = this.q('.mc-mao');
    x.hidden = this.lado < 0 || e.fase !== 'jogando';
    if (x.hidden) return;
    const joga = this.minhaVez && !e.obrigado;
    x.style.setProperty('--n', this.mao.length);
    troca(
      x,
      minhaMao(
        this.mao.map((c, k) => {
          const boa = c === 'X' || c[0] === e.carta;
          return { html: `${carta(c)}${boa ? '<em class="tr-selo">Vale</em>' : ''}`, nome: `${nomeDaCarta(c)}${boa ? ', vale nesta mesa' : ''}${this.marcadas.has(k) ? ', marcada' : ''}`, pode: joga, classe: `${this.marcadas.has(k) ? 'marcada' : ''} ${this.novas ? 'nova' : ''}` };
        }),
      ),
    );
  }

  mostrar() {
    const { e, lado } = this;
    const jogando = e.fase === 'jogando';
    this.painel.dataset.fase = e.fase;
    const naMesa = e.fase === 'mesa';
    this.painel.classList.toggle('fim', e.fase === 'fim');
    const quais = e.j.map((p, i) => (p || !jogando ? i : -1)).filter((i) => i >= 0);
    const onde = emVolta(quais, lado);
    const vezDe = e.passo === 'gatilho' || e.passo === 'tiro' ? e.gatilho.i : e.vez;
    troca(
      this.q('.mc-lugares'),
      quais
        .map((i) => {
          const p = e.j[i];
          const eu = i === lado;
          const fora = !naMesa && e.fora.includes(i);
          return lugar({ i, p, eu, onde: onde[i], vez: jogando && vezDe === i, classe: `${fora ? 'fora' : ''} ${e.fase === 'fim' && e.venceu === i ? 'venceu' : ''}`, leque: jogando && !eu ? e.qtd[i] : 0, costas, foto: fotoDe(this.casa, p), vago: lado < 0 ? 'Sentar' : 'livre', extra: p && !naMesa ? tambor(e.tiros[i], fora) : '', conta: p?.pontos && !jogando ? p.pontos : '' });
        })
        .join(''),
    );

    this.q('.un-vitrine').hidden = !naMesa;
    this.q('.mt-centro').hidden = !jogando;
    const { vira } = e;
    if (jogando) {
      troca(this.q('.mt-pede'), `${carta(`${e.carta}${{ A: 's', K: 'c', Q: 'h' }[e.carta]}`)}<small>Mesa de <b>${VARIOS[e.carta]}</b></small>`);
      // O monte: as da última jogada ficam por cima e mais claras; quando duvidam, são elas que viram.
      const ult = e.ultima?.n || 0;
      const monte = [...Array(Math.min(e.monte, 12))].map((_, k, l) => {
        const daVez = k >= l.length - ult;
        const s = e.monte - l.length + k;
        return `<span class="${daVez ? 'agora' : ''}" style="--gira:${torto(s * 3 + 2, 70)}deg;translate:${torto(s + 4, 26)}px ${torto(s * 5 + 1, 15)}px">${costas()}</span>`;
      });
      troca(this.q('.mt-monte'), monte.join(''));
    }

    // O palco: as cartas viram uma por uma e, depois, o revólver.
    const palco = this.q('.mt-palco');
    palco.hidden = !['vira', 'gatilho', 'tiro'].includes(e.passo);
    palco.dataset.passo = e.passo;
    if (e.passo === 'vira') {
      const n = vira.cartas.length;
      troca(palco, `<div class="mt-cartas">${vira.cartas.map((c, k) => `<span class="${vira.boas[k] ? 'boa' : 'ruim'}" style="--k:${k}">${costas()}${carta(c)}</span>`).join('')}</div><strong class="${vira.mentiu ? 'mentiu' : 'verdade'}" style="--k:${n}">${vira.mentiu ? 'Era mentira!' : 'Era verdade!'}</strong>`);
    } else if (!palco.hidden) {
      const { i, bang } = e.gatilho;
      const camara = e.passo === 'tiro' ? e.tiros[i] - 1 : e.tiros[i];
      const resta = TAMBOR - camara;
      const texto = e.passo === 'gatilho' ? `${this.mesa.nomeDe(e, i)}: 1 chance em ${resta}` : bang ? `${this.mesa.nomeDe(e, i)} está fora!` : 'Clique… escapou!';
      troca(palco, `<div class="mt-arma ${e.passo === 'tiro' ? (bang ? 'bang' : 'clique') : 'espera'}">${REVOLVER}${bang ? DISPARO : ''}</div><strong class="${bang ? 'mentiu' : e.passo === 'tiro' ? 'verdade' : ''}">${limpo(texto)}</strong>`);
    }

    this.mostrarMao();
    this.painel.classList.toggle('minha-vez', this.minhaVez);
    const botao = (a, on) => (this.q(`.mt-botoes [data-a="${a}"]`).hidden = !on);
    const joga = this.minhaVez && !e.obrigado;
    botao('jogar', joga);
    const b = this.q('[data-a="jogar"]');
    const n = this.marcadas.size;
    b.disabled = !n;
    if (e.carta) b.textContent = n ? `Jogar e dizer “${quantas(n, e.carta)}”` : 'Escolha de 1 a 3 cartas';
    botao('duvidar', this.minhaVez && !!e.ultima);
    botao('puxar', this.meuGatilho);
    this.q('.mt-botoes').hidden = !jogando || lado < 0;
    troca(this.q('.mc-recado'), limpo(this.recado()));
    this.relogio.mostrar(jogando ? e.ate : 0, e.passo === 'gatilho' ? 8_000 : 30_000);
    this.mesa.mostrar(e, { vez: e.vez });
    this.casa.mudou();
  }

  recado() {
    const { e, lado } = this;
    if (e.fase === 'fim') return e.venceu === lado ? 'Você ficou de pé. A mesa é sua!' : `${this.mesa.nomeDe(e, e.venceu)} foi quem sobrou de pé.`;
    if (e.fase === 'mesa') {
      const n = e.j.filter((x) => x && !x.foi).length;
      if (lado < 0) return 'De 2 a 4 jogadores. Baixe cartas viradas e jure que são da mesa. Quem for pego mentindo, ou duvidar à toa, puxa o gatilho. O último de pé ganha.';
      return n > 1 ? `${n} na mesa. Pode começar ou esperar mais gente.` : 'Só você na mesa: se começar agora, três pinguins completam.';
    }
    const nome = (i) => this.mesa.nomeDe(e, i);
    if (e.passo === 'vira') return `${nome(e.vira.por)} chamou ${e.vira.de === lado ? 'você' : nome(e.vira.de)} de mentiroso.`;
    if (e.passo === 'gatilho') return this.meuGatilho ? 'Agora é com você. Respire fundo.' : `${nome(e.gatilho.i)} vai puxar o gatilho.`;
    if (e.passo === 'tiro') return e.gatilho.bang ? 'Essa câmara tinha bala.' : 'Não foi desta vez.';
    const disse = e.ultima ? `${nome(e.ultima.i)} jogou ${e.ultima.n === 1 ? 'uma carta e jurou que é' : `${e.ultima.n} cartas e jurou que são`} ${e.ultima.n === 1 ? UM[e.carta] : VARIOS[e.carta]}. ` : '';
    if (lado >= 0 && e.fora.includes(lado)) return `Você está fora. ${disse}Vez de ${e.j[e.vez]?.nome}.`;
    if (!this.minhaVez) return `${disse}Vez de ${e.j[e.vez]?.nome}.`;
    if (e.obrigado) return `${disse}Só você tem cartas: é obrigado a duvidar.`;
    return e.ultima ? `${disse}Acredita?` : `Você começa: jogue ${VARIOS[e.carta]}, ou finja que são.`;
  }
}
