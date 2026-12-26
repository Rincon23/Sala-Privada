// Estúdio, no cartaz da parede: o Impostor. Todo mundo sabe a palavra, menos um, que precisa disfarçar. As dicas são
// faladas; aqui ficam o segredo de cada um, de quem é a vez, os votos e o resultado.
import { bip, el, limpo, numero, troca } from './comum.js';
import { IMPOSTOR as T } from './regras.js';

const TOTAL = { dicas: T.falar, voto: T.votar, palpite: T.palpite };
const PERGUNTA = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8c16 0 27 12 27 29 0 12-5 22-12 28 14 4 24 11 28 27H7c4-16 14-23 28-27-7-6-12-16-12-28C23 20 34 8 50 8Z"/><text x="50" y="54" text-anchor="middle" font-size="38" font-weight="800">?</text></svg>`;

export class Impostor {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', n: 0, tema: 'geral', voltas: 2, j: {}, aviso: null, topico: '', ordem: [], volta: 0, vez: -1, dicas: {}, votou: [], ate: 0, impostor: null, palavra: null, votos: null, opcoes: null, palpite: null, resultado: null, ganhos: {} };
    this.temas = [];
    this.papel = null; // o que só eu sei: { n, impostor, palavra, voto }
    this.escondida = false;
    this.cartas = new Map(); // id -> o cartão da pessoa: fica, para o vídeo da câmera não recomeçar
    this.peca = el(`<div class="im-cartaz"><div><b>Procura-se</b>${PERGUNTA}<small></small></div></div>`);
    this.painel = el(`<div class="im">
      <div class="im-topo"><button class="im-segredo" type="button" data-a="esconder"></button><div class="im-diz"><strong role="status"></strong><p></p></div></div>
      <div class="ms-tempo im-tempo"><i></i></div>
      <div class="im-roda"></div>
      <div class="im-acao"></div>
      <div class="jogo-botoes im-pe"></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.painel.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b || b.disabled) return;
      const { a, tema, voltas, voto, palpite } = b.dataset;
      if (tema) casa.jogar('tema', { id: tema });
      else if (voltas) casa.jogar('voltas', { n: Number(voltas) });
      else if (palpite) casa.jogar('palpite', { palavra: palpite });
      else if (voto) this.votar(voto);
      else if (a === 'esconder') {
        this.escondida = !this.escondida;
        this.mostrar();
      } else if (a === 'falei') this.falei();
      else if (a) casa.jogar(a);
    });
    this.painel.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' || !ev.target.matches('input')) return;
      ev.preventDefault();
      this.falei();
    });
    this.mostrar();
  }

  get eu() {
    return this.casa.eu()?.id;
  }

  get segredo() {
    return this.papel?.n === this.e.n && ['dicas', 'voto', 'palpite'].includes(this.e.fase) ? this.papel : null;
  }

  get minhaVez() {
    return this.e.fase === 'dicas' && this.e.ordem[this.e.vez] === this.eu;
  }

  nome(id) {
    return id === this.eu ? 'Você' : this.e.j[id]?.nome || 'Quem saiu';
  }

  falei() {
    if (!this.minhaVez) return;
    this.casa.jogar('falei', { volta: this.e.volta, texto: this.q('.im-acao input')?.value || '' });
  }

  votar(id) {
    const { e } = this;
    if (e.fase !== 'voto' || id === this.eu || !e.ordem.includes(this.eu)) return;
    bip(this.casa.som(), 420, 0.05, { ate: 560, tipo: 'triangle', vol: 0.08 });
    this.casa.jogar('voto', { id });
  }

  resumo() {
    const { fase, j, ordem, vez, votou } = this.e;
    const dentro = Object.values(j).filter((x) => !x.fora);
    if (fase === 'mesa') return dentro.length && !j[this.eu] ? `${dentro.length} esperando` : '';
    if (fase === 'dicas') return this.minhaVez ? 'sua vez!' : `vez de ${this.nome(ordem[vez])}`;
    if (fase === 'voto') return `${votou.length} de ${ordem.length} votaram`;
    return fase === 'palpite' ? 'último palpite' : '';
  }

  receber(msg) {
    const som = this.casa.som();
    const nota = (f, i, dura = 0.16) => bip(som, f, dura, { tipo: 'triangle', vol: 0.1, atraso: i * 0.1 });
    if (msg.temas) this.temas = msg.temas;
    if (msg.ev === 'papel') this.papel = msg;
    if (msg.ev === 'recusada') {
      const x = this.q('.im-acao input');
      x?.classList.add('ruim');
      const p = this.q('.im-acao small');
      if (p) p.textContent = 'Não vale escrever a própria palavra. Tente outra dica.';
      return nota(196, 0);
    }
    if (msg.estado) {
      const antes = this.e;
      const eraMinha = this.minhaVez;
      this.e = msg.estado;
      const { e } = this;
      if (this.recebeu) {
        const jogo = e.ordem.includes(this.eu);
        const comecou = e.fase === 'dicas' && e.n !== antes.n;
        if (comecou) {
          this.escondida = false;
          [330, 392, 311].forEach((f, i) => nota(f, i, 0.22));
        }
        if (this.minhaVez && !eraMinha) [587, 784].forEach((f, i) => nota(f, i + (comecou ? 4 : 0)));
        if (!this.casa.aberto()) {
          if (this.minhaVez && !eraMinha) this.casa.aviso('Impostor: é a sua vez de dar uma dica.', 'Ver');
          else if (comecou && jogo) this.casa.aviso('O Impostor começou. Veja a sua palavra!', 'Ver');
          else if (e.fase === 'voto' && antes.fase !== 'voto' && jogo) this.casa.aviso('Impostor: hora de votar!', 'Votar');
          else if (e.fase === 'mesa' && !e.j[this.eu] && Object.keys(e.j).length && !Object.keys(antes.j).length) this.casa.aviso(`${Object.values(e.j)[0].nome} quer jogar Impostor.`, 'Jogar também');
        }
        if (e.fase === 'voto' && antes.fase === 'dicas') [523, 523].forEach((f, i) => nota(f, i));
        if (e.fase === 'palpite' && antes.fase === 'voto') [392, 311, 233].forEach((f, i) => nota(f, i, 0.26));
        if (e.fase === 'fim' && antes.fase !== 'fim' && jogo) {
          if (e.ganhos[this.eu]) {
            [523, 659, 784, 1047].forEach((f, i) => nota(f, i, 0.2));
            this.casa.festejar();
          } else [330, 262].forEach((f, i) => nota(f, i, 0.24));
        }
      }
      this.recebeu = true;
    }
    this.mostrar();
  }

  // ---------- o que aparece ----------

  dizer() {
    const { e } = this;
    const s = this.segredo;
    const imp = this.nome(e.impostor);
    const souEu = e.impostor === this.eu;
    const n = Object.values(e.j).filter((x) => !x.fora).length;
    if (e.fase === 'mesa') {
      const falta = T.min - n;
      const regra = 'Todo mundo recebe a mesma palavra, menos um. Dê uma dica por vez, falando, e descubra quem está fingindo.';
      return [n && falta > 0 ? `Falta${falta > 1 ? 'm' : ''} ${falta} para começar` : n ? `${n} na roda` : 'Quem é o impostor?', e.aviso ? `${e.aviso} ${falta > 0 ? 'Precisa de três.' : ''}` : regra];
    }
    if (e.fase === 'dicas') {
      const onde = `Tema: ${e.topico}. ${e.voltas > 1 ? `Volta ${e.volta} de ${e.voltas}.` : ''}`;
      if (this.minhaVez) return [s?.impostor ? 'Sua vez: invente uma dica' : 'Sua vez: dê uma dica', `${onde} ${s?.impostor ? 'Vá na onda dos outros, sem se entregar.' : 'Mostre que você sabe, mas sem entregar a palavra ao impostor.'}`];
      return [`Vez de ${this.nome(e.ordem[e.vez])}`, `${onde} ${s ? 'Preste atenção na dica.' : 'A rodada já começou: entre na roda para jogar a próxima.'}`];
    }
    if (e.fase === 'voto') return ['Quem é o impostor?', `Conversem e votem. ${e.votou.length} de ${e.ordem.length} já votaram.${s && !s.voto ? ' Toque em quem você acha que é.' : ''}`];
    if (e.fase === 'palpite') return souEu ? ['Pegaram você!', 'Última chance: qual era a palavra?'] : [`Pegaram! É ${imp}`, `Se ${imp} acertar a palavra, ainda leva 1 ponto. Bico calado!`];
    const era = `A palavra era <b>${limpo(e.palavra)}</b>.`;
    if (e.resultado === 'escapou') return [souEu ? 'Você enganou todo mundo!' : `${imp} enganou todo mundo`, `${era} ${souEu ? 'Dois pontos para você.' : 'Dois pontos para o impostor.'}`, true];
    if (e.resultado === 'roubou') return [souEu ? 'Pegaram você, mas a palavra veio!' : `Era ${imp}, mas descobriu a palavra`, `${era} Um ponto para o impostor e um para quem votou certo.`, true];
    if (e.resultado === 'fugiu') return [`O impostor era ${imp}, e foi embora`, `${era} Ninguém ganhou ponto.`, true];
    return [souEu ? 'Pegaram você!' : `Pegaram! Era ${imp}`, `${era} ${e.palpite ? `O palpite do impostor foi “${limpo(e.palpite)}”.` : ''} Um ponto para quem votou certo.`, true];
  }

  mostrar() {
    const { e } = this;
    const s = this.segredo;
    this.painel.dataset.fase = e.fase;
    this.painel.classList.toggle('minha-vez', this.minhaVez);

    const carta = this.q('.im-segredo');
    carta.hidden = !s || e.fase === 'palpite';
    carta.classList.toggle('impostor', !!s?.impostor && !this.escondida);
    carta.title = this.escondida ? 'Mostrar' : 'Esconder de quem está vendo a sua tela';
    troca(carta, !s ? '' : this.escondida ? '<small>O seu segredo</small><b>Toque para ver</b>' : s.impostor ? '<small>Você é o</small><b>Impostor</b>' : `<small>A palavra é</small><b>${limpo(s.palavra)}</b>`);
    const [titulo, texto, pronto] = this.dizer();
    troca(this.q('.im-diz strong'), limpo(titulo));
    troca(this.q('.im-diz p'), pronto ? texto : limpo(texto));

    this.roda();
    this.acao();
    this.botoes();
    this.cartaz();
    this.casa.mudou();
  }

  // Um cartão para cada pessoa, com as dicas que ela já deu. Na votação, é nele que se toca.
  roda() {
    const { e } = this;
    const naRodada = e.fase !== 'mesa';
    const s = this.segredo;
    const ids = [...(naRodada ? e.ordem.filter((id) => e.j[id]) : []), ...Object.keys(e.j).filter((id) => (!naRodada || !e.ordem.includes(id)) && !e.j[id].fora)];
    const caixa = this.q('.im-roda');
    caixa.hidden = !ids.length;
    const votando = e.fase === 'voto' && !!s;
    ids.forEach((id, k) => {
      const p = e.j[id];
      let x = this.cartas.get(id);
      if (!x) {
        x = el('<button type="button" class="im-p"><span class="im-foto"><i></i><video autoplay playsinline muted hidden></video></span><span class="im-nome"></span><span class="im-dicas"></span></button>');
        x.querySelector('video').muted = true;
        x.dataset.speaker = id;
        this.cartas.set(id, x);
      }
      if (caixa.children[k] !== x) caixa.insertBefore(x, caixa.children[k] || null);
      const joga = naRodada && e.ordem.includes(id);
      const pode = votando && joga && id !== this.eu;
      const culpado = e.impostor === id;
      x.dataset.voto = pode ? id : '';
      x.disabled = !pode;
      x.setAttribute('aria-pressed', String(s?.voto === id));
      x.style.setProperty('--c', p.cor);
      for (const [classe, on] of Object.entries({ vez: e.fase === 'dicas' && e.ordem[e.vez] === id, fora: p.fora, espera: naRodada && !joga, pode, meu: votando && s.voto === id, culpado })) x.classList.toggle(classe, on);
      const foto = this.casa.gente().find((g) => g.id === id)?.avatar;
      const cara = x.querySelector('i');
      cara.style.backgroundImage = foto ? `url("${foto}")` : '';
      troca(cara, foto ? '' : limpo([...String(p.nome).trim()][0]?.toUpperCase() || ''));
      const ganho = e.fase === 'fim' && e.ganhos[id] ? `<em>+${e.ganhos[id]}</em>` : '';
      troca(x.querySelector('.im-nome'), `<span>${limpo(this.nome(id))}</span>${p.pontos || ganho ? `<b>${numero(p.pontos)}</b>` : ''}${ganho}${culpado ? '<small>impostor</small>' : ''}`);
      const ditas = joga ? e.dicas[id] || [] : [];
      const linhas = ditas.map((d) => (d ? `<q>${limpo(d)}</q>` : '<s>falou</s>'));
      if (e.fase === 'dicas' && e.ordem[e.vez] === id) linhas.push('<s class="agora">falando…</s>');
      if (e.fase === 'voto') linhas.push(e.votou.includes(id) ? '<s class="ok">votou ✓</s>' : '');
      if (e.votos?.[id]) linhas.push(`<s class="${e.votos[id] === e.impostor ? 'ok' : ''}">votou em ${limpo(e.votos[id] === this.eu ? 'você' : this.nome(e.votos[id]))}</s>`);
      if (naRodada && !joga) linhas.push('<s>entra na próxima</s>');
      if (p.fora) linhas.push('<s>saiu</s>');
      troca(x.querySelector('.im-dicas'), linhas.join(''));
    });
    for (const [id, x] of this.cartas) {
      if (ids.includes(id)) continue;
      x.querySelector('video').srcObject = null;
      x.remove();
      this.cartas.delete(id);
    }
    this.cameras();
  }

  acao() {
    const { e } = this;
    const x = this.q('.im-acao');
    let html = '';
    if (this.minhaVez) html = `<label><input class="input" maxlength="${T.dica}" autocomplete="off" enterkeyhint="done" placeholder="Sem microfone? Escreva a dica"><small>Fale a dica em voz alta e toque em “Já falei”.</small></label><button class="btn" type="button" data-a="falei">Já falei</button>`;
    else if (e.fase === 'palpite') html = `<div class="im-opcoes">${e.opcoes.map((o) => `<button type="button" class="chip-btn" data-palpite="${limpo(o)}" ${e.impostor === this.eu ? '' : 'disabled'}>${limpo(o)}</button>`).join('')}</div>`;
    else if (e.fase === 'mesa' && e.j[this.eu]) {
      html = `<p class="section-title">Tema das palavras</p><div class="st-temas">${this.temas.map((t) => `<button type="button" class="chip-btn" data-tema="${t.id}" aria-pressed="${t.id === e.tema}">${limpo(t.nome)}</button>`).join('')}</div>
        <p class="section-title">Dicas de cada um</p><div class="st-rodadas" role="group" aria-label="Dicas de cada um">${T.voltas.map((n) => `<button type="button" class="chip-btn" data-voltas="${n}" aria-pressed="${n === e.voltas}">${n} ${n > 1 ? 'dicas' : 'dica'}</button>`).join('')}</div>`;
    }
    const nova = this.minhaVez && !this.q('.im-acao input');
    troca(x, html);
    x.dataset.tipo = this.minhaVez ? 'dica' : '';
    x.hidden = !html;
    if (nova && this.casa.aberto() && matchMedia('(hover: hover)').matches) this.q('.im-acao input').focus({ preventScroll: true });
  }

  botoes() {
    const { e } = this;
    const dentro = e.j[this.eu];
    const n = Object.values(e.j).filter((x) => !x.fora).length;
    const b = [];
    const botao = (a, texto, classe = '', extra = '') => b.push(`<button class="btn ${classe}" type="button" data-a="${a}" ${extra}>${texto}</button>`);
    const parado = e.fase === 'mesa' || e.fase === 'fim';
    if (!dentro) botao('entrar', parado ? 'Entrar na roda' : 'Entrar na próxima');
    else {
      if (parado) botao('comecar', e.fase === 'fim' ? 'Próxima rodada' : 'Começar', '', n < T.min ? 'disabled' : '');
      if (e.fase === 'fim') botao('mesa', 'Mudar o tema', 'secondary');
      if (!parado && e.ordem.includes(this.eu)) botao('mesa', 'Parar a rodada', 'secondary');
      if (parado || !e.ordem.includes(this.eu)) botao('sair', 'Sair da roda', 'secondary');
    }
    troca(this.q('.im-pe'), b.join(''));
  }

  cartaz() {
    const { e } = this;
    const quem = { dicas: e.topico, voto: 'Votação!', palpite: 'Pego!', fim: this.e.j[e.impostor]?.nome || 'O impostor' }[e.fase] || 'O impostor';
    troca(this.peca.querySelector('small'), limpo(quem));
    this.peca.classList.toggle('achado', e.fase === 'fim' && e.resultado !== 'escapou');
  }

  // Com a câmera ligada, a cara da pessoa vai para o cartão: é nela que se pega o impostor.
  cameras() {
    const aberto = this.casa.aberto();
    for (const [id, x] of this.cartas) {
      const cam = aberto && !this.e.j[id]?.fora ? this.casa.camera(id) : null;
      const v = x.querySelector('video');
      v.hidden = !cam;
      v.classList.toggle('espelho', !!cam?.espelho);
      x.recorte = cam?.recorte || null;
      if (v.srcObject !== (cam?.stream || null)) v.srcObject = cam?.stream || null;
      if (cam && v.paused) v.play().catch(() => {});
    }
  }

  quadro() {
    const { fase, ate } = this.e;
    const resta = TOTAL[fase] ? Math.max(0, ate - this.casa.agora()) : 0;
    const barra = this.q('.im-tempo');
    barra.classList.toggle('some', !resta);
    barra.classList.toggle('acabando', resta < 10_000);
    if (resta) barra.firstElementChild.style.transform = `scaleX(${Math.min(1, resta / TOTAL[fase])})`;
    // O recorte que põe o rosto no meio vem da bolinha do boneco (enquadro.js).
    for (const x of this.cartas.values()) {
      const r = x.recorte;
      if (!r || x.css === r.transform + r.width) continue;
      x.css = r.transform + r.width;
      const v = x.querySelector('video');
      Object.assign(v.style, { width: r.width, height: r.height, transform: r.transform });
    }
  }

  gente() {
    this.mostrar();
  }

  aoSair() {
    for (const x of this.cartas.values()) x.querySelector('video').srcObject = null;
  }
}
