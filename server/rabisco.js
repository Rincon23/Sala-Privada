// Ateliê: Rabisco. A galera escolhe um tópico; a cada vez um desenha (escolhendo entre duas palavras do
// tópico) e os outros adivinham no texto. Quem acerta antes ganha mais, e quem desenha ganha a cada acerto.
// Sem jogo, a tela é de todo mundo. Com uma pessoa só, ou se preferirem, quem desenha é o Pinguim.
//
// livre -> escolhendo -> valendo -> fim (mostra a palavra) -> escolhendo -> ... -> podio
import { PINGUIM, distancia, embaralhar, entre, inteiro, semAcento, sortear } from './ajudas.js';
import { DESENHOS_DO_PINGUIM } from './desenhos.js';
import { TOPICOS } from './palavras.js';

export const TEMPOS_RABISCO = { escolher: 12_000, rodada: 90_000, depoisDoAcerto: 30_000, fim: 6000, parado: 30_000 };
const T = TEMPOS_RABISCO;
export const META = 60;
const DICAS = 3;
const PONTOS_MAX = 60_000;
const FORMAS = ['balde', 'reta', 'caixa', 'bola'];

const desenhoDe = (palavra) => DESENHOS_DO_PINGUIM.find((d) => d.palavra === palavra);
const GERAL = { id: 'geral', nome: 'De tudo um pouco', icone: 'estrela', palavras: [...new Set(TOPICOS.filter((x) => x.id !== 'jogos').flatMap((x) => x.palavras))] };
const TODOS = [GERAL, ...TOPICOS].map((x) => ({ ...x, folhas: x === GERAL ? DESENHOS_DO_PINGUIM : DESENHOS_DO_PINGUIM.filter((d) => x.palavras.includes(d.palavra)) }));
// O que o app precisa para mostrar os cartões. pinguim: quantos ele sabe desenhar (precisa de alguns para ter graça).
const CARTOES = TODOS.map(({ id, nome, icone, palavras, folhas }) => ({ id, nome, n: palavras.length, pinguim: folhas.length > 3, tracos: desenhoDe(icone)?.tracos || [] }));

const limpar = (t) => semAcento(t).replace(/[^a-z0-9]+/g, ' ').trim();

export function rabisco(mesa) {
  let tracos = [];
  let palavra = '';
  let opcoes = [];
  let baralho = [];
  let timers = [];
  let prazo = null; // o fim da rodada
  let vez = 0; // a posição de quem desenha, para a fila seguir mesmo se a pessoa for embora
  let lapis = null; // o Pinguim desenhando
  let riscou = false; // quem está na vez já desenhou alguma coisa?
  let paradas = 0; // rodadas seguidas sem ninguém fazer nada
  const e = { fase: 'livre', topico: null, modo: 'gente', quem: null, nome: '', dica: '', dicas: 0, ate: 0, meta: META, pontos: {}, palpites: [], acertos: [], revelada: null };

  const parar = () => {
    timers.forEach(clearTimeout);
    timers = [];
    clearTimeout(prazo);
    clearInterval(lapis);
  };
  const depois = (ms, fn) => timers.push(setTimeout(fn, ms));
  const apagar = () => {
    tracos = [];
    mesa.todos({ ev: 'limpar' });
  };
  const livre = () => {
    parar();
    Object.assign(e, { fase: 'livre', topico: null, quem: null, nome: '', dica: '', ate: 0, pontos: {}, palpites: [], acertos: [], revelada: null });
    mesa.estado();
  };
  let emprestado = false; // o Pinguim só cobre a falta de gente: voltou alguém, voltam a desenhar
  const contas = new Map(); // conta -> id: quem recarrega a página volta com outro id
  const placar = (id, nome, cor) => (e.pontos[id] ??= { nome, cor, n: 0 });
  const herdar = (p) => {
    const velho = contas.get(p.userId);
    if (!velho || velho === p.id || !e.pontos[velho] || mesa.gente().some((o) => o.id === velho)) return;
    e.pontos[p.id] = e.pontos[velho];
    delete e.pontos[velho];
    for (const a of e.acertos) if (a.id === velho) a.id = p.id;
    contas.set(p.userId, p.id);
    mesa.estado();
  };

  const rodada = () => {
    parar();
    const gente = mesa.gente();
    // Todo mundo foi fazer outra coisa: a tela volta a ser livre.
    if (!gente.length || paradas++ >= 3) return livre();
    const topico = TODOS.find((x) => x.id === e.topico) || TODOS[0];
    if (gente.length < 2 ? e.modo === 'gente' : emprestado) {
      emprestado = gente.length < 2;
      e.modo = emprestado ? 'pinguim' : 'gente';
      baralho = []; // de pessoas são palavras; do Pinguim, desenhos
    }
    for (const p of gente) {
      placar(p.id, p.name, p.color);
      if (p.userId) contas.set(p.userId, p.id);
    }
    apagar();
    Object.assign(e, { dica: '', dicas: 0, palpites: [], acertos: [], revelada: null });
    if (e.modo === 'pinguim') {
      if (!baralho.length) baralho = embaralhar(topico.folhas.length > 3 ? topico.folhas : DESENHOS_DO_PINGUIM);
      const folha = baralho.pop();
      Object.assign(e, { quem: PINGUIM.id, nome: PINGUIM.nome });
      valendo(folha.palavra);
      return desenharSozinho(folha);
    }
    const antes = gente.findIndex((p) => p.id === e.quem);
    vez = (antes < 0 ? vez : antes + 1) % gente.length;
    const p = gente[vez];
    if (baralho.length < 2) baralho = embaralhar(topico.palavras);
    opcoes = [baralho.pop(), baralho.pop()];
    Object.assign(e, { fase: 'escolhendo', quem: p.id, nome: p.name, ate: mesa.agora() + T.escolher });
    mesa.estado();
    mesa.para(p.id, { ev: 'opcoes', opcoes });
    depois(T.escolher, () => valendo(sortear(opcoes)));
  };

  const valendo = (qual) => {
    parar();
    palavra = qual;
    Object.assign(e, { fase: 'valendo', dica: palavra.replace(/[^\s-]/g, '_'), ate: mesa.agora() + T.rodada });
    mesa.estado();
    if (e.quem !== PINGUIM.id) mesa.para(e.quem, { ev: 'palavra', palavra });
    // Quem desenha pode dar dicas; se não der, uma letra aparece sozinha na metade do tempo.
    depois(T.rodada / 2, () => !e.dicas && darDica());
    if (e.quem === PINGUIM.id) depois(T.rodada * 0.72, darDica);
    // Quem está na vez saiu de perto e não riscou nada: passa para o próximo, sem prender a turma.
    riscou = e.quem === PINGUIM.id;
    depois(T.parado, () => !riscou && acabou());
    prazo = setTimeout(acabou, T.rodada);
  };
  const darDica = () => {
    const vazias = [...e.dica].flatMap((l, i) => (l === '_' ? [i] : []));
    if (e.fase !== 'valendo' || e.dicas >= DICAS || vazias.length < 3) return;
    const i = e.dicas ? sortear(vazias) : vazias[0];
    e.dica = e.dica.slice(0, i) + palavra[i] + e.dica.slice(i + 1);
    e.dicas++;
    mesa.estado();
  };

  // O Pinguim risca um pedacinho por vez e fica pensando entre um traço e outro; termina perto dos 50 s.
  const desenharSozinho = (folha) => {
    const total = folha.tracos.reduce((n, t) => n + t.pts.length / 2 + 6, 0);
    const porVez = Math.max(1, Math.ceil(total / 190));
    let [i, k, pausa] = [0, 0, 4];
    lapis = setInterval(() => {
      if (pausa-- > 0) return;
      const t = folha.tracos[i];
      if (!t) return clearInterval(lapis);
      const pts = t.pts.slice(k * 2, (k + porVez) * 2);
      const id = `p${i}`;
      if (!k) tracos.push({ id, de: PINGUIM.id, cor: t.cor, larg: t.larg, pts: [...pts] });
      else tracos.at(-1)?.pts.push(...pts);
      mesa.todos({ ev: 'traco', id, de: PINGUIM.id, cor: t.cor, larg: t.larg, pts });
      k += porVez;
      if (k * 2 >= t.pts.length) [i, k, pausa] = [i + 1, 0, Math.ceil(6 / porVez)];
    }, 250);
  };

  const acabou = () => {
    parar();
    // Com o Pinguim desenhando, a partida também acaba quando os desenhos do tópico acabam: ele não repete.
    const campeao = Object.values(e.pontos).some((x) => x.n >= META) || (e.modo === 'pinguim' && !baralho.length);
    Object.assign(e, { fase: 'fim', revelada: palavra, ate: mesa.agora() + T.fim });
    mesa.estado();
    depois(T.fim, () => {
      if (!campeao) return rodada();
      Object.assign(e, { fase: 'podio', quem: null, ate: 0 });
      mesa.estado();
    });
  };

  const acertou = (p) => {
    const pts = Math.max(5, 10 - e.acertos.length);
    e.acertos.push({ id: p.id, nome: p.name, cor: p.color, pts });
    placar(p.id, p.name, p.color).n += pts;
    if (e.quem !== PINGUIM.id && e.pontos[e.quem]) e.pontos[e.quem].n += e.acertos.length === 1 ? 6 : 3;
    e.palpites = [...e.palpites, { nome: p.name, cor: p.color, certo: true }].slice(-12);
    mesa.todos({ ev: 'acertou', id: p.id, nome: p.name });
    const faltam = mesa.gente().filter((o) => o.id !== e.quem && !e.acertos.some((a) => a.id === o.id));
    if (!faltam.length) return acabou();
    // Depois do primeiro acerto o relógio aperta.
    const resta = e.ate - mesa.agora();
    if (resta > T.depoisDoAcerto) {
      clearTimeout(prazo); // só o prazo: o Pinguim continua desenhando e as dicas continuam vindo
      e.ate = mesa.agora() + T.depoisDoAcerto;
      prazo = setTimeout(acabou, T.depoisDoAcerto);
    }
    mesa.estado();
  };

  const podeDesenhar = (p) => e.fase === 'livre' || (e.fase === 'valendo' && e.quem === p.id);

  function riscar(p, m) {
    const pts = Array.isArray(m.pts) ? m.pts.slice(0, 240).map(Number) : [];
    const forma = FORMAS.includes(m.forma) ? m.forma : undefined;
    const id = String(m.id ?? '').slice(0, 24);
    if (!id || pts.length < 2 || pts.length % 2 || pts.some((v) => !Number.isFinite(v))) return;
    if (forma && pts.length !== (forma === 'balde' ? 2 : 4)) return;
    riscou = true;
    const cor = /^#[0-9a-f]{6}$/i.test(m.cor) ? m.cor : '#1b1b1f';
    const larg = entre(Number(m.larg) || 6, 2, 60);
    const limpos = pts.map((v) => Math.round(entre(v, -20, 1020)));
    const atual = forma ? null : tracos.findLast((t) => t.id === id && t.de === p.id);
    if (atual) atual.pts.push(...limpos);
    else tracos.push({ id, de: p.id, cor, larg, forma, pts: limpos });
    let total = tracos.reduce((n, t) => n + t.pts.length, 0);
    mesa.todos({ ev: 'traco', id, de: p.id, cor, larg, forma, pts: limpos }, p.id);
    // Folha cheia: os riscos mais antigos somem, e somem para todo mundo.
    while (total > PONTOS_MAX && tracos.length > 1) {
      const velho = tracos.shift();
      total -= velho.pts.length;
      mesa.todos({ ev: 'desfazer', id: velho.id, de: velho.de });
    }
  }

  return {
    estado: () => e,
    completo: () => ({ tracos, topicos: CARTOES }),
    entrou(p) {
      herdar(p);
      if (e.quem !== p.id) return;
      if (e.fase === 'valendo') mesa.para(p.id, { ev: 'palavra', palavra });
      if (e.fase === 'escolhendo') mesa.para(p.id, { ev: 'opcoes', opcoes });
    },
    saiu(p) {
      if (e.fase === 'livre') return;
      const gente = mesa.gente();
      if (!gente.length) return livre();
      if (e.fase === 'podio' || e.fase === 'fim') return;
      if (e.quem === p.id) return e.fase === 'valendo' ? acabou() : rodada();
      // Quem faltava adivinhar foi embora.
      if (e.fase === 'valendo' && e.acertos.length && gente.every((o) => o.id === e.quem || e.acertos.some((a) => a.id === o.id))) acabou();
    },
    fechar: parar,
    acao(p, m) {
      paradas = 0;
      if (m.acao === 'traco') return podeDesenhar(p) && riscar(p, m);
      if (m.acao === 'desfazer' && podeDesenhar(p)) {
        const i = tracos.findLastIndex((t) => t.de === p.id);
        if (i < 0) return;
        const [t] = tracos.splice(i, 1);
        return mesa.todos({ ev: 'desfazer', id: t.id, de: p.id });
      }
      if (m.acao === 'limpar' && podeDesenhar(p)) return apagar();
      if (m.acao === 'comecar' && (e.fase === 'livre' || e.fase === 'podio')) {
        const topico = TODOS.find((x) => x.id === m.topico);
        if (!topico) return;
        Object.assign(e, { topico: topico.id, modo: m.modo === 'pinguim' ? 'pinguim' : 'gente', pontos: {}, quem: null });
        vez = 0;
        baralho = [];
        emprestado = false;
        return rodada();
      }
      if (m.acao === 'parar' && e.fase !== 'livre') return livre();
      if (m.acao === 'escolher' && e.fase === 'escolhendo' && e.quem === p.id && inteiro(m.i, 0, 1) !== null) return valendo(opcoes[m.i]);
      if (m.acao === 'dica' && e.quem === p.id) return darDica();
      if (m.acao === 'pular' && e.fase === 'valendo' && (e.quem === p.id || e.quem === PINGUIM.id)) return acabou();
      if (m.acao === 'palpite' && e.fase === 'valendo' && e.quem !== p.id && !e.acertos.some((a) => a.id === p.id)) {
        const texto = String(m.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!texto) return;
        const [a, b] = [limpar(texto), limpar(palavra)];
        if (a === b) return acertou(p);
        // "Está perto" só quem chutou fica sabendo.
        if (a.length > 3 && distancia(a, b) === 1) mesa.para(p.id, { ev: 'perto', texto });
        e.palpites = [...e.palpites, { nome: p.name, cor: p.color, texto }].slice(-12);
        mesa.estado();
      }
    },
  };
}
