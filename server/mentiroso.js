// Sala, no balcão do bar: Mentiroso, de 2 a 4. É o jogo de blefe no estilo do Liar's Bar.
// Cada rodada pede uma carta (ás, rei ou dama). Na sua vez você baixa de 1 a 3 cartas viradas e jura que são todas
// dela (o coringa sempre serve), ou chama de mentiroso quem jogou antes. As cartas viram, e quem errou puxa o
// gatilho: um tambor de seis com uma bala de festim. Saiu a bandeirinha BANG, está fora. O último de pé ganha.
import { cadeiras, embaralhar, inteiro, sortear } from './ajudas.js';

const VEZ_MS = 30_000;
const GATILHO_MS = 8_000;
const DORMIU_MS = 5_000; // quem já perdeu a vez duas vezes seguidas não segura mais a mesa
const VIRA_MS = 3_400; // as cartas aparecem, uma por uma
const TIRO_MS = 2_600;
const TAMBOR = 6;
const MAO = 5;
const CARTAS = ['A', 'K', 'Q'];
// Seis de cada figura e dois coringas.
const baralho = () => [...CARTAS.flatMap((v) => [...'cdhscd'].map((n) => v + n)), 'X', 'X'];

export function mentiroso(mesa) {
  let maos = [];
  let monte = []; // o que cada um baixou por último, virado: segredo até alguém duvidar
  let bala = []; // em que câmara está a de cada um: segredo sempre
  let dormiu = [];
  let timer = null;
  // passo: 'vez' (jogar ou duvidar), 'vira' (mostrando as cartas), 'gatilho' (esperando puxar) e 'tiro' (o resultado).
  const zero = () => ({ passo: '', carta: null, vez: -1, qtd: [0, 0, 0, 0], tiros: [0, 0, 0, 0], fora: [], ultima: null, monte: 0, vira: null, gatilho: null, ate: 0, jogada: null });
  const e = { fase: 'mesa', venceu: null, ...zero() };

  const parar = () => {
    clearTimeout(timer);
    maos = [];
    monte = [];
    Object.assign(e, zero());
  };
  const vivo = (i) => !!e.j[i] && !e.fora.includes(i);
  const vivos = () => e.j.map((_, i) => i).filter(vivo);
  const depois = (i, serve) => {
    for (let q = 1; q <= e.j.length; q++) {
      const k = (i + q) % e.j.length;
      if (vivo(k) && serve(k)) return k;
    }
    return -1;
  };
  const serve = (c) => c === 'X' || c[0] === e.carta;
  // Só um ainda tem carta: não sobrou quem duvidasse dele, então ele é obrigado a duvidar.
  const obrigado = (i) => !!e.ultima && vivos().filter((k) => maos[k].length).length === 1 && maos[i].length > 0;
  const registrar = (d) => {
    e.jogada = { n: (e.jogada?.n || 0) + 1, ...d };
  };

  const mostrarMao = (i) => {
    const p = e.j[i];
    if (p && !p.pinguim) mesa.para(p.id, { ev: 'mao', mao: maos[i] || [] });
  };
  const contar = () => {
    e.qtd = e.j.map((_, i) => maos[i]?.length || 0);
    e.obrigado = e.passo === 'vez' && obrigado(e.vez);
    mesa.estado();
  };

  const decide = () => (e.fase !== 'jogando' ? -1 : e.passo === 'vez' ? e.vez : e.passo === 'gatilho' ? e.gatilho.i : -1);
  const esperar = () => {
    const i = decide();
    if (i < 0) return;
    clearTimeout(timer);
    const { passo } = e;
    const robo = e.j[i].pinguim;
    // Sem ninguém de verdade no jogo, os pinguins resolvem depressa.
    const pressa = vivos().every((k) => e.j[k].pinguim) ? 0.45 : 1;
    const ms = robo ? (passo === 'vez' ? 1300 + Math.random() * 1700 : 1100) * pressa : dormiu[i] >= 2 ? DORMIU_MS : passo === 'vez' ? VEZ_MS : GATILHO_MS;
    e.ate = robo ? 0 : mesa.agora() + ms;
    timer = setTimeout(() => {
      if (decide() !== i || e.passo !== passo) return;
      if (passo === 'gatilho') return puxar(i);
      if (e.j[i].pinguim) return robozinho(i);
      dormiu[i]++;
      if (obrigado(i)) duvidar(i);
      else baixar(i, [Math.max(0, maos[i].findIndex(serve))]);
    }, ms);
  };

  const novaRodada = (quem) => {
    const cartas = embaralhar(baralho());
    maos = e.j.map((_, i) => (vivo(i) ? cartas.splice(-MAO).sort((a, b) => 'AKQX'.indexOf(a[0]) - 'AKQX'.indexOf(b[0])) : []));
    monte = [];
    Object.assign(e, { passo: 'vez', carta: sortear(CARTAS), vez: quem, ultima: null, monte: 0, vira: null, gatilho: null });
    registrar({ deu: true });
    e.j.forEach((_, i) => mostrarMao(i));
    esperar();
    contar();
  };

  const baixar = (i, quais) => {
    if (e.passo !== 'vez' || e.vez !== i || obrigado(i)) return;
    const ks = [...new Set(quais)].filter((k) => inteiro(k, 0, maos[i].length - 1) !== null);
    if (!ks.length || ks.length > 3 || ks.length !== quais.length) return;
    monte = ks.map((k) => maos[i][k]);
    maos[i] = maos[i].filter((_, k) => !ks.includes(k));
    e.ultima = { i, n: ks.length };
    e.monte += ks.length;
    registrar({ i, baixou: ks.length });
    mostrarMao(i);
    e.vez = depois(i, (k) => k !== i && maos[k].length > 0);
    esperar();
    contar();
  };

  const duvidar = (i) => {
    if (e.passo !== 'vez' || e.vez !== i || !e.ultima) return;
    clearTimeout(timer);
    const de = e.ultima.i;
    const mentiu = !monte.every(serve);
    const paga = mentiu ? de : i;
    Object.assign(e, { passo: 'vira', vez: -1, ate: 0, vira: { de, por: i, cartas: monte, boas: monte.map(serve), mentiu } });
    registrar({ i, duvidou: de });
    timer = setTimeout(() => {
      // Pego mentindo começa a próxima rodada; senão, quem vem depois de quem falou a verdade.
      Object.assign(e, { passo: 'gatilho', gatilho: { i: paga, comeca: mentiu ? de : depois(de, () => true), bang: null } });
      esperar();
      contar();
    }, VIRA_MS);
    contar();
  };

  const puxar = (i) => {
    if (e.passo !== 'gatilho' || e.gatilho.i !== i) return;
    clearTimeout(timer);
    const bang = e.tiros[i] === bala[i];
    e.tiros[i]++;
    if (bang) e.fora.push(i);
    Object.assign(e, { passo: 'tiro', ate: 0 });
    e.gatilho.bang = bang;
    registrar({ i, bang });
    const sobrou = vivos();
    timer = setTimeout(() => {
      if (sobrou.length > 1) {
        const { comeca } = e.gatilho;
        return novaRodada(vivo(comeca) ? comeca : depois(comeca, () => true));
      }
      Object.assign(e, { fase: 'fim', passo: '', venceu: sobrou[0], vez: -1 });
      e.j[sobrou[0]].pontos++;
      contar();
    }, TIRO_MS);
    contar();
  };

  // ---------- os pinguins ----------

  // A chance de serem verdade as n cartas de quem jogou, só pelo que o pinguim tem na mão: das 20, oito servem.
  const verdade = (i, n) => {
    const minhas = maos[i].filter(serve).length;
    let [boas, total] = [8 - minhas, 20 - maos[i].length];
    let p = 1;
    for (let k = 0; k < n; k++) p *= Math.max(0, boas--) / total--;
    return Math.min(1, p ** 0.45); // quem tem carta boa costuma usar: a verdade é mais comum que no sorteio
  };
  const robozinho = (i) => {
    if (obrigado(i)) return duvidar(i);
    const boas = maos[i].map((_, k) => k).filter((k) => serve(maos[i][k]));
    const ruins = maos[i].map((_, k) => k).filter((k) => !boas.includes(k));
    if (e.ultima) {
      const mentira = 1 - verdade(i, e.ultima.n);
      const risco = 1 / (TAMBOR - e.tiros[i]); // com o tambor quase no fim, pensa duas vezes
      const aperto = boas.length ? 0 : 0.14; // sem carta boa vai ter que mentir: duvidar fica melhor
      const acabou = maos[e.ultima.i].length ? 0 : 0.12; // baixou a última carta: a mais suspeita
      if (Math.random() < mentira * 0.62 + aperto + acabou - risco * 0.18) return duvidar(i);
    }
    const r = Math.random();
    if (!boas.length) return baixar(i, embaralhar(ruins).slice(0, r < 0.78 ? 1 : 2));
    const quantas = Math.min(boas.length, r < 0.5 ? 1 : r < 0.9 ? 2 : 3);
    const vai = embaralhar(boas).slice(0, quantas);
    if (ruins.length && vai.length < 3 && Math.random() < 0.2) vai.push(sortear(ruins)); // esconde uma ruim no meio
    baixar(i, vai);
  };

  const lugares = cadeiras(mesa, e, {
    n: 4,
    solo: 4,
    comecar() {
      parar();
      bala = e.j.map(() => Math.floor(Math.random() * TAMBOR));
      dormiu = e.j.map(() => 0);
      Object.assign(e, { fase: 'jogando', venceu: null });
      novaRodada(sortear(vivos()));
    },
    parar,
    vale: (i) => !e.fora.includes(i),
    chegou(i) {
      dormiu[i] = 0;
      mostrarMao(i);
      if (decide() === i) esperar();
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
      if (i >= 0 && decide() === i) esperar(); // agora é a vez do pinguim que assumiu
    },
    fechar: parar,
    acao(p, m) {
      if (m.acao === 'levantar') return this.saiu(p);
      if (lugares.acao(p, m)) return;
      const i = lugares.lado(p.id);
      if (i < 0 || e.fase !== 'jogando') return;
      dormiu[i] = 0;
      if (m.acao === 'jogar' && Array.isArray(m.ks) && m.ks.length <= 3) baixar(i, m.ks);
      else if (m.acao === 'duvidar') duvidar(i);
      else if (m.acao === 'puxar') puxar(i);
    },
  };
}
