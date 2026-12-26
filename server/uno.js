// Quarto: Uno, de 2 a 6, em quatorze versões. Cada um só recebe as próprias cartas; dos outros, só quantas têm.
// O que muda de uma versão para outra (baralho e regras) está em MODOS, em public/js/jogos/uno-regras.js.
// Aqui fica o motor: a vez, o que cada carta faz (EFEITOS) e as perguntas que alguém precisa responder.
import { MODOS, RODA, VEZ_MS, combina, compraDe, coresDe, corta, coringa, ehNumero, metaDe, parceiroDe, pedidoDe, pode, pontosDe, serve, valorDe } from '../public/js/jogos/uno-regras.js';
import { cadeiras, embaralhar, inteiro, sortear } from './ajudas.js';
import { PRENDAS } from './uno-prendas.js';

const PAGA_MS = 1_100; // quando não há o que decidir, as cartas vêm sozinhas
const DORMIU_MS = 5_000; // quem já perdeu a vez duas vezes seguidas não segura mais a mesa
const GIRO_MS = 3_800; // a roda do Spin parando
// A chance de uma pilha do Triple Play estourar, por quantas vezes já foi apertada.
const ESTOURA = [0, 0, 0.08, 0.18, 0.35, 0.55, 0.75, 0.9];
// Quantas cartas o lançador do Attack cospe, quando cospe.
const RAJADA = [1, 2, 2, 3, 3, 3, 4, 4, 5, 6, 7];

export function uno(mesa) {
  let maos = [];
  let monte = [];
  let lixo = []; // as já jogadas; a última é a que está à vista
  let montinho = []; // as cartas do montinho do Party
  let dormiu = [];
  let disse = []; // falou UNO antes de baixar a penúltima
  let timer = null; // o relógio da vez ou da pergunta: só um dos dois corre
  let fofoca = null; // o pinguim que vai denunciar quem esqueceu
  let salto = null; // o pinguim que vai cortar a vez
  let robos = []; // os pinguins pensando na resposta
  let pergunta = null;
  let contou = true; // a mesa já viu a última jogada? então a próxima compra é uma jogada nova
  let blefou = false; // quem jogou o +4 tinha a cor da mesa: segredo até alguém desafiar
  let secos = 0; // apertos seguidos no lançador sem sair nada
  let prendas = [];

  // desafio: { de: quem jogou o +4, cor: a que estava na mesa }. abriu: { v, i } quando a primeira carta já fez efeito.
  // pede: { tipo, quem: [quem falta responder], ... }: a mesa parada, esperando. fora: quem não joga mais.
  // jogada: { n, i, c, compras: [[quem, quantas]], ... }, a última coisa que aconteceu, para o app animar.
  const NADA = {
    vez: -1, dir: 1, topo: null, cor: 'r', acum: 0, ateCor: false, ateSair: false, dupla: false, desafio: null, abriu: null, falta: -1, comprou: -1,
    pede: null, pilhas: null, multa: 0, montinho: null, elo: null, equipe: -1, roda: null, mostra: null, ate: 0, dura: 0,
  };
  const e = { fase: 'mesa', modo: 'oficial', ganhou: 0, qtd: [], monte: 0, venceu: null, jogada: null, fora: [], escuro: 0, costas: null, ...NADA };
  const m = () => MODOS[e.modo];

  const calar = () => {
    for (const t of [timer, fofoca, salto, ...robos]) clearTimeout(t);
    robos = [];
    pergunta = null;
  };
  const parar = () => {
    calar();
    maos = [];
    Object.assign(e, NADA, { qtd: [], jogada: null, fora: [], escuro: 0, costas: null });
  };

  // ---------- as cartas ----------

  // No Flip a carta é 'r5/o7', um lado e o outro. Todo o resto do jogo só enxerga o lado que está valendo.
  const lado = (c, qual) => (c.includes('/') ? c.split('/')[qual] : c);
  const cara = (c) => lado(c, e.escuro);
  const mao = (i) => maos[i].map(cara);

  const mostrarMao = (i) => {
    const p = e.j[i];
    if (p && !p.pinguim) mesa.para(p.id, { ev: 'mao', mao: maos[i] ? mao(i) : [] });
  };
  const contar = () => {
    e.qtd = e.j.map((x, i) => (x ? maos[i]?.length || 0 : 0));
    e.monte = monte.length;
    // No Flip, quem está em volta vê o outro lado das cartas dos outros.
    e.costas = m().escuro && e.fase === 'jogando' ? maos.map((l) => l.slice(0, 9).map((c) => lado(c, 1 - e.escuro))) : null;
    contou = true;
    mesa.estado();
  };
  const registrar = (d) => {
    e.jogada = { n: (e.jogada?.n || 0) + 1, compras: [], ...d };
    contou = false;
  };

  const daPilha = () => {
    if (!monte.length) {
      const topo = m().tres ? [] : lixo.splice(-1);
      monte = embaralhar(lixo);
      lixo = topo;
    }
    return monte.pop();
  };
  // i compra n cartas; com ate, compra até vir uma que sirva. Devolve quantas vieram.
  const tirar = (i, n, ate = null, eco = false) => {
    if (e.fora[i] && !m().duplas) return 0;
    const { limite = Infinity } = m();
    let veio = 0;
    while ((ate || veio < n) && maos[i].length < limite) {
      const c = daPilha();
      if (!c) break;
      maos[i].push(c);
      veio++;
      if (ate?.(cara(c))) break;
    }
    if (!veio) return 0;
    if (contou) registrar({ i });
    e.jogada.compras.push([i, veio]);
    disse[i] = false;
    if (m().duplas) e.fora[i] = false; // já tinha saído, e volta
    if (maos[i].length >= limite) cair(i);
    mostrarMao(i);
    if (!eco && e.elo?.includes(i)) for (const k of e.elo) if (k !== i) tirar(k, veio, null, true);
    return veio;
  };
  // Juntou cartas demais: fora da partida, e a mão vai para baixo do lixo.
  const cair = (i) => {
    lixo.unshift(...maos[i]);
    maos[i] = [];
    e.fora[i] = true;
    mesa.todos({ ev: 'fora', i });
  };
  // O lançador do Attack: quanto mais tempo quieto, mais perto de disparar.
  const apertar = (i, quantas) => {
    let veio = 0;
    for (let k = 0; k < quantas; k++) {
      if (Math.random() < Math.min(0.92, 0.2 + secos * 0.13)) {
        secos = 0;
        veio += tirar(i, sortear(RAJADA));
      } else secos++;
    }
    (e.jogada.apertos ||= []).push([i, quantas, veio]);
    return veio;
  };
  const ateDisparar = (i) => {
    for (let k = 0; k < 12 && !apertar(i, 1); k++);
  };

  // ---------- a volta da mesa ----------

  const vivo = (i) => inteiro(i, 0, e.j.length - 1) !== null && !!e.j[i] && !e.fora[i];
  const vivos = () => e.j.map((_, i) => i).filter(vivo);
  const parceiro = (i) => parceiroDe(e.j, i);
  const aoLado = (i, dir = e.dir) => {
    let k = i;
    for (let q = 0; q < e.j.length; q++) {
      k = (k + dir + e.j.length) % e.j.length;
      if (vivo(k)) return k;
    }
    return i;
  };
  // Quem vem depois. No Flash é sorteado: chame uma vez só por jogada.
  const depois = (i) => (m().sorteia ? sortear(vivos().filter((k) => k !== i)) : aoLado(i));
  const segue = (i) => vezDe(depois(i));
  const pula = (i) => {
    const quem = depois(i);
    if (!contou) e.jogada.pulou = quem;
    vezDe(depois(quem));
  };

  const vezDe = (i) => {
    const sobraram = vivos();
    if (m().limite && sobraram.length === 1) return acabar(sobraram[0]);
    Object.assign(e, { vez: vivo(i) ? i : aoLado(i), comprou: -1, abriu: null });
    // No Triple Play, a cada vez acendem de uma a três pilhas, e a multa muda.
    if (e.pilhas) {
      const acesas = embaralhar([0, 1, 2]).slice(0, sortear([1, 2, 2, 3, 3]));
      e.pilhas.forEach((p, k) => (p.acesa = acesas.includes(k)));
      e.multa = 1 + Math.floor(Math.random() * 4);
    }
    esperar();
  };
  const jogaveis = (i) => {
    const l = mao(i);
    return l.map((_, k) => k).filter((k) => pode(l, k, e, i));
  };
  // O relógio da vez: o pinguim joga logo, e quem não joga compra e passa.
  const esperar = () => {
    clearTimeout(timer);
    const i = e.vez;
    const robo = e.j[i].pinguim;
    const { empilha, corta: temCorte, vez = VEZ_MS } = m();
    // Não há o que decidir: levou cartas e não pode responder, ou o parceiro chamou e nenhuma serve.
    const paga = (e.acum > 0 && !empilha && !e.desafio) || (e.equipe >= 0 && !jogaveis(i).length);
    // Onde dá para cortar a vez, o pinguim joga mais devagar, para dar tempo.
    const ms = paga ? PAGA_MS : robo ? (temCorte ? 1700 : 900) + Math.random() * 900 : dormiu[i] >= 2 ? Math.min(vez, DORMIU_MS) : vez;
    Object.assign(e, { ate: robo || paga ? 0 : mesa.agora() + ms, dura: vez });
    timer = setTimeout(() => {
      if (e.fase !== 'jogando' || e.vez !== i || pergunta) return;
      if (paga) return comprar(i);
      if (e.j[i].pinguim) return robozinho(i);
      dormiu[i]++;
      if (m().sorteia && !e.acum) return demorou(i);
      if (e.comprou !== i) comprar(i);
      else if (m().ateServir) robozinho(i); // comprou até servir: a carta tem que ser jogada
      else passar(i, pilhaMansa());
    }, ms);
  };
  const demorou = (i) => {
    registrar({ i });
    tirar(i, 2);
    mesa.todos({ ev: 'demorou', i });
    segue(i);
    contar();
  };

  // ---------- as perguntas ----------

  // Para a mesa até todos de `quem` responderem, ou o tempo acabar.
  //   vale(i, v): a resposta limpa, ou undefined se não presta. robo(i): o que o pinguim responde.
  //   padrao(i): a resposta de quem não respondeu (sem ele, a pessoa fica fora das respostas).
  //   primeiro: a primeira resposta já basta. fim(respostas): um Map, na ordem em que chegaram.
  const pedir = (tipo, quem, { ms = 15_000, dados = {}, vale = (_, v) => v, robo, padrao, primeiro = false, espera = [700, 1300], fim }) => {
    clearTimeout(timer);
    robos.forEach(clearTimeout);
    robos = [];
    pergunta = { vale, robo, padrao, primeiro, fim, espera, respostas: new Map() };
    e.pede = { tipo, quem: [...quem], ...dados };
    Object.assign(e, { ate: quem.some((i) => !e.j[i]?.pinguim) ? mesa.agora() + ms : 0, dura: ms });
    timer = setTimeout(() => {
      if (padrao) for (const i of e.pede.quem) pergunta.respostas.set(i, padrao(i));
      fecharPergunta();
    }, ms);
    quem.forEach(pensar);
  };
  const pensar = (i) => {
    if (!e.j[i]?.pinguim) return;
    const { robo, espera } = pergunta;
    robos.push(setTimeout(() => e.j[i]?.pinguim && responder(i, robo(i)), espera[0] + Math.random() * espera[1]));
  };
  // A mesa só olha, por um tempo: a roda girando, a mão aberta.
  const pausa = (tipo, ms, fim, dados) => pedir(tipo, [], { ms, dados, fim });
  const responder = (i, v) => {
    if (!pergunta || !e.pede.quem.includes(i)) return;
    const r = pergunta.vale(i, v);
    if (r === undefined) return;
    pergunta.respostas.set(i, r);
    e.pede = { ...e.pede, quem: e.pede.quem.filter((k) => k !== i) };
    if (e.pede.quem.length && !pergunta.primeiro) return contar();
    fecharPergunta();
  };
  const fecharPergunta = () => {
    const { fim, respostas } = pergunta;
    clearTimeout(timer);
    robos.forEach(clearTimeout);
    robos = [];
    pergunta = null;
    e.pede = null;
    fim(respostas);
    if (e.fase === 'jogando') contar();
  };
  // Uma carta da mão, apontada pela posição e conferida pelo nome.
  const daMao = (i, v, serveEsta = () => true) => {
    const c = v && maos[i][inteiro(v.k, 0, maos[i].length - 1)];
    return c && cara(c) === v.c && serveEsta(v.c) ? v.k : undefined;
  };

  // ---------- jogar ----------

  const acabar = (i, ultima = '') => {
    calar();
    Object.assign(e, { elo: null, pede: null });
    // Bateu com carta de comprar: quem vem depois ainda compra, e essas também entram na conta.
    const v = ultima && valorDe(ultima);
    if (v === 'I+4') e.dir = -e.dir;
    const prox = depois(i);
    if (v === '+C') tirar(prox, 0, (c) => c[0] === e.cor);
    else if (compraDe(v)) {
      tirar(prox, e.acum + compraDe(v));
      if (v === '+2+2' && parceiro(prox) >= 0) tirar(parceiro(prox), 2);
    } else if (v === 'U1' || v === 'U2') for (const k of vivos()) k !== i && tirar(k, Number(v[1]));
    else if (v === 'L') for (const k of vivos()) k !== i && apertar(k, 1);
    else if (v === 'L2') apertar(prox, 2);
    else if (v === 'LF') ateDisparar(prox);
    else if (v === 'V') virar();
    const donos = m().duplas ? [i, parceiro(i)] : [i];
    let ganhou = maos.reduce((s, l, k) => (donos.includes(k) ? s : s + l.reduce((t, c) => t + pontosDe(cara(c), e.modo), 0)), 0);
    if (m().limite) ganhou += 250 * e.fora.filter(Boolean).length; // quem caiu no No Mercy vale um prêmio
    Object.assign(e, { fase: 'fim', venceu: m().duplas ? donos : i, falta: -1, acum: 0, desafio: null, mostra: null, montinho: null, equipe: -1, ate: 0, ganhou });
    for (const k of donos) e.j[k].pontos += ganhou;
    contar();
  };

  // Alguém ficou sem cartas. Nas duplas só acaba quando o parceiro também não tem; antes, ele divide a mão.
  const zerou = (i, ultima) => {
    const p = m().duplas ? parceiro(i) : -1;
    if (p < 0 || !maos[p].length) return acabar(i, ultima), true;
    const metade = Math.floor(maos[p].length / 2);
    if (metade) {
      maos[p] = embaralhar(maos[p]);
      maos[i] = maos[p].splice(-metade);
      disse[i] = disse[p] = false;
      mostrarMao(p);
      mostrarMao(i);
    } else e.fora[i] = true; // o parceiro só tem uma: fica esperando por ele
    mesa.todos({ ev: 'dividiu', i, p, n: metade });
    return false;
  };

  // o: { cor, alvo, alvo2, pilha }, o que a carta pediu para escolher. cortando: fora da vez, com a carta igual.
  const baixar = (i, k, o = {}, cortando = false) => {
    const antes = mao(i);
    const c = antes[k];
    if (!c || !(cortando ? corta(c, e, i) : pode(antes, k, e, i))) return false;
    const pede = pedidoDe(c, e, antes.length);
    if (pede.cor && !coresDe(e).includes(o.cor)) return false;
    const alvos = [o.alvo, o.alvo2].slice(0, pede.alvos);
    if (!alvos.every((a, n) => vivo(a) && a !== i && alvos.indexOf(a) === n)) return false;
    const pilha = e.pilhas?.[inteiro(o.pilha, 0, 2)];
    if (e.pilhas && !(pilha?.acesa && combina(c, pilha.topo, pilha.cor))) return false;

    const v = valorDe(c);
    const corAntes = e.cor;
    const falou = disse[i];
    Object.assign(e, { falta: -1, equipe: -1, vez: i });
    registrar({ i, c });
    if (cortando) mesa.todos({ ev: 'cortou', i });
    const [inteira] = maos[i].splice(k, 1);
    const conferir = () => e.fase === 'jogando' && maos[i].length === 1 && !falou && esqueceu(i);

    if (e.montinho) {
      montinho.push(inteira);
      e.montinho = { ...e.montinho, topo: c, n: montinho.length };
      mostrarMao(i);
      if (!maos[i].length) return acabar(i), true;
      segue(i);
      conferir();
      return contar(), true;
    }
    if (pilha) return naPilha(i, inteira, o.pilha, conferir), true;

    lixo.push(inteira);
    Object.assign(e, { topo: c, cor: pede.cor ? o.cor : coringa(c) ? e.cor : c[0] });
    blefou = coringa(c) && maos[i].some((x) => cara(x)[0] === corAntes);
    if (v === 'D') {
      // Todas as outras da cor saem junto, por baixo dela.
      const saem = maos[i].filter((x) => cara(x)[0] === c[0]);
      maos[i] = maos[i].filter((x) => !saem.includes(x));
      lixo.splice(-1, 0, ...saem);
      e.jogada.mais = saem.length;
    }
    mostrarMao(i);
    if (!maos[i].length) {
      // No All Wild a troca é obrigatória: quem bate com ela dá a vitória de presente.
      if (v === 'H' && m().semCor) return trocar(i, alvos[0]), acabar(alvos[0]), true;
      if (zerou(i, c)) return true;
    }
    if (c.endsWith('*')) girar(depois(i));
    else if (!c.endsWith('~') || !passarCartas(i, () => segue(i))) (EFEITOS[v] || segue)(i, { v, alvos, corAntes, coringa: coringa(c) });
    if (e.fase !== 'jogando') return true;
    conferir();
    if (m().corta && ehNumero(c)) robosCortam();
    contar();
    return true;
  };

  const cobrar = (i, { v, corAntes, coringa: semCor }) => {
    e.acum += compraDe(v);
    if (semCor && m().desafio?.includes(v)) e.desafio = { de: i, cor: corAntes };
    segue(i);
  };
  const inverte = (i) => {
    e.dir = -e.dir;
    if (vivos().length === 2) vezDe(i);
    else segue(i);
  };
  const EFEITOS = {
    P: pula,
    PP: (i) => {
      if (vivos().length === 2) return pula(i);
      const um = depois(i);
      e.jogada.pulou = um;
      vezDe(depois(depois(um)));
    },
    T: (i) => vezDe(i),
    I: inverte,
    '+1': cobrar, '+2': cobrar, '+4': cobrar, '+5': cobrar, '+6': cobrar, '+10': cobrar,
    'I+4': (i) => {
      e.dir = -e.dir;
      e.acum += 4;
      // Em dois, inverter volta para quem jogou: ou empilha outra, ou compra as próprias quatro.
      if (vivos().length === 2) vezDe(i);
      else segue(i);
    },
    '+C': (i, x) => {
      Object.assign(e, { acum: 1, ateCor: true, desafio: { de: i, cor: x.corAntes } });
      segue(i);
    },
    '+2+2': (i, x) => {
      e.dupla = true;
      cobrar(i, x);
    },
    7: (i, { alvos }) => {
      if (alvos.length) trocar(i, alvos[0]);
      segue(i);
    },
    0: (i) => {
      if (m().seteZero) rodar(e.dir);
      segue(i);
    },
    H: (i, { alvos }) => {
      trocar(i, alvos[0]);
      segue(i);
    },
    A2: (i, { alvos }) => {
      tirar(alvos[0], 2);
      segue(i);
    },
    // Roleta de cor: quem leva escolhe a cor e compra até ela aparecer.
    R: (i) => {
      const a = depois(i);
      e.vez = a;
      pedir('cor', [a], {
        vale: (_, v) => (coresDe(e).includes(v) ? v : undefined),
        robo: () => sortear(coresDe(e)),
        padrao: () => sortear(coresDe(e)),
        fim: (r) => {
          e.cor = r.get(a);
          registrar({ i: a });
          tirar(a, 0, (c) => c[0] === e.cor);
          segue(a);
        },
      });
    },
    V: (i) => {
      virar();
      segue(i);
    },
    L2: (i) => {
      e.acum = 2;
      segue(i);
    },
    LF: (i) => {
      Object.assign(e, { acum: 1, ateSair: true });
      segue(i);
    },
    L: (i) => {
      for (const k of vivos()) if (k !== i) apertar(k, 1);
      segue(i);
    },
    Q: (i) => {
      const a = depois(i);
      e.vez = a;
      if (!prendas.length) prendas = embaralhar(PRENDAS);
      const texto = prendas.pop();
      pedir('prenda', [a], {
        ms: 20_000,
        dados: { de: i, texto },
        vale: (_, v) => (typeof v === 'boolean' ? v : undefined),
        robo: () => Math.random() < 0.6,
        padrao: () => false,
        fim: (r) => (r.get(a) ? pagarPrenda(a, texto) : recusou(a)),
      });
    },
    // Tapa: o último a bater na mesa compra duas.
    B: (i) => {
      const quem = vivos().filter((k) => k !== i);
      pedir('tapa', quem, {
        ms: quem.length > 1 ? 4_000 : 2_000,
        dados: { de: i },
        espera: [650, 1500],
        vale: () => true,
        robo: () => true,
        fim: (r) => {
          const faltou = quem.filter((k) => !r.has(k));
          const lentos = faltou.length ? faltou : quem.length > 1 ? [[...r.keys()].at(-1)] : [];
          registrar({ i });
          for (const k of lentos) tirar(k, 2);
          if (lentos.length) mesa.todos({ ev: 'lento', quem: lentos });
          segue(i);
        },
      });
    },
    // Todos apontam ao mesmo tempo, e cada um compra uma por dedo apontado para ele.
    M: (i) => {
      e.elo = null;
      const quem = vivos();
      pedir('aponta', quem, {
        ms: 10_000,
        espera: [900, 1800],
        vale: (k, a) => (vivo(a) && a !== k ? a : undefined),
        robo: (k) => (Math.random() < 0.65 ? menores(k)[0] : sortear(quem.filter((q) => q !== k))),
        fim: (r) => {
          registrar({ i });
          for (const k of quem) {
            const dedos = [...r.values()].filter((a) => a === k).length;
            if (dedos) tirar(k, Math.min(5, dedos));
          }
          mesa.todos({ ev: 'apontou', quem: [...r] });
          segue(i);
        },
      });
    },
    // Montinho: vai crescendo até alguém não ter a cor dele, e esse leva tudo.
    W: (i) => {
      const guardadas = [];
      let c;
      do {
        if (c) guardadas.push(c);
        c = daPilha();
      } while (c && coringa(cara(c)));
      lixo.unshift(...guardadas);
      if (c) {
        montinho = [c];
        e.montinho = { cor: cara(c)[0], topo: cara(c), n: 1 };
        e.cor = e.montinho.cor;
      }
      segue(i);
    },
    E: (i, { alvos }) => {
      e.elo = alvos.length === 2 ? alvos : vivos();
      segue(i);
    },
    // Joga o parceiro: a vez pula para quem está na frente. Se ele não tiver a cor, quem chamou compra duas.
    J: (i) => {
      const p = parceiro(i);
      if (!vivo(p)) return segue(i);
      e.equipe = i;
      vezDe(p);
    },
    U1: (i) => chover(i, 1),
    U2: (i) => chover(i, 2),
  };
  const chover = (i, n) => {
    for (const k of vivos()) if (k !== i) tirar(k, n);
    segue(i);
  };

  const trocar = (i, a) => {
    [maos[i], maos[a]] = [maos[a], maos[i]];
    disse[i] = disse[a] = false;
    mostrarMao(i);
    mostrarMao(a);
    mesa.todos({ ev: 'trocou', i, a });
  };
  // Cada um passa a mão inteira para o lado.
  const rodar = (dir) => {
    const nova = [...maos];
    for (const i of vivos()) nova[aoLado(i, dir)] = maos[i];
    maos = nova;
    disse = disse.map(() => false);
    vivos().forEach(mostrarMao);
    mesa.todos({ ev: 'rodou' });
  };
  // Flip: mãos, monte e lixo mostram o outro lado. A que estava embaixo de tudo fica em cima.
  const virar = () => {
    e.escuro = 1 - e.escuro;
    monte.reverse();
    lixo.reverse();
    const k = lixo.findLastIndex((c) => !coringa(cara(c))); // coringa não serve de topo: ninguém escolheu a cor
    if (k >= 0) lixo.push(...lixo.splice(k, 1));
    e.topo = cara(lixo.at(-1));
    e.cor = coringa(e.topo) ? sortear(coresDe(e)) : e.topo[0];
    e.jogada.virou = true;
    e.j.forEach((_, i) => mostrarMao(i));
  };

  const pagarPrenda = (a, texto) => {
    if (e.j[a].pinguim) return pausa('cumpre', 2_800, () => vezDe(a), { i: a, texto });
    // Quem julga são os outros de verdade. Sozinho com os pinguins, vale a palavra de quem pagou.
    const outros = e.j.map((x, k) => (x && !x.pinguim && k !== a ? k : -1)).filter((k) => k >= 0);
    pedir('julga', outros.length ? outros : [a], {
      ms: 75_000,
      dados: { i: a, texto },
      vale: (_, v) => (typeof v === 'boolean' ? v : undefined),
      robo: () => true,
      fim: (r) => {
        const nao = [...r.values()].filter((v) => !v).length;
        if (nao * 2 > r.size) return recusou(a);
        mesa.todos({ ev: 'pagou', i: a });
        vezDe(a);
      },
    });
  };
  const recusou = (a) => {
    registrar({ i: a });
    tirar(a, 2);
    segue(a);
  };

  // Cada dupla de cada um em `quem` passa uma carta para o outro, ao mesmo tempo.
  const passarCartas = (i, fim, quem = [i, parceiro(i)]) => {
    if (quem.some((k) => k < 0 || !maos[k].length)) return false;
    pedir('passa', quem, {
      ms: 20_000,
      vale: (k, v) => daMao(k, v),
      robo: (k) => {
        const l = mao(k);
        const n = l.findIndex((c) => !coringa(c));
        return { k: Math.max(0, n), c: l[Math.max(0, n)] };
      },
      padrao: (k) => Math.floor(Math.random() * maos[k].length),
      fim: (r) => {
        const saem = quem.map((k) => [parceiro(k), maos[k].splice(r.get(k), 1)[0]]);
        for (const [k, c] of saem) maos[k].push(c);
        for (const k of quem) {
          disse[k] = false;
          mostrarMao(k);
        }
        mesa.todos({ ev: 'passou', quem });
        fim();
      },
    });
    return true;
  };

  // ---------- a roda do Spin ----------

  const girar = (i) => {
    e.vez = i;
    pedir('roda', [i], {
      ms: 10_000,
      vale: () => true,
      robo: () => true,
      fim: () => {
        const n = Math.floor(Math.random() * RODA.length);
        e.roda = { n, id: (e.roda?.id || 0) + 1 };
        pausa('girando', GIRO_MS, () => CAIU[RODA[n].id](i));
      },
    });
  };
  // Tira da mão as cartas nas posições ks e põe na mesa, com uma que não seja coringa por cima.
  const jogarFora = (i, ks) => {
    const saem = ks.map((k) => maos[i][k]);
    maos[i] = maos[i].filter((_, k) => !ks.includes(k));
    const topo = saem.findLast((c) => !coringa(cara(c)));
    registrar({ i, c: topo && cara(topo), mais: saem.length - 1 });
    if (topo) {
      lixo.push(...saem.filter((c) => c !== topo), ...saem.filter((c) => c === topo));
      Object.assign(e, { topo: cara(topo), cor: cara(topo)[0] });
    } else lixo.splice(-1, 0, ...saem);
    disse[i] = false;
    mostrarMao(i);
    if (maos[i].length) return true;
    acabar(i);
    return false;
  };
  // Escolhe uma carta da mão, e saem todas as que combinarem com ela.
  const escolher = (i, para, boa, iguais) => {
    const l = mao(i);
    const boas = l.map((_, k) => k).filter((k) => boa(l[k]));
    if (!boas.length) return segue(i);
    const melhor = () => boas.toSorted((a, b) => l.filter((c) => iguais(c, l[b])).length - l.filter((c) => iguais(c, l[a])).length || pontosDe(l[b], e.modo) - pontosDe(l[a], e.modo))[0];
    pedir('carta', [i], {
      dados: { para },
      vale: (_, v) => daMao(i, v, boa),
      robo: () => ({ k: melhor(), c: l[melhor()] }),
      padrao: melhor,
      fim: (r) => {
        const k = r.get(i);
        const agora = mao(i);
        if (jogarFora(i, agora.map((_, q) => q).filter((q) => q === k || iguais(agora[q], agora[k])))) segue(e.vez);
      },
    });
  };
  const ateACor = (cor) => (i) => {
    registrar({ i });
    tirar(i, 0, (c) => c[0] === cor || coringa(c));
    segue(i);
  };
  const CAIU = {
    quase: (i) => {
      if (maos[i].length <= 2) return segue(i);
      const l = mao(i);
      const guarda = () => l.map((_, k) => k).sort((a, b) => coringa(l[b]) - coringa(l[a]) || pontosDe(l[a], e.modo) - pontosDe(l[b], e.modo)).slice(0, 2);
      pedir('duas', [i], {
        ms: 25_000,
        vale: (_, v) => {
          const ks = Array.isArray(v) && v.length === 2 ? v.map((x) => daMao(i, x)) : [];
          return ks.length === 2 && ks[0] !== ks[1] && !ks.includes(undefined) ? ks : undefined;
        },
        robo: () => guarda().map((k) => ({ k, c: l[k] })),
        padrao: guarda,
        fim: (r) => {
          const ficam = r.get(i);
          if (jogarFora(i, maos[i].map((_, k) => k).filter((k) => !ficam.includes(k)))) segue(i);
        },
      });
    },
    numero: (i) => escolher(i, 'numero', ehNumero, (a, b) => ehNumero(a) && valorDe(a) === valorDe(b)),
    cor: (i) => escolher(i, 'cor', (c) => !coringa(c), (a, b) => a[0] === b[0]),
    vermelho: ateACor('r'),
    azul: ateACor('b'),
    troca: (i) => {
      registrar({ i });
      rodar(1);
      segue(i);
    },
    mostra: (i) => {
      e.mostra = { i, mao: mao(i) };
      pausa('mostra', 6_000, () => {
        e.mostra = null;
        segue(i);
      });
    },
    // Guerra: o maior número da mesa sai. No empate, vale o segundo maior de cada um, e assim por diante.
    guerra: (i) => {
      const forcas = vivos().map((k) => [k, mao(k).filter(ehNumero).sort((a, b) => valorDe(b) - valorDe(a))]).filter(([, l]) => l.length);
      if (!forcas.length) return segue(i);
      const maior = ([, a], [, b]) => {
        for (let q = 0; q < Math.max(a.length, b.length); q++) {
          const d = Number(b[q] ? valorDe(b[q]) : -1) - Number(a[q] ? valorDe(a[q]) : -1);
          if (d) return d;
        }
        return 0;
      };
      const [[quem, l]] = embaralhar(forcas).sort(maior);
      e.mostra = { guerra: forcas.map(([k, cs]) => [k, cs[0]]), venceu: quem };
      pausa('mostra', 4_600, () => {
        e.mostra = null;
        const k = mao(quem).indexOf(l[0]);
        if (k < 0 || jogarFora(quem, [k])) segue(quem);
      });
    },
    grito: (i) =>
      pedir('grito', vivos(), {
        ms: 6_000,
        primeiro: true,
        espera: [1100, 1900],
        vale: () => true,
        robo: () => true,
        fim: (r) => {
          const [quem] = r.keys();
          if (quem === undefined) return segue(i);
          mesa.todos({ ev: 'gritou', i: quem });
          e.vez = i;
          escolher(quem, 'uma', () => true, () => false);
        },
      }),
  };

  // ---------- as três pilhas do Triple Play ----------

  const naPilha = (i, inteira, n, conferir) => {
    const p = e.pilhas[n];
    const por = (c) => {
      lixo.push(p.topo);
      Object.assign(p, { topo: c, cor: coringa(c) ? '*' : c[0] });
      e.topo = c;
    };
    por(inteira);
    e.jogada.pilha = n;
    mostrarMao(i);
    const v = valorDe(inteira);
    const fim = (vale) => {
      if (!maos[i].length) return acabar(i);
      (vale === 'P' ? pula : vale === 'I' ? inverte : segue)(i);
      conferir();
    };
    if (v === 'Z') {
      p.carga = 0;
      fim(v);
    } else if (v === 'D2' && maos[i].some((c) => c[0] === inteira[0])) {
      // Descarta duas: vai mais uma da mesma cor por cima, se a pessoa quiser.
      pedir('mais', [i], {
        dados: { cor: inteira[0], pilha: n },
        vale: (_, x) => (x === null ? null : daMao(i, x, (c) => c[0] === inteira[0])),
        robo: () => {
          const k = maos[i].findIndex((c) => c[0] === inteira[0]);
          return { k, c: maos[i][k] };
        },
        padrao: () => null,
        fim: (r) => {
          const k = r.get(i);
          let vale = v;
          if (k !== null) {
            const [outra] = maos[i].splice(k, 1);
            por(outra);
            vale = valorDe(outra);
            registrar({ i, c: outra, pilha: n });
            mostrarMao(i);
          }
          prensar(i, n, () => fim(vale));
        },
      });
    } else prensar(i, n, () => fim(v), v === 'G');
    if (e.fase === 'jogando') contar();
  };
  // Toda jogada termina apertando a pilha. Estourou, leva a multa (ou dá para alguém, com a carta do presente).
  const prensar = (i, n, seguir, presente = false) => {
    const p = e.pilhas[n];
    p.carga++;
    if (Math.random() >= ESTOURA[Math.min(p.carga, ESTOURA.length - 1)]) return seguir();
    p.carga = 0;
    const { multa } = e;
    mesa.todos({ ev: 'estourou', i, pilha: n, n: multa, presente });
    if (!presente) {
      tirar(i, multa);
      return seguir();
    }
    pedir('presente', [i], {
      dados: { n: multa },
      vale: (_, a) => (vivo(a) && a !== i ? a : undefined),
      robo: () => menores(i)[0],
      padrao: () => menores(i)[0],
      fim: (r) => {
        registrar({ i: r.get(i) });
        tirar(r.get(i), multa);
        seguir();
      },
    });
  };
  const pilhaMansa = () => {
    const acesas = (e.pilhas || []).map((p, k) => (p.acesa ? k : -1)).filter((k) => k >= 0);
    return acesas.sort((a, b) => e.pilhas[a].carga - e.pilhas[b].carga)[0];
  };

  // ---------- comprar, desafiar, passar ----------

  const comprar = (i) => {
    e.falta = -1;
    if (e.acum) {
      const { acum, ateCor, ateSair, dupla } = e;
      Object.assign(e, { acum: 0, desafio: null, ateCor: false, ateSair: false, dupla: false });
      registrar({ i });
      if (ateSair) ateDisparar(i);
      else if (m().lancador) apertar(i, acum);
      else if (ateCor) tirar(i, 0, (c) => c[0] === e.cor);
      else {
        tirar(i, acum);
        if (dupla) tirar(parceiro(i), acum);
      }
      segue(i);
    } else if (e.montinho) {
      registrar({ i, compras: [[i, montinho.length]] });
      maos[i].push(...montinho);
      montinho = [];
      e.montinho = null;
      disse[i] = false;
      mostrarMao(i);
      segue(i);
    } else if (e.equipe >= 0) {
      const de = e.equipe;
      e.equipe = -1;
      registrar({ i: de });
      tirar(de, 2);
      segue(i);
    } else if (e.comprou === i) return;
    else if (m().lancador) {
      registrar({ i });
      apertar(i, 1);
      segue(i);
    } else {
      registrar({ i });
      const veio = m().ateServir ? tirar(i, 0, (c) => serve(c, e)) : tirar(i, 1); // 0 quando todas as cartas já estão nas mãos
      const l = mao(i);
      if (e.pilhas || (veio && vivo(i) && pode(l, l.length - 1, e, i))) {
        e.comprou = i;
        esperar();
      } else segue(i);
    }
    if (e.fase === 'jogando') contar();
  };
  // Duvidou do coringa de comprar. Era blefe: quem jogou leva as cartas e a vez segue. Não era: quem duvidou
  // leva as dele e mais duas.
  const desafiar = (i) => {
    if (!e.desafio) return;
    const { de } = e.desafio;
    const { acum, ateCor } = e;
    const quem = blefou ? de : i;
    Object.assign(e, { acum: 0, desafio: null, falta: -1, ateCor: false });
    registrar({ i: quem });
    let n = ateCor ? tirar(quem, 0, (c) => c[0] === e.cor) : 0;
    n += tirar(quem, (ateCor ? 0 : acum) + (blefou ? 0 : 2));
    mesa.todos({ ev: 'desafio', i, de, blefe: blefou, n });
    if (blefou) vezDe(i);
    else segue(i);
    contar();
  };
  const passar = (i, pilha) => {
    if (e.comprou !== i || m().ateServir) return;
    if (!e.pilhas) segue(i);
    else {
      if (!e.pilhas[inteiro(pilha, 0, 2)]?.acesa) return;
      registrar({ i, pilha });
      prensar(i, pilha, () => segue(i));
    }
    contar();
  };

  // Ficou com uma carta sem avisar: até o próximo jogar, qualquer um pode pegar no flagra.
  const esqueceu = (i) => {
    e.falta = i;
    clearTimeout(fofoca);
    const outros = e.j.map((x, k) => (x?.pinguim && k !== i ? k : -1)).filter((k) => k >= 0);
    if (e.j[i].pinguim) fofoca = setTimeout(() => e.falta === i && Math.random() < 0.85 && falar(i), 500 + Math.random() * 900);
    else if (outros.length) fofoca = setTimeout(() => e.falta === i && Math.random() < 0.5 && pegar(sortear(outros)), 2600);
  };
  const falar = (i) => {
    if (e.falta === i) e.falta = -1;
    else if (e.vez === i && maos[i].length === 2 && !disse[i]) disse[i] = true;
    else return;
    mesa.todos({ ev: 'uno', i });
    mesa.estado();
  };
  const pegar = (quem) => {
    const i = e.falta;
    if (i < 0 || i === quem) return;
    e.falta = -1;
    registrar({ i });
    if (m().lancador) apertar(i, 2);
    else tirar(i, 2);
    mesa.todos({ ev: 'pegou', i, quem });
    contar();
  };

  // ---------- os pinguins ----------

  // Os outros, de quem tem menos cartas para quem tem mais.
  const menores = (i) => embaralhar(vivos().filter((k) => k !== i)).sort((a, b) => maos[a].length - maos[b].length);

  const robozinho = (i) => {
    const l = mao(i);
    // Quanto mais cartas tem quem jogou o +4, mais chance de ser blefe. O pinguim só olha isso, nunca a mão.
    if (e.desafio) return Math.random() < 0.06 * maos[e.desafio.de].length ? desafiar(i) : comprar(i);
    const honesto = (k) => !(coringa(l[k]) && m().desafio?.includes(valorDe(l[k]))) || !l.some((c) => c[0] === e.cor) || Math.random() < 0.12;
    const boas = jogaveis(i).filter((k) => e.comprou === i || honesto(k));
    const desistir = () => (e.comprou === i ? passar(i, pilhaMansa()) : comprar(i));
    if (!boas.length) return desistir();
    const conta = (cor) => l.filter((c) => c[0] === cor).length;
    const [rival] = menores(i);
    const perigo = maos[rival].length <= 2;
    const vantagem = l.length - 1 - maos[rival].length; // quanto se ganha trocando de mão
    // Guarda os coringas; quando alguém está quase ganhando, solta as de ataque.
    const nota = (k) => {
      const v = valorDe(l[k]);
      const troca = v === 'H' || (v === '7' && m().seteZero);
      let n = coringa(l[k]) ? -20 : conta(l[k][0]) * 2;
      if (compraDe(v) || ['P', 'PP', 'I', 'T', 'R', 'A2', '+C', 'L', 'L2', 'LF', 'U1', 'U2', 'M', 'Q', 'B'].includes(v)) n += perigo ? 40 : 3;
      if (troca) n += vantagem * 8;
      if (v === 'D') n += conta(l[k][0]) * 5;
      if (m().semCor && v === 'C') n += 5;
      return n + Math.random() * 3;
    };
    const k = boas.sort((a, b) => nota(b) - nota(a))[0];
    if (l.length === 2 && Math.random() < 0.8) falar(i);
    if (!baixar(i, k, escolhas(i, k))) desistir();
  };
  const escolhas = (i, k) => {
    const l = mao(i);
    const conta = (cor) => l.filter((c) => c[0] === cor).length;
    const [cor] = embaralhar(coresDe(e)).sort((a, b) => conta(b) - conta(a));
    const [alvo, alvo2] = menores(i);
    const serveNela = (e.pilhas || []).map((p, n) => (p.acesa && combina(l[k], p.topo, p.cor) ? n : -1)).filter((n) => n >= 0);
    return { cor, alvo, alvo2, pilha: serveNela.sort((a, b) => e.pilhas[a].carga - e.pilhas[b].carga)[0] };
  };
  // De vez em quando um pinguim com a carta igual corta a vez.
  const robosCortam = () => {
    clearTimeout(salto);
    const n = e.jogada?.n;
    for (const i of embaralhar(vivos())) {
      const k = e.j[i].pinguim ? mao(i).findIndex((c) => corta(c, e, i)) : -1;
      if (k < 0 || Math.random() < 0.45) continue;
      salto = setTimeout(() => e.fase === 'jogando' && e.jogada?.n === n && baixar(i, k, escolhas(i, k), true), 800 + Math.random() * 800);
      return;
    }
  };

  // ---------- a partida ----------

  const lugares = cadeiras(mesa, e, {
    n: 6,
    solo: 4,
    vale: (i) => !e.fora[i] || !!m().duplas, // quem caiu no No Mercy não volta
    comecar() {
      const [antes] = [e.venceu].flat();
      calar();
      const { baralho, escuro, abre, tres, semCor, duplas } = m();
      Object.assign(e, NADA, { fase: 'jogando', venceu: null, jogada: null, fora: e.j.map(() => false), escuro: 0 });
      montinho = [];
      contou = true;
      secos = 0;
      const outroLado = escuro && embaralhar(escuro);
      monte = embaralhar(baralho).map((c, k) => (escuro ? `${c}/${outroLado[k]}` : c));
      lixo = [];
      maos = e.j.map((x) => (x ? monte.splice(-7) : []));
      dormiu = e.j.map(() => 0);
      disse = e.j.map(() => false);
      if (e.j.some((x) => x?.pontos >= metaDe(e.modo))) for (const x of e.j) if (x) x.pontos = 0;
      // A primeira da mesa nunca é coringa, para ninguém escolher cor antes de jogar. Fora das versões
      // clássicas, é sempre um número comum.
      const vira = () => monte.splice(monte.findIndex((c) => (semCor && !tres ? cara(c) === 'xC' : abre ? !coringa(cara(c)) : /^\w\d$/.test(cara(c)))), 1)[0];
      if (tres) {
        e.pilhas = [vira(), vira(), vira()].map((c) => ({ topo: c, cor: c[0], carga: 0, acesa: true }));
        e.topo = e.pilhas[0].topo;
      } else {
        lixo = [vira()];
        e.topo = cara(lixo[0]);
      }
      e.cor = coringa(e.topo) ? 'r' : e.topo[0];
      e.j.forEach((_, i) => mostrarMao(i));
      const i = e.j[antes] ? antes : sortear(vivos());
      const v = valorDe(e.topo);
      if (duplas) {
        // Antes da primeira carta, cada um passa uma para o parceiro.
        e.vez = i;
        passarCartas(i, () => vezDe(i), vivos());
      } else {
        // Carta de ação na abertura já vale para quem ia começar: pula, inverte ou compra duas e perde a vez.
        const agiu = ['P', 'I', '+2'].includes(v);
        if (v === 'I') e.dir = -1;
        if (v === '+2') {
          registrar({ i });
          tirar(i, 2);
        }
        vezDe(agiu ? aoLado(i) : i);
        if (agiu) e.abriu = { v, i };
      }
      contar();
    },
    parar,
    chegou(i) {
      dormiu[i] = 0;
      mostrarMao(i);
      if (e.vez === i && !pergunta) esperar();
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
      if (i < 0 || e.fase !== 'jogando') return;
      // O pinguim que assumiu joga ou responde no lugar de quem saiu.
      if (pergunta) e.pede.quem.includes(i) && pensar(i);
      else if (e.vez === i) esperar();
    },
    fechar: parar,
    acao(p, msg) {
      if (msg.acao === 'levantar') return this.saiu(p);
      const i = lugares.lado(p.id);
      if (msg.acao === 'modo') {
        if (e.fase === 'jogando' || i < 0 || !Object.hasOwn(MODOS, msg.modo)) return;
        e.modo = msg.modo;
        return mesa.estado();
      }
      if (msg.acao === 'comecar' && m().duplas && i >= 0 && e.fase !== 'jogando') {
        // Nas duplas a mesa precisa ser de quatro ou de seis: os pinguins completam.
        const gente = () => e.j.filter((x) => x && !x.foi).length;
        for (let k = 0; k < 4 && (gente() < 4 || gente() % 2); k++) lugares.acao(p, { acao: 'pinguim' });
      }
      if (lugares.acao(p, msg)) return;
      if (i < 0 || e.fase !== 'jogando') return;
      if (msg.acao === 'uno') return falar(i);
      if (msg.acao === 'pegar') return pegar(i);
      if (msg.acao === 'responder') {
        dormiu[i] = 0;
        return responder(i, msg.v);
      }
      if (pergunta || e.fora[i]) return;
      if (msg.acao === 'jogar') {
        const l = mao(i);
        const k = l[msg.k] === msg.c ? msg.k : l.lastIndexOf(msg.c);
        if (baixar(i, k, msg, e.vez !== i)) dormiu[i] = 0;
        return;
      }
      if (e.vez !== i) return;
      dormiu[i] = 0;
      if (msg.acao === 'comprar') comprar(i);
      else if (msg.acao === 'desafiar') desafiar(i);
      else if (msg.acao === 'passar') passar(i, msg.pilha);
    },
  };
}
