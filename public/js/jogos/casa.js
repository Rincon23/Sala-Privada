// Liga cada cômodo aos jogos dele: a peça que fica à vista na casa (o quadro, o cavalete, o tabuleiro…)
// e o painel que abre a partir dela para jogar de verdade.
import { icon } from '../icons.js';
import { ajudaDe } from './ajuda.js';
import { Cobrinha, GuerraDeTinta, Rastro } from './arenas.js';
import { Batucada } from './batucada.js';
import { limpo, semPressa } from './comum.js';
import { Domino } from './domino.js';
import { Minigolfe } from './golfe.js';
import { Golzinho } from './golzinho.js';
import { Impostor } from './impostor.js';
import { Invasores } from './invasores.js';
import { CincoLetras } from './letras.js';
import { Ludo } from './ludo.js';
import { Mentiroso } from './mentiroso.js';
import { QuatroEmLinha } from './quatro.js';
import { QuemSou } from './quemsou.js';
import { Rabisco } from './rabisco.js';
import { JOGOS, cabem, comodoDe, jogosDe } from './regras.js';
import { Sintonia } from './sintonia.js';
import { Sinuca } from './sinuca.js';
import { Stop } from './stop.js';
import { Damas, Xadrez } from './tabuleiro.js';
import { Telefone } from './telefone.js';
import { Truco } from './truco.js';
import { Uno } from './uno.js';
import { XTudo } from './xtudo.js';

const CLASSES = { quatro: QuatroEmLinha, stop: Stop, letras: CincoLetras, rabisco: Rabisco, xtudo: XTudo, invasores: Invasores, batucada: Batucada, gol: Golzinho, uno: Uno, ludo: Ludo, xadrez: Xadrez, damas: Damas, tinta: GuerraDeTinta, cobrinha: Cobrinha, rastro: Rastro, golfe: Minigolfe, truco: Truco, mentiroso: Mentiroso, sinuca: Sinuca, sintonia: Sintonia, quemsou: QuemSou, telefone: Telefone, domino: Domino, impostor: Impostor };

export class Jogos {
  // app: { send, eu, gente, agora, audio, aviso, festejar, volume, camera, ligarCamera, aoMudar }
  constructor({ pecas, painel, ajuda, botoes, app }) {
    this.el = { pecas, painel, ajuda, botoes };
    this.app = app;
    this.comodo = null;
    this.mesas = []; // os jogos do cômodo: { id, jogo, peca, etiqueta, botao }
    this.atual = null; // o que está (ou esteve por último) aberto no painel
    pecas.forEach((peca, i) =>
      peca.addEventListener('click', (e) => {
        e.stopPropagation();
        const mesa = this.mesas[i];
        if (mesa && !mesa.jogo.naPeca?.(e)) this.abrir(mesa.id);
      }),
    );
    painel.querySelector('.jogo-x').addEventListener('click', () => this.fechar());
    painel.querySelector('.jogo-regras').addEventListener('click', () => this.ajudar());
    ajuda.addEventListener('click', (e) => e.target === ajuda && ajuda.close()); // tocar fora fecha
    painel.addEventListener('click', (e) => e.stopPropagation());
    const tecla = (e, desceu) => {
      // Com um diálogo aberto as teclas são dele. Soltar ainda chega ao jogo, senão a tecla fica presa.
      const dialogo = document.querySelector('dialog[open]');
      if (!this.aberto || e.ctrlKey || e.metaKey || e.altKey || (dialogo && desceu)) return;
      if (desceu && e.key === 'Escape') return this.fechar();
      const alvo = e.target.closest?.('input:not([type="range"]), textarea, select, [contenteditable]');
      if (alvo && desceu) return;
      // Espaço e Enter num botão do painel continuam sendo do botão.
      if (desceu && (e.key === ' ' || e.key === 'Enter') && e.target.closest?.('.jogo button') && !e.target.closest('.cl-teclado')) return;
      if (this.atual.jogo.tecla?.(e, desceu) && !dialogo) e.preventDefault();
    };
    window.addEventListener('keydown', (e) => tecla(e, true));
    window.addEventListener('keyup', (e) => tecla(e, false));
    // Trocou de janela com a tecla apertada: o aviso de soltar nunca chega, então solta aqui.
    window.addEventListener('blur', () => this.aberto && this.atual.jogo.soltar?.());
    this.quadro = this.quadro.bind(this);
  }

  get aberto() {
    return !!this.atual && !this.el.painel.hidden;
  }

  mesa(id) {
    return this.mesas.find((m) => m.id === id) || null;
  }

  // Entrou num cômodo (ou saiu da casa, com null): troca os jogos.
  entrar(comodo) {
    if (comodo === this.comodo) return;
    this.fechar(true);
    for (const m of this.mesas) m.jogo.aoSair?.();
    this.mesas = [];
    this.atual = null;
    this.comodo = comodo;
    this.el.botoes.replaceChildren();
    const ids = jogosDe(comodo);
    this.el.pecas.forEach((peca, i) => {
      peca.replaceChildren();
      peca.hidden = !ids[i];
    });
    if (!comodo) return;
    this.mesas = ids.map((id, i) => this.montar(id, this.el.pecas[i]));
    for (const { jogo } of this.mesas) if (jogo.botao) this.el.botoes.append(jogo.botao); // depois dos de jogar, que o CSS conta pela ordem
    for (const m of this.mesas) {
      m.jogo.aoEntrar?.();
      this.etiqueta(m);
    }
    if (!this.rodando) {
      this.rodando = true;
      requestAnimationFrame(this.quadro);
    }
  }

  montar(id, peca) {
    const { app } = this;
    const comodo = this.comodo;
    const vale = () => this.comodo === comodo;
    const mesa = { id, peca };
    mesa.jogo = new CLASSES[id]({
      jogar: (acao, dados = {}) => app.send({ type: 'jogo', comodo, jogo: id, acao, ...dados }),
      eu: app.eu,
      gente: app.gente,
      agora: app.agora,
      som: app.audio,
      volume: app.volume,
      camera: app.camera,
      ligarCamera: app.ligarCamera,
      festejar: (que) => app.festejar(que, id),
      aberto: () => vale() && this.aberto && this.atual === mesa,
      fechar: () => this.fechar(),
      trocou: () => vale() && app.aoMudar(), // mudou o jeito de jogar: a aba Jogos mostra em qual estou
      aviso: (texto, acao) => app.aviso(texto, acao && { action: acao, onAction: () => vale() && this.abrir(id) }),
      mudou: () => queueMicrotask(() => vale() && mesa.jogo && this.etiqueta(mesa)),
    });
    const botao = (classe) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = classe;
      return b;
    };
    mesa.etiqueta = botao('peca-etiqueta');
    mesa.botao = botao('distancia btn-jogar');
    mesa.botao.addEventListener('click', (e) => {
      e.stopPropagation();
      this.abrir(id);
    });
    peca.dataset.jogo = id;
    peca.append(mesa.jogo.peca, mesa.etiqueta);
    if (mesa.jogo.parede) peca.append(mesa.jogo.parede); // o que o jogo põe na parede, ao lado da peça
    this.el.botoes.append(mesa.botao);
    return mesa;
  }

  etiqueta(m) {
    const resumo = m.jogo.resumo();
    const html = `${icon('gamepad')}<span>${JOGOS[m.id]}</span><em title="Quantos jogam">${icon('users')}${cabem(m.id).replace(' a ', '–').replace(' ou mais', '+')}</em>${resumo ? `<small>${limpo(resumo)}</small>` : ''}`;
    for (const b of [m.etiqueta, m.botao]) if (b.innerHTML !== html) b.innerHTML = html;
    if (m === this.atual) this.el.painel.querySelector('.jogo-sub').textContent = resumo || `${cabem(m.id)} jogadores`;
  }

  // Chegou ou saiu alguém: alguns jogos mudam com a quantidade de gente.
  gente() {
    for (const m of this.mesas) m.jogo.gente?.();
  }

  // Ligou, desligou ou chegou uma câmera, ou o painel abriu ou fechou.
  cameras() {
    for (const { jogo } of this.mesas) jogo.cameras?.();
  }

  // As regras do jogo que está aberto. A partida continua por trás.
  ajudar() {
    const { ajuda } = this.el;
    ajuda.querySelector('h2').textContent = JOGOS[this.atual.id];
    const corpo = ajuda.querySelector('.dialog-body');
    corpo.innerHTML = ajudaDe(this.atual.id, this.atual.jogo.e?.modo);
    ajuda.showModal();
    corpo.scrollTop = 0;
  }

  receber(msg) {
    if (msg.comodo === this.comodo) this.mesa(msg.jogo)?.jogo.receber(msg);
  }

  // O painel cresce de dentro da peça e, ao fechar, volta para ela.
  voar(volta) {
    if (semPressa() || !this.el.painel.animate) return null;
    const a = this.atual.peca.getBoundingClientRect();
    const b = this.el.painel.getBoundingClientRect();
    if (!a.width || !b.width) return null;
    const de = { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${Math.max(0.05, a.width / b.width)}, ${Math.max(0.05, a.height / b.height)})`, opacity: 0.2 };
    const ate = { transform: 'none', opacity: 1 };
    return this.el.painel.animate(volta ? [ate, de] : [de, ate], { duration: volta ? 200 : 320, easing: volta ? 'ease-in' : 'cubic-bezier(0.2, 0.9, 0.25, 1.05)' });
  }

  abrir(id) {
    const mesa = this.mesa(id);
    if (!mesa || (this.aberto && !this.fechando && this.atual === mesa)) return;
    if (this.aberto && !this.fechando) this.fechar(true);
    this.fechando = false;
    const { painel } = this.el;
    this.atual = mesa;
    painel.dataset.jogo = id;
    painel.querySelector('.jogo-corpo').replaceChildren(mesa.jogo.painel);
    painel.querySelector('.jogo-icone').innerHTML = icon(comodoDe(this.comodo).icone);
    painel.querySelector('#jogo-nome').textContent = JOGOS[id];
    this.etiqueta(mesa);
    this.voltarFoco = document.activeElement;
    painel.hidden = false;
    painel.getAnimations?.().forEach((a) => a.cancel());
    this.voar(false);
    painel.focus({ preventScroll: true });
    mesa.jogo.aoAbrir?.();
    mesa.jogo.suja = true;
    this.app.aoMudar();
  }

  fechar(logo = false) {
    if (!this.aberto || (this.fechando && !logo)) return;
    if (this.el.ajuda.open) this.el.ajuda.close();
    if (!this.fechando) this.atual.jogo.aoFechar?.();
    this.fechando = true;
    const some = () => {
      this.fechando = false;
      this.el.painel.hidden = true;
      this.app.aoMudar();
    };
    const a = !logo && this.voar(true);
    if (a) a.onfinish = some;
    else some();
    if (this.voltarFoco?.isConnected) this.voltarFoco.focus?.({ preventScroll: true });
  }

  quadro(agora) {
    if (!this.mesas.length) return (this.rodando = false);
    for (const { jogo } of this.mesas) if (jogo.anima !== false) jogo.quadro?.(agora);
    requestAnimationFrame(this.quadro);
  }

  // Quem está de fora (a sala em 3D) pergunta aqui.
  get bola() {
    return this.mesa('gol')?.jogo || null;
  }

  brilho() {
    for (const { jogo } of this.mesas) {
      const b = jogo.brilho?.();
      if (b) return b;
    }
    return null;
  }

  // O papel na testa de alguém, no Quem sou eu?.
  papel(id) {
    return this.mesa('quemsou')?.jogo.papel(id) ?? null;
  }

  batida() {
    return this.mesa('batucada')?.jogo.batida() ?? null;
  }
}
