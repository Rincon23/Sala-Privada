// Ateliê: a tela do cavalete é de todo mundo. Valendo, um desenha a palavra e os outros adivinham;
// sozinho (ou para todo mundo adivinhar junto), quem desenha é o Pinguim.
import { bip, el, limpo } from './comum.js';

const CORES = ['#1b1b1f', '#e5484d', '#f28c28', '#f5c542', '#3fa65a', '#2f7de1', '#7c4dff', '#e75aa0', '#8a5a34', '#9aa0aa'];
const PAPEL = '#faf7ef';
const GROSSO = [5, 14, 34];

// Risca os pontos de um traço a partir do ponto n, arredondando as quinas.
function riscar(c, t, n = 0) {
  const [k, h] = [c.canvas.width / 1000, c.canvas.height / 1000];
  const p = (i) => [t.pts[i * 2] * k, t.pts[i * 2 + 1] * h];
  const fim = t.pts.length / 2;
  c.strokeStyle = c.fillStyle = t.cor;
  c.lineWidth = t.larg * k;
  c.lineCap = c.lineJoin = 'round';
  if (fim === 1) {
    c.beginPath();
    c.arc(...p(0), (t.larg * k) / 2, 0, 7);
    return c.fill();
  }
  const i0 = Math.max(0, n - 2);
  c.beginPath();
  c.moveTo(...p(i0));
  for (let i = i0 + 1; i < fim - 1; i++) {
    const [a, b] = [p(i), p(i + 1)];
    c.quadraticCurveTo(...a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  }
  c.lineTo(...p(fim - 1));
  c.stroke();
}

export class Rabisco {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'livre', quem: null, nome: '', dica: '', ate: 0, pontos: {}, palpites: [], revelada: null, acertou: null };
    this.tracos = [];
    this.palavra = '';
    this.cor = CORES[0];
    this.larg = GROSSO[1];
    this.peca = el('<div class="rb-peca"><canvas width="720" height="540"></canvas><span class="rb-faixa" hidden></span></div>');
    this.painel = el(`<div class="rb">
      <div class="rb-topo"><p class="rb-recado" role="status"></p><span class="rb-tempo" hidden></span></div>
      <div class="rb-folha"><canvas width="1200" height="900" aria-label="Tela de desenho"></canvas></div>
      <div class="rb-ferramentas">
        <div class="rb-cores">${CORES.map((c) => `<button type="button" data-cor="${c}" style="--c:${c}" aria-label="Cor"></button>`).join('')}<button type="button" data-cor="${PAPEL}" class="rb-borracha" title="Borracha" aria-label="Borracha"></button></div>
        <div class="rb-larguras">${GROSSO.map((g) => `<button type="button" data-larg="${g}" aria-label="Grossura"><i style="--g:${Math.round(4 + g * 0.45)}px"></i></button>`).join('')}</div>
        <button class="btn small secondary" type="button" data-a="desfazer">Desfazer</button><button class="btn small secondary" type="button" data-a="limpar">Limpar</button>
      </div>
      <form class="rb-palpite" hidden><input class="input" maxlength="40" placeholder="O que é isso?" autocomplete="off" aria-label="Seu palpite"><button class="btn" type="submit">Chutar</button></form>
      <ul class="rb-palpites"></ul>
      <div class="rb-pe"><ul class="rb-pontos"></ul><div class="jogo-botoes"><button class="btn" type="button" data-a="gente">Valendo!</button><button class="btn" type="button" data-a="pinguim">O Pinguim desenha</button><button class="btn small secondary" type="button" data-a="pular">Pular</button><button class="btn small secondary" type="button" data-a="parar">Parar o jogo</button></div></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.telas = [this.peca, this.painel].map((r) => r.querySelector('canvas').getContext('2d'));
    this.painel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.cor) this.cor = b.dataset.cor;
      else if (b?.dataset.larg) this.larg = Number(b.dataset.larg);
      else if (b?.dataset.a === 'gente' || b?.dataset.a === 'pinguim') casa.jogar('comecar', { modo: b.dataset.a });
      else if (b?.dataset.a) casa.jogar(b.dataset.a);
      this.ferramentas();
    });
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

  get desenho() {
    return this.e.fase === 'livre' || (this.e.fase === 'valendo' && this.e.quem === this.casa.eu()?.id);
  }

  // O dedo ou o mouse vira traço; os pontos saem em pacotes, para não falar com o servidor a cada pixel.
  desenhar(tela) {
    let traco = null;
    let enviados = 0;
    let ultimo = 0;
    const mandar = (tudo) => {
      const agora = performance.now();
      if (!traco || (!tudo && agora - ultimo < 110) || traco.pts.length <= enviados) return;
      ultimo = agora;
      this.casa.jogar('traco', { id: traco.id, cor: traco.cor, larg: traco.larg, pts: traco.pts.slice(enviados, enviados + 240) });
      enviados += Math.min(240, traco.pts.length - enviados);
      if (tudo && traco.pts.length > enviados) mandar(true);
    };
    const ponto = (e) => {
      const r = tela.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * 1000].map((v) => Math.round(Math.max(-20, Math.min(1020, v))));
    };
    const somar = (e) => {
      const antes = traco.pts.length / 2;
      for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
        const [a, b] = ponto(x);
        const n = traco.pts.length;
        if (n && Math.hypot(a - traco.pts[n - 2], b - traco.pts[n - 1]) < 3) continue;
        traco.pts.push(a, b);
      }
      if (traco.pts.length / 2 > antes) for (const c of this.telas) riscar(c, traco, antes);
    };
    tela.addEventListener('pointerdown', (e) => {
      if (!this.desenho || e.button) return;
      e.preventDefault();
      tela.setPointerCapture?.(e.pointerId);
      traco = { id: Math.random().toString(36).slice(2, 12), de: this.casa.eu()?.id, cor: this.cor, larg: this.larg, pts: [] };
      enviados = 0;
      this.tracos.push(traco);
      somar(e);
      mandar(true);
    });
    tela.addEventListener('pointermove', (e) => {
      if (!traco) return;
      somar(e);
      mandar();
    });
    const soltar = () => {
      if (!traco) return;
      mandar(true);
      traco = null;
    };
    tela.addEventListener('pointerup', soltar);
    tela.addEventListener('pointercancel', soltar);
  }

  refazer() {
    for (const c of this.telas) {
      c.fillStyle = PAPEL;
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      for (const t of this.tracos) riscar(c, t);
    }
  }

  receber(msg) {
    if (msg.tracos) {
      this.tracos = msg.tracos;
      this.refazer();
    }
    if (msg.ev === 'traco') {
      let t = this.tracos.findLast((x) => x.id === msg.id && x.de === msg.de);
      const antes = t ? t.pts.length / 2 : 0;
      if (t) t.pts.push(...msg.pts);
      else this.tracos.push((t = { id: msg.id, de: msg.de, cor: msg.cor, larg: msg.larg, pts: [...msg.pts] }));
      for (const c of this.telas) riscar(c, t, antes);
    } else if (msg.ev === 'desfazer') {
      this.tracos = this.tracos.filter((t) => !(t.id === msg.id && t.de === msg.de));
      this.refazer();
    } else if (msg.ev === 'limpar') {
      this.tracos = [];
      this.refazer();
    } else if (msg.ev === 'palavra') {
      this.palavra = msg.palavra;
      this.mostrar();
      if (!this.casa.aberto()) this.casa.aviso(`Sua vez de desenhar: ${msg.palavra}!`, 'Desenhar');
    }
    if (msg.estado) {
      const antes = this.e;
      this.e = msg.estado;
      if (this.recebeu && this.e.fase === 'fim' && antes.fase === 'valendo' && this.e.acertou) {
        [659, 784, 1047].forEach((f, i) => bip(this.casa.som(), f, 0.18, { tipo: 'triangle', vol: 0.1, atraso: i * 0.08 }));
        this.casa.festejar();
      }
      this.recebeu = true;
      this.mostrar();
    }
  }

  resumo() {
    if (this.e.fase !== 'valendo') return '';
    return this.e.quem === this.casa.eu()?.id ? 'você desenha' : `${this.e.quem === 'pinguim' ? 'o que é isso?' : `${this.e.nome} está desenhando`}`;
  }

  ferramentas() {
    for (const b of this.painel.querySelectorAll('[data-cor]')) b.setAttribute('aria-pressed', String(b.dataset.cor === this.cor));
    for (const b of this.painel.querySelectorAll('[data-larg]')) b.setAttribute('aria-pressed', String(Number(b.dataset.larg) === this.larg));
  }

  mostrar() {
    const { fase, quem, nome, dica, revelada, acertou, palpites, pontos } = this.e;
    const eu = quem === this.casa.eu()?.id;
    const letras = `<span class="rb-dica">${[...dica].map((l) => (l === ' ' ? '<i class="vao"></i>' : `<i>${l === '_' ? '' : limpo(l)}</i>`)).join('')}</span>`;
    this.q('.rb-recado').innerHTML =
      fase === 'livre'
        ? 'Desenhe à vontade: todo mundo do ateliê vê. Para jogar, o Pinguim desenha e você adivinha; com mais gente, dá para revezar o lápis.'
        : fase === 'fim'
          ? `${acertou ? `<b>${limpo(acertou)}</b> acertou!` : 'O tempo acabou.'} Era <b>${limpo(revelada)}</b>.`
          : eu
            ? `Desenhe: <b class="rb-palavra">${limpo(this.palavra)}</b>`
            : `<b>${quem === 'pinguim' ? 'O Pinguim' : limpo(nome)}</b> está desenhando ${letras}`;
    this.q('.rb-ferramentas').hidden = !this.desenho;
    this.q('.rb-folha').classList.toggle('pode', this.desenho);
    const palpita = fase === 'valendo' && !eu;
    if (palpita && this.q('.rb-palpite').hidden && this.casa.aberto()) setTimeout(() => this.q('.rb-palpite input').focus({ preventScroll: true }));
    this.q('.rb-palpite').hidden = !palpita;
    this.q('.rb-tempo').hidden = fase === 'livre';
    this.q('.rb-palpites').innerHTML = fase === 'livre' ? '' : palpites.map((p) => `<li style="--c:${limpo(p.cor)}"><b>${limpo(p.nome)}</b> ${limpo(p.texto)}${p.perto ? ' <em>quase!</em>' : ''}</li>`).join('');
    const lista = Object.values(pontos).sort((a, b) => b.n - a.n);
    this.q('.rb-pontos').innerHTML = lista.map((p) => `<li>${limpo(p.nome)} <b>${p.n}</b></li>`).join('');
    const botao = (a, on) => (this.q(`.rb-pe [data-a="${a}"]`).hidden = !on);
    botao('gente', fase === 'livre' && this.casa.gente().length > 1);
    botao('pinguim', fase === 'livre');
    botao('pular', fase === 'valendo' && (eu || quem === 'pinguim'));
    botao('parar', fase !== 'livre');
    const faixa = this.peca.querySelector('.rb-faixa');
    faixa.hidden = fase === 'livre';
    faixa.innerHTML = fase === 'fim' ? `Era <b>${limpo(revelada)}</b>` : eu ? `Desenhe: <b>${limpo(this.palavra)}</b>` : letras;
    this.casa.mudou();
  }

  // O relógio da rodada só precisa andar de segundo em segundo.
  quadro() {
    if (this.e.fase === 'livre') return;
    const s = Math.max(0, Math.ceil((this.e.ate - this.casa.agora()) / 1000));
    if (s === this.seg) return;
    this.seg = s;
    this.q('.rb-tempo').textContent = s;
    this.q('.rb-tempo').classList.toggle('acabando', s <= 10 && this.e.fase === 'valendo');
  }

  // Chegou ou saiu alguém do cômodo.
  gente() {
    this.mostrar();
  }

  aoAbrir() {
    if (!this.q('.rb-palpite').hidden) this.q('.rb-palpite input').focus();
  }
}
