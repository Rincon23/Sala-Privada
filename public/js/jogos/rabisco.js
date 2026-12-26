// Ateliê: Rabisco. Escolhe-se um tópico; a cada vez um desenha uma palavra dele e os outros adivinham.
// Fora do jogo, a tela do cavalete é de todo mundo. Sozinho, quem desenha é o Pinguim.
import { icon } from '../icons.js';
import { bip, el, limpo, podio } from './comum.js';
import { A, L, Prancheta, caixaDeFerramentas } from './prancheta.js';

const TOTAL = { escolhendo: 12_000, valendo: 90_000 };

// Um desenho pequeno, em SVG, para os cartões dos tópicos.
const miniatura = (tracos) =>
  `<svg viewBox="0 0 1000 750" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="scale(1 0.75)">${tracos.map((t) => `<polyline points="${t.pts.join(' ')}" stroke="${t.cor}" stroke-width="${t.larg * 2.1}"/>`).join('')}</g></svg>`;

export class Rabisco extends Prancheta {
  constructor(casa) {
    super(casa);
    this.e = { fase: 'livre', topico: null, modo: 'gente', quem: null, nome: '', dica: '', dicas: 0, ate: 0, meta: 60, pontos: {}, palpites: [], acertos: [], revelada: null };
    this.topicos = [];
    this.opcoes = null;
    this.palavra = '';
    this.vista = 'topicos'; // fora do jogo: os cartões ou a tela livre
    this.modo = 'gente';
    this.peca = el('<div class="rb-peca"><canvas width="720" height="540"></canvas><span class="rb-faixa" hidden></span></div>');
    this.painel = el(`<div class="rb">
      <div class="rb-escolha"></div>
      <div class="rb-jogo">
        <aside class="rb-lado"><ol class="rb-pontos"></ol><ul class="rb-palpites" aria-live="polite"></ul></aside>
        <div class="rb-meio">
          <div class="rb-topo"><p class="rb-recado" role="status"></p><span class="rb-tempo" hidden></span></div>
          <div class="rb-folha"><canvas width="${L}" height="${A}" aria-label="Tela de desenho"></canvas><div class="rb-relogio"><i></i></div><div class="rb-aviso" hidden></div></div>
          ${caixaDeFerramentas}
          <form class="rb-palpite" hidden><input class="input" maxlength="40" placeholder="O que é isso?" autocomplete="off" enterkeyhint="send" aria-label="Seu palpite"><button class="btn" type="submit">Chutar</button></form>
        </div>
      </div>
      <div class="jogo-botoes rb-pe"><button class="btn" type="button" data-v="topicos">Escolher um tópico e jogar</button><button class="btn small secondary" type="button" data-a="dica">Dar uma dica</button><button class="btn small secondary" type="button" data-a="pular">Pular este</button><button class="btn small secondary" type="button" data-a="parar">Parar o jogo</button></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.tela = this.q('canvas').getContext('2d', { willReadFrequently: true });
    this.copia = this.peca.querySelector('canvas').getContext('2d');
    this.painel.addEventListener('click', (e) => this.clicar(e.target.closest('button')));
    this.q('.rb-palpite').addEventListener('submit', (e) => {
      e.preventDefault();
      const campo = this.q('.rb-palpite input');
      if (campo.value.trim()) casa.jogar('palpite', { texto: campo.value });
      campo.value = '';
    });
    this.desenhar(this.q('canvas'));
    this.refazer();
    this.ferramentas();
    this.mostrar();
  }

  clicar(b) {
    if (!b || b.disabled) return;
    const { a, v, topico, modo, i } = b.dataset;
    if (this.escolherFerramenta(b)) return;
    if (v) this.vista = v;
    else if (modo) this.modo = modo;
    else if (i) {
      this.opcoes = null;
      this.casa.jogar('escolher', { i: Number(i) });
    } else if (topico) {
      this.vista = 'livre'; // quando o jogo parar, volta para a tela
      this.casa.jogar('comecar', { topico, modo: this.casa.gente().length < 2 ? 'pinguim' : this.modo });
    } else if (a) this.casa.jogar(a);
    if (v || modo) this.mostrar();
  }

  get minhaVez() {
    return this.e.quem === this.casa.eu()?.id;
  }

  get desenho() {
    return this.e.fase === 'livre' || (this.e.fase === 'valendo' && this.minhaVez);
  }

  receber(msg) {
    if (msg.topicos) this.topicos = msg.topicos;
    if (msg.tracos) {
      this.tracos = msg.tracos;
      this.refazer();
    }
    if (msg.ev === 'traco') {
      let t = msg.forma ? null : this.tracos.findLast((x) => x.id === msg.id && x.de === msg.de);
      const antes = t ? t.pts.length / 2 : 0;
      if (t) t.pts.push(...msg.pts);
      else this.tracos.push((t = { id: msg.id, de: msg.de, cor: msg.cor, larg: msg.larg, forma: msg.forma, pts: [...msg.pts] }));
      this.riscar(t, antes);
      this.chegou = true;
    } else if (msg.ev === 'desfazer') {
      this.tracos = this.tracos.filter((t) => !(t.id === msg.id && t.de === msg.de));
      this.refazer();
    } else if (msg.ev === 'limpar') {
      this.tracos = [];
      this.refazer();
    } else if (msg.ev === 'palavra') {
      this.palavra = msg.palavra;
      this.opcoes = null;
      this.mostrar();
    } else if (msg.ev === 'opcoes') {
      this.opcoes = msg.opcoes;
      this.mostrar();
      if (!this.casa.aberto()) this.casa.aviso('Sua vez de desenhar!', 'Escolher a palavra');
    } else if (msg.ev === 'perto') this.avisar(`“${msg.texto}” está bem perto!`);
    else if (msg.ev === 'acertou') {
      const meu = msg.id === this.casa.eu()?.id;
      (meu ? [659, 784, 1047] : [587, 784]).forEach((f, i) => bip(this.casa.som(), f, 0.16, { tipo: 'triangle', vol: meu ? 0.1 : 0.06, atraso: i * 0.08 }));
      if (meu) this.casa.festejar();
    }
    if (msg.estado) {
      const antes = this.e;
      this.e = msg.estado;
      const comecou = antes.fase === 'livre' || antes.fase === 'podio';
      if (this.recebeu && comecou && this.e.fase !== 'livre' && !this.minhaVez && !this.casa.aberto()) this.casa.aviso(`Começou um Rabisco: ${this.nomeDoTopico()}`, 'Adivinhar');
      if (this.e.fase !== 'escolhendo') this.opcoes = null;
      if (this.e.fase !== antes.fase) this.avisar('');
      if (this.recebeu && this.e.fase === 'podio' && antes.fase !== 'podio') this.casa.festejar();
      this.recebeu = true;
      this.mostrar();
    }
  }

  nomeDoTopico() {
    return this.topicos.find((t) => t.id === this.e.topico)?.nome || '';
  }

  avisar(texto) {
    const a = this.q('.rb-aviso');
    a.hidden = !texto;
    a.textContent = texto;
    clearTimeout(this.some);
    if (texto) this.some = setTimeout(() => (a.hidden = true), 2600);
  }

  resumo() {
    const { fase, quem, nome } = this.e;
    if (fase === 'livre') return '';
    if (fase === 'podio') return 'fim de jogo';
    return this.minhaVez ? 'você desenha' : quem === 'pinguim' ? 'o que é isso?' : `${nome} ${fase === 'escolhendo' ? 'vai desenhar' : 'está desenhando'}`;
  }

  mostrar() {
    const { fase, quem, nome, dica, revelada, pontos, acertos } = this.e;
    const livre = fase === 'livre';
    const eu = this.minhaVez;
    const cheio = (livre && this.vista === 'topicos') || fase === 'podio';
    this.painel.dataset.fase = fase;
    this.q('.rb-escolha').hidden = !cheio;
    this.q('.rb-jogo').hidden = cheio;
    if (cheio) this.q('.rb-escolha').innerHTML = (fase === 'podio' ? podio(Object.entries(pontos).map(([id, p]) => ({ ...p, nome: id === this.casa.eu()?.id ? 'Você' : p.nome }))) : '') + this.cartoes();
    const letras = `<span class="rb-dica" aria-label="${dica.replace(/[^_]/g, '').length} letras faltando">${dica.split(' ').map((p) => `<span>${[...p].map((l) => `<i${l === '-' ? ' class="traco"' : ''}>${l === '_' ? '' : limpo(l)}</i>`).join('')}</span>`).join('')}</span>`;
    const dono = quem === 'pinguim' ? 'O Pinguim' : limpo(nome);
    const recado = livre
      ? 'Tela livre: todo mundo do ateliê vê o que você desenha.'
      : fase === 'fim'
        ? `${acertos.length ? '' : 'Ninguém acertou. '}Era <b class="rb-palavra">${limpo(revelada)}</b>`
        : fase === 'escolhendo'
          ? eu
            ? 'Escolha o que desenhar:'
            : `<b>${dono}</b> está escolhendo a palavra…`
          : eu
            ? `Desenhe: <b class="rb-palavra">${limpo(this.palavra)}</b>`
            : letras;
    this.q('.rb-recado').innerHTML = recado;
    const escolher = fase === 'escolhendo' && eu && this.opcoes;
    const folha = this.q('.rb-folha');
    let op = this.q('.rb-opcoes');
    if (!escolher) op?.remove();
    else if (!op) {
      op = el(`<div class="rb-opcoes">${this.opcoes.map((o, i) => `<button class="btn" type="button" data-i="${i}">${limpo(o)}</button>`).join('')}</div>`);
      folha.append(op);
    }
    this.q('.rb-lado').hidden = livre;
    this.q('.rb-jogo').classList.toggle('solta', livre);
    this.q('.rb-ferramentas').hidden = !this.desenho;
    folha.classList.toggle('pode', this.desenho);
    const euAcertei = acertos.some((a) => a.id === this.casa.eu()?.id);
    const palpita = fase === 'valendo' && !eu;
    const campo = this.q('.rb-palpite input');
    const estava = !this.q('.rb-palpite').hidden && !campo.disabled;
    this.q('.rb-palpite').hidden = !palpita;
    campo.disabled = euAcertei;
    campo.placeholder = euAcertei ? 'Você acertou! Agora é só esperar os outros.' : 'O que é isso?';
    this.q('.rb-palpite button').disabled = euAcertei;
    if (palpita && !euAcertei && !estava && this.casa.aberto() && matchMedia('(hover: hover)').matches) setTimeout(() => campo.focus({ preventScroll: true }));
    this.q('.rb-tempo').hidden = livre;
    this.mostrarLado();
    const botao = (sel, on) => (this.q(`.rb-pe ${sel}`).hidden = !on);
    botao('[data-v]', livre && this.vista !== 'topicos');
    botao('[data-a="dica"]', fase === 'valendo' && eu && this.e.dicas < 3);
    botao('[data-a="pular"]', fase === 'valendo' && (eu || quem === 'pinguim'));
    botao('[data-a="parar"]', !livre && fase !== 'podio');
    const faixa = this.peca.querySelector('.rb-faixa');
    faixa.hidden = livre || fase === 'podio';
    faixa.innerHTML = fase === 'fim' ? `Era <b>${limpo(revelada)}</b>` : fase === 'escolhendo' ? `${eu ? 'Sua vez!' : `Vez de ${dono}`}` : eu ? `Desenhe: <b>${limpo(this.palavra)}</b>` : letras;
    this.casa.mudou();
  }

  // Os tópicos. Sozinho, só dá para jogar os que o Pinguim sabe desenhar.
  cartoes() {
    const so = this.casa.gente().length < 2;
    const pinguim = so || this.modo === 'pinguim';
    return `<div class="rb-cabeca"><p>${so ? 'Você está só: o Pinguim desenha e você adivinha. Escolha um tópico.' : 'Escolha um tópico. Cada um desenha na sua vez, e quem adivinhar antes ganha mais.'}</p>
      ${so ? '' : `<div class="rb-modo" role="group" aria-label="Quem desenha"><button type="button" class="chip-btn" data-modo="gente" aria-pressed="${!pinguim}">A gente desenha</button><button type="button" class="chip-btn" data-modo="pinguim" aria-pressed="${pinguim}">O Pinguim desenha</button></div>`}</div>
      <div class="rb-topicos">${this.topicos
        .map((t) => {
          const nao = pinguim && !t.pinguim;
          return `<button type="button" data-topico="${t.id}" ${nao ? 'disabled' : ''}>${miniatura(t.tracos)}<b>${limpo(t.nome)}</b><small>${nao ? 'só com mais gente' : pinguim ? 'com o Pinguim' : `${t.n} palavras`}</small></button>`;
        })
        .join('')}</div>
      <button class="btn secondary rb-solta" type="button" data-v="livre">Só desenhar, sem jogo</button>`;
  }

  mostrarLado() {
    const { quem, pontos, acertos, palpites, meta } = this.e;
    const meu = this.casa.eu()?.id;
    const lista = Object.entries(pontos).sort(([, a], [, b]) => b.n - a.n);
    this.q('.rb-pontos').innerHTML = lista
      .map(([id, p]) => {
        const acerto = acertos.find((a) => a.id === id);
        return `<li style="--c:${limpo(p.cor)}" class="${id === quem ? 'desenha' : acerto ? 'acertou' : ''}"><span>${limpo(id === meu ? 'Você' : p.nome)}</span>${id === quem ? icon('lapis') : acerto ? `<em>+${acerto.pts}</em>` : ''}<b>${p.n}</b><i style="width:${Math.min(100, (p.n / meta) * 100)}%"></i></li>`;
      })
      .join('');
    const caixa = this.q('.rb-palpites');
    caixa.innerHTML = palpites.map((p) => (p.certo ? `<li class="certo"><b>${limpo(p.nome)}</b> acertou!</li>` : `<li style="--c:${limpo(p.cor)}"><b>${limpo(p.nome)}</b> ${limpo(p.texto)}</li>`)).join('');
    caixa.scrollTop = caixa.scrollHeight;
  }

  quadro() {
    if (this.copiar) {
      this.copiar = false;
      this.copia.drawImage(this.tela.canvas, 0, 0, 720, 540);
    }
    const { fase, ate } = this.e;
    if (fase === 'livre' || fase === 'podio') return;
    const resta = Math.max(0, ate - this.casa.agora());
    this.q('.rb-relogio i').style.transform = `scaleX(${fase === 'fim' ? 0 : Math.min(1, resta / TOTAL[fase])})`;
    const s = Math.ceil(resta / 1000);
    if (s === this.seg) return;
    this.seg = s;
    this.q('.rb-tempo').textContent = s;
    this.q('.rb-folha').classList.toggle('acabando', s <= 15 && fase === 'valendo');
  }

  // Chegou ou saiu alguém do cômodo.
  gente() {
    this.mostrar();
  }

  aoAbrir() {
    this.mostrar();
    if (!this.q('.rb-palpite').hidden && matchMedia('(hover: hover)').matches) this.q('.rb-palpite input').focus({ preventScroll: true });
  }
}
