// Quarto: Uno em cima da cama, de 2 a 6, em quatorze versões. As minhas cartas ficam embaixo; dos outros só se vê
// quantas têm. As regras de cada versão estão em uno-regras.js, e quem decide é o servidor (server/uno.js).
import { emVolta, fotoDe, gritar, lugar, minhaMao, torto, voar } from './cartas.js';
import { bip, el, juntar, limpo, numero, semPressa, troca } from './comum.js';
import { Mesa, Relogio } from './mesa.js';
import { LANCADOR, cartaUno, versoUno } from './uno-cartas.js';
import { CORES, MODOS, NOMES_CORES, RODA, combina, coresDe, coringa, corta, ehNumero, metaDe, nomeDaCarta, parceiroDe, pedidoDe, pode, valorDe } from './uno-regras.js';

// As setas em volta da mesa, que correm para o lado em que o jogo anda.
const GIRO = '<svg viewBox="0 0 400 200" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"><path d="M62 78C92 30 150 14 214 16"/><path d="M338 122c-30 48-88 64-152 62"/></g><g fill="currentColor"><path d="M210 0l34 17-35 15Z"/><path d="M190 200l-34-17 35-15Z"/></g></svg>';
const PILHA = 5; // quantas cartas da pilha continuam à vista, tortas, embaixo da última

// A roda do Spin: uma fatia para cada coisa que pode cair, com o nome de dentro para fora.
const FATIA = 360 / RODA.length;
const RODA_SVG = (() => {
  const ponto = (g, r) => `${(r * Math.sin((g * Math.PI) / 180)).toFixed(2)} ${(-r * Math.cos((g * Math.PI) / 180)).toFixed(2)}`;
  const cores = ['#e5484d', '#3478e0', '#f2b91f', '#35a862', '#8450d6', '#e5484d', '#3478e0', '#f2b91f', '#35a862'];
  return `<svg viewBox="-104 -104 208 208" aria-hidden="true"><circle r="102" fill="#17181d"/>${RODA.map((r, k) => `<path d="M0 0L${ponto((k - 0.5) * FATIA, 97)}A97 97 0 0 1 ${ponto((k + 0.5) * FATIA, 97)}Z" fill="${cores[k]}" stroke="#17181d" stroke-width="2.500"/><text transform="rotate(${k * FATIA}) translate(0 -60) rotate(-90)" y="4" text-anchor="middle" font-size="11.500" font-weight="800" fill="#fff" stroke="#17181d" stroke-width="2.500" paint-order="stroke">${r.nome}</text>`).join('')}<circle r="22" fill="#17181d"/></svg>`;
})();
// De que cor está a luz de uma pilha do Triple Play, pelo tanto que já foi apertada.
const luz = (carga) => (carga >= 5 ? 'vermelha' : carga >= 3 ? 'amarela' : 'verde');

export class Uno {
  constructor(casa) {
    this.casa = casa;
    this.e = {
      fase: 'mesa', modo: 'oficial', j: Array(6).fill(null), qtd: [], monte: 0, fora: [], ganhou: 0, venceu: null, jogada: null, escuro: 0, costas: null, vez: -1, dir: 1, topo: null, cor: 'r',
      acum: 0, desafio: null, abriu: null, falta: -1, comprou: -1, pede: null, pilhas: null, montinho: null, elo: null, equipe: -1, roda: null, mostra: null, ate: 0, dura: 0,
    };
    this.mao = [];
    this.marcadas = []; // as cartas que já escolhi, quando preciso escolher duas
    this.escolha = null; // a carta que quero jogar e o que ainda falta decidir: { k, c, o, falta }
    this.angulo = 0; // quanto a roda já girou
    this.peca = el('<div class="peca-solta"></div>');
    this.mesa = new Mesa(casa, { nome: 'Uno', noMeio: true, semGente: true });
    this.relogio = new Relogio(casa);
    this.pilha = []; // as últimas cartas jogadas: [{ c, cor, n }]
    this.painel = el(`<div class="mc un">
      <div class="mc-mesa"><div class="mc-pano"></div><div class="un-giro">${GIRO}</div><div class="mc-lugares"></div>
      <div class="un-centro"><button type="button" class="un-monte" data-a="comprar"><span></span><small></small></button><div class="un-topo"></div><div class="un-pilhas" hidden></div><div class="un-montinho" hidden></div><span class="un-acum" hidden></span></div>
      <div class="un-vitrine" aria-hidden="true"></div>
      <div class="un-cena" hidden><div class="un-roda"><i></i><div>${RODA_SVG}</div><button type="button" data-r="sim">Girar</button></div><div class="un-visto"></div></div>
      <div class="un-cores" hidden></div></div>
      <p class="mc-recado" role="status"></p>
      <div class="mc-mao" role="group" aria-label="Suas cartas"></div>
      <div class="jogo-botoes un-botoes"><button class="btn" type="button" data-a="uno">UNO!</button><button class="btn" type="button" data-a="desafiar">Desafiar</button><button class="btn secondary" type="button" data-a="comprar"></button><button class="btn secondary" type="button" data-a="passar">Passar a vez</button><button class="btn secondary" type="button" data-r="nada">Só essa</button></div>
      <div class="lu-modo un-modos" role="group" aria-label="Versão do Uno">${Object.entries(MODOS).map(([id, m]) => `<button type="button" data-modo="${id}">${m.nome}</button>`).join('')}</div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.mc-recado').after(this.relogio.el);
    const rodape = el('<div class="mc-rodape"></div>');
    rodape.append(this.q('.un-botoes'), this.mesa.botoes);
    this.painel.append(rodape);
    this.painel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || this.mesa.botoes.contains(b)) return;
      const d = b.dataset;
      if (d.k) this.usar(Number(d.k));
      else if (d.senta) this.mesa.sentar(this.e, Number(d.senta));
      else if (d.modo) {
        // Quem ainda está de pé senta e já escolhe a versão.
        if (this.lado < 0) casa.jogar('sentar');
        casa.jogar('modo', { modo: d.modo });
      } else if (d.corNova) this.decidir(d.corNova);
      else if (d.alvo) this.decidir(Number(d.alvo));
      else if (d.pilha) this.apertarPilha(Number(d.pilha));
      else if (d.r) this.responder({ sim: true, nao: false, nada: null }[d.r]);
      else if (d.a) {
        this.largar();
        casa.jogar(d.a);
      } else if ('desiste' in d) this.largar();
    });
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  get modo() {
    return MODOS[this.e.modo];
  }

  get minhaVez() {
    return this.e.fase === 'jogando' && this.lado >= 0 && this.e.vez === this.lado && !this.e.pede && !this.e.fora[this.lado];
  }

  // A mesa está esperando uma resposta minha? Devolve de que tipo.
  get pedido() {
    const { pede } = this.e;
    return pede?.quem.includes(this.lado) ? pede.tipo : '';
  }

  nome(i) {
    return this.mesa.nomeDe(this.e, i);
  }

  outros() {
    return this.e.j.map((_, i) => i).filter((i) => this.e.j[i] && !this.e.fora[i] && i !== this.lado);
  }

  // Dá para usar esta carta agora: jogar, cortar a vez ou entregar no que a mesa pediu.
  serve(k) {
    const { e, lado, pedido } = this;
    const c = this.mao[k];
    if (e.fase !== 'jogando' || lado < 0) return false;
    if (pedido === 'carta') return { numero: ehNumero, cor: (x) => !coringa(x), uma: () => true }[e.pede.para](c);
    if (pedido === 'mais') return c[0] === e.pede.cor;
    if (pedido === 'duas' || pedido === 'passa') return true;
    return pode(this.mao, k, e, lado) || corta(c, e, lado);
  }

  usar(k) {
    const { e, pedido } = this;
    const c = this.mao[k];
    if (!c || !this.serve(k)) return;
    if (pedido === 'duas') {
      this.marcadas = this.marcadas.includes(k) ? this.marcadas.filter((x) => x !== k) : [...this.marcadas, k];
      if (this.marcadas.length < 2) return this.mostrarMao();
      return this.responder(this.marcadas.map((x) => ({ k: x, c: this.mao[x] })));
    }
    if (pedido) return this.responder({ k, c });
    const denovo = this.escolha?.k === k;
    this.largar();
    if (denovo) return; // clicar de novo na mesma carta desiste dela
    const pede = pedidoDe(c, e, this.mao.length);
    const o = {};
    const falta = [];
    if (e.pilhas) {
      const boas = e.pilhas.map((p, n) => (p.acesa && combina(c, p.topo, p.cor) ? n : -1)).filter((n) => n >= 0);
      if (boas.length === 1) [o.pilha] = boas;
      else falta.push('pilha');
    }
    if (pede.cor) falta.push('cor');
    const outros = this.outros();
    if (pede.alvos === 1 && outros.length === 1) [o.alvo] = outros;
    else if (pede.alvos) falta.push(...['alvo', 'alvo2'].slice(0, pede.alvos));
    this.escolha = { k, c, o, falta };
    this.avancar();
  }

  avancar() {
    const { k, c, o, falta } = this.escolha;
    if (falta.length) return this.mostrar();
    this.casa.jogar('jogar', { k, c, ...o });
    this.largar();
  }

  // Escolheu a cor ou a pessoa: para a carta que está jogando, ou para o que a mesa pediu.
  decidir(v) {
    if (!this.escolha) return this.responder(v);
    this.escolha.o[this.escolha.falta.shift()] = v;
    this.avancar();
  }

  apertarPilha(n) {
    if (this.escolha?.falta[0] === 'pilha') this.decidir(n);
    else if (this.minhaVez && this.e.comprou === this.lado) this.casa.jogar('passar', { pilha: n });
  }

  responder(v) {
    if (this.pedido) this.casa.jogar('responder', { v });
    this.marcadas = [];
  }

  largar() {
    if (!this.escolha) return;
    this.escolha = null;
    this.mostrar();
  }

  resumo() {
    const { e } = this;
    return this.mesa.resumo(e, e.pede ? (this.pedido ? this.lado : -1) : e.vez);
  }

  tecla(e, desceu) {
    if (!desceu) return false;
    const cor = this.q('.un-cores:not([hidden])')?.querySelectorAll('[data-cor-nova], [data-alvo]')[e.key - 1];
    if (cor) return cor.click(), true;
    if ((e.key === ' ' || e.key === 'Enter') && ['tapa', 'grito', 'roda'].includes(this.pedido)) return this.responder(true), true;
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

  // ---------- o que chega do servidor ----------

  receber(msg) {
    const som = this.casa.som();
    if (msg.ev === 'mao') {
      this.novas = Math.max(0, msg.mao.length - this.mao.length);
      this.mao = msg.mao;
      this.marcadas = [];
      this.mostrarMao();
      this.novas = 0;
      return;
    }
    if (msg.ev) this.aconteceu(msg, som);
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    const { e } = this;
    const j = e.jogada;
    const nova = this.recebeu && j && j.n !== antes.jogada?.n && e.fase !== 'mesa';
    if (e.fase === 'mesa' && antes.fase !== 'mesa') this.mao = [];
    if (e.vez !== antes.vez || e.fase !== antes.fase || j?.n !== antes.jogada?.n || e.pede?.tipo !== antes.pede?.tipo) {
      this.escolha = null;
      this.marcadas = [];
      this.falei = false;
    }
    if (e.escuro !== antes.escuro) this.pilha = [];
    this.empilhar();
    if (e.roda && e.roda.id !== antes.roda?.id && e.pede?.tipo === 'girando') this.girar(e.roda.n, som);
    this.mostrar();
    if (antes.pede?.tipo === 'girando' && e.pede?.tipo !== 'girando' && e.roda) this.gritar(antes.vez, RODA[e.roda.n].nome);
    if (nova) this.mandar(j);
    if (nova && this.casa.aberto()) {
      const veio = j.compras.reduce((s, [, n]) => s + n, 0);
      if (j.c) bip(som, 320, 0.06, { ate: 180, tipo: 'triangle', vol: 0.15 });
      if (j.virou) bip(som, e.escuro ? 520 : 180, 0.5, { ate: e.escuro ? 90 : 620, tipo: 'sawtooth', vol: 0.05 });
      if (j.apertos) bip(som, 900, 0.03, { ate: 500, vol: 0.05 });
      if (veio) bip(som, 200, 0.05 + Math.min(veio, 12) * 0.03, { ate: 260, tipo: 'triangle', vol: 0.08, atraso: j.c || j.apertos ? 0.12 : 0 });
    }
    // Chegou a minha hora: de jogar ou de responder.
    const eu = this.lado;
    const chamou = (x) => (x.pede ? x.pede.quem.includes(eu) : x.fase === 'jogando' && x.vez === eu);
    if (this.recebeu && eu >= 0 && this.casa.aberto() && chamou(e) && !chamou(antes)) {
      if (e.pede?.tipo === 'tapa' || e.pede?.tipo === 'grito') bip(som, 880, 0.16, { ate: 1320, tipo: 'square', vol: 0.07 });
      else bip(som, 587, 0.14, { ate: 784, tipo: 'sine', vol: 0.09, atraso: 0.18 });
    }
    if (this.recebeu && e.fase === 'fim' && antes.fase === 'jogando' && [e.venceu].flat().includes(eu)) {
      [523, 659, 784, 1047].forEach((f, i) => bip(som, f, 0.2, { tipo: 'triangle', vol: 0.1, atraso: i * 0.09 }));
      this.casa.festejar();
    }
    this.recebeu = true;
  }

  // As coisas que passam rápido e merecem um grito em cima de quem fez.
  aconteceu(m, som) {
    const aberto = this.casa.aberto();
    const ruim = () => aberto && bip(som, 240, 0.3, { ate: 110, tipo: 'sawtooth', vol: 0.06 });
    if (m.ev === 'uno') {
      this.gritar(m.i, 'UNO!');
      if (m.i === this.lado) this.falei = true; // o botão já cumpriu o papel dele
      if (aberto) [660, 990].forEach((f, i) => bip(som, f, 0.12, { tipo: 'triangle', vol: 0.12, atraso: i * 0.09 }));
    } else if (m.ev === 'pegou') {
      this.gritar(m.i, this.modo.lancador ? 'Pego! Aperta 2×' : 'Pego! +2');
      ruim();
    } else if (m.ev === 'desafio') {
      this.gritar(m.blefe ? m.de : m.i, `${m.blefe ? 'Era blefe!' : 'Não era blefe!'} +${m.n}`);
      ruim();
    } else if (m.ev === 'fora') {
      this.gritar(m.i, '25 cartas: fora!');
      ruim();
    } else if (m.ev === 'estourou') {
      this.gritar(m.i, m.presente ? 'Estourou! Presente…' : `Estourou! +${m.n}`);
      if (aberto) bip(som, 130, 0.45, { ate: 40, tipo: 'sawtooth', vol: 0.12 });
    } else if (m.ev === 'lento') {
      for (const i of m.quem) this.gritar(i, 'Lento! +2');
      ruim();
    } else if (m.ev === 'demorou') this.gritar(m.i, 'Demorou! +2');
    else if (m.ev === 'cortou') this.gritar(m.i, 'Cortou!');
    else if (m.ev === 'gritou') this.gritar(m.i, 'Fui eu!');
    else if (m.ev === 'pagou') this.gritar(m.i, 'Pagou a prenda!');
    else if (m.ev === 'trocou') for (const i of [m.i, m.a]) this.gritar(i, 'Trocaram!', 'calmo');
    else if (m.ev === 'rodou') for (const i of this.e.j.keys()) this.gritar(i, 'Passou a mão', 'calmo');
    else if (m.ev === 'dividiu') this.gritar(m.i, m.n ? `Zerou! Pega ${m.n} do parceiro` : 'Zerou! Falta o parceiro');
    else if (m.ev === 'apontou') for (const [de, para] of m.quem) this.gritar(de, `Aponta ${this.nome(para) === 'Você' ? 'você' : this.nome(para)}`, 'calmo');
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
  mandar(j) {
    if (!this.casa.aberto()) return;
    const monte = this.q('.un-monte');
    const topo = this.e.pilhas ? this.q(`.un-pilha[data-pilha="${j.pilha}"] .un-carta`) : this.e.montinho && !j.virou ? this.q('.un-montinho .un-carta') || this.q('.un-topo') : this.q('.un-topo');
    const w = monte.offsetWidth || 90;
    const quem = this.ondeEsta(j.i);
    if (j.c && quem && topo) voar(this.painel, cartaUno(j.c, this.pintura(j.c)), quem, topo, { w, gira: this.e.pilhas ? 0 : torto(this.pilha.at(-1)?.n || 0), alvo: topo.lastElementChild });
    if (j.pulou >= 0) this.gritar(j.pulou, 'Pulou!', 'calmo');
    for (const [i, , veio] of j.apertos || []) this.gritar(i, veio ? `+${veio}!` : 'Não saiu nada', veio ? '' : 'calmo');
    j.compras.forEach(([i, n], k) => {
      voar(this.painel, versoUno(), monte, this.ondeEsta(i), { w: 60, wDe: w, dura: j.apertos ? 170 : 300, vezes: Math.min(j.apertos ? 7 : 3, n), atraso: (j.c ? 260 : 0) + k * 60 });
      if (n > 2 && !j.apertos) this.gritar(i, `+${n}`);
    });
  }

  // A cor que um coringa ganhou de quem jogou (nas versões em que ele tem uma).
  pintura(c, cor = this.e.cor) {
    return coringa(c) && !this.modo.semCor && !this.e.montinho ? cor : '';
  }

  girar(n, som) {
    // Várias voltas e para com a fatia n embaixo da seta, que fica em cima.
    this.angulo += 360 * 4 + (((-n * FATIA - this.angulo) % 360) + 360) % 360;
    const roda = this.q('.un-roda > div');
    roda.style.transition = semPressa() ? 'none' : '';
    roda.style.transform = `rotate(${this.angulo}deg)`;
    if (this.casa.aberto()) for (let k = 0; k < 22; k++) bip(som, 1100, 0.02, { ate: 700, vol: 0.035, atraso: 3 * (k / 22) ** 2.2 });
  }

  gritar(i, texto, classe) {
    if (this.casa.aberto()) gritar(this.painel, i, texto, classe);
  }

  // ---------- a tela ----------

  mostrarMao() {
    const { e } = this;
    const mostra = this.lado >= 0 && e.fase !== 'mesa';
    const x = this.q('.mc-mao');
    x.hidden = !mostra || !this.mao.length;
    if (!mostra) return;
    x.style.setProperty('--n', Math.max(1, this.mao.length));
    const n = this.mao.length;
    const classe = (k) => `${k >= n - (this.novas || 0) ? 'nova' : ''} ${this.marcadas.includes(k) || this.escolha?.k === k ? 'marcada' : ''}`;
    troca(x, minhaMao(this.mao.map((c, k) => ({ html: cartaUno(c), nome: nomeDaCarta(c), pode: this.serve(k), classe: classe(k) }))));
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
    const { e, lado, modo } = this;
    const jogando = e.fase === 'jogando';
    this.painel.dataset.fase = e.fase;
    this.painel.dataset.versao = e.modo;
    this.painel.classList.toggle('minha-vez', this.minhaVez || ['carta', 'mais'].includes(this.pedido));
    this.painel.classList.toggle('parada', e.fase === 'mesa');
    this.painel.classList.toggle('noite', !!e.escuro);
    this.mostrarLugares(jogando);
    this.mostrarCentro(jogando);
    this.mostrarCena();
    troca(this.q('.un-cores'), this.pergunta());
    this.q('.un-cores').hidden = !this.q('.un-cores').miolo;
    this.mostrarMao();

    const botao = (a, on) => (this.q(`.un-botoes [data-a="${a}"]`).hidden = !on);
    const boas = this.mao.some((_, k) => this.serve(k));
    const paga = this.minhaVez && (e.montinho || e.desafio);
    botao('uno', jogando && lado >= 0 && (e.falta === lado || (this.minhaVez && this.mao.length === 2 && boas && !this.falei)));
    botao('passar', this.minhaVez && e.comprou === lado && !e.pilhas && !modo.ateServir);
    botao('desafiar', this.minhaVez && !!e.desafio);
    botao('comprar', paga);
    this.q('.un-botoes [data-a="comprar"]').textContent = e.montinho ? `Pegar o montinho (${e.montinho.n})` : e.ateCor ? 'Comprar até a cor' : `Comprar ${e.acum}`;
    this.q('.un-botoes [data-r="nada"]').hidden = this.pedido !== 'mais';
    this.q('.un-botoes').hidden = !jogando || lado < 0;
    const modos = this.q('.un-modos');
    modos.hidden = jogando;
    for (const b of modos.children) b.setAttribute('aria-pressed', b.dataset.modo === e.modo);
    troca(this.q('.mc-recado'), limpo(this.recado()));
    this.relogio.mostrar(jogando ? e.ate : 0, e.dura);
    this.mesa.mostrar(e, { vez: e.vez });
    this.casa.mudou();
  }

  // Todo mundo em volta da mesa, na ordem em que joga depois de mim.
  mostrarLugares(jogando) {
    const { e, lado, modo } = this;
    const quais = e.j.map((p, i) => (p || !jogando ? i : -1)).filter((i) => i >= 0);
    const onde = emVolta(quais, lado);
    const par = modo.duplas && jogando && lado >= 0 ? parceiroDe(e.j, lado) : -1;
    const ativo = (i) => jogando && (e.pede?.quem.length ? e.pede.quem.includes(i) : e.vez === i);
    const venceu = e.fase === 'fim' ? [e.venceu].flat() : [];
    troca(
      this.q('.mc-lugares'),
      quais
        .map((i) => {
          const p = e.j[i];
          const eu = i === lado;
          const q = e.qtd[i] || 0;
          const pontos = p?.pontos ? numero(p.pontos) : '';
          const pega = jogando && e.falta === i && lado >= 0 && !eu && !e.fora[lado] ? '<button class="btn small mc-pega" type="button" data-a="pegar" title="Não falou UNO: compra duas">Pegar!</button>' : '';
          const selo = i === par ? 'parceiro' : e.elo?.includes(i) ? 'elo' : '';
          // No Flip, dá para ver o outro lado das cartas de quem está em volta.
          let k = 0;
          const costas = e.costas?.[i] ? () => (e.costas[i][k] ? cartaUno(e.costas[i][k++]) : versoUno()) : versoUno;
          return lugar({
            i, p, eu, onde: onde[i], vez: ativo(i), leque: jogando && !eu ? q : 0, costas, conta: jogando ? q : pontos, foto: fotoDe(this.casa, p), vago: lado < 0 ? 'Sentar' : 'livre',
            classe: `${venceu.includes(i) ? 'venceu' : ''} ${jogando && q === 1 ? 'uma' : ''} ${jogando && e.fora[i] ? 'fora' : ''} ${i === par ? 'dupla' : ''}`,
            extra: pega + (jogando && selo ? `<i class="un-selo" data-selo="${selo}">${selo}</i>` : ''),
          });
        })
        .join(''),
    );
  }

  mostrarCentro(jogando) {
    const { e, lado, modo } = this;
    const centro = this.q('.un-centro');
    centro.hidden = e.fase === 'mesa';
    this.q('.un-giro').hidden = !jogando || !!modo.sorteia;
    this.q('.un-vitrine').hidden = !centro.hidden;
    if (centro.hidden) troca(this.q('.un-vitrine'), modo.vitrine.map((c, k) => `<span style="--k:${k - 2}">${cartaUno(c)}</span>`).join(''));
    this.painel.classList.toggle('fim', e.fase === 'fim');
    this.q('.mc-mesa').style.setProperty('--luz-mesa', centro.hidden ? '#5b8fd8' : modo.semCor ? '#c9b8ff' : CORES[e.cor]);
    this.q('.mc-mesa').dataset.dir = e.dir;

    // O monte (ou o lançador). Pisca quando não me resta outra coisa.
    const monte = this.q('.un-monte');
    const possoComprar = this.minhaVez && e.comprou !== lado && !(e.equipe >= 0) && !e.montinho;
    troca(monte.firstElementChild, modo.lancador ? LANCADOR : versoUno());
    monte.classList.toggle('un-lancador', !!modo.lancador);
    monte.setAttribute('aria-label', modo.lancador ? 'Apertar o lançador' : 'Comprar uma carta');
    this.q('.un-monte small').textContent = e.monte;
    monte.disabled = !possoComprar;
    monte.classList.toggle('chama', possoComprar && !this.mao.some((_, k) => this.serve(k)));

    // As cartas da mesa: uma pilha só, ou as três do Triple Play.
    const topo = this.q('.un-topo');
    const pilhas = this.q('.un-pilhas');
    topo.hidden = !!e.pilhas;
    pilhas.hidden = !e.pilhas;
    if (e.pilhas) {
      const { escolha } = this;
      const passando = this.minhaVez && e.comprou === lado && !escolha;
      troca(
        pilhas,
        e.pilhas
          .map((p, n) => {
            const alvo = p.acesa && (passando || (escolha?.falta[0] === 'pilha' && combina(escolha.c, p.topo, p.cor)));
            const barras = [1, 2, 3, 4, 5, 6].map((q) => `<s class="${p.carga >= q ? 'on' : ''}"></s>`).join('');
            return `<button type="button" class="un-pilha ${p.acesa ? 'acesa' : ''} ${alvo ? 'alvo' : ''}" data-pilha="${n}" data-luz="${luz(p.carga)}" ${alvo ? '' : 'disabled'} aria-label="Pilha ${n + 1}: ${nomeDaCarta(p.topo)}${p.acesa ? ', acesa' : ''}"><span class="un-carta">${cartaUno(p.topo)}</span>${p.cor === '*' ? '<em>qualquer uma</em>' : ''}<span class="un-carga">${barras}</span></button>`;
          })
          .join(''),
      );
    } else if (e.topo) troca(topo, this.pilha.map(({ c, cor, n }) => `<span style="rotate:${torto(n)}deg;translate:${torto(n + 3, 7)}px ${torto(n + 5, 5)}px">${cartaUno(c, this.pintura(c, cor))}</span>`).join(''));
    const montinho = this.q('.un-montinho');
    montinho.hidden = !e.montinho;
    if (e.montinho) troca(montinho, `<span class="un-carta">${cartaUno(e.montinho.topo)}</span><b style="--c:${CORES[e.montinho.cor]}">${e.montinho.n}</b>`);

    const ac = this.q('.un-acum');
    ac.hidden = !e.acum && !(e.pilhas && jogando);
    ac.textContent = e.pilhas ? `multa ${e.multa}` : e.ateCor ? 'até a cor' : e.ateSair ? 'até sair' : modo.lancador ? `${e.acum}×` : `+${e.acum}`;
  }

  // O que todo mundo olha junto: a roda, a mão aberta, a guerra e a prenda.
  mostrarCena() {
    const { e } = this;
    const tipo = e.pede?.tipo;
    const roda = tipo === 'roda' || tipo === 'girando';
    this.q('.un-roda').hidden = !roda;
    const girar = this.q('.un-roda button');
    girar.hidden = this.pedido !== 'roda';
    let visto = '';
    if (e.mostra?.mao) visto = `<strong>${e.mostra.i === this.lado ? 'Todo mundo está vendo a sua mão' : `A mão de ${limpo(this.nome(e.mostra.i))}`}</strong><div class="un-aberta" style="--n:${e.mostra.mao.length}">${e.mostra.mao.map((c) => `<span>${cartaUno(c)}</span>`).join('')}</div>`;
    else if (e.mostra?.guerra) visto = `<strong>Guerra!</strong><div class="un-guerra">${e.mostra.guerra.map(([i, c]) => `<span class="${i === e.mostra.venceu ? 'venceu' : ''}">${cartaUno(c)}<small>${limpo(this.nome(i))}</small></span>`).join('')}</div>`;
    else if (e.pede?.texto && !this.pedido) visto = `<strong>${tipo === 'prenda' ? 'A prenda' : `${limpo(this.nome(e.pede.i))} está pagando a prenda`}</strong><p>${limpo(e.pede.texto)}</p>`;
    troca(this.q('.un-visto'), visto);
    this.q('.un-cena').hidden = !roda && !visto;
  }

  // A janelinha em cima da mesa, quando sou eu que preciso escolher alguma coisa.
  pergunta() {
    const { e, escolha, pedido } = this;
    const cores = () => `<div>${coresDe(e).map((k) => `<button type="button" data-cor-nova="${k}" style="--c:${CORES[k]}">${NOMES_CORES[k]}</button>`).join('')}</div>`;
    const gente = (menos = []) =>
      `<div class="un-gente">${this.outros()
        .filter((i) => !menos.includes(i))
        .map((i) => `<button type="button" data-alvo="${i}" style="--c:${limpo(e.j[i].cor)}"><b>${limpo(e.j[i].nome)}</b><small>${e.qtd[i]} ${e.qtd[i] === 1 ? 'carta' : 'cartas'}</small></button>`)
        .join('')}</div>`;
    const janela = (titulo, texto, corpo, volta = false) => `<span><strong>${titulo}</strong><small>${texto}</small></span>${volta ? '<button class="btn secondary small" type="button" data-desiste>Voltar</button>' : ''}${corpo}`;
    const duas = (sim, nao) => `<div><button class="btn" type="button" data-r="sim">${sim}</button><button class="btn secondary" type="button" data-r="nao">${nao}</button></div>`;
    if (escolha) {
      const [falta] = escolha.falta;
      const v = valorDe(escolha.c);
      if (falta === 'cor') {
        const blefe = this.modo.desafio?.includes(v) && this.mao.some((x, k) => k !== escolha.k && x[0] === e.cor);
        const n = { '+4': 'compra 4', '+2': 'compra 2', '+C': 'compra até a cor' }[v];
        return janela('Qual cor agora?', blefe ? `Você tem carta da cor da mesa (${NOMES_CORES[e.cor]}): é blefe. Se desafiarem, você ${n}.` : '', cores(), true);
      }
      if (falta === 'alvo') return janela(v === 'E' ? 'Quem vai para o elo?' : v === 'A2' ? 'Quem compra duas?' : 'Trocar de mão com quem?', v === 'E' ? 'Quando um dos dois comprar, o outro compra igual.' : '', gente(), true);
      if (falta === 'alvo2') return janela('E quem mais?', `Preso com ${limpo(this.nome(escolha.o.alvo))}.`, gente([escolha.o.alvo]), true);
      return '';
    }
    const { pede } = e;
    if (pedido === 'cor') return janela('Roleta: escolha uma cor', 'Você compra até ela aparecer. Coringa não conta.', cores());
    if (pedido === 'aponta') return janela('Aponte para alguém', 'Todos apontam ao mesmo tempo. Cada dedo é uma carta para quem foi apontado.', gente());
    if (pedido === 'presente') return janela('Estourou!', `Quem leva ${pede.n === 1 ? 'a carta' : `as ${pede.n} cartas`} no seu lugar?`, gente());
    if (pedido === 'tapa') return `<div><button type="button" class="un-tapa" data-r="sim">TAPA!</button></div>`;
    if (pedido === 'grito') return `<div><button type="button" class="un-tapa" data-r="sim">UNO SPIN!</button></div>`;
    if (pedido === 'prenda') return janela('Uma prenda para você', limpo(pede.texto), duas('Vou pagar', 'Comprar 2'));
    if (pedido === 'julga') return pede.i === this.lado ? janela('Pague a prenda!', limpo(pede.texto), duas('Paguei', 'Desisto, compro 2')) : janela(`${limpo(this.nome(pede.i))} pagou a prenda?`, limpo(pede.texto), duas('Valeu!', 'Não valeu'));
    return '';
  }

  recado() {
    const { e, lado, modo } = this;
    const nome = (i) => (this.nome(i) === 'Você' ? 'você' : this.nome(i));
    if (e.fase === 'fim') {
      const donos = [e.venceu].flat();
      const total = Math.max(...donos.map((i) => e.j[i]?.pontos || 0));
      const conta = ` As cartas que sobraram valem ${numero(e.ganhou)} ${e.ganhou === 1 ? 'ponto' : 'pontos'}${total >= metaDe(e.modo) ? `: passou de ${numero(metaDe(e.modo))} e levou a mesa!` : '.'}`;
      const nomes = juntar(donos.map((i) => this.nome(i)));
      return (donos.length > 1 ? `${nomes} ganharam!` : donos[0] === lado ? 'Você ganhou!' : `${nomes} ganhou.`) + conta;
    }
    if (e.fase === 'mesa') {
      const n = e.j.filter(Boolean).length;
      if (modo.duplas) return `${modo.tem} Joga-se em quatro ou em seis.`;
      return lado < 0 ? modo.tem : `${modo.tem} ${n > 1 ? `${n} na mesa.` : 'Sozinho, você joga com três pinguins.'}`;
    }
    if (lado >= 0 && e.falta === lado) return 'Rápido, grite UNO!';
    if (e.pede) return this.recadoDoPedido(nome);
    if (this.escolha?.falta[0] === 'pilha') return 'Em qual pilha? Quanto mais cheia, mais fácil estourar.';
    if (lado >= 0 && e.fora[lado]) return modo.duplas ? 'Você zerou. Agora falta o seu parceiro.' : 'Você juntou 25 cartas e está fora. Dá para assistir até o fim.';
    const cor = modo.semCor ? '' : NOMES_CORES[e.cor];
    const dele = nome(e.abriu?.i);
    const abriu = e.abriu ? `A primeira carta ${{ P: `pulou ${dele}`, I: 'inverteu o sentido', '+2': `deu duas cartas a ${dele}` }[e.abriu.v]}. ` : '';
    const cortar = lado >= 0 && this.mao.some((c) => corta(c, e, lado)) ? ' Você tem a carta igual: jogue agora e corte a vez!' : '';
    const quanto = e.ateCor ? `até sair ${cor}` : e.ateSair ? 'até sair alguma coisa' : modo.lancador ? `${e.acum} vezes` : e.acum;
    const verbo = modo.lancador ? 'aperta o lançador' : 'compra';
    if (!this.minhaVez) {
      const quem = this.nome(e.vez);
      if (e.desafio) return `${quem} levou ${e.ateCor ? 'a carta de comprar até a cor' : `+${e.acum}`}: vai comprar ou desafiar?`;
      if (e.acum && !modo.empilha) return `${quem} ${verbo} ${quanto} e perde a vez.`;
      if (e.acum) return `${quem} responde ou compra ${e.acum}.`;
      if (e.montinho) return `Montinho de ${NOMES_CORES[e.montinho.cor]}: ${quem} põe mais uma ou leva tudo.`;
      if (e.equipe >= 0) return `${nome(e.equipe) === 'você' ? 'Você' : this.nome(e.equipe)} chamou ${quem}, que precisa ter ${cor}.`;
      return `${abriu}Vez de ${quem}.${cor ? ` A cor é ${cor}.` : ''}${cortar}`;
    }
    if (e.desafio) {
      const quem = this.nome(e.desafio.de);
      return `${quem} jogou uma carta que só vale para quem não tem ${NOMES_CORES[e.desafio.cor]}. Desafie se achar que é blefe: acertou, ${quem} compra; errou, você compra e leva mais duas.`;
    }
    const serve = this.mao.some((_, k) => this.serve(k));
    if (e.acum && !modo.empilha) return `Você ${verbo} ${quanto} e perde a vez.`;
    if (e.acum) return serve ? `Vêm ${e.acum} cartas para você: responda com outra de comprar ou pegue do monte.` : `Pegue ${e.acum} cartas do monte.`;
    if (e.montinho) return serve ? `Montinho de ${NOMES_CORES[e.montinho.cor]}: jogue essa cor ou um coringa, ou leve as ${e.montinho.n}.` : `Você não tem ${NOMES_CORES[e.montinho.cor]}: o montinho é seu.`;
    if (e.equipe >= 0) return `${this.nome(e.equipe)} chamou você: jogue uma carta que sirva.`;
    if (e.comprou === lado) {
      if (e.pilhas) return serve ? 'A que veio serve. Jogue, ou toque numa pilha acesa para passar.' : 'Não serve. Toque numa pilha acesa para passar a vez.';
      return modo.ateServir ? 'Esta serve. Jogue!' : 'A carta que você comprou serve. Jogar ou passar?';
    }
    if (e.pilhas) return serve ? 'Sua vez: jogue numa pilha acesa.' : 'Nenhuma serve nas pilhas acesas: compre do monte.';
    if (modo.semCor) return 'Sua vez: qualquer carta serve.';
    if (!serve) return `${abriu}${modo.lancador ? 'Nenhuma serve: aperte o lançador e reze.' : modo.ateServir ? 'Nenhuma serve: compre até vir uma.' : 'Nenhuma serve: compre do monte.'}`;
    return `${abriu}Sua vez: ${cor}${coringa(e.topo) ? '' : ehNumero(e.topo) ? ` ou ${valorDe(e.topo)}` : ' ou o mesmo símbolo'}.`;
  }

  recadoDoPedido(nome) {
    const { e, pedido } = this;
    const { tipo, quem } = e.pede;
    const faltam = juntar(quem.map((i) => this.nome(i)));
    if (pedido) {
      return {
        cor: 'Escolha a cor da roleta.', carta: { numero: 'Escolha um número: saem todas as cartas iguais a ele.', cor: 'Escolha uma cor: sai tudo o que você tem dela.', uma: 'Você foi mais rápido! Escolha uma carta para jogar fora.' }[e.pede.para],
        duas: `Quase UNO! Escolha as duas cartas que ficam${this.marcadas.length ? ' (falta uma)' : ''}.`, passa: 'Escolha uma carta para passar ao seu parceiro.', mais: 'Pode ir mais uma da mesma cor por cima.', tapa: 'Bata na mesa! O último compra duas.', grito: 'Grite primeiro para jogar uma carta fora!',
        aponta: 'Para quem você aponta?', presente: 'Dê a multa de presente.', prenda: 'Pagar a prenda ou comprar duas? Quem paga joga normalmente.', julga: 'Quem não paga a prenda compra duas e perde a vez.', roda: 'Gire a roda!',
      }[tipo];
    }
    const vez = this.nome(e.vez);
    return {
      cor: `${faltam} escolhe a cor da roleta.`, carta: `${faltam} escolhe o que jogar fora.`, duas: `${faltam} vai ficar só com duas cartas.`, passa: `Esperando ${nome(quem[0])}${quem.length > 1 ? ' e mais gente' : ''} passar uma carta.`, mais: `${faltam} pode jogar mais uma da mesma cor.`,
      tapa: `Falta bater: ${faltam}.`, grito: 'Quem grita primeiro?', aponta: `Falta apontar: ${faltam}.`, presente: `${faltam} escolhe quem leva a multa.`, prenda: `${faltam}: pagar a prenda ou comprar duas?`, cumpre: `${this.nome(e.pede.i)} está pagando a prenda.`,
      julga: e.pede.i === this.lado ? 'Pague a prenda! Os outros dizem se valeu.' : `${this.nome(e.pede.i)} está pagando a prenda. Falta julgar: ${faltam}.`, roda: `${vez === 'Você' ? 'Você vai' : `${vez} vai`} girar a roda.`, girando: 'Girando…', mostra: e.mostra?.guerra ? `O maior número é de ${nome(e.mostra.venceu)}, e a carta sai.` : 'Olhem bem!',
    }[tipo] || '';
  }
}
