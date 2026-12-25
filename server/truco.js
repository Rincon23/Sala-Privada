// Quintal: Truco, mano a mano ou em duplas (uma cadeira sim, uma não). Cada um só recebe as próprias cartas.
// A mão vale 1; quem pede truco sobe para 3, 6, 9 e 12, e a outra dupla aceita, aumenta ou corre. Ganha quem
// fizer 12. Com uma dupla em 11 é a mão de onze (ela vê as cartas do parceiro e escolhe se joga valendo 3);
// com as duas em 11, a mão de ferro (ninguém vê carta nenhuma).
import { META, PEDIDOS, baralho, forca, levaAMao, manilhaDe, podePedir, proximo, vaza } from '../public/js/jogos/truco-regras.js';
import { cadeiras, embaralhar, inteiro, sortear } from './ajudas.js';

const VEZ_MS = 25_000;
const RESPOSTA_MS = 20_000;
const DORMIU_MS = 5_000; // quem já perdeu a vez duas vezes seguidas não segura mais a mesa
const VAZA_MS = 1_700; // um tempo para ver quem levou
const FIM_MS = 3_200;

export function truco(mesa) {
  let maos = [];
  let monte = [];
  let vistas = []; // o que já apareceu na mesa nesta mão: é só isso que os pinguins sabem
  let dormiu = [];
  let pe = -1; // quem deu as cartas
  let timer = null;
  let palpite = null; // o pinguim cochicha com o parceiro
  // passo: 'vez' (alguém joga), 'pedido' (esperando resposta do truco), 'onze' (a dupla decide se joga),
  // 'vaza' (mostrando quem levou) e 'fim' (mostrando quem levou a mão).
  const zero = () => ({ passo: '', roda: [], placar: [0, 0], vira: null, manilha: null, valor: 1, pode: -1, pedido: null, onze: -1, ferro: false, vazas: [], mesa: [], levou: -1, vez: -1, pe: -1, qtd: [0, 0, 0, 0], fimMao: null, ate: 0, jogada: null });
  const e = { fase: 'mesa', modo: 'paulista', venceu: null, ...zero() };

  const parar = () => {
    clearTimeout(timer);
    clearTimeout(palpite);
    maos = [];
    Object.assign(e, zero());
  };
  const time = (i) => e.roda.indexOf(i) % 2;
  const doTime = (t) => e.roda.filter((i) => time(i) === t);
  const parceiro = (i) => doTime(time(i)).find((k) => k !== i) ?? -1;
  const depois = (i) => e.roda[(e.roda.indexOf(i) + 1) % e.roda.length];
  const f = (c) => forca(c, e);
  const registrar = (d) => {
    e.jogada = { n: (e.jogada?.n || 0) + 1, ...d };
  };
  const gritar = (i, texto, calmo = false) => mesa.todos({ ev: 'grito', i, texto, calmo });

  const mostrarMao = (i) => {
    const p = e.j[i];
    if (!p || p.pinguim) return;
    const par = parceiro(i);
    // Na mão de onze a dupla olha as cartas um do outro antes de decidir.
    const dele = e.passo === 'onze' && time(i) === e.onze && par >= 0 ? maos[par] : null;
    mesa.para(p.id, { ev: 'mao', mao: e.ferro ? maos[i].map(() => '?') : maos[i] || [], dele });
  };
  const contar = () => {
    e.qtd = e.j.map((_, i) => maos[i]?.length || 0);
    mesa.estado();
  };

  // ---------- o relógio de cada passo ----------

  // Quem precisa fazer alguma coisa agora. Ninguém, enquanto a mesa mostra quem levou.
  const decidem = () => (e.fase !== 'jogando' ? [] : e.passo === 'vez' ? [e.vez] : e.passo === 'pedido' ? doTime(1 - e.pedido.time) : e.passo === 'onze' ? doTime(e.onze) : []);
  const esperar = () => {
    const { passo } = e;
    const decide = decidem();
    if (!decide.length) return;
    clearTimeout(timer);
    clearTimeout(palpite);
    const gente = decide.filter((i) => !e.j[i].pinguim);
    const robo = !gente.length;
    const lento = gente.every((i) => dormiu[i] >= 2);
    const ms = robo ? 900 + Math.random() * 1100 : lento ? DORMIU_MS : passo === 'vez' ? VEZ_MS : RESPOSTA_MS;
    e.ate = robo ? 0 : mesa.agora() + ms;
    timer = setTimeout(() => {
      if (e.fase !== 'jogando' || e.passo !== passo) return;
      if (!robo) for (const i of gente) dormiu[i]++;
      if (passo === 'vez') return robo ? jogarSozinho(e.vez) : baixar(e.vez, maisFraca(e.vez), false);
      const i = decide[0];
      if (passo === 'onze') return decidirOnze(i, chance(i) > 0.36);
      return robo ? responderSozinho(i) : correr(i);
    }, ms);
    // O pinguim parceiro não responde pela pessoa: só dá o palpite dele.
    const amigo = decide.find((i) => e.j[i].pinguim);
    if (!robo && amigo !== undefined && passo !== 'vez') {
      palpite = setTimeout(() => {
        if (e.fase !== 'jogando' || e.passo !== passo) return;
        const c = chance(amigo);
        gritar(amigo, c > 0.62 ? 'Tô forte!' : c > 0.4 ? 'Vai, dá pra ir' : 'Tô fraco…', true);
      }, 900 + Math.random() * 700);
    }
  };

  // ---------- as mãos ----------

  const novaMao = () => {
    monte = embaralhar(baralho());
    vistas = [];
    maos = e.j.map((_, i) => (e.roda.includes(i) ? monte.splice(-3) : []));
    pe = depois(pe);
    const [a, b] = e.placar;
    const onze = (a === META - 1) !== (b === META - 1) ? (a === META - 1 ? 0 : 1) : -1;
    const vira = e.modo === 'paulista' ? monte.pop() : null;
    Object.assign(e, {
      passo: onze >= 0 ? 'onze' : 'vez', vira, manilha: vira && manilhaDe(vira), valor: 1, pode: -1, pedido: null, onze, ferro: a === META - 1 && b === META - 1,
      vazas: [], mesa: [], levou: -1, vez: depois(pe), pe, fimMao: null,
    });
    registrar({ deu: pe });
    e.roda.forEach(mostrarMao);
    esperar();
    contar();
  };
  const fecharMao = (t, pontos, motivo) => {
    clearTimeout(timer);
    clearTimeout(palpite);
    if (t >= 0) e.placar[t] = Math.min(META, e.placar[t] + pontos);
    Object.assign(e, { passo: 'fim', pedido: null, vez: -1, ate: 0, fimMao: { time: t, pontos: t >= 0 ? pontos : 0, motivo } });
    timer = setTimeout(() => (e.placar.includes(META) ? acabar(e.placar.indexOf(META)) : novaMao()), FIM_MS);
    contar();
  };
  const acabar = (t) => {
    Object.assign(e, { fase: 'fim', passo: '', venceu: doTime(t) });
    for (const i of e.venceu) e.j[i].pontos++;
    contar();
  };

  const baixar = (i, k, coberta) => {
    const c = maos[i]?.[k];
    if (!c || e.passo !== 'vez' || e.vez !== i) return;
    coberta = coberta && e.vazas.length > 0 && !e.ferro; // na primeira vaza ninguém esconde carta
    maos[i].splice(k, 1);
    if (!coberta) vistas.push(c);
    e.mesa.push({ i, c: coberta ? '?' : c, f: coberta ? -1 : f(c) });
    registrar({ i, c: coberta ? '?' : c });
    mostrarMao(i);
    if (e.mesa.length < e.roda.length) {
      e.vez = depois(i);
      esperar();
      return contar();
    }
    // Fechou a vaza.
    clearTimeout(timer);
    const { time: t, torna } = vaza(e.mesa.map((x) => ({ ...x, time: time(x.i) })));
    e.vazas.push(t);
    Object.assign(e, { passo: 'vaza', vez: -1, ate: 0, levou: t < 0 ? -1 : torna });
    timer = setTimeout(() => {
      const quem = levaAMao(e.vazas);
      if (quem !== null) return fecharMao(quem, e.valor, quem < 0 ? 'empate' : 'vazas');
      Object.assign(e, { passo: 'vez', mesa: [], levou: -1, vez: torna });
      esperar();
      contar();
    }, VAZA_MS);
    contar();
  };

  // ---------- truco, seis, nove, doze ----------

  const pedir = (i) => {
    if (!podePedir(e, i)) return false;
    if (e.passo === 'pedido') e.valor = e.pedido.valor; // aumentar é aceitar o que estava na mesa
    const valor = proximo(e.valor);
    e.pedido = { time: time(i), i, valor };
    e.passo = 'pedido';
    gritar(i, `${PEDIDOS[valor]}!`.toUpperCase());
    esperar();
    contar();
    return true;
  };
  const aceitar = (i) => {
    if (e.passo !== 'pedido' || time(i) === e.pedido.time) return;
    // Quem aceitou é quem pode pedir o próximo aumento.
    Object.assign(e, { valor: e.pedido.valor, pode: time(i), pedido: null, passo: 'vez' });
    gritar(i, sortear(['Desce!', 'Cai!', 'Manda!', 'Vem!']));
    esperar();
    contar();
  };
  const correr = (i) => {
    if (e.passo !== 'pedido' || time(i) === e.pedido.time) return;
    gritar(i, 'Corro!', true);
    fecharMao(e.pedido.time, e.valor, 'correu');
  };
  const decidirOnze = (i, joga) => {
    if (e.passo !== 'onze' || time(i) !== e.onze) return;
    if (!joga) {
      gritar(i, 'Essa não!', true);
      return fecharMao(1 - e.onze, 1, 'onze');
    }
    gritar(i, 'Vamos jogar!');
    Object.assign(e, { valor: 3, passo: 'vez' });
    e.roda.forEach(mostrarMao); // as cartas do parceiro voltam para ele
    esperar();
    contar();
  };

  // ---------- os pinguins ----------
  // O pinguim imagina muitas mãos possíveis para os outros (sem olhar as de verdade) e joga cada uma até o fim.

  const maisFraca = (i) => maos[i].reduce((m, c, k, l) => (f(c) < f(l[m]) ? k : m), 0);

  // A chance de a dupla de i levar a mão. primeira: a carta que i vai baixar agora.
  const chance = (i, primeira = -1, vezes = 70) => {
    const meu = time(i);
    const sei = new Set([...maos[i], ...vistas, e.vira]);
    const resto = baralho().filter((c) => !sei.has(c));
    let soma = 0;
    for (let n = 0; n < vezes; n++) {
      const sobra = embaralhar(resto);
      const m = maos.map((mao, s) => (s === i ? mao : sobra.splice(-mao.length, mao.length)).map(f));
      const vazas = [...e.vazas];
      let na = e.passo === 'vaza' ? [] : e.mesa.map((x) => ({ i: x.i, f: x.f, time: time(x.i) }));
      let vez = e.vez;
      let obrigada = primeira;
      let quem = levaAMao(vazas);
      while (quem === null) {
        const mao = m[vez];
        let k = obrigada;
        obrigada = -1;
        if (k < 0) {
          const melhor = na.length ? Math.max(...na.map((x) => x.f)) : -1;
          const nossa = na.length && vaza(na).time === time(vez);
          const ganham = mao.map((_, q) => q).filter((q) => mao[q] > melhor).sort((a, b) => mao[a] - mao[b]);
          const fraca = mao.indexOf(Math.min(...mao));
          if (!na.length) k = mao.indexOf(Math.max(...mao));
          else k = nossa || !ganham.length ? fraca : ganham[0];
        }
        na.push({ i: vez, f: mao[k], time: time(vez) });
        mao.splice(k, 1);
        if (na.length < e.roda.length) vez = depois(vez);
        else {
          const v = vaza(na);
          vazas.push(v.time);
          vez = v.torna;
          na = [];
          quem = levaAMao(vazas);
        }
      }
      soma += quem === meu ? 1 : quem < 0 ? 0.4 : 0;
    }
    return soma / vezes;
  };

  const jogarSozinho = (i) => {
    if (e.ferro) return baixar(i, 0, false);
    // Entre cartas que dão quase no mesmo, guarda a mais forte.
    const notas = maos[i].map((c, k) => chance(i, k) - Math.max(0, f(c)) * 0.006);
    const k = notas.indexOf(Math.max(...notas));
    const p = notas[k];
    if (podePedir(e, i) && Math.random() < (p > 0.74 ? 0.75 : p > 0.62 ? 0.22 : p < 0.3 ? 0.06 : 0)) return pedir(i);
    baixar(i, k, false);
  };
  const responderSozinho = (i) => {
    const vale = e.pedido.valor;
    const p = chance(i) - 0.06; // quem pediu costuma ter carta
    const perdeSeCorrer = e.placar[1 - time(i)] + e.valor >= META;
    if (podePedir(e, i) && p > 0.72 && Math.random() < 0.7) return pedir(i);
    if (perdeSeCorrer || p > (vale - e.valor) / (2 * vale) + 0.05 || Math.random() < 0.07) return aceitar(i);
    correr(i);
  };

  const lugares = cadeiras(mesa, e, {
    n: 4,
    solo: 4,
    comecar() {
      parar();
      e.roda = e.j.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
      dormiu = e.j.map(() => 0);
      pe = sortear(e.roda);
      Object.assign(e, { fase: 'jogando', venceu: null });
      novaMao();
    },
    parar,
    chegou(i) {
      dormiu[i] = 0;
      mostrarMao(i);
      if (decidem().includes(i)) esperar();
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
      if (decidem().includes(i)) esperar(); // agora quem joga é o pinguim que assumiu
    },
    fechar: parar,
    acao(p, m) {
      if (m.acao === 'levantar') return this.saiu(p);
      if (m.acao === 'modo') {
        if (e.fase === 'jogando' || lugares.lado(p.id) < 0 || !['paulista', 'mineiro'].includes(m.modo)) return;
        e.modo = m.modo;
        return mesa.estado();
      }
      // Truco é de dois ou de quatro. Dois lado a lado jogam um contra o outro; dois frente a frente são uma
      // dupla, e aí (ou com três na mesa) os pinguins completam.
      if (m.acao === 'comecar' && lugares.lado(p.id) >= 0 && e.fase !== 'jogando') {
        const aqui = e.j.map((x, i) => (x && !x.foi ? i : -1)).filter((i) => i >= 0);
        if (aqui.length === 3 || (aqui.length === 2 && (aqui[0] - aqui[1]) % 2 === 0)) while (lugares.contar() < 4) lugares.acao(p, { acao: 'pinguim' });
      }
      if (lugares.acao(p, m)) return;
      const i = lugares.lado(p.id);
      if (i < 0 || e.fase !== 'jogando') return;
      dormiu[i] = 0;
      if (m.acao === 'jogar') {
        const k = inteiro(m.k, 0, 2);
        if (k !== null && (e.ferro || maos[i][k] === m.c)) baixar(i, k, m.coberta === true);
      } else if (m.acao === 'pedir') pedir(i);
      else if (m.acao === 'aceitar') aceitar(i);
      else if (m.acao === 'correr') correr(i);
      else if (m.acao === 'onze') decidirOnze(i, m.joga === true);
    },
  };
}
