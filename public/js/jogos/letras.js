// Biblioteca: cinco letras. Uma palavra, duas (Dueto) ou quatro (Quarteto) de cada vez. As grades são do cômodo
// inteiro: cada chute é de alguém e ajuda todo mundo. A linha que se está escrevendo é de cada um: a letra entra na
// casinha escolhida e fica lá, então dá para deixar no lugar as que já se sabe e pensar nas outras.
import { bip, el, juntar, limpo, semAcento, semPressa, troca } from './comum.js';
import { LETRAS } from './regras.js';

const FILAS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const ORDEM = { n: 1, q: 2, c: 3 };
const DICAS = { c: 'Lugar certo', q: 'Tem, mas em outro lugar', n: 'Não tem' };
const NOMES = { 1: 'Termo', 2: 'Dueto', 4: 'Quarteto' };
const REGRA = { 1: 'Seis chutes, todo mundo da biblioteca junto.', 2: 'Duas palavras, sete chutes: cada chute vale nas duas.', 4: 'Quatro palavras, nove chutes: cada chute vale nas quatro.' };
const VIRADA = 1050; // quanto as cinco letras levam para virar (o ritmo está em .vira, no app.css)
const modos = Object.keys(LETRAS).map(Number);
const porModo = (f) => Object.fromEntries(modos.map((n) => [n, f(n)]));

export class CincoLetras {
  constructor(casa) {
    this.casa = casa;
    this.e = { ultimo: 1, g: porModo((n) => ({ linhas: [], fim: null, certas: Array(n).fill(null), seguidas: 0 })) };
    this.modo = 1;
    // O que é só meu em cada grade: as letras postas na linha, a casinha escolhida e até onde a grade já virou.
    this.meu = porModo(() => ({ letras: Array(5).fill(''), casa: 0, vistas: 0, reveladas: 0, virando: null }));
    this.peca = el('<div class="cl-quadro"></div>');
    this.painel = el(`<div class="cl">
      <div class="cl-modos" role="group" aria-label="Quantas palavras">${modos.map((n) => `<button type="button" data-modo="${n}"><span>${NOMES[n]}</span><small></small></button>`).join('')}</div>
      <div class="cl-mesa"></div>
      <p class="cl-recado" role="status"></p>
      <div class="cl-pe">
        <div class="cl-teclado">${FILAS.map((f, i) => `<div>${i === 2 ? '<button type="button" data-t="enter" class="larga">Chutar</button>' : ''}${[...f].map((l) => `<button type="button" data-t="${l}">${l}</button>`).join('')}${i === 2 ? '<button type="button" data-t="apagar" class="larga" aria-label="Apagar">⌫</button>' : ''}</div>`).join('')}</div>
        <button class="btn cl-outra" type="button" hidden></button>
      </div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.cl-teclado').addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (b) this.apertar(b.dataset.t);
    });
    this.q('.cl-mesa').addEventListener('click', (e) => {
      const c = e.target.closest('i.vez');
      if (!c) return;
      this.meu[this.modo].casa = Number(c.dataset.k);
      this.mostrar();
    });
    this.q('.cl-modos').addEventListener('click', (e) => {
      const b = e.target.closest('[data-modo]');
      if (!b) return;
      b.blur(); // senão o Enter do próximo chute apertaria este botão de novo
      this.irPara(Number(b.dataset.modo));
    });
    this.q('.cl-outra').addEventListener('click', () => casa.jogar('nova', { modo: this.modo }));
    this.mostrar();
  }

  irPara(modo) {
    if (modo === this.modo) return;
    this.modo = modo;
    this.mostrar();
    this.casa.trocou();
  }

  aoAbrir() {
    this.mostrar();
  }

  // O fim só vale depois que a última linha vira: antes disso, contar o resultado estraga a graça.
  acabou(n) {
    return this.meu[n].reveladas >= this.e.g[n].linhas.length && this.e.g[n].fim;
  }

  resumo() {
    const n = this.casa.aberto() ? this.modo : this.e.ultimo;
    const feitos = this.e.g[n].linhas.length;
    const fim = this.acabou(n);
    const texto = fim === 'acertou' ? 'acertaram!' : fim ? (n > 1 ? 'palavras novas?' : 'palavra nova?') : feitos ? `chute ${feitos} de ${LETRAS[n]}` : '';
    return texto && n > 1 ? `${NOMES[n]}: ${texto}` : texto;
  }

  limpar(eu) {
    eu.letras.fill('');
    eu.casa = 0;
  }

  receber(msg) {
    if (msg.ev === 'inexistente') return this.tremer(`“${msg.palavra.toUpperCase()}” não está no dicionário.`);
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    if (!this.recebeu) this.modo = this.e.ultimo; // quem chega cai na grade em que o pessoal está
    for (const n of modos) {
      const [g, eu] = [this.e.g[n], this.meu[n]];
      // O chute só sai da linha quando o servidor aceita: se a palavra não existe, dá para corrigir.
      if (g.linhas.some((l) => l.palavra === eu.letras.join(''))) this.limpar(eu);
      if (g.linhas.length < eu.vistas) {
        eu.vistas = 0;
        this.limpar(eu);
        clearTimeout(eu.virando);
        eu.virando = null;
      }
      const chegou = this.recebeu && g.linhas.length > antes.g[n].linhas.length;
      if (chegou && !semPressa()) {
        clearTimeout(eu.virando);
        eu.virando = setTimeout(() => {
          eu.virando = null;
          eu.reveladas = this.e.g[n].linhas.length;
          this.mostrar();
        }, VIRADA);
      }
      if (!eu.virando) eu.reveladas = g.linhas.length;
      if (chegou && n === this.modo && this.casa.aberto()) {
        // Com mais de uma palavra, cada letra toca pela melhor cor que tirou.
        const cores = [0, 1, 2, 3, 4].map((k) => Math.max(...g.linhas.at(-1).cores.map((c) => ORDEM[c[k]] || 1)));
        cores.forEach((c, i) => bip(this.casa.som(), [220, 440, 660][c - 1], 0.09, { tipo: 'triangle', vol: 0.09, atraso: 0.12 + i * 0.13 }));
        if (g.linhas.at(-1).cores.includes('ccccc')) [523, 659, 784, 1047].forEach((f, i) => bip(this.casa.som(), f, 0.22, { tipo: 'triangle', vol: 0.1, atraso: 0.95 + i * 0.09 }));
      }
      if (chegou && g.fim === 'acertou') setTimeout(() => this.casa.festejar(), VIRADA);
    }
    this.recebeu = true;
    this.mostrar();
  }

  mostrar() {
    this.pintar(this.peca, this.e.ultimo, false);
    this.pintar(this.q('.cl-mesa'), this.modo, true);
    for (const n of modos) this.meu[n].vistas = this.e.g[n].linhas.length;
    const { modo } = this;
    const g = this.e.g[modo];
    const { linhas } = g;
    const fim = this.acabou(modo);
    this.painel.dataset.n = modo;
    this.painel.style.setProperty('--linhas', LETRAS[modo]);
    for (const b of this.painel.querySelectorAll('[data-modo]')) {
      const o = this.e.g[b.dataset.modo];
      b.setAttribute('aria-pressed', Number(b.dataset.modo) === modo);
      b.lastChild.textContent = o.linhas.length && !o.fim ? `${o.linhas.length}/${LETRAS[b.dataset.modo]}` : '';
    }
    this.pintarTeclado(g, fim);
    this.q('.cl-outra').hidden = !fim;
    this.q('.cl-outra').textContent = modo > 1 ? 'Outras palavras' : 'Outra palavra';
    this.q('.cl-teclado').classList.toggle('guardado', !!fim);
    const certa = (p) => `<b class="cl-certa">${limpo(p)}</b>`;
    const faltou = g.certas.filter((_, b) => !linhas.some((l) => l.cores[b] === 'ccccc')).map(certa);
    const seguidas = g.seguidas > 1 ? ` ${g.seguidas} seguidas!` : '';
    troca(
      this.q('.cl-recado'),
      fim === 'acertou'
        ? modo > 1
          ? `Fechou tudo: ${juntar(g.certas.map(certa))}.${seguidas}`
          : `<b>${limpo(linhas.at(-1).nome)}</b> acertou: ${certa(g.certas[0])}.${seguidas}`
        : fim
          ? `Não foi dessa vez. ${modo > 1 ? (faltou.length > 1 ? 'Faltaram' : 'Faltou') : 'Era'} ${juntar(faltou)}.`
          : linhas.length
            ? '<i data-c="c"></i>lugar certo <i data-c="q"></i>tem, em outro lugar <i data-c="n"></i>não tem'
            : `${REGRA[modo]} Toque numa casinha para escolher onde a letra entra.`,
    );
    this.casa.mudou();
  }

  // As grades de um modo, no painel (meu: com a linha que estou escrevendo) ou no quadro da parede.
  pintar(raiz, n, meu) {
    const total = LETRAS[n];
    const [g, eu] = [this.e.g[n], this.meu[n]];
    if (raiz.dataset.n !== String(n)) {
      raiz.dataset.n = n;
      const grade = `<div class="cl-grade">${Array.from({ length: total * 5 }, (_, i) => `<i data-k="${i % 5}"></i>`).join('')}</div>`;
      const quem = meu ? `<ol class="cl-quem">${'<li></li>'.repeat(total)}</ol>` : '';
      raiz.innerHTML = n === 1 ? grade + quem : n === 2 ? grade + quem + grade : grade.repeat(n);
    }
    const fim = this.acabou(n);
    raiz.querySelectorAll('.cl-grade').forEach((grade, b) => {
      const certa = g.linhas.findIndex((l) => l.cores[b] === 'ccccc'); // a linha em que esta palavra saiu
      const pronta = certa >= 0 && certa < eu.reveladas;
      grade.classList.toggle('pronta', n > 1 && pronta && !fim);
      [...grade.children].forEach((c, i) => {
        const [l, k] = [Math.floor(i / 5), i % 5];
        const linha = certa >= 0 && l > certa ? null : g.linhas[l];
        const vez = meu && !pronta && !fim && l === g.linhas.length;
        // Na que saiu, a palavra aparece com os acentos.
        const letra = linha ? (pronta && l === certa ? g.certas[b][k] : linha.palavra[k]) : vez ? eu.letras[k] : '';
        if (c.textContent !== letra) {
          c.textContent = letra;
          if (vez && letra && !semPressa()) c.animate([{ transform: 'scale(1.12)' }, { transform: 'none' }], 120);
        }
        const cor = linha ? linha.cores[b][k] : '';
        if ((c.dataset.c || '') !== cor) {
          c.dataset.c = cor;
          c.title = cor ? `${DICAS[cor]} · chute de ${linha.nome}` : '';
          c.style.setProperty('--k', k);
          c.classList.toggle('vira', !!cor && l >= eu.vistas);
        }
        c.classList.toggle('cheia', !!letra);
        c.classList.toggle('vez', vez);
        c.classList.toggle('aqui', vez && eu.casa === k);
        c.classList.toggle('ganhou', pronta && l === certa);
      });
    });
    raiz.querySelectorAll('.cl-quem li').forEach((li, i) => {
      li.textContent = g.linhas[i]?.nome || '';
      li.style.setProperty('--c', g.linhas[i]?.cor || 'transparent');
    });
  }

  // Cada tecla guarda o que já se sabe da letra. Com mais de uma palavra ela se divide: um pedaço para cada grade.
  pintarTeclado(g, fim) {
    const { modo } = this;
    // O teclado só muda de cor quando a linha termina de virar.
    const linhas = g.linhas.slice(0, this.meu[modo].reveladas);
    const sabe = Array.from({ length: modo }, (_, b) => {
      const s = {};
      for (const l of linhas) [...l.cores[b]].forEach((c, i) => (s[l.palavra[i]] = Math.max(s[l.palavra[i]] || 0, ORDEM[c])));
      return s;
    });
    const pronta = sabe.map((_, b) => linhas.some((l) => l.cores[b] === 'ccccc'));
    for (const b of this.painel.querySelectorAll('.cl-teclado [data-t]')) {
      const cores = sabe.map((s, i) => (modo > 1 && pronta[i] && !fim ? 'n' : ['', 'n', 'q', 'c'][s[b.dataset.t] || 0]));
      b.dataset.c = cores.every((c) => c === cores[0]) ? cores[0] : 'varias';
      cores.forEach((c, i) => b.style.setProperty(`--q${i}`, `var(--cor-${c || 'livre'})`));
    }
  }

  // As teclas do Termo: a letra entra na casinha escolhida e a escolha pula para a próxima vazia, dando a volta.
  // Com a linha cheia nenhuma fica escolhida, até clicar numa ou apagar.
  apertar(t) {
    const { modo } = this;
    const [g, eu] = [this.e.g[modo], this.meu[modo]];
    if (g.fim) {
      if (t === 'enter' && this.acabou(modo)) this.casa.jogar('nova', { modo });
      return;
    }
    const { letras, casa } = eu;
    if (t === 'apagar') {
      eu.casa = casa === null ? 4 : letras[casa] ? casa : Math.max(0, casa - 1);
      letras[eu.casa] = '';
    } else if (t === 'esquerda') eu.casa = casa === null ? 4 : Math.max(0, casa - 1);
    else if (t === 'direita') eu.casa = casa === null ? 0 : Math.min(4, casa + 1);
    else if (t === 'enter') {
      const palavra = letras.join('');
      if (palavra.length < 5) {
        eu.casa = letras.indexOf('');
        this.mostrar();
        return this.tremer('Faltam letras.');
      }
      if (g.linhas.some((l) => l.palavra === palavra)) return this.tremer('Esse já foi.');
      this.casa.jogar('chutar', { modo, palavra });
    } else if (casa !== null) {
      letras[casa] = t;
      eu.casa = [1, 2, 3, 4].map((d) => (casa + d) % 5).find((k) => !letras[k]) ?? null;
    }
    this.mostrar();
  }

  tremer(texto) {
    troca(this.q('.cl-recado'), limpo(texto));
    for (const c of this.painel.querySelectorAll('.cl-grade i.vez')) c.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], 260);
  }

  tecla(e, desceu) {
    if (!desceu) return false;
    const t = { Enter: 'enter', Backspace: 'apagar', ArrowLeft: 'esquerda', ArrowRight: 'direita', ' ': 'direita' }[e.key] || semAcento(e.key);
    if (t.length === 1 && !/[a-z]/.test(t)) return false;
    if (t.length > 1 && !['enter', 'apagar', 'esquerda', 'direita'].includes(t)) return false;
    this.apertar(t);
    return true;
  }
}
