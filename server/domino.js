// Cozinha, na mesinha do canto: dominó de pontas, de 2 a 4, cada um por si.
// Sete pedras para cada um. Quem tem a maior carroça abre, e a vez roda: encaixe numa das duas pontas. Quem não
// tem pedra que sirva compra do monte até achar; sem monte, passa. Ganha quem baixar tudo primeiro ou, se a mesa
// fechar (ninguém mais consegue jogar), quem ficou com menos pontos na mão.
import { PEDRAS, ehCarroca, encaixa, ladosDa, pontosDa } from '../public/js/jogos/regras.js';
import { cadeiras, embaralhar } from './ajudas.js';

const VEZ_MS = 30_000;
const DORMIU_MS = 5_000; // quem já perdeu a vez duas vezes seguidas não segura mais a mesa
const COMPRA_MS = 800;
const PASSA_MS = 1_600;
const MAO = 7;

export function domino(mesa) {
  let maos = [];
  let monte = [];
  let dormiu = [];
  let timer = null;
  // abre: a pedra que tem que começar. passo: 'vez', 'compra' (não tem o que jogar, mas tem monte) ou 'passa'.
  const zero = () => ({ passo: '', vez: -1, abre: null, qtd: [0, 0, 0, 0], monte: 0, linha: [], meio: 0, ate: 0, jogada: null });
  const e = { fase: 'mesa', venceu: [], fechou: false, restos: null, ...zero() };

  const parar = () => {
    clearTimeout(timer);
    maos = [];
    monte = [];
    Object.assign(e, { venceu: [], fechou: false, restos: null, ...zero() });
  };
  const quais = () => e.j.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  const serve = (p) => (e.linha.length ? ladosDa(e.linha, p).length > 0 : p === e.abre);
  const pode = (i) => maos[i].some(serve);
  const registrar = (d) => {
    e.jogada = { n: (e.jogada?.n || 0) + 1, ...d };
  };

  const mostrarMao = (i) => {
    const p = e.j[i];
    if (p && !p.pinguim) mesa.para(p.id, { ev: 'mao', mao: maos[i] || [] });
  };
  const contar = () => {
    e.qtd = e.j.map((_, i) => maos[i]?.length || 0);
    e.monte = monte.length;
    mesa.estado();
  };

  // Marca de quem é a vez, o que dá para fazer nela e a hora em que o jogo resolve sozinho.
  const esperar = () => {
    const i = e.vez;
    clearTimeout(timer);
    e.passo = pode(i) ? 'vez' : monte.length ? 'compra' : 'passa';
    const { passo } = e;
    const robo = e.j[i].pinguim;
    const ms = passo === 'passa' ? PASSA_MS : robo ? (passo === 'compra' ? COMPRA_MS : 1100 + Math.random() * 1500) : dormiu[i] >= 2 ? DORMIU_MS : VEZ_MS;
    e.ate = robo || passo === 'passa' ? 0 : mesa.agora() + ms;
    timer = setTimeout(() => {
      if (e.fase !== 'jogando' || e.vez !== i || e.passo !== passo) return;
      if (passo === 'passa') return passar(i);
      if (!robo) dormiu[i]++;
      if (passo === 'compra') return comprar(i, !robo);
      const [p, lado] = escolher(i);
      baixar(i, p, lado);
    }, ms);
  };

  const seguir = () => {
    const l = quais();
    e.vez = l[(l.indexOf(e.vez) + 1) % l.length];
    if (!monte.length && !l.some(pode)) return acabar(null);
    esperar();
    contar();
  };

  const acabar = (bateu) => {
    clearTimeout(timer);
    const l = quais();
    const soma = (i) => maos[i].reduce((n, p) => n + pontosDa(p), 0);
    const menor = Math.min(...l.map(soma));
    const venceu = bateu === null ? l.filter((i) => soma(i) === menor) : [bateu];
    for (const i of venceu) e.j[i].pontos++;
    // No fim todo mundo mostra o que sobrou na mão.
    Object.assign(e, { fase: 'fim', passo: '', vez: -1, ate: 0, venceu, fechou: bateu === null, restos: e.j.map((x, i) => (x ? maos[i] : [])) });
    contar();
  };

  const baixar = (i, p, lado) => {
    if (e.vez !== i || e.passo !== 'vez') return;
    const k = maos[i].indexOf(p);
    if (k < 0 || !serve(p)) return;
    const virada = encaixa(e.linha, p, lado);
    if (!virada) return;
    if (!e.linha.length || lado) e.linha.push(virada);
    else {
      e.linha.unshift(virada);
      e.meio++;
    }
    maos[i].splice(k, 1);
    registrar({ i, p, lado });
    mostrarMao(i);
    if (!maos[i].length) return acabar(i);
    seguir();
  };

  // tudo: compra de uma vez até achar uma que sirva (para quem está demorando).
  const comprar = (i, tudo = false) => {
    if (e.vez !== i || e.passo !== 'compra') return;
    let n = 0;
    do {
      maos[i].push(monte.pop());
      n++;
    } while (tudo && monte.length && !pode(i));
    registrar({ i, comprou: n });
    mostrarMao(i);
    esperar();
    contar();
  };

  const passar = (i) => {
    registrar({ i, passou: true });
    seguir();
  };

  // ---------- os pinguins ----------

  // Livra-se das pesadas e das carroças, mas guarda variedade: a melhor é a que deixa mais opções na próxima vez.
  const escolher = (i) => {
    if (!e.linha.length) return [e.abre, 1];
    const jogadas = maos[i].flatMap((p) => ladosDa(e.linha, p).map((l) => [p, l]));
    const nota = ([p, lado]) => {
      const virada = encaixa(e.linha, p, lado);
      const pontas = lado ? [e.linha[0][0], virada[1]] : [virada[0], e.linha.at(-1)[1]];
      const servem = maos[i].filter((q) => q !== p && (pontas.includes(q[0]) || pontas.includes(q[1]))).length;
      return pontosDa(p) * 0.35 + (ehCarroca(p) ? 2.4 : 0) + servem * 1.7 + Math.random() * 1.5;
    };
    return jogadas.map((j) => [nota(j), j]).sort((a, b) => b[0] - a[0])[0][1];
  };

  const lugares = cadeiras(mesa, e, {
    n: 4,
    solo: 4,
    comecar() {
      parar();
      const pedras = embaralhar(PEDRAS);
      const l = quais();
      maos = e.j.map((x) => (x ? pedras.splice(-MAO).sort((a, b) => b.localeCompare(a)) : []));
      monte = pedras;
      dormiu = e.j.map(() => 0);
      // Abre a maior carroça; se ninguém tem nenhuma, a pedra de mais pontos.
      const peso = (p) => (ehCarroca(p) ? 100 : 0) + pontosDa(p) + Number(p[0]) / 10;
      const abre = l.flatMap((i) => maos[i]).sort((a, b) => peso(b) - peso(a))[0];
      Object.assign(e, { fase: 'jogando', abre, vez: l.find((i) => maos[i].includes(abre)) });
      registrar({ deu: true });
      l.forEach(mostrarMao);
      esperar();
      contar();
    },
    parar,
    chegou(i) {
      dormiu[i] = 0;
      mostrarMao(i);
      if (e.vez === i) esperar();
    },
  });

  return {
    estado: () => e,
    entrou(p) {
      const i = lugares.lado(p.id);
      if (i >= 0 && e.fase === 'jogando') mostrarMao(i);
    },
    saiu(p) {
      const i = lugares.lado(p.id);
      lugares.sair(p.id);
      if (i < 0 || e.fase !== 'jogando' || e.vez !== i) return;
      esperar(); // agora é a vez do pinguim que assumiu
      mesa.estado();
    },
    fechar: parar,
    acao(p, m) {
      if (m.acao === 'levantar') return this.saiu(p);
      if (lugares.acao(p, m)) return;
      const i = lugares.lado(p.id);
      if (i < 0 || e.fase !== 'jogando') return;
      dormiu[i] = 0;
      if (m.acao === 'jogar' && PEDRAS.includes(m.p)) baixar(i, m.p, m.lado === 0 ? 0 : 1);
      else if (m.acao === 'comprar') comprar(i);
    },
  };
}
