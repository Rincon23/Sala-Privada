// Ateliê: Rabisco. Escolhe-se um tópico; a cada vez um desenha uma palavra dele e os outros adivinham.
// Fora do jogo, a tela do cavalete é de todo mundo. Sozinho, quem desenha é o Pinguim.
import { icon } from '../icons.js';
import { bip, el, limpo, podio } from './comum.js';

const CORES = ['#1b1b1f', '#6b7078', '#b9bec6', '#ffffff', '#7a1f1f', '#e5484d', '#f28c28', '#f5c542', '#fff09a', '#2c6b3a', '#5fc45a', '#1f8f8a', '#6fc9f0', '#2f6fe0', '#2b2f8f', '#8a4fe0', '#f08cc0', '#8a5a34', '#f2c9a0'];
const PAPEL = '#faf7ef';
const GROSSO = [4, 9, 18, 36];
const FERRAMENTAS = [['lapis', 'Lápis'], ['borracha', 'Borracha'], ['balde', 'Balde de tinta'], ['reta', 'Linha'], ['caixa', 'Retângulo', 'quadrado'], ['bola', 'Círculo', 'circulo']];
const [L, A] = [1200, 900];
const TOTAL = { escolhendo: 12_000, valendo: 90_000 };

// Pinta a região da mesma cor em volta do ponto. Avança um pixel além da borda, para não sobrar fresta.
function balde(c, x0, y0, cor) {
  x0 = Math.max(0, Math.min(L - 1, Math.round(x0)));
  y0 = Math.max(0, Math.min(A - 1, Math.round(y0)));
  const img = c.getImageData(0, 0, L, A);
  const px = new Uint32Array(img.data.buffer);
  const alvo = px[y0 * L + x0];
  const nova = (0xff000000 | (parseInt(cor.slice(5, 7), 16) << 16) | (parseInt(cor.slice(3, 5), 16) << 8) | parseInt(cor.slice(1, 3), 16)) >>> 0;
  if (alvo === nova) return;
  const [r, g, b] = [alvo & 255, (alvo >> 8) & 255, (alvo >> 16) & 255];
  const igual = (v) => Math.abs((v & 255) - r) + Math.abs(((v >> 8) & 255) - g) + Math.abs(((v >> 16) & 255) - b) < 90;
  const feito = new Uint8Array(L * A);
  const fila = [y0 * L + x0];
  while (fila.length) {
    const i = fila.pop();
    if (feito[i]) continue;
    const linha = i - (i % L);
    let e = i;
    while (e > linha && !feito[e - 1] && igual(px[e - 1])) e--;
    let d = i;
    while (d < linha + L - 1 && !feito[d + 1] && igual(px[d + 1])) d++;
    for (let k = e; k <= d; k++) feito[k] = 1;
    for (const v of [-L, L]) {
      let dentro = false;
      for (let k = e + v; k <= d + v; k++) {
        const serve = k >= 0 && k < L * A && !feito[k] && igual(px[k]);
        if (serve && !dentro) fila.push(k);
        dentro = serve;
      }
    }
  }
  for (let i = 0; i < L * A; i++) if (feito[i] || (i % L && feito[i - 1]) || ((i + 1) % L && feito[i + 1]) || feito[i - L] || feito[i + L]) px[i] = nova;
  c.putImageData(img, 0, 0);
}

// Risca um traço a partir do ponto n, arredondando as quinas; as formas saem inteiras.
function riscar(c, t, n = 0) {
  const [k, h] = [c.canvas.width / 1000, c.canvas.height / 1000];
  const p = (i) => [t.pts[i * 2] * k, t.pts[i * 2 + 1] * h];
  if (t.forma === 'balde') return balde(c, ...p(0), t.cor);
  const fim = t.pts.length / 2;
  c.strokeStyle = c.fillStyle = t.cor;
  c.lineWidth = t.larg * k;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  if (t.forma) {
    const [[x0, y0], [x1, y1]] = [p(0), p(1)];
    if (t.forma === 'reta') {
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
    } else if (t.forma === 'caixa') c.rect(x0, y0, x1 - x0, y1 - y0);
    else c.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, 7);
    return c.stroke();
  }
  if (fim === 1) {
    c.arc(...p(0), (t.larg * k) / 2, 0, 7);
    return c.fill();
  }
  const i0 = Math.max(0, n - 2);
  c.moveTo(...p(i0));
  for (let i = i0 + 1; i < fim - 1; i++) {
    const [a, b] = [p(i), p(i + 1)];
    c.quadraticCurveTo(...a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  }
  c.lineTo(...p(fim - 1));
  c.stroke();
}

// Um desenho pequeno, em SVG, para os cartões dos tópicos.
const miniatura = (tracos) =>
  `<svg viewBox="0 0 1000 750" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="scale(1 0.75)">${tracos.map((t) => `<polyline points="${t.pts.join(' ')}" stroke="${t.cor}" stroke-width="${t.larg * 2.1}"/>`).join('')}</g></svg>`;

export class Rabisco {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'livre', topico: null, modo: 'gente', quem: null, nome: '', dica: '', dicas: 0, ate: 0, meta: 60, pontos: {}, palpites: [], acertos: [], revelada: null };
    this.tracos = [];
    this.topicos = [];
    this.opcoes = null;
    this.palavra = '';
    this.vista = 'topicos'; // fora do jogo: os cartões ou a tela livre
    this.modo = 'gente';
    this.ferramenta = 'lapis';
    this.cor = CORES[0];
    this.larg = GROSSO[1];
    this.peca = el('<div class="rb-peca"><canvas width="720" height="540"></canvas><span class="rb-faixa" hidden></span></div>');
    this.painel = el(`<div class="rb">
      <div class="rb-escolha"></div>
      <div class="rb-jogo">
        <aside class="rb-lado"><ol class="rb-pontos"></ol><ul class="rb-palpites" aria-live="polite"></ul></aside>
        <div class="rb-meio">
          <div class="rb-topo"><p class="rb-recado" role="status"></p><span class="rb-tempo" hidden></span></div>
          <div class="rb-folha"><canvas width="${L}" height="${A}" aria-label="Tela de desenho"></canvas><div class="rb-relogio"><i></i></div><div class="rb-aviso" hidden></div></div>
          <div class="rb-ferramentas">
            <div class="rb-tipos">${FERRAMENTAS.map(([f, nome, ic]) => `<button type="button" data-f="${f}" title="${nome}" aria-label="${nome}">${icon(ic || f)}</button>`).join('')}<button type="button" data-a="desfazer" title="Desfazer" aria-label="Desfazer">${icon('desfazer')}</button><button type="button" data-a="limpar" title="Apagar tudo" aria-label="Apagar tudo">${icon('trash')}</button></div>
            <div class="rb-larguras">${GROSSO.map((g) => `<button type="button" data-larg="${g}" aria-label="Grossura"><i style="--g:${Math.round(4 + g * 0.42)}px"></i></button>`).join('')}</div>
            <div class="rb-cores">${CORES.map((c) => `<button type="button" data-cor="${c}" style="--c:${c}" aria-label="Cor"></button>`).join('')}</div>
          </div>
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
    const { f, cor, larg, a, v, topico, modo, i } = b.dataset;
    if (f) this.ferramenta = f;
    else if (cor) {
      this.cor = cor;
      if (this.ferramenta === 'borracha') this.ferramenta = 'lapis';
    } else if (larg) this.larg = Number(larg);
    else if (v) this.vista = v;
    else if (modo) this.modo = modo;
    else if (i) {
      this.opcoes = null;
      this.casa.jogar('escolher', { i: Number(i) });
    } else if (topico) {
      this.vista = 'livre'; // quando o jogo parar, volta para a tela
      this.casa.jogar('comecar', { topico, modo: this.casa.gente().length < 2 ? 'pinguim' : this.modo });
    } else if (a) this.casa.jogar(a);
    this.ferramentas();
    if (v || modo) this.mostrar();
  }

  get minhaVez() {
    return this.e.quem === this.casa.eu()?.id;
  }

  get desenho() {
    return this.e.fase === 'livre' || (this.e.fase === 'valendo' && this.minhaVez);
  }

  // O dedo ou o mouse vira traço; os pontos saem em pacotes, para não falar com o servidor a cada pixel.
  desenhar(tela) {
    let traco = null;
    let enviados = 0;
    let ultimo = 0;
    let fundo = null; // a tela antes da forma que está sendo esticada
    const dados = () => ({ id: traco.id, cor: traco.cor, larg: traco.larg, forma: traco.forma });
    const mandar = (tudo) => {
      const agora = performance.now();
      if (!traco || (!tudo && agora - ultimo < 90) || traco.pts.length <= enviados) return;
      ultimo = agora;
      this.casa.jogar('traco', { ...dados(), pts: traco.pts.slice(enviados, enviados + 240) });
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
      if (traco.pts.length / 2 > antes) this.riscar(traco, antes);
    };
    let dedo = null;
    tela.addEventListener('pointerdown', (e) => {
      if (!this.desenho || e.button || traco) return;
      e.preventDefault();
      tela.setPointerCapture?.(e.pointerId);
      dedo = e.pointerId; // a palma ou um segundo dedo não entram no traço
      const f = this.ferramenta;
      const forma = f === 'lapis' || f === 'borracha' ? undefined : f;
      traco = { id: Math.random().toString(36).slice(2, 12), de: this.casa.eu()?.id, cor: f === 'borracha' ? PAPEL : this.cor, larg: f === 'borracha' ? this.larg * 1.6 : this.larg, forma, pts: [] };
      enviados = 0;
      this.tracos.push(traco);
      if (!forma) {
        somar(e);
        return mandar(true);
      }
      traco.pts = ponto(e);
      if (forma !== 'balde') {
        fundo = this.tela.getImageData(0, 0, L, A);
        return traco.pts.push(...traco.pts);
      }
      this.riscar(traco);
      mandar(true);
      traco = null;
    });
    tela.addEventListener('pointermove', (e) => {
      if (!traco || e.pointerId !== dedo) return;
      if (fundo) {
        traco.pts.splice(2, 2, ...ponto(e));
        this.tela.putImageData(fundo, 0, 0);
        return this.riscar(traco);
      }
      somar(e);
      mandar();
    });
    const soltar = (e) => {
      if (!traco || e.pointerId !== dedo) return;
      mandar(true);
      if (fundo && this.chegou) this.refazer(); // alguém riscou enquanto a forma esticava
      this.chegou = false;
      traco = fundo = null;
    };
    tela.addEventListener('pointerup', soltar);
    tela.addEventListener('pointercancel', soltar);
  }

  riscar(t, n) {
    riscar(this.tela, t, n);
    this.copiar = true;
  }

  refazer() {
    this.tela.fillStyle = PAPEL;
    this.tela.fillRect(0, 0, L, A);
    for (const t of this.tracos) riscar(this.tela, t);
    this.copiar = true;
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

  ferramentas() {
    const marca = (sel, vale) => this.painel.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', String(vale(b.dataset))));
    marca('.rb-tipos [data-f]', (d) => d.f === this.ferramenta);
    marca('.rb-cores [data-cor]', (d) => d.cor === this.cor);
    marca('.rb-larguras [data-larg]', (d) => Number(d.larg) === this.larg);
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
