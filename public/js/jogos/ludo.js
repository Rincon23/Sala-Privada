// Quarto: Ludo no tapete, sempre com as quatro cores (os pinguins completam). O servidor rola o dado; aqui a
// peça anda casa por casa até onde ele mandou.
import { bip, el, limpo, semPressa, troca } from './comum.js';
import { Mesa, Relogio } from './mesa.js';
import { LUDO, naRua } from './regras.js';

// O tabuleiro de 15 x 15: a rua de 52 casas começa na saída do verde e dá a volta no sentido do relógio.
const RUA = [];
const reta = (x, y, dx, dy, n) => {
  for (let k = 0; k < n; k++) RUA.push([x + dx * k, y + dy * k]);
};
reta(1, 6, 1, 0, 5); reta(6, 5, 0, -1, 6); reta(7, 0, 1, 0, 1);
reta(8, 0, 0, 1, 6); reta(9, 6, 1, 0, 6); reta(14, 7, 0, 1, 1);
reta(14, 8, -1, 0, 6); reta(8, 9, 0, 1, 6); reta(7, 14, -1, 0, 1);
reta(6, 14, 0, -1, 6); reta(5, 8, -1, 0, 6); reta(0, 7, 0, -1, 1); reta(0, 6, 1, 0, 1);
const FINAL = [(k) => [1 + k, 7], (k) => [7, 1 + k], (k) => [13 - k, 7], (k) => [7, 13 - k]];
const CANTO = [[0, 0], [9, 0], [9, 9], [0, 9]];
const VAGAS = [[1.4, 1.4], [3.6, 3.6], [3.6, 1.4], [1.4, 3.6]];
const CHEGADA = [[6.1, 7], [7, 6.1], [7.9, 7], [7, 7.9]];

const lugarDe = (i, q, p) => {
  if (p < 0) return [CANTO[i][0] + VAGAS[q][0], CANTO[i][1] + VAGAS[q][1]];
  if (p === LUDO.fim) return CHEGADA[i];
  const casa = naRua(i, p);
  return casa === null ? FINAL[i](p - 51) : RUA[casa];
};
const ESTRELA = (x, y) => `<path transform="translate(${x + 0.5} ${y + 0.5}) scale(0.034)" d="M0-11 3.200-3.900 11-3.200 5.200 2 7 9.500 0 5.500-7 9.500-5.200 2-11-3.200-3.200-3.900z" fill="#fff" opacity=".85"/>`;

const TABULEIRO = (() => {
  const c = LUDO.cores;
  const casa = (x, y, cor) => `<rect x="${x + 0.04}" y="${y + 0.04}" width=".92" height=".92" rx=".16" fill="${cor}"/>`;
  let s = '<rect width="15" height="15" rx=".7" fill="#e9dcc3"/>';
  CANTO.forEach(([x, y], i) => {
    s += `<rect x="${x + 0.12}" y="${y + 0.12}" width="5.760" height="5.760" rx=".9" fill="${c[i]}"/><rect x="${x + 0.85}" y="${y + 0.85}" width="4.300" height="4.300" rx=".8" fill="#fffaf0"/>`;
    for (const [vx, vy] of VAGAS) s += `<circle cx="${x + vx + 0.5}" cy="${y + vy + 0.5}" r=".78" fill="${c[i]}" opacity=".28"/>`;
  });
  RUA.forEach(([x, y], k) => (s += casa(x, y, k % 13 === 0 ? c[k / 13] : '#fffaf0')));
  for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) s += casa(...FINAL[i](k), c[i]);
  for (const k of LUDO.seguras) s += k % 13 ? ESTRELA(...RUA[k]).replace('#fff', '#c9b48f').replace('.85', '1') : ESTRELA(...RUA[k]);
  s += [`6,6 7.5,7.5 6,9`, `6,6 7.5,7.5 9,6`, `9,6 7.5,7.5 9,9`, `6,9 7.5,7.5 9,9`].map((p, i) => `<polygon points="${p}" fill="${c[i]}"/>`).join('');
  return `<svg viewBox="0 0 15 15" aria-hidden="true">${s}</svg>`;
})();
const PINTAS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dado = (n) => [...Array(9)].map((_, k) => `<i class="${PINTAS[n]?.includes(k) ? 'on' : ''}"></i>`).join('');
const NOMES = ['verde', 'amarelo', 'azul', 'vermelho'];

export class Ludo {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', modo: 'curto', j: [null, null, null, null], vez: -1, dado: 0, rolou: 0, pode: [], pecas: [[], [], [], []], ate: 0, venceu: null, jogada: null };
    this.peca = el('<div class="peca-solta"></div>');
    this.mesa = new Mesa(casa, { nome: 'ludo', cores: LUDO.cores, noMeio: true });
    this.relogio = new Relogio(casa);
    this.painel = el(`<div class="lu">
      <div class="lu-mesa">${TABULEIRO}<div class="lu-pecas"></div></div>
      <div class="lu-lado">
        <div class="lu-vez"><button type="button" class="lu-dado" data-a="rolar" aria-label="Rolar o dado">${dado(1)}</button><p class="lu-recado" role="status"></p></div>
        <div class="lu-modo" role="group" aria-label="Tamanho da partida"><button type="button" class="chip" data-modo="curto">Curta: 2 peças</button><button type="button" class="chip" data-modo="completo">Completa: 4 peças</button></div>
      </div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.lu-vez').after(this.relogio.el, this.mesa.gente);
    this.q('.lu-lado').append(this.mesa.botoes);
    this.figuras = new Map(); // 'i-q' -> botão
    this.painel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.q) casa.jogar('mover', { q: Number(b.dataset.q) });
      else if (b?.dataset.modo) casa.jogar('modo', { modo: b.dataset.modo });
      else if (b?.classList.contains('lu-dado')) this.rolar();
    });
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  get minhaVez() {
    return this.e.fase === 'jogando' && this.lado >= 0 && this.e.vez === this.lado;
  }

  rolar() {
    if (this.minhaVez && !this.e.dado) this.casa.jogar('rolar');
  }

  tecla(e, desceu) {
    if (!desceu) return false;
    if (e.key === ' ' || e.key === 'Enter') return this.rolar(), true;
    const q = this.minhaVez ? this.e.pode[Number(e.key) - 1] : undefined;
    if (q === undefined) return false;
    this.casa.jogar('mover', { q });
    return true;
  }

  resumo() {
    return this.mesa.resumo(this.e, this.e.vez);
  }

  receber(msg) {
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    const { e } = this;
    const som = this.casa.som();
    const vejo = this.casa.aberto();
    if (this.recebeu && e.rolou !== antes.rolou && e.fase === 'jogando' && e.dado) this.girar(e.dado);
    const j = e.jogada;
    const nova = this.recebeu && j && j.n !== antes.jogada?.n;
    this.mostrar(nova ? j : null);
    if (nova && vejo) {
      const passos = Math.max(1, j.para - Math.max(j.de, 0));
      for (let k = 0; k < passos; k++) bip(som, 300 + k * 22, 0.05, { tipo: 'triangle', vol: 0.09, atraso: k * 0.13 });
      if (j.comeu.length) bip(som, 420, 0.4, { ate: 90, tipo: 'sawtooth', vol: 0.07, atraso: passos * 0.13 });
      if (j.para === LUDO.fim) [659, 784, 988].forEach((f, k) => bip(som, f, 0.14, { tipo: 'triangle', vol: 0.1, atraso: passos * 0.13 + k * 0.08 }));
    }
    if (this.recebeu && this.minhaVez && !e.dado && antes.vez !== e.vez && vejo) bip(som, 587, 0.14, { ate: 784, tipo: 'sine', vol: 0.09 });
    if (this.recebeu && e.fase === 'fim' && antes.fase === 'jogando' && e.venceu === this.lado) setTimeout(() => this.casa.festejar(), 700);
    this.recebeu = true;
  }

  // O dado sacode, mostra umas faces e para na que o servidor tirou.
  girar(n) {
    const d = this.q('.lu-dado');
    clearInterval(this.sacode);
    const pronto = (tarde) => {
      clearInterval(this.sacode);
      this.girando = false;
      d.innerHTML = dado(n);
      d.classList.remove('gira');
      if (tarde) this.mostrar(); // só agora o texto conta o número
    };
    if (semPressa() || !this.casa.aberto()) return pronto();
    this.girando = true;
    d.classList.add('gira');
    let k = 0;
    bip(this.casa.som(), 900, 0.03, { vol: 0.03 });
    this.sacode = setInterval(() => {
      if (++k > 6) return pronto(true);
      d.innerHTML = dado(1 + Math.floor(Math.random() * 6));
      if (k % 2) bip(this.casa.som(), 700 + Math.random() * 400, 0.025, { vol: 0.025 });
    }, 65);
  }

  mostrar(jogada = null) {
    const { e, lado } = this;
    const jogando = e.fase === 'jogando';
    this.painel.classList.toggle('minha-vez', this.minhaVez);
    this.painel.dataset.fase = e.fase;
    this.porPecas(jogada);
    const d = this.q('.lu-dado');
    d.disabled = !this.minhaVez || !!e.dado;
    d.classList.toggle('chama', this.minhaVez && !e.dado);
    d.style.setProperty('--c', jogando ? LUDO.cores[e.vez] : 'var(--panel-3)');
    this.q('.lu-modo').hidden = jogando || lado < 0;
    for (const b of this.painel.querySelectorAll('[data-modo]')) b.setAttribute('aria-pressed', b.dataset.modo === e.modo);
    const nome = this.mesa.nomeDe(e, e.vez);
    troca(
      this.q('.lu-recado'),
      limpo(
        e.fase === 'fim'
          ? e.venceu === lado
            ? 'Você levou todas as peças. Ganhou!'
            : `${this.mesa.nomeDe(e, e.venceu)} levou todas as peças e ganhou.`
          : !jogando
            ? lado < 0
              ? 'Para 4 jogadores; os pinguins completam. Sai da base com 1 ou 6, a estrela protege, e duas peças juntas fecham a passagem.'
              : `Você é o ${NOMES[lado]}. Os lugares livres ficam com os pinguins.`
            : this.girando
              ? this.minhaVez ? 'Rolando…' : `Vez de ${nome}: rolando…`
            : this.minhaVez
              ? !e.dado
                ? 'Sua vez: role o dado.'
                : e.pode.length > 1
                  ? `Tirou ${e.dado}. Qual peça anda?`
                  : e.pode.length
                    ? `Tirou ${e.dado}.`
                    : e.tres
                      ? 'Três 6 seguidos: perdeu a vez.'
                      : e.barrado
                        ? `Tirou ${e.dado}: duas peças juntas fecham a passagem.`
                        : `Tirou ${e.dado}: nenhuma peça anda.`
              : `Vez de ${nome}${e.dado ? `: tirou ${e.tres ? 'três 6 seguidos e perdeu a vez' : e.dado}` : ''}.`,
      ),
    );
    this.relogio.mostrar(jogando ? e.ate : 0, 20_000);
    this.mesa.mostrar(e, { vez: e.vez, conta: (p, i) => (e.fase === 'mesa' ? p.pontos || '' : `${e.pecas[i].filter((x) => x === LUDO.fim).length}/${e.pecas[i].length}`) });
    this.casa.mudou();
  }

  porPecas(jogada) {
    const { e } = this;
    const area = this.q('.lu-pecas');
    const fica = new Set();
    // Peças que dividem uma casa ficam lado a lado.
    const casas = {};
    const pos = e.pecas.map((l, i) => l.map((p, q) => {
      const [x, y] = lugarDe(i, q, p);
      (casas[`${x},${y}`] ||= []).push(`${i}-${q}`);
      return [x, y];
    }));
    e.pecas.forEach((l, i) => l.forEach((p, q) => {
      const id = `${i}-${q}`;
      fica.add(id);
      let b = this.figuras.get(id);
      if (!b) {
        b = el(`<button type="button" class="lu-peca" data-q="${q}" style="--c:${LUDO.cores[i]}" aria-label="Peça ${NOMES[i]} ${q + 1}"><i></i></button>`);
        this.figuras.set(id, b);
        area.append(b);
      }
      const pode = this.minhaVez && i === this.lado && e.pode.length > 1 && e.pode.includes(q);
      b.disabled = !pode;
      b.classList.toggle('pode', pode);
      const [x, y] = pos[i][q];
      const juntos = casas[`${x},${y}`];
      const k = juntos.indexOf(id);
      const [dx, dy] = juntos.length > 1 ? [(k % 2 ? 0.2 : -0.2), juntos.length > 2 ? (k > 1 ? 0.2 : -0.2) : 0] : [0, 0];
      const em = ([a, c], sx = dx, sy = dy) => `translate(${(a + sx) * 100}%, ${(c + sy) * 100}%)`;
      const antes = b.style.transform;
      b.style.transform = em([x, y]);
      b.classList.toggle('junto', juntos.length > 1);
      if (!antes || antes === b.style.transform || semPressa() || !this.casa.aberto()) return;
      if (jogada && jogada.i === i && jogada.q === q) {
        const cam = [{ transform: antes }];
        for (let z = Math.max(jogada.de, -1) + 1; z <= jogada.para; z++) cam.push({ transform: em(lugarDe(i, q, z), 0, 0) });
        cam[cam.length - 1] = { transform: em([x, y]) };
        b.style.zIndex = 5;
        b.animate(cam, { duration: (cam.length - 1) * 130, easing: 'linear' }).onfinish = () => (b.style.zIndex = '');
      } else {
        const comido = jogada?.comeu.some(([a, c]) => a === i && c === q);
        const espera = comido ? Math.max(1, jogada.para - Math.max(jogada.de, 0)) * 130 : 0;
        b.animate([{ transform: antes }, { transform: em([x, y]) }], { duration: comido ? 420 : 160, delay: espera, fill: 'backwards', easing: 'ease-in-out' });
      }
    }));
    for (const [id, b] of this.figuras) if (!fica.has(id)) b.remove(), this.figuras.delete(id);
  }
}
