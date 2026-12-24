// Quarto: Ludo, sempre com quatro cores (os pinguins completam). Sai da base com 1 ou 6; tirar 6, comer
// alguém ou chegar dá outra jogada, e três 6 seguidos perdem a vez. Duas peças da mesma cor na mesma casa da
// rua são uma barreira: as outras cores não param ali nem passam.
import { LUDO, naRua } from '../public/js/jogos/regras.js';
import { cadeiras } from './ajudas.js';

const VEZ_MS = 20_000;
const DORMIU_MS = 3_000;

export function ludo(mesa) {
  let timer = null;
  let seis = 0;
  let dormiu = [0, 0, 0, 0];
  const e = { fase: 'mesa', modo: 'curto', vez: -1, dado: 0, tres: false, barrado: false, rolou: 0, pode: [], pecas: [[], [], [], []], ate: 0, venceu: null, jogada: null };
  const parar = () => {
    clearTimeout(timer);
    Object.assign(e, { vez: -1, dado: 0, pode: [], pecas: [[], [], [], []], jogada: null });
  };

  // Para onde a peça iria com este número, ou null.
  const destino = (i, q, n) => {
    const p = e.pecas[i][q];
    if (p < 0) return n === 1 || n === 6 ? 0 : null; // sair da base sempre pode, mesmo com barreira na saída
    if (p >= LUDO.fim || p + n > LUDO.fim) return null;
    for (let k = 1; k <= n; k++) if (barreira(i, p + k)) return null;
    return p + n;
  };
  const barreira = (i, p) => {
    const casa = naRua(i, p);
    return casa !== null && e.pecas.some((l, j) => j !== i && l.filter((o) => naRua(j, o) === casa).length > 1);
  };
  const comidas = (i, para) => {
    const casa = naRua(i, para);
    if (casa === null || LUDO.seguras.includes(casa)) return [];
    return e.pecas.flatMap((l, j) => (j === i ? [] : l.map((p, q) => (naRua(j, p) === casa ? [j, q] : null)).filter(Boolean)));
  };

  const depoisDe = (ms, fn) => {
    clearTimeout(timer);
    timer = setTimeout(() => e.fase === 'jogando' && fn(), ms);
  };
  // Espera a pessoa (ou o pinguim) rolar ou escolher a peça; quem demora, vai no automático.
  const esperar = () => {
    const i = e.vez;
    const robo = e.j[i].pinguim;
    const ms = robo ? 550 + Math.random() * 350 : dormiu[i] >= 2 ? DORMIU_MS : VEZ_MS;
    e.ate = robo ? 0 : mesa.agora() + ms;
    depoisDe(ms, () => {
      if (!e.j[i].pinguim) dormiu[i]++;
      if (!e.dado) rolar();
      else if (e.pode.length) mover(melhor());
    });
  };
  const vezDe = (i) => {
    if (i !== e.vez) seis = 0;
    Object.assign(e, { vez: i, dado: 0, pode: [] });
    esperar();
    mesa.estado();
  };

  const rolar = () => {
    const i = e.vez;
    const n = 1 + Math.floor(Math.random() * 6);
    seis = n === 6 ? seis + 1 : 0;
    Object.assign(e, { dado: n, tres: seis === 3, rolou: e.rolou + 1, pode: seis === 3 ? [] : e.pecas[i].map((_, q) => q).filter((q) => destino(i, q, n) !== null) });
    e.barrado = !e.tres && !e.pode.length && e.pecas[i].some((p) => p >= 0 && p < LUDO.fim && p + n <= LUDO.fim);
    // Peças na mesma casa dão no mesmo: nem pergunta.
    const casas = new Set(e.pode.map((q) => e.pecas[i][q]));
    if (!e.pode.length) {
      e.ate = 0;
      depoisDe(1150, () => vezDe((i + 1) % 4));
    } else if (casas.size === 1) {
      e.ate = 0;
      depoisDe(850, () => mover(e.pode[0]));
    } else esperar();
    mesa.estado();
  };

  const mover = (q) => {
    const i = e.vez;
    const [de, para] = [e.pecas[i][q], destino(i, q, e.dado)];
    if (para === null) return;
    const comeu = comidas(i, para);
    e.pecas[i][q] = para;
    for (const [j, k] of comeu) e.pecas[j][k] = -1;
    e.jogada = { n: (e.jogada?.n || 0) + 1, i, q, de, para, comeu };
    e.pode = [];
    e.ate = 0;
    if (e.pecas[i].every((p) => p === LUDO.fim)) {
      clearTimeout(timer);
      Object.assign(e, { fase: 'fim', venceu: i, dado: 0 });
      e.j[i].pontos++;
      return mesa.estado();
    }
    const denovo = e.dado === 6 || comeu.length || para === LUDO.fim;
    mesa.estado();
    // Dá tempo de a peça andar até lá na tela de todo mundo.
    depoisDe(350 + Math.max(1, para - Math.max(de, 0)) * 130 + (comeu.length ? 500 : 0), () => vezDe(denovo ? i : (i + 1) % 4));
  };

  // O que o pinguim escolhe: chegar, comer, sair da base, fugir de quem vem atrás e, no resto, a mais adiantada.
  const melhor = () => {
    const i = e.vez;
    const perigo = (p) => {
      const casa = naRua(i, p);
      if (casa === null || LUDO.seguras.includes(casa)) return 0;
      return e.pecas.some((l, j) => j !== i && l.some((o) => naRua(j, o) !== null && [1, 2, 3, 4, 5, 6].includes((casa - naRua(j, o) + 52) % 52))) ? 1 : 0;
    };
    const nota = (q) => {
      const [de, para] = [e.pecas[i][q], destino(i, q, e.dado)];
      const [par, fecha] = [de, para].map((p) => p >= 0 && p <= 50 && e.pecas[i].some((o, k) => k !== q && o === p)); // em dupla ninguém come
      return (para === LUDO.fim ? 90 : 0) + comidas(i, para).length * 80 + (de < 0 ? 45 : 0) + (par ? 0 : perigo(de) * 30) + (fecha ? 6 : perigo(para) * -34) + (para > 50 && de <= 50 ? 25 : 0) + para * 0.3 + Math.random() * 6;
    };
    return [...e.pode].sort((a, b) => nota(b) - nota(a))[0];
  };

  const lugares = cadeiras(mesa, e, {
    n: 4,
    min: 4,
    comecar() {
      seis = 0;
      dormiu = [0, 0, 0, 0];
      const antes = e.venceu;
      Object.assign(e, { fase: 'jogando', venceu: null, jogada: null, pecas: e.j.map(() => (e.modo === 'curto' ? [0, -1] : [-1, -1, -1, -1])) });
      e.vez = -1;
      vezDe(antes !== null ? (antes + 1) % 4 : Math.floor(Math.random() * 4));
    },
    parar,
    chegou(i) {
      dormiu[i] = 0;
      if (e.vez === i && e.ate === 0 && (!e.dado || e.pode.length > 1)) esperar();
    },
  });

  return {
    estado: () => e,
    saiu(p) {
      const i = lugares.lado(p.id);
      lugares.sair(p.id);
      if (i >= 0 && e.fase === 'jogando' && e.vez === i && e.ate) esperar();
    },
    fechar: parar,
    acao(p, m) {
      if (m.acao === 'levantar') return this.saiu(p);
      if (m.acao === 'modo') {
        if (e.fase === 'jogando' || lugares.lado(p.id) < 0 || !['curto', 'completo'].includes(m.modo)) return;
        e.modo = m.modo;
        return mesa.estado();
      }
      if (lugares.acao(p, m)) return;
      const i = lugares.lado(p.id);
      if (i < 0 || e.fase !== 'jogando' || e.vez !== i) return;
      dormiu[i] = 0;
      if (m.acao === 'rolar' && !e.dado) rolar();
      else if (m.acao === 'mover' && e.pode.length && e.pode.includes(m.q)) mover(m.q);
    },
  };
}
