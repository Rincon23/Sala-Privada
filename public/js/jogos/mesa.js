// Quem está sentado e os botões de entrar, chamar pinguim, começar e sair: iguais em todo jogo de cadeira.
// O servidor (cadeiras, em server/ajudas.js) é quem decide; aqui é só a vista.
import { el, limpo, numero, troca } from './comum.js';

export class Mesa {
  // cores: a cor de cada lugar. duelo: dois lugares, começa sozinho. noMeio: dá para tomar o lugar de um pinguim.
  constructor(casa, { nome, cores = [], duelo = false, noMeio = false, semGente = false }) {
    Object.assign(this, { casa, nome, cores, duelo, noMeio });
    this.gente = el('<div class="ms-gente"></div>');
    this.gente.hidden = semGente;
    this.botoes = el('<div class="jogo-botoes ms-botoes"></div>');
    this.botoes.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]');
      if (!b) return;
      // Desistir pede dois cliques, para ninguém perder a partida sem querer.
      const certeza = b.dataset.a === 'desistir' && !this.certeza;
      this.certeza = certeza;
      clearTimeout(this.duvida);
      if (!certeza) return casa.jogar(b.dataset.a);
      b.textContent = 'Desistir mesmo?';
      this.duvida = setTimeout(() => {
        this.certeza = false;
        const x = this.botoes.querySelector('[data-a="desistir"]');
        if (x) x.textContent = 'Desistir';
      }, 3500);
    });
    this.reais = 0;
  }

  lado(e) {
    const eu = this.casa.eu()?.id;
    return e.j.findIndex((x) => x && x.id === eu);
  }

  // Clicou numa cadeira livre: senta nela ou, para quem já está sentado, muda de lugar.
  sentar(e, lado) {
    this.casa.jogar(this.lado(e) < 0 ? 'sentar' : 'trocar', { lado });
  }

  nomeDe(e, i) {
    if (!e.j[i]) return 'Quem saiu';
    return i === this.lado(e) ? 'Você' : e.j[i].nome;
  }

  // vez: quem joga agora. conta(p, i): o que vai do lado do nome (texto ou html pronto).
  mostrar(e, { vez = -1, conta = (p) => numero(p.pontos), extras = '' } = {}) {
    const lado = this.lado(e);
    const jogando = e.fase === 'jogando';
    const cheias = e.j.filter((x) => x && !x.foi).length; // quem saiu depois do fim só fica no pódio
    const pinguins = e.j.filter((x) => x?.pinguim).length;
    troca(
      this.gente,
      e.j
        .map((p, i) => {
          const cor = this.cores[i] || p?.cor || 'var(--faint)';
          if (!p) return jogando ? '' : `<span class="ms-lugar livre" style="--c:${cor}"><i></i><span>livre</span></span>`;
          return `<span class="ms-lugar ${jogando && vez === i ? 'vez' : ''} ${i === lado ? 'eu' : ''} ${p.foi ? 'foi' : ''} ${e.fase === 'fim' && [e.venceu].flat().includes(i) ? 'venceu' : ''}" data-i="${i}" style="--c:${limpo(cor)}"><i></i><span>${limpo(i === lado ? 'Você' : p.nome)}</span><b>${conta(p, i)}</b></span>`;
        })
        .join(''),
    );
    const b = [];
    const botao = (a, texto, classe = 'secondary') => b.push(`<button class="btn ${classe}" type="button" data-a="${a}">${texto}</button>`);
    const cabe = cheias < e.j.length || pinguins > 0;
    if (jogando) {
      if (lado < 0 && this.noMeio && pinguins) botao('sentar', 'Entrar no lugar de um pinguim', '');
    } else if (this.duelo) {
      if (lado >= 0) botao('pinguim', cheias > 1 ? 'Jogar de novo' : 'Jogar com o Pinguim', '');
      else if (cabe) {
        botao('sentar', reaisDe(e) ? 'Aceitar o desafio' : 'Sentar e esperar alguém', reaisDe(e) ? '' : 'secondary');
        if (!reaisDe(e)) botao('pinguim', 'Jogar com o Pinguim', '');
      }
    } else if (lado < 0) {
      if (cabe) botao('sentar', 'Jogar', '');
    } else {
      botao('comecar', e.fase === 'fim' ? 'Jogar de novo' : 'Começar', '');
      if (cheias < e.j.length) botao('pinguim', 'Chamar um pinguim');
      if (pinguins) botao('dispensar', pinguins > 1 ? 'Dispensar os pinguins' : 'Dispensar o pinguim');
    }
    if (lado >= 0 && jogando && this.duelo) botao('desistir', this.certeza ? 'Desistir mesmo?' : 'Desistir');
    else if (lado >= 0) botao('levantar', jogando ? 'Sair da partida' : 'Levantar');
    troca(this.botoes, extras + b.join(''));
    this.convidar(e, lado);
  }

  // Alguém sentou e está sozinho: quem está no cômodo fica sabendo.
  convidar(e, lado) {
    const n = reaisDe(e);
    const antes = this.reais;
    this.reais = n;
    if (this.viu && !antes && n && lado < 0 && !this.casa.aberto()) {
      const quem = e.j.find((x) => x && !x.pinguim && !x.foi)?.nome;
      this.casa.aviso(`${quem} quer jogar ${this.nome}.`, e.fase === 'jogando' ? 'Ver' : 'Jogar também');
    }
    this.viu = true;
  }

  // O resumo que aparece na etiqueta do jogo, na casa.
  resumo(e, vez = -1) {
    const lado = this.lado(e);
    if (e.fase === 'jogando') {
      if (vez >= 0 && vez === lado) return 'sua vez!';
      const gente = e.j.filter((x) => x && !x.pinguim);
      return gente.length > 2 ? `${gente.length} jogando` : `${gente.map((x) => x.nome).join(' e ')} jogando`;
    }
    const quer = e.j.find((x) => x && !x.pinguim && !x.foi);
    return quer && lado < 0 ? `${quer.nome} quer jogar` : '';
  }
}

const reaisDe = (e) => e.j.filter((x) => x && !x.pinguim && !x.foi).length;

// O reloginho da vez: uma barra que encolhe até a hora marcada.
export class Relogio {
  constructor(casa) {
    this.casa = casa;
    this.el = el('<div class="ms-tempo some" aria-hidden="true"><i></i></div>');
    this.ate = 0;
  }

  mostrar(ate, total) {
    if (ate === this.ate) return;
    this.ate = ate;
    const i = this.el.firstElementChild;
    i.getAnimations?.().forEach((a) => a.cancel());
    const falta = ate - this.casa.agora();
    this.el.classList.toggle('some', !ate || falta <= 0);
    if (!ate || falta <= 0) return;
    i.animate([{ transform: `scaleX(${Math.min(1, falta / total)})` }, { transform: 'scaleX(0)' }], { duration: falta, fill: 'forwards' });
  }
}
