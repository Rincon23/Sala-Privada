// Biblioteca: cinco letras. A grade é uma só para o cômodo inteiro: cada chute é de alguém e ajuda todo mundo.
import { bip, el, limpo, semAcento, semPressa } from './comum.js';

const FILAS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const ORDEM = { n: 1, q: 2, c: 3 };
const DICAS = { c: 'Lugar certo', q: 'Tem, mas em outro lugar', n: 'Não tem' };
const VIRADA = 1050; // quanto as cinco letras levam para virar (o ritmo está em .vira, no app.css)

export class CincoLetras {
  constructor(casa) {
    this.casa = casa;
    this.e = { linhas: [], fim: null, palavra: null, seguidas: 0, vitorias: 0 };
    this.digitada = '';
    this.vistas = 0;
    this.reveladas = 0; // linhas que já acabaram de virar
    const grade = '<i></i>'.repeat(30);
    this.peca = el(`<div class="cl-quadro"><div class="cl-grade">${grade}</div></div>`);
    this.painel = el(`<div class="cl">
      <div class="cl-mesa"><div class="cl-grade">${grade}</div><ol class="cl-quem">${'<li></li>'.repeat(6)}</ol></div>
      <p class="cl-recado" role="status"></p>
      <div class="cl-pe">
        <div class="cl-teclado">${FILAS.map((f, i) => `<div>${i === 2 ? '<button type="button" data-t="enter" class="larga">Chutar</button>' : ''}${[...f].map((l) => `<button type="button" data-t="${l}">${l}</button>`).join('')}${i === 2 ? '<button type="button" data-t="apagar" class="larga" aria-label="Apagar">⌫</button>' : ''}</div>`).join('')}</div>
        <button class="btn cl-outra" type="button" hidden>Outra palavra</button>
      </div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.cl-teclado').addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (b) this.apertar(b.dataset.t);
    });
    this.q('.cl-outra').addEventListener('click', () => casa.jogar('nova'));
    this.mostrar();
  }

  // O fim só vale depois que a última linha vira: antes disso, contar o resultado estraga a graça.
  get acabou() {
    return this.reveladas >= this.e.linhas.length && this.e.fim;
  }

  resumo() {
    const n = this.e.linhas.length;
    return this.acabou === 'acertou' ? 'acertaram!' : this.acabou ? 'palavra nova?' : n ? `chute ${n} de 6` : '';
  }

  receber(msg) {
    if (msg.ev === 'inexistente') return this.tremer(`“${msg.palavra.toUpperCase()}” não está no dicionário.`);
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    // O chute só sai da linha quando o servidor aceita: se a palavra não existe, dá para corrigir.
    if (this.e.linhas.some((l) => l.palavra === this.digitada)) this.digitada = '';
    if (this.e.linhas.length < this.vistas) {
      this.vistas = 0;
      this.digitada = '';
      clearTimeout(this.virando);
      this.virando = null;
    }
    const chegou = this.recebeu && this.e.linhas.length > antes.linhas.length;
    if (chegou && !semPressa()) {
      clearTimeout(this.virando);
      this.virando = setTimeout(() => {
        this.virando = null;
        this.reveladas = this.e.linhas.length;
        this.mostrar();
      }, VIRADA);
    }
    if (!this.virando) this.reveladas = this.e.linhas.length;
    if (chegou && this.casa.aberto()) {
      const cores = this.e.linhas.at(-1).cores;
      [...cores].forEach((c, i) => bip(this.casa.som(), c === 'c' ? 660 : c === 'q' ? 440 : 220, 0.09, { tipo: 'triangle', vol: 0.09, atraso: 0.12 + i * 0.13 }));
      if (this.e.fim === 'acertou') [523, 659, 784, 1047].forEach((f, i) => bip(this.casa.som(), f, 0.22, { tipo: 'triangle', vol: 0.1, atraso: 0.95 + i * 0.09 }));
    }
    if (this.recebeu && this.e.fim === 'acertou' && !antes.fim) setTimeout(() => this.casa.festejar(), VIRADA);
    this.recebeu = true;
    this.mostrar();
  }

  mostrar() {
    const { linhas } = this.e;
    const fim = this.acabou;
    for (const [raiz, meu] of [[this.peca, false], [this.painel, true]]) {
      const casas = raiz.querySelectorAll('.cl-grade i');
      casas.forEach((c, i) => {
        const [l, k] = [Math.floor(i / 5), i % 5];
        const linha = linhas[l];
        const vez = meu && l === linhas.length && !this.e.fim;
        const letra = linha ? linha.palavra[k] : vez ? this.digitada[k] || '' : '';
        if (c.textContent !== letra) {
          c.textContent = letra;
          if (vez && letra && !semPressa()) c.animate([{ transform: 'scale(1.12)' }, { transform: 'none' }], 120);
        }
        const cor = linha ? linha.cores[k] : '';
        if ((c.dataset.c || '') !== cor) {
          c.dataset.c = cor;
          c.title = DICAS[cor] || '';
          c.style.setProperty('--k', k);
          c.classList.toggle('vira', !!cor && l >= this.vistas);
        }
        c.classList.toggle('cheia', !!letra);
        c.classList.toggle('vez', vez);
        c.classList.toggle('ganhou', fim === 'acertou' && l === linhas.length - 1);
      });
    }
    this.vistas = linhas.length;
    this.painel.querySelectorAll('.cl-quem li').forEach((li, i) => {
      li.textContent = linhas[i]?.nome || '';
      li.style.setProperty('--c', linhas[i]?.cor || 'transparent');
    });
    const sabe = {};
    // O teclado só muda de cor quando a linha termina de virar.
    for (const l of linhas.slice(0, this.reveladas)) [...l.palavra].forEach((c, i) => (sabe[c] = Math.max(sabe[c] || 0, ORDEM[l.cores[i]])));
    for (const b of this.painel.querySelectorAll('.cl-teclado [data-t]')) b.dataset.c = ['', 'n', 'q', 'c'][sabe[b.dataset.t] || 0];
    this.q('.cl-outra').hidden = !fim;
    this.q('.cl-teclado').classList.toggle('guardado', !!fim);
    const seguidas = this.e.seguidas > 1 ? ` ${this.e.seguidas} seguidas!` : '';
    this.q('.cl-recado').innerHTML =
      fim === 'acertou'
        ? `<b>${limpo(linhas.at(-1).nome)}</b> acertou: <b class="cl-certa">${limpo(this.e.palavra)}</b>.${seguidas}`
        : fim
          ? `Não foi dessa vez. Era <b class="cl-certa">${limpo(this.e.palavra)}</b>.`
          : linhas.length
            ? '<i data-c="c"></i>lugar certo <i data-c="q"></i>tem, em outro lugar <i data-c="n"></i>não tem'
            : 'Seis chutes, todo mundo da biblioteca junto. Só valem palavras do dicionário.';
    this.casa.mudou();
  }

  apertar(t) {
    if (this.e.fim) {
      if (t === 'enter' && this.acabou) this.casa.jogar('nova');
      return;
    }
    if (t === 'apagar') this.digitada = this.digitada.slice(0, -1);
    else if (t === 'enter') {
      if (this.digitada.length < 5) return this.tremer('Faltam letras.');
      if (this.e.linhas.some((l) => l.palavra === this.digitada)) return this.tremer('Esse já foi.');
      this.casa.jogar('chutar', { palavra: this.digitada });
    } else if (this.digitada.length < 5) this.digitada += t;
    this.mostrar();
  }

  tremer(texto) {
    this.q('.cl-recado').textContent = texto;
    const casas = [...this.painel.querySelectorAll('.cl-grade i')].slice(this.e.linhas.length * 5, this.e.linhas.length * 5 + 5);
    for (const c of casas) c.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], 260);
  }

  tecla(e, desceu) {
    if (!desceu) return false;
    if (e.key === 'Enter') this.apertar('enter');
    else if (e.key === 'Backspace') this.apertar('apagar');
    else {
      const l = semAcento(e.key);
      if (!/^[a-z]$/.test(l)) return false;
      this.apertar(l);
    }
    return true;
  }
}
