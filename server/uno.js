// Quarto: Uno, de 2 a 6. Cada um só recebe as próprias cartas; dos outros, só quantas têm.
// Regra oficial: +2 e +4 não se empilham, e quem leva um +4 pode desafiar (só vale jogar +4 sem ter a cor da
// mesa). Na caseira vale acumular: em cima de +2 vai +2 ou +4, em cima de +4 só outro +4.
import { CORES, META, baralho, pontosDe, serve, valorDe } from '../public/js/jogos/uno-regras.js';
import { cadeiras, embaralhar, sortear } from './ajudas.js';

const VEZ_MS = 25_000;
const PAGA_MS = 1_100; // o +2 oficial: não há o que decidir, as cartas vêm sozinhas
const DORMIU_MS = 5_000; // quem já perdeu a vez duas vezes seguidas não segura mais a mesa

export function uno(mesa) {
  let maos = [];
  let monte = [];
  let lixo = [];
  let dormiu = [];
  let disse = []; // falou UNO antes de baixar a penúltima
  let timer = null;
  let fofoca = null; // o pinguim que vai denunciar quem esqueceu
  let blefou = false; // quem jogou o +4 tinha a cor da mesa: segredo até alguém desafiar
  // desafio: { de: quem jogou o +4, cor: a que estava na mesa }. abriu: { v, i } quando a primeira carta já fez efeito.
  const e = { fase: 'mesa', modo: 'oficial', desafio: null, abriu: null, ganhou: 0, vez: -1, dir: 1, topo: null, cor: 'r', acum: 0, qtd: [], monte: 0, falta: -1, comprou: -1, ate: 0, venceu: null, jogada: null };
  const parar = () => {
    clearTimeout(timer);
    clearTimeout(fofoca);
    maos = [];
    Object.assign(e, { vez: -1, topo: null, qtd: [], acum: 0, desafio: null, abriu: null, falta: -1, jogada: null });
  };

  const mostrarMao = (i) => {
    const p = e.j[i];
    if (p && !p.pinguim) mesa.para(p.id, { ev: 'mao', mao: maos[i] || [] });
  };
  const contas = () => {
    e.qtd = e.j.map((x, i) => (x ? maos[i]?.length || 0 : 0));
    e.monte = monte.length;
  };
  const tirar = (i, n) => {
    const tinha = maos[i].length;
    for (let k = 0; k < n; k++) {
      if (!monte.length) {
        monte = embaralhar(lixo);
        lixo = [];
      }
      if (!monte.length) break;
      maos[i].push(monte.pop());
    }
    disse[i] = false;
    mostrarMao(i);
    return maos[i].length - tinha;
  };
  const depois = (i, passos = 1) => {
    let k = i;
    for (let q = 0; q < passos; q++) do k = (k + e.dir + e.j.length) % e.j.length; while (!e.j[k]);
    return k;
  };
  const registrar = (d) => {
    e.jogada = { n: (e.jogada?.n || 0) + 1, ...d };
  };

  const vezDe = (i) => {
    e.vez = i;
    e.comprou = -1;
    e.abriu = null;
    esperar();
  };
  // O relógio da vez: o pinguim joga logo, e quem não joga compra e passa.
  const esperar = () => {
    clearTimeout(timer);
    const i = e.vez;
    const robo = e.j[i].pinguim;
    const paga = e.modo === 'oficial' && e.acum > 0 && !e.desafio;
    const ms = paga ? PAGA_MS : robo ? 900 + Math.random() * 900 : dormiu[i] >= 2 ? DORMIU_MS : VEZ_MS;
    e.ate = robo || paga ? 0 : mesa.agora() + ms;
    timer = setTimeout(() => {
      if (e.fase !== 'jogando' || e.vez !== i) return;
      if (paga) return comprar(i);
      if (e.j[i].pinguim) return robozinho(i);
      dormiu[i]++;
      if (e.comprou === i) passar(i);
      else comprar(i);
    }, ms);
  };
  const contar = () => {
    contas();
    mesa.estado();
  };

  const acabar = (i) => {
    clearTimeout(timer);
    clearTimeout(fofoca);
    // Bateu com carta de comprar: quem vem depois ainda compra, e essas também entram na conta.
    const v = valorDe(e.topo);
    if (v === '+2' || v === '+4') tirar(depois(i), e.acum + Number(v));
    const ganhou = maos.flat().reduce((s, c) => s + pontosDe(c), 0);
    Object.assign(e, { fase: 'fim', venceu: i, falta: -1, acum: 0, ganhou });
    e.j[i].pontos += ganhou;
    contar();
  };

  const baixar = (i, k, cor) => {
    const c = maos[i][k];
    const doMonte = e.comprou === i;
    if (!c || !serve(c, e) || (doMonte && k !== maos[i].length - 1)) return false;
    if (c[0] === 'x' && !Object.hasOwn(CORES, cor)) return false;
    const corAntes = e.cor;
    blefou = c === 'x+4' && maos[i].some((x) => x[0] === corAntes);
    maos[i].splice(k, 1);
    if (e.topo) lixo.push(e.topo);
    e.falta = -1;
    Object.assign(e, { topo: c, cor: c[0] === 'x' ? cor : c[0] });
    registrar({ i, c });
    mostrarMao(i);
    if (!maos[i].length) return acabar(i), true;
    if (maos[i].length === 1 && !disse[i]) esqueceu(i);
    const v = valorDe(c);
    const dupla = e.j.filter(Boolean).length === 2;
    if (v === 'I') e.dir = -e.dir;
    if (v === '+2') e.acum += 2;
    if (v === '+4') e.acum += 4;
    if (v === '+4' && e.modo === 'oficial') e.desafio = { de: i, cor: corAntes };
    vezDe(depois(i, v === 'P' || (v === 'I' && dupla) ? 2 : 1));
    contar();
    return true;
  };
  const comprar = (i) => {
    e.falta = -1;
    if (e.acum) {
      const n = tirar(i, e.acum);
      Object.assign(e, { acum: 0, desafio: null });
      registrar({ i, comprou: n });
      vezDe(depois(i));
      return contar();
    }
    if (e.comprou === i) return;
    const veio = tirar(i, 1); // 0 quando todas as cartas já estão nas mãos
    if (veio) registrar({ i, comprou: 1 });
    if (veio && serve(maos[i].at(-1), e)) {
      e.comprou = i;
      esperar();
    } else vezDe(depois(i));
    contar();
  };
  // Duvidou do +4. Era blefe: quem jogou compra as quatro e a vez segue. Não era: quem duvidou compra seis.
  const desafiar = (i) => {
    if (!e.desafio) return;
    const { de } = e.desafio;
    const quem = blefou ? de : i;
    Object.assign(e, { acum: 0, desafio: null, falta: -1 });
    registrar({ i: quem, comprou: tirar(quem, blefou ? 4 : 6) });
    mesa.todos({ ev: 'desafio', i, de, blefe: blefou });
    vezDe(blefou ? i : depois(i));
    contar();
  };
  const passar = (i) => {
    if (e.comprou !== i) return;
    vezDe(depois(i));
    contar();
  };

  // Ficou com uma carta sem avisar: até o próximo jogar, qualquer um pode pegar no flagra.
  const esqueceu = (i) => {
    e.falta = i;
    clearTimeout(fofoca);
    const robos = e.j.map((x, k) => (x?.pinguim && k !== i ? k : -1)).filter((k) => k >= 0);
    if (e.j[i].pinguim) fofoca = setTimeout(() => e.falta === i && Math.random() < 0.85 && falar(i), 500 + Math.random() * 900);
    else if (robos.length) fofoca = setTimeout(() => e.falta === i && Math.random() < 0.5 && pegar(sortear(robos)), 2600);
  };
  const falar = (i) => {
    if (e.falta === i) e.falta = -1;
    else if (e.vez === i && maos[i].length === 2) disse[i] = true;
    else return;
    mesa.todos({ ev: 'uno', i });
    mesa.estado();
  };
  const pegar = (quem) => {
    const i = e.falta;
    if (i < 0 || i === quem) return;
    e.falta = -1;
    tirar(i, 2);
    mesa.todos({ ev: 'pegou', i, quem });
    contar();
  };

  const robozinho = (i) => {
    const mao = maos[i];
    // Quanto mais cartas tem quem jogou o +4, mais chance de ser blefe. O pinguim só olha isso, nunca a mão.
    if (e.desafio) return Math.random() < 0.06 * maos[e.desafio.de].length ? desafiar(i) : comprar(i);
    const honesto = (k) => e.modo !== 'oficial' || mao[k] !== 'x+4' || !mao.some((c) => c[0] === e.cor) || Math.random() < 0.12;
    const boas = mao.map((c, k) => k).filter((k) => serve(mao[k], e) && (e.comprou !== i || k === mao.length - 1) && honesto(k));
    if (!boas.length) return e.comprou === i ? passar(i) : comprar(i);
    const conta = (cor) => mao.filter((c) => c[0] === cor).length;
    const [melhorCor] = Object.keys(CORES).sort((a, b) => conta(b) - conta(a) || Math.random() - 0.5);
    const perigo = maos[depois(i)].length <= 2;
    // Guarda os coringas; quando o próximo está quase ganhando, solta as de ataque.
    const nota = (k) => (mao[k][0] === 'x' ? -20 : conta(mao[k][0]) * 2) + ('PI+2+4'.includes(valorDe(mao[k])) ? (perigo ? 40 : 3) : 0) + Math.random() * 3;
    const k = boas.sort((a, b) => nota(b) - nota(a))[0];
    if (mao.length === 2 && Math.random() < 0.8) falar(i);
    baixar(i, k, melhorCor);
  };

  const lugares = cadeiras(mesa, e, {
    n: 6,
    solo: 4,
    comecar() {
      clearTimeout(timer);
      const antes = e.venceu;
      monte = embaralhar(baralho());
      lixo = [];
      maos = e.j.map((x) => (x ? monte.splice(-7) : []));
      dormiu = e.j.map(() => 0);
      disse = e.j.map(() => false);
      if (e.j.some((x) => x?.pontos >= META)) for (const x of e.j) if (x) x.pontos = 0;
      // A primeira da mesa nunca é coringa: assim ninguém escolhe cor antes de jogar.
      const k = monte.findIndex((c) => c[0] !== 'x');
      const [topo] = monte.splice(k, 1);
      const v = valorDe(topo);
      Object.assign(e, { fase: 'jogando', dir: v === 'I' ? -1 : 1, topo, cor: topo[0], acum: 0, desafio: null, falta: -1, venceu: null, jogada: null });
      e.j.forEach((_, i) => mostrarMao(i));
      const sentados = e.j.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
      const i = e.j[antes] ? antes : sortear(sentados);
      // Carta de ação na abertura já vale para quem ia começar: pula, inverte ou compra duas e perde a vez.
      if (v === '+2') registrar({ i, comprou: tirar(i, 2) });
      const agiu = ['P', 'I', '+2'].includes(v);
      vezDe(agiu ? depois(i) : i);
      if (agiu) e.abriu = { v, i };
      contas();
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
      if (i >= 0 && e.fase === 'jogando' && e.vez === i) esperar(); // agora é a vez do pinguim que assumiu
    },
    fechar: parar,
    acao(p, m) {
      if (m.acao === 'levantar') return this.saiu(p);
      if (m.acao === 'modo') {
        if (e.fase === 'jogando' || lugares.lado(p.id) < 0 || !['oficial', 'caseiro'].includes(m.modo)) return;
        e.modo = m.modo;
        return mesa.estado();
      }
      if (lugares.acao(p, m)) return;
      const i = lugares.lado(p.id);
      if (i < 0 || e.fase !== 'jogando') return;
      if (m.acao === 'uno') return falar(i);
      if (m.acao === 'pegar') return pegar(i);
      if (e.vez !== i) return;
      dormiu[i] = 0;
      if (m.acao === 'jogar') {
        const k = maos[i][m.k] === m.c ? m.k : maos[i].lastIndexOf(m.c);
        baixar(i, k, m.cor);
      } else if (m.acao === 'comprar') comprar(i);
      else if (m.acao === 'desafiar') desafiar(i);
      else if (m.acao === 'passar') passar(i);
    },
  };
}
