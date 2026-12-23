// Liga cada cômodo ao jogo dele: a peça que fica à vista na casa (o quadro, o cavalete, o tabuleiro…)
// e o painel que abre a partir dela para jogar de verdade.
import { icon } from '../icons.js';
import { Batucada } from './batucada.js';
import { limpo, semPressa } from './comum.js';
import { Golzinho } from './golzinho.js';
import { Invasores } from './invasores.js';
import { CincoLetras } from './letras.js';
import { QuatroEmLinha } from './quatro.js';
import { Rabisco } from './rabisco.js';
import { comodoDe } from './regras.js';

const JOGOS = { quarto: CincoLetras, atelie: Rabisco, cozinha: QuatroEmLinha, sala: Invasores, estudio: Batucada, quintal: Golzinho };

export class Jogos {
  // app: { send, eu, gente, agora, audio, aviso, festejar, volume, aoMudar }
  constructor({ peca, painel, botao, app }) {
    this.el = { peca, painel, botao };
    this.app = app;
    this.comodo = null;
    this.jogo = null;
    peca.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.jogo?.naPeca?.(e)) this.abrir();
    });
    botao.addEventListener('click', (e) => {
      e.stopPropagation();
      this.abrir();
    });
    painel.querySelector('.jogo-x').addEventListener('click', () => this.fechar());
    painel.addEventListener('click', (e) => e.stopPropagation());
    const tecla = (e, desceu) => {
      if (!this.aberto || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      if (desceu && e.key === 'Escape') return this.fechar();
      const alvo = e.target.closest?.('input:not([type="range"]), textarea, select, [contenteditable]');
      if (alvo && desceu) return;
      // Espaço e Enter num botão do painel continuam sendo do botão.
      if (desceu && (e.key === ' ' || e.key === 'Enter') && e.target.closest?.('.jogo button') && !e.target.closest('.cl-teclado')) return;
      if (this.jogo.tecla?.(e, desceu)) e.preventDefault();
    };
    window.addEventListener('keydown', (e) => tecla(e, true));
    window.addEventListener('keyup', (e) => tecla(e, false));
    this.quadro = this.quadro.bind(this);
  }

  get aberto() {
    return !!this.jogo && !this.el.painel.hidden;
  }

  // Entrou num cômodo (ou saiu da casa, com null): troca o jogo.
  entrar(comodo) {
    if (comodo === this.comodo) return;
    this.fechar(true);
    this.jogo?.aoSair?.();
    this.jogo = null;
    this.comodo = comodo;
    this.el.peca.replaceChildren();
    if (!comodo) return;
    const { app } = this;
    const meu = comodo;
    this.jogo = new JOGOS[comodo]({
      jogar: (acao, dados = {}) => app.send({ type: 'jogo', comodo: meu, acao, ...dados }),
      eu: app.eu,
      gente: app.gente,
      agora: app.agora,
      som: app.audio,
      volume: app.volume,
      festejar: app.festejar,
      aberto: () => this.comodo === meu && this.aberto,
      fechar: () => this.fechar(),
      aviso: (texto, acao) => app.aviso(texto, acao && { action: acao, onAction: () => this.abrir() }),
      mudou: () => queueMicrotask(() => this.comodo === meu && this.etiqueta()),
    });
    const c = comodoDe(comodo);
    this.el.peca.dataset.jogo = this.el.painel.dataset.jogo = comodo;
    const etiqueta = document.createElement('button');
    etiqueta.type = 'button';
    etiqueta.className = 'peca-etiqueta';
    this.el.peca.append(this.jogo.peca, etiqueta);
    this.el.painel.querySelector('.jogo-corpo').replaceChildren(this.jogo.painel);
    this.el.painel.querySelector('.jogo-icone').innerHTML = icon(c.icone);
    this.el.painel.querySelector('#jogo-nome').textContent = c.jogo;
    this.jogo.aoEntrar?.();
    this.etiqueta();
    if (!this.rodando) {
      this.rodando = true;
      requestAnimationFrame(this.quadro);
    }
  }

  etiqueta() {
    if (!this.jogo) return;
    const resumo = this.jogo.resumo();
    const html = `${icon('gamepad')}<span>${comodoDe(this.comodo).jogo}</span>${resumo ? `<small>${limpo(resumo)}</small>` : ''}`;
    const b = this.el.peca.querySelector('.peca-etiqueta');
    if (b && b.innerHTML !== html) b.innerHTML = html;
    if (this.el.botao.innerHTML !== html) this.el.botao.innerHTML = html;
    this.el.painel.querySelector('.jogo-sub').textContent = resumo || '1 a 4 jogadores';
  }

  // Chegou ou saiu alguém: alguns jogos mudam com a quantidade de gente.
  gente() {
    this.jogo?.gente?.();
  }

  receber(msg) {
    if (msg.comodo === this.comodo) this.jogo?.receber(msg);
  }

  // O painel cresce de dentro da peça e, ao fechar, volta para ela.
  voar(volta) {
    if (semPressa() || !this.el.painel.animate) return null;
    const a = this.el.peca.getBoundingClientRect();
    const b = this.el.painel.getBoundingClientRect();
    if (!a.width || !b.width) return null;
    const de = { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${Math.max(0.05, a.width / b.width)}, ${Math.max(0.05, a.height / b.height)})`, opacity: 0.2 };
    const ate = { transform: 'none', opacity: 1 };
    return this.el.painel.animate(volta ? [ate, de] : [de, ate], { duration: volta ? 200 : 320, easing: volta ? 'ease-in' : 'cubic-bezier(0.2, 0.9, 0.25, 1.05)' });
  }

  abrir() {
    if (!this.jogo || this.aberto) return;
    this.voltarFoco = document.activeElement;
    this.el.painel.hidden = false;
    this.el.painel.getAnimations?.().forEach((a) => a.cancel());
    this.voar(false);
    this.el.painel.focus({ preventScroll: true });
    this.jogo.aoAbrir?.();
    this.jogo.suja = true;
    this.app.aoMudar();
  }

  fechar(logo = false) {
    if (!this.aberto) return;
    this.jogo.aoFechar?.();
    const some = () => {
      this.el.painel.hidden = true;
      this.app.aoMudar();
    };
    const a = !logo && this.voar(true);
    if (a) a.onfinish = some;
    else some();
    if (this.voltarFoco?.isConnected) this.voltarFoco.focus?.({ preventScroll: true });
  }

  quadro(agora) {
    if (!this.jogo) return (this.rodando = false);
    if (this.jogo.anima !== false) this.jogo.quadro?.(agora);
    requestAnimationFrame(this.quadro);
  }

  // Quem está de fora (a sala em 3D) pergunta aqui.
  get bola() {
    return this.comodo === 'quintal' && this.jogo ? this.jogo : null;
  }

  brilho() {
    return this.jogo?.brilho?.() || null;
  }

  batida() {
    return this.jogo?.batida?.() ?? null;
  }
}
