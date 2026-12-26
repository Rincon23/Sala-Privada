// Salão: Sintonia. O mostrador, a pista e o ponteiro que todo mundo mexe junto. O alvo fica no servidor até a
// hora de revelar; antes disso só chega para quem dá a pista.
import { icon } from '../icons.js';
import { bip, el, juntar, limpo, troca } from './comum.js';
import { SINTONIA } from './regras.js';

const CORES = { 2: '#f0b93a', 3: '#f28c28', 4: '#e5484d' };
const [CX, CY, R] = [100, 100, 92];
// De 0 (tudo à esquerda) a 100 (tudo à direita), no meio círculo.
const ponto = (v, r) => {
  const a = Math.PI * (1 - v / 100);
  return [CX + Math.cos(a) * r, CY - Math.sin(a) * r].map((x) => x.toFixed(2));
};
const fatia = (a, b, cor) => {
  const [x0, x1] = [Math.max(0, a), Math.min(100, b)];
  return `<path d="M${CX} ${CY}L${ponto(x0, R)}A${R} ${R} 0 0 1 ${ponto(x1, R)}Z" fill="${cor}"/>`;
};
const mostrador = () => `<svg class="si-disco" viewBox="0 0 200 106" aria-hidden="true">
  <path class="si-fundo" d="M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX + R} ${CY}Z"/><g class="si-alvo"></g>
  ${Array.from({ length: 21 }, (_, i) => `<path class="si-risco" d="M${ponto(i * 5, R)}L${ponto(i * 5, i % 5 ? R - 3 : R - 6)}"/>`).join('')}
  <g class="si-ponteiro"><path d="M98.6 ${CY}L99.4 14h1.2L101.4 ${CY}Z"/><circle cx="${CX}" cy="${CY}" r="9"/></g></svg>`;

export class Sintonia {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', n: 0, quem: null, nome: '', lados: ['', ''], pista: '', pos: 50, prontos: [], alvo: null, pts: 0, soma: 0, ate: 0, recorde: null };
    this.segredo = null;
    this.pos = this.vista = 50; // onde o ponteiro está e onde ele aparece (que vai atrás)
    this.peca = el(`<div class="si-peca">${mostrador()}<span class="si-legenda"></span></div>`);
    this.painel = el(`<div class="si">
      <div class="si-topo"></div>
      <div class="si-mesa" tabindex="0" role="slider" aria-label="Ponteiro" aria-valuemin="0" aria-valuemax="100">${mostrador()}<div class="si-lados"><b></b><b></b></div></div>
      <div class="si-relogio rb-relogio"><i></i></div>
      <div class="si-recado" role="status"></div>
      <form class="si-pista" hidden><input class="input" maxlength="60" placeholder="Sua pista" aria-label="Sua pista" autocomplete="off" enterkeyhint="send"><button class="btn" type="submit">Dar a pista</button></form>
      <div class="jogo-botoes ms-botoes"></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.painel.addEventListener('click', (e) => {
      const { a } = e.target.closest('button')?.dataset || {};
      if (a) casa.jogar(a, { n: this.e.n });
    });
    this.q('.si-pista').addEventListener('submit', (e) => {
      e.preventDefault();
      const campo = this.q('.si-pista input');
      if (campo.value.trim()) casa.jogar('pista', { texto: campo.value });
      campo.value = '';
    });
    this.arrastar();
    this.mostrar();
  }

  get minha() {
    return this.e.quem === this.casa.eu()?.id;
  }

  get mexe() {
    return this.e.fase === 'ajuste' && !this.minha;
  }

  arrastar() {
    const mesa = this.q('.si-mesa');
    let dedo = null;
    const ir = (e) => {
      const r = this.q('.si-disco').getBoundingClientRect();
      const [x, y] = [e.clientX - r.left - r.width / 2, r.top + (r.height * CY) / 106 - e.clientY];
      if (Math.hypot(x, y) < 12) return; // em cima do pino qualquer tremida viraria meia volta
      this.mover((1 - Math.atan2(Math.max(0, y), x) / Math.PI) * 100);
    };
    mesa.addEventListener('pointerdown', (e) => {
      if (!this.mexe || e.button) return;
      e.preventDefault();
      mesa.setPointerCapture?.(e.pointerId);
      dedo = e.pointerId;
      ir(e);
    });
    mesa.addEventListener('pointermove', (e) => e.pointerId === dedo && ir(e));
    const solta = (e) => {
      if (e.pointerId !== dedo) return;
      dedo = null;
      this.mandar();
    };
    mesa.addEventListener('pointerup', solta);
    mesa.addEventListener('pointercancel', solta);
  }

  mover(v) {
    if (!this.mexe) return;
    this.pos = Math.max(0, Math.min(100, v));
    if (performance.now() - (this.mandou || 0) > 70) this.mandar();
    else this.espera ??= setTimeout(() => this.mandar(), 80);
  }

  mandar() {
    clearTimeout(this.espera);
    this.espera = null;
    this.mandou = performance.now();
    if (this.mexe) this.casa.jogar('mover', { pos: this.pos });
  }

  tecla(e, desceu) {
    const lado = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!lado || !this.mexe) return false;
    if (desceu) this.mover(this.pos + lado * (e.shiftKey ? 0.5 : 2));
    return true;
  }

  receber(msg) {
    if (msg.ev === 'alvo') this.segredo = msg.alvo;
    if (msg.ev === 'pos') {
      this.pos = msg.pos;
      return;
    }
    if (msg.estado) {
      const antes = this.e;
      this.e = msg.estado;
      if (this.e.quem !== antes.quem || this.e.fase === 'mesa') this.segredo = null;
      // Enquanto eu arrasto, quem manda no ponteiro é a minha mão.
      if (!(this.mexe && antes.fase === 'ajuste')) this.pos = this.e.pos;
      if (this.recebeu && antes.fase !== this.e.fase) this.anunciar(antes);
      this.recebeu = true;
    }
    this.mostrar();
  }

  anunciar(antes) {
    const { fase, pts, n, nome, bateu } = this.e;
    const notas = (l) => l.forEach((f, i) => bip(this.casa.som(), f, 0.18, { tipo: 'triangle', vol: 0.09, atraso: i * 0.09 }));
    if (fase === 'pista' && this.minha && !this.casa.aberto()) this.casa.aviso('Sintonia: é a sua vez de dar a pista!', 'Ver o alvo');
    else if (fase === 'pista' && n === 1 && antes.fase !== 'pista' && !this.casa.aberto()) this.casa.aviso(`Começou um Sintonia. ${nome} dá a primeira pista.`, 'Jogar');
    if (fase === 'ajuste') notas([523, 784]);
    if (fase === 'revelada') notas(pts === 4 ? [523, 659, 784, 1047] : pts ? [523, 659] : [330, 247]);
    if ((fase === 'revelada' && pts === 4) || (fase === 'fim' && bateu)) this.casa.festejar();
  }

  resumo() {
    const { fase, n, nome, soma } = this.e;
    if (fase === 'mesa') return '';
    if (fase === 'fim') return `${soma} de ${SINTONIA.rodadas * 4} pontos`;
    if (fase === 'pista') return this.minha ? 'dê a sua pista!' : `${nome} pensa na pista`;
    return `rodada ${n} de ${SINTONIA.rodadas}`;
  }

  mostrar() {
    const { fase, n, nome, cor, lados, pista, prontos, pts, soma, recorde, bateu, trocou } = this.e;
    const so = this.casa.gente().length < 2;
    const minha = this.minha;
    const parado = fase === 'mesa' || fase === 'fim';
    const eu = this.casa.eu()?.id;
    this.painel.dataset.fase = fase;
    troca(this.q('.si-topo'), parado ? '' : `<span>Rodada <b>${n}</b> de ${SINTONIA.rodadas}</span><span style="--c:${limpo(cor)}">${icon('users')}${minha ? 'Você dá a pista' : `${limpo(nome)} dá a pista`}</span><span><b>${soma}</b> ${soma === 1 ? 'ponto' : 'pontos'}</span>`);
    const [a, b] = parado ? ['Frio', 'Quente'] : lados;
    const [ea, eb] = this.painel.querySelectorAll('.si-lados b');
    [ea.textContent, eb.textContent] = [a, b];
    const alvo = fase === 'revelada' ? this.e.alvo : minha && (fase === 'pista' || fase === 'ajuste') ? this.segredo : null;
    const desenho = alvo === null ? '' : SINTONIA.faixas.map(([meia, p]) => fatia(alvo - meia, alvo + meia, CORES[p])).join('');
    troca(this.q('.si-alvo'), desenho);
    // Na casa todo mundo vê o mostrador: o alvo só aparece ali depois de revelado.
    troca(this.peca.querySelector('.si-alvo'), fase === 'revelada' ? desenho : '');
    this.peca.querySelector('.si-legenda').textContent = parado ? 'Sintonia' : pista || `${a} ou ${b}?`;
    const mesa = this.q('.si-mesa');
    mesa.classList.toggle('mexe', this.mexe);
    mesa.setAttribute('aria-valuenow', Math.round(this.pos));
    mesa.setAttribute('aria-valuetext', `Entre ${a} e ${b}`);
    const outros = this.casa.gente().filter((p) => p.id !== this.e.quem).length;
    const nota = { 4: 'Na mosca! 4 pontos', 3: 'Quase no centro: 3 pontos', 2: 'Pegou de raspão: 2 pontos', 0: 'Passou longe: nenhum ponto' };
    const total = SINTONIA.rodadas * 4;
    const recado = {
      mesa: `<p>Uma pessoa vê onde está o alvo e dá uma pista. Os outros conversam e põem o ponteiro no lugar. São ${SINTONIA.rodadas} rodadas, todo mundo do mesmo lado.</p>${so ? '<p>Precisa de pelo menos duas pessoas: toque o sino para chamar alguém.</p>' : ''}`,
      pista: minha ? `<p>O alvo está no colorido. Pense em algo que fique bem ali, entre <b>${limpo(a)}</b> e <b>${limpo(b)}</b>, e escreva a pista.</p>` : `<p><b>${limpo(nome)}</b> está vendo o alvo e pensando numa pista…</p>`,
      ajuste: `<p class="si-dica">“${limpo(pista)}”</p><p>${minha ? 'Agora não dê bandeira: deixe eles discutirem.' : 'Conversem e arrastem o ponteiro para onde essa pista fica.'}${prontos.length ? ` <b>${prontos.length} de ${Math.floor(outros / 2) + 1}</b> para fechar.` : ''}</p>`,
      revelada: `<p class="si-dica">“${limpo(pista)}”</p><p><b>${nota[pts]}</b></p>`,
      fim: `<p class="si-total">${soma} <small>de ${total}</small></p><p>${bateu ? 'Recorde da casa!' : soma >= total * 0.75 ? 'Vocês leem pensamento.' : soma >= total * 0.45 ? 'Boa sintonia.' : 'Faltou sinal. Mais uma?'}</p>`,
    }[fase];
    troca(this.q('.si-recado'), recado + (parado && recorde && !bateu ? `<p class="si-recorde">${icon('trophy')}Recorde da casa: <b>${recorde.pontos}</b>, de ${limpo(juntar(recorde.nomes || []))}</p>` : ''));
    const form = this.q('.si-pista');
    const estava = !form.hidden;
    form.hidden = !(fase === 'pista' && minha);
    if (!form.hidden && !estava && this.casa.aberto()) form.firstElementChild.focus({ preventScroll: true });
    const botao = (acao, texto, classe = '', desliga = false) => `<button class="btn ${classe}" type="button" data-a="${acao}" ${desliga ? 'disabled' : ''}>${texto}</button>`;
    troca(
      this.q('.ms-botoes'),
      parado
        ? botao('comecar', fase === 'fim' ? 'Jogar de novo' : 'Começar', '', so)
        : [
            fase === 'pista' && minha && !trocou && botao('trocar', 'Trocar a régua', 'secondary'),
            this.mexe && botao('pronto', prontos.includes(eu) ? 'Esperem, ainda não' : 'É aqui!', prontos.includes(eu) ? 'secondary' : ''),
            fase === 'revelada' && botao('seguir', n < SINTONIA.rodadas ? 'Próxima rodada' : 'Ver o resultado'),
            botao('parar', 'Parar o jogo', 'secondary'),
          ].filter(Boolean).join(''),
    );
    this.casa.mudou();
  }

  quadro() {
    const { fase, ate } = this.e;
    const falta = this.pos - this.vista;
    if (falta || !this.girou) {
      this.vista = Math.abs(falta) < 0.05 ? this.pos : this.vista + falta * 0.35;
      this.girou = true;
      const giro = `rotate(${((this.vista - 50) * 1.8).toFixed(2)} ${CX} ${CY})`;
      for (const x of [this.painel, this.peca]) x.querySelector('.si-ponteiro').setAttribute('transform', giro);
    }
    const total = SINTONIA[fase];
    const resta = total ? Math.max(0, Math.min(1, (ate - this.casa.agora()) / total)) : 0;
    this.q('.si-relogio i').style.transform = `scaleX(${resta.toFixed(3)})`;
  }

  gente() {
    this.mostrar();
  }

  aoAbrir() {
    if (!this.q('.si-pista').hidden) this.q('.si-pista input').focus({ preventScroll: true });
  }
}
