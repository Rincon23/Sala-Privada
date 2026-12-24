// Quarto: quatro em linha em cima da mesinha. Cabem até quatro cores na mesma partida (o tabuleiro
// cresce) e o Pinguim da geladeira completa quando falta gente.
import { bip, el, limpo } from './comum.js';
import { Relogio } from './mesa.js';
import { FICHAS } from './regras.js';

export class QuatroEmLinha {
  constructor(casa) {
    this.casa = casa;
    this.e = { cols: 7, lins: 6, tab: '0'.repeat(42), fase: 'mesa', vez: -1, ordem: [], j: [null, null, null, null], venceu: null, casas: null, ultima: -1, placar: [0, 0, 0, 0] };
    this.peca = el('<div class="q4"><div class="q4-tab"></div></div>');
    this.painel = el(`<div class="q4 q4-painel">
      <div class="q4-gente">${FICHAS.map((c, i) => `<div class="q4-lado" style="--c:${c}" data-l="${i}"></div>`).join('')}</div>
      <div class="q4-tab"></div>
      <p class="q4-recado" role="status"></p>
      <div class="jogo-botoes"><button class="btn" type="button" data-a="comecar"></button><button class="btn" type="button" data-a="sentar">Sentar</button><button class="btn secondary" type="button" data-a="pinguim"></button><button class="btn secondary" type="button" data-a="levantar">Levantar</button></div>
    </div>`);
    this.relogio = new Relogio(casa);
    this.painel.querySelector('.q4-recado').after(this.relogio.el);
    this.painel.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]');
      if (a) return casa.jogar(a.dataset.a, a.dataset.lado ? { lado: Number(a.dataset.lado) } : {});
      this.clicar(e);
    });
    for (const raiz of [this.peca, this.painel]) {
      raiz.addEventListener('pointermove', (e) => this.mirar(raiz, e));
      raiz.addEventListener('pointerleave', () => this.mirar(raiz, null));
    }
    this.mostrar();
  }

  get lado() {
    return this.e.j.findIndex((x) => x?.id === this.casa.eu()?.id);
  }

  get minhaVez() {
    return this.e.fase === 'jogando' && this.lado >= 0 && this.e.vez === this.lado;
  }

  colunaEm(e) {
    const i = e?.target.closest?.('.q4-tab [data-i]')?.dataset.i;
    return i === undefined ? -1 : Number(i) % this.e.cols;
  }

  // Na vez da pessoa, a peça dela aparece onde vai cair.
  mirar(raiz, e) {
    const { cols, lins, tab } = this.e;
    const col = this.minhaVez ? this.colunaEm(e) : -1;
    if (raiz.mira === col) return;
    raiz.mira = col;
    raiz.querySelectorAll('.q4-tab .alvo').forEach((x) => x.classList.remove('alvo'));
    if (col < 0) return;
    for (let l = 0; l < lins; l++) {
      if (tab[l * cols + col] !== '0') continue;
      const casa = raiz.querySelector(`[data-i="${l * cols + col}"]`);
      casa.classList.add('alvo');
      casa.style.setProperty('--cor', FICHAS[this.lado]);
      break;
    }
  }

  // Devolve true quando era a vez da pessoa (a peça na mesa também aceita jogada, sem abrir o painel).
  clicar(e) {
    const col = this.colunaEm(e);
    if (col < 0 || !this.minhaVez) return false;
    if (this.e.tab[(this.e.lins - 1) * this.e.cols + col] === '0') this.casa.jogar('jogar', { col });
    return true;
  }

  naPeca(e) {
    return this.clicar(e);
  }

  resumo() {
    const { j, fase, vez } = this.e;
    if (this.minhaVez) return 'sua vez!';
    if (fase === 'jogando') return `vez de ${j[vez]?.nome}`;
    const gente = j.filter(Boolean);
    return gente.length && this.lado < 0 ? `${gente[0].nome} quer jogar` : '';
  }

  receber(msg) {
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    if (this.recebeu && this.e.tab !== antes.tab && this.e.ultima >= 0) bip(this.casa.som(), 190, 0.08, { ate: 90, tipo: 'triangle', vol: 0.16, atraso: 0.2 });
    if (this.recebeu && this.e.fase === 'fim' && antes.fase === 'jogando' && this.e.venceu >= 0 && this.e.venceu === this.lado) {
      [523, 659, 784, 1047].forEach((f, i) => bip(this.casa.som(), f, 0.2, { tipo: 'triangle', vol: 0.1, atraso: 0.35 + i * 0.09 }));
      setTimeout(() => this.casa.festejar(), 450);
    }
    this.recebeu = true;
    this.mostrar();
  }

  mostrar() {
    const { cols, lins, tab, fase, venceu, casas, ultima } = this.e;
    for (const raiz of [this.peca, this.painel]) {
      const mesa = raiz.querySelector('.q4-tab');
      if (mesa.dataset.t !== `${cols}x${lins}`) {
        mesa.dataset.t = `${cols}x${lins}`;
        mesa.style.setProperty('--cols', cols);
        mesa.style.setProperty('--lins', lins);
        let html = '';
        for (let l = lins - 1; l >= 0; l--) for (let c = 0; c < cols; c++) html += `<i data-i="${l * cols + c}" style="--l:${lins - l}"><b></b></i>`;
        mesa.innerHTML = html;
      }
      raiz.mira = -1;
      mesa.classList.toggle('jogavel', this.minhaVez);
      mesa.classList.toggle('acabou', !!casas);
      for (const c of mesa.children) {
        const i = Number(c.dataset.i);
        c.classList.remove('alvo');
        if (c.dataset.p !== tab[i]) {
          c.dataset.p = tab[i];
          c.classList.toggle('cai', i === ultima);
          if (tab[i] !== '0') c.style.setProperty('--cor', FICHAS[tab[i] - 1]);
        }
        c.classList.toggle('ganhou', !!casas?.includes(i));
      }
    }
    this.mostrarMesa(fase, venceu);
    this.relogio.mostrar(fase === 'jogando' ? this.e.ate : 0, 30_000);
    this.casa.mudou();
  }

  mostrarMesa(fase, venceu) {
    const { j, vez, placar, ordem } = this.e;
    const [lado, eu] = [this.lado, this.casa.eu()?.id];
    this.painel.querySelectorAll('.q4-lado').forEach((x, i) => {
      const p = j[i];
      x.classList.toggle('vez', fase === 'jogando' && vez === i);
      x.classList.toggle('venceu', fase === 'fim' && venceu === i);
      x.classList.toggle('livre', !p);
      const espera = p && fase === 'jogando' && !ordem.includes(i);
      x.innerHTML = p
        ? `<i class="q4-ficha"></i><span>${limpo(p.id === eu ? 'Você' : p.nome)}</span><b>${espera ? 'na próxima' : placar[i]}</b>`
        : lado < 0
          ? `<button type="button" data-a="sentar" data-lado="${i}"><i class="q4-ficha"></i><span>Sentar</span></button>`
          : '<i class="q4-ficha"></i><span>Livre</span>';
    });
    const sentados = j.filter(Boolean).length;
    const pinguim = j.some((x) => x?.id === 'pinguim');
    const vezDe = j[vez];
    this.painel.querySelector('.q4-recado').textContent =
      fase === 'fim'
        ? venceu < 0
          ? 'Deu velha: o tabuleiro encheu.'
          : venceu === lado
            ? 'Quatro em linha! Você ganhou.'
            : `${j[venceu]?.nome || 'Quem saiu'} fez quatro em linha.`
        : fase === 'jogando'
          ? this.minhaVez
            ? 'Sua vez: escolha uma coluna.'
            : `Vez de ${vezDe?.nome}…`
          : lado < 0
            ? 'De 1 a 4 jogadores. Ganha quem alinhar quatro: em pé, deitado ou na diagonal.'
            : sentados < 2
              ? 'Falta alguém para jogar. Se ninguém vier, o Pinguim topa.'
              : 'Dá para começar, ou esperar mais gente sentar.';
    const botao = (a, on, texto) => {
      const b = this.painel.querySelector(`.jogo-botoes [data-a="${a}"]`);
      b.hidden = !on;
      if (texto) b.textContent = texto;
    };
    const parado = fase !== 'jogando';
    botao('comecar', parado && lado >= 0 && sentados > 1, fase === 'fim' ? 'Jogar de novo' : `Começar com ${sentados}`);
    botao('sentar', lado < 0 && (sentados < 4 || pinguim), fase !== 'jogando' ? 'Sentar' : sentados < 4 ? 'Sentar para a próxima' : 'Entrar no lugar do Pinguim');
    botao('pinguim', pinguim ? lado >= 0 && parado : parado && sentados < 4, pinguim ? 'Dispensar o Pinguim' : lado < 0 && !sentados ? 'Jogar com o Pinguim' : 'Chamar o Pinguim');
    botao('levantar', lado >= 0);
  }

  tecla(e, desceu) {
    const n = Number(e.key);
    if (!desceu || !this.minhaVez || !(n >= 1 && n <= this.e.cols)) return false;
    this.casa.jogar('jogar', { col: n - 1 });
    return true;
  }
}
