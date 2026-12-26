// Ateliê: Telefone sem fio desenhado. Aqui ficam a folha que está na mão da pessoa e o álbum do fim, que
// todo mundo folheia junto.
import { bip, el, limpo, troca } from './comum.js';
import { A, L, PAPEL, Prancheta, caixaDeFerramentas, riscar } from './prancheta.js';
import { TELEFONE } from './regras.js';

const pintar = (tela, tracos) => {
  const c = tela.getContext('2d', { willReadFrequently: true });
  c.fillStyle = PAPEL;
  c.fillRect(0, 0, tela.width, tela.height);
  for (const t of tracos) riscar(c, t);
};

export class Telefone extends Prancheta {
  constructor(casa) {
    super(casa);
    this.e = { fase: 'mesa', passo: 0, passos: 0, j: [], ate: 0, folha: 0, mostra: 0 };
    this.antes = null; // o que veio de quem fez antes de mim
    this.folhas = [];
    this.peca = el('<div class="tf-peca"><i></i><i></i><b>?</b></div>');
    this.painel = el(`<div class="tf rb">
      <div class="tf-recado" role="status"></div>
      <div class="tf-relogio rb-relogio"><i></i></div>
      <div class="tf-ver rb-folha" hidden><canvas width="${L}" height="${A}" aria-label="O desenho que você recebeu"></canvas></div>
      <div class="tf-desenho rb-meio" hidden><div class="rb-folha"><canvas width="${L}" height="${A}" aria-label="Tela de desenho"></canvas></div>${caixaDeFerramentas}</div>
      <div class="tf-album" hidden></div>
      <ul class="tf-gente"></ul>
      <div class="tf-pe">
        <form class="tf-texto" hidden><input class="input" maxlength="${TELEFONE.letras}" autocomplete="off" enterkeyhint="send"></form>
        <div class="jogo-botoes ms-botoes"></div>
      </div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.tela = this.q('.tf-desenho canvas').getContext('2d', { willReadFrequently: true });
    this.campo = this.q('.tf-texto input');
    this.painel.addEventListener('click', (e) => this.clicar(e.target.closest('button')));
    this.q('.tf-texto').addEventListener('submit', (e) => {
      e.preventDefault();
      this.entregar();
    });
    this.campo.addEventListener('input', () => {
      this.salvar ??= setTimeout(() => this.rascunho(), 500);
      this.mostrarBotoes();
    });
    this.desenhar(this.q('.tf-desenho canvas'));
    this.refazer();
    this.ferramentas();
    this.mostrar();
  }

  get lugar() {
    return this.e.j.findIndex((x) => x.id === this.casa.eu()?.id);
  }

  get pronto() {
    return !!this.e.j[this.lugar]?.pronto;
  }

  get desenho() {
    return this.e.fase === 'desenho' && this.lugar >= 0 && !this.pronto;
  }

  get escreve() {
    return (this.e.fase === 'frase' || this.e.fase === 'descricao') && this.lugar >= 0;
  }

  // A prancheta avisa a cada traço; o botão de entregar acende no primeiro.
  riscar(t, n) {
    super.riscar(t, n);
    if (this.tracos.length === 1) queueMicrotask(() => this.mostrarBotoes());
  }

  clicar(b) {
    if (!b || b.disabled || this.escolherFerramenta(b)) return;
    const { a } = b.dataset;
    const { passo, folha, mostra } = this.e;
    if (a === 'desfazer' || a === 'limpar') {
      if (!this.desenho) return;
      if (a === 'desfazer') this.tracos.pop();
      else this.tracos = [];
      this.refazer();
      this.casa.jogar(a, { passo });
      this.mostrarBotoes();
    } else if (a === 'pronto') this.entregar();
    else if (a) this.casa.jogar(a, { passo, folha, mostra });
  }

  rascunho() {
    clearTimeout(this.salvar);
    this.salvar = null;
    if (this.escreve && !this.pronto) this.casa.jogar('escrever', { passo: this.e.passo, texto: this.campo.value });
  }

  entregar() {
    const { passo } = this.e;
    clearTimeout(this.salvar);
    this.salvar = null;
    if (this.desenho ? this.tracos.length : this.escreve && this.campo.value.trim()) this.casa.jogar('pronto', this.desenho ? { passo } : { passo, texto: this.campo.value });
  }

  receber(msg) {
    if (msg.folhas) this.folhas = msg.folhas;
    if (msg.ev === 'tarefa') {
      // Voltou de uma queda: o que está na tela é mais novo do que a cópia do servidor.
      const mesma = this.feita === msg.passo;
      this.feita = msg.passo;
      this.antes = msg.antes;
      if (!mesma) {
        this.tracos = msg.meu.tracos;
        this.campo.value = msg.meu.texto;
        this.refazer();
      } else this.rascunho();
      if (msg.antes?.tracos.length) pintar(this.q('.tf-ver canvas'), msg.antes.tracos);
      const primeiro = msg.passo === 0;
      if (!mesma && !this.casa.aberto()) this.casa.aviso(primeiro ? 'Começou um Telefone sem fio: escreva a sua frase!' : 'Telefone sem fio: chegou uma folha para você.', 'Abrir');
      else if (!mesma) [587, 784].forEach((f, i) => bip(this.casa.som(), f, 0.15, { tipo: 'triangle', vol: 0.08, atraso: i * 0.08 }));
      this.mostrar();
      if (!mesma) this.focar();
      return;
    }
    if (msg.ev === 'ideia') {
      this.campo.value = msg.texto;
      this.rascunho();
      return this.mostrarBotoes();
    }
    if (msg.estado) {
      const antes = this.e;
      this.e = msg.estado;
      const { fase, folha, mostra } = this.e;
      if (fase === 'mesa' || fase === 'album') this.feita = null;
      if (this.recebeu && fase === 'album' && antes.fase !== 'album' && !this.casa.aberto()) this.casa.aviso('Telefone sem fio: as folhas voltaram!', 'Ver o que deu');
      if (this.recebeu && fase === 'album' && (folha !== antes.folha || mostra !== antes.mostra)) bip(this.casa.som(), 620, 0.09, { ate: 880, tipo: 'triangle', vol: 0.08 });
      if (fase === 'album' && this.ultima && mostra === this.folhas[folha]?.length && (mostra !== antes.mostra || folha !== antes.folha)) this.casa.festejar();
      this.recebeu = true;
    }
    this.mostrar();
  }

  get ultima() {
    return this.e.folha === this.folhas.length - 1;
  }

  resumo() {
    const { fase, passo, passos } = this.e;
    if (fase === 'mesa') return '';
    if (fase === 'album') return 'vendo o que deu';
    return this.lugar >= 0 && !this.pronto ? { frase: 'escreva a frase!', desenho: 'desenhe!', descricao: 'o que é isso?' }[fase] : `folha ${passo + 1} de ${passos}`;
  }

  mostrar() {
    const { fase, j, passo, passos } = this.e;
    const joga = this.lugar >= 0;
    const valendo = ['frase', 'desenho', 'descricao'].includes(fase);
    const n = this.casa.gente().length;
    this.painel.dataset.fase = fase;
    const conta = `<small>Passo ${passo + 1} de ${passos}</small>`;
    const recado =
      fase === 'mesa'
        ? `<p>Cada um escreve uma frase e passa a folha. O próximo desenha, o outro diz o que está vendo no desenho, e assim vai. No fim, vocês veem juntos o que cada frase virou.</p>${n < TELEFONE.min ? `<p>É melhor com três ou mais. ${n < 2 ? 'Sozinho, os pinguins jogam' : 'Com dois, um pinguim joga'} junto, e pinguim entende tudo errado.</p>` : ''}`
        : fase === 'album'
          ? `<p>A folha de <b>${limpo(this.folhas[this.e.folha]?.[0]?.por || this.folhas[this.e.folha]?.[0]?.nome || '')}</b><small>${this.e.folha + 1} de ${this.folhas.length}</small></p>`
          : !joga
            ? `<p>Estão jogando. Você entra na próxima.${conta}</p>`
            : this.pronto
              ? `<p>Entregue! Esperando os outros…${conta}</p>`
              : fase === 'frase'
                ? `<p>Escreva uma frase que dê um desenho engraçado.${conta}</p>`
                : fase === 'desenho'
                  ? `<p>Desenhe: <b class="tf-pedido">${limpo(this.antes?.texto || '')}</b>${conta}</p>`
                  : `<p>O que está acontecendo neste desenho?${conta}</p>`;
    troca(this.q('.tf-recado'), recado);
    this.q('.tf-relogio').hidden = !valendo;
    this.q('.tf-ver').hidden = !(fase === 'descricao' && joga);
    this.q('.tf-desenho').hidden = !(fase === 'desenho' && joga);
    this.q('.tf-desenho .rb-ferramentas').hidden = !this.desenho;
    this.q('.tf-desenho .rb-folha').classList.toggle('pode', this.desenho);
    this.q('.tf-texto').hidden = !this.escreve;
    this.campo.disabled = this.pronto;
    this.campo.placeholder = fase === 'frase' ? 'Uma vovó surfando num pão de queijo' : 'Estou vendo…';
    this.campo.setAttribute('aria-label', fase === 'frase' ? 'Sua frase' : 'O que você está vendo');
    this.q('.tf-gente').hidden = !valendo;
    troca(this.q('.tf-gente'), valendo ? j.map((x) => `<li class="${x.pronto ? 'pronto' : ''}" style="--c:${limpo(x.cor)}">${limpo(x.id === this.casa.eu()?.id ? 'Você' : x.nome)}${x.fora ? ' saiu' : x.pronto ? ' ✓' : ''}</li>`).join('') : '');
    this.album();
    this.mostrarBotoes();
    this.casa.mudou();
  }

  mostrarBotoes() {
    const { fase, folha, mostra } = this.e;
    const joga = this.lugar >= 0;
    const botao = (a, texto, classe = 'secondary', desliga = false) => `<button class="btn ${classe}" type="button" data-a="${a}" ${desliga ? 'disabled' : ''}>${texto}</button>`;
    const b = [];
    if (fase === 'mesa') b.push(botao('comecar', 'Começar', ''));
    else if (fase === 'album') {
      const falta = this.folhas[folha] && mostra < this.folhas[folha].length;
      if (falta) b.push(botao('virar', 'E virou…', ''));
      else if (!this.ultima) b.push(botao('virar', 'Próxima folha', ''));
      else b.push(botao('comecar', 'Jogar de novo', ''));
      b.push(botao('mesa', 'Guardar as folhas'));
    } else if (joga) {
      if (this.pronto) b.push(botao('voltar', 'Mexer de novo'));
      else {
        b.push(botao('pronto', 'Entregar', '', fase === 'desenho' ? !this.tracos.length : !this.campo.value.trim()));
        if (fase === 'frase') b.push(botao('ideia', 'Me dá uma ideia'));
      }
      b.push(botao('parar', 'Parar o jogo'));
    }
    troca(this.q('.ms-botoes'), b.join(''));
  }

  // As páginas já viradas ficam na tela: só entra a nova, e a lista acompanha.
  album() {
    const caixa = this.q('.tf-album');
    const { fase, folha, mostra } = this.e;
    caixa.hidden = fase !== 'album';
    if (caixa.hidden) {
      this.aberta = null;
      return caixa.replaceChildren();
    }
    const paginas = this.folhas[folha] || [];
    if (this.aberta !== paginas) {
      this.aberta = paginas;
      caixa.replaceChildren();
    }
    while (caixa.children.length < Math.min(mostra, paginas.length)) {
      const p = paginas[caixa.children.length];
      const quem = p.por ? `${p.nome}, no lugar de ${p.por}` : p.nome;
      const x = el(`<figure class="tf-pagina" style="--c:${limpo(p.cor)}"><figcaption>${limpo(quem)} ${p.tipo === 'desenho' ? 'desenhou' : caixa.children.length ? 'viu' : 'escreveu'}</figcaption>${p.tipo === 'desenho' ? '<canvas width="720" height="540"></canvas>' : `<blockquote>${limpo(p.texto)}</blockquote>`}</figure>`);
      caixa.append(x);
      if (p.tipo === 'desenho') this.paginaPintada(x.querySelector('canvas'), p.tracos);
      requestAnimationFrame(() => x.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    }
  }

  // O balde pinta na medida da folha grande: desenha nela e depois encolhe.
  paginaPintada(tela, tracos) {
    this.grande ??= Object.assign(document.createElement('canvas'), { width: L, height: A });
    pintar(this.grande, tracos);
    tela.getContext('2d').drawImage(this.grande, 0, 0, tela.width, tela.height);
  }

  quadro() {
    const { fase, ate } = this.e;
    if (!TELEFONE[fase]) return;
    const resta = Math.max(0, ate - this.casa.agora());
    // O tempo acabou no meio de uma palavra: manda o que já tem.
    if (!resta && this.acabou !== ate) {
      this.acabou = ate;
      this.rascunho();
    }
    this.q('.tf-relogio i').style.transform = `scaleX(${Math.min(1, resta / TELEFONE[fase]).toFixed(3)})`;
    this.q('.tf-relogio').classList.toggle('acabando', resta < 15_000);
  }

  gente() {
    this.mostrar();
  }

  focar() {
    if (this.escreve && this.casa.aberto() && matchMedia('(hover: hover)').matches) this.campo.focus({ preventScroll: true });
  }

  aoAbrir() {
    this.focar();
  }
}
