// Os jogos da casa, um por cômodo. O servidor é o juiz: guarda a palavra, o tabuleiro, o placar e a
// batida, e manda o estado para quem está no cômodo. Todos funcionam com uma pessoa só e com até quatro
// (ou mais) na mesma partida. Tudo fica na memória e some quando a casa esvazia
// (menos os recordes do fliperama, que ficam no canal).
import { ARENA, BOLA, CAMPO, INSTRUMENTOS, PASSOS, bolaEm, cair, golDe, linhaDe4, tabuleiroPara } from '../public/js/jogos/regras.js';
import { DESENHOS_DO_PINGUIM } from './desenhos.js';
import { CINCO, DESENHOS, RITMOS } from './palavras.js';

export const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
const embaralhar = (lista) => {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
};
const entre = (v, a, b) => Math.max(a, Math.min(b, v));
// O Pinguim que mora em cima da geladeira: completa as partidas quando falta gente.
const PINGUIM = { id: 'pinguim', nome: 'Pinguim', cor: '#7fb7e6' };
const inteiro = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : null);

// mesa: o que cada jogo recebe da casa: { gente(), todos(msg, menosId), para(id, msg), estado(), agora() }.

// ---------- quarto: cinco letras, todo mundo na mesma grade ----------

const TENTATIVAS = 6;

function cincoLetras(mesa) {
  let baralho = [];
  let certa = '';
  let e = null;
  const nova = () => {
    if (!baralho.length) baralho = embaralhar(CINCO);
    certa = baralho.pop();
    e = { linhas: [], fim: null, palavra: null, seguidas: e?.seguidas || 0, vitorias: e?.vitorias || 0 };
  };
  nova();
  // 'c' no lugar certo, 'q' quase (tem, mas em outro lugar), 'n' não tem.
  const conferir = (chute) => {
    const alvo = [...semAcento(certa)];
    const cores = [...chute].map((l, i) => (alvo[i] === l ? 'c' : 'n'));
    const sobra = alvo.filter((_, i) => cores[i] !== 'c');
    [...chute].forEach((l, i) => {
      const onde = cores[i] === 'n' ? sobra.indexOf(l) : -1;
      if (onde < 0) return;
      cores[i] = 'q';
      sobra.splice(onde, 1);
    });
    return cores.join('');
  };
  return {
    estado: () => e,
    acao(p, m) {
      if (m.acao === 'nova' && e.fim) {
        nova();
        return mesa.estado();
      }
      if (m.acao !== 'chutar' || e.fim) return;
      const chute = semAcento(m.palavra);
      if (!/^[a-z]{5}$/.test(chute) || e.linhas.some((l) => l.palavra === chute)) return;
      const cores = conferir(chute);
      e.linhas.push({ palavra: chute, cores, nome: p.name, cor: p.color });
      if (cores === 'ccccc') {
        e.fim = 'acertou';
        e.vitorias++;
        e.seguidas++;
      } else if (e.linhas.length >= TENTATIVAS) {
        e.fim = 'errou';
        e.seguidas = 0;
      }
      if (e.fim) e.palavra = certa;
      mesa.estado();
    },
  };
}

// ---------- ateliê: a tela é de todos; valendo, um desenha e os outros adivinham ----------
// Com uma pessoa só (ou se a galera preferir), quem desenha é o Pinguim, e todo mundo adivinha.

const RODADA_MS = 80_000;
const PONTOS_MAX = 24_000;

function rabisco(mesa) {
  let tracos = [];
  let palavra = '';
  let baralho = [];
  let timer = null;
  let lapis = null; // o Pinguim desenhando
  let folhas = [];
  let paradas = 0; // rodadas seguidas sem ninguém fazer nada
  let e = { fase: 'livre', modo: 'gente', quem: null, nome: '', dica: '', ate: 0, pontos: {}, palpites: [], revelada: null, acertou: null };

  const limpar = () => {
    tracos = [];
    mesa.todos({ ev: 'limpar' });
  };
  const livre = () => {
    clearTimeout(timer);
    clearInterval(lapis);
    e = { ...e, fase: 'livre', quem: null, nome: '', dica: '', ate: 0, revelada: null, acertou: null };
    mesa.estado();
  };
  const rodada = (vez) => {
    clearTimeout(timer);
    clearInterval(lapis);
    const gente = mesa.gente();
    // Todo mundo foi fazer outra coisa: a tela volta a ser livre.
    if (!gente.length || paradas++ >= 3) return livre();
    if (gente.length < 2) e.modo = 'pinguim';
    const pinguim = e.modo === 'pinguim';
    let folha = null;
    let quem = PINGUIM;
    if (pinguim) {
      if (!folhas.length) folhas = embaralhar(DESENHOS_DO_PINGUIM);
      folha = folhas.pop();
      palavra = folha.palavra;
    } else {
      const antes = gente.findIndex((p) => p.id === e.quem);
      const p = gente.find((o) => o.id === vez) || gente[(antes + 1) % gente.length];
      quem = { id: p.id, nome: p.name };
      if (!baralho.length) baralho = embaralhar(DESENHOS);
      palavra = baralho.pop();
    }
    limpar();
    e = { ...e, fase: 'valendo', quem: quem.id, nome: quem.nome, dica: palavra.replace(/[^\s-]/g, '_'), ate: mesa.agora() + RODADA_MS, palpites: [], revelada: null, acertou: null };
    mesa.estado();
    if (pinguim) desenharSozinho(folha);
    else mesa.para(quem.id, { ev: 'palavra', palavra });
    // Na metade do tempo aparece a primeira letra.
    timer = setTimeout(() => {
      e.dica = palavra[0] + e.dica.slice(1);
      mesa.estado();
      timer = setTimeout(() => acabou(null), RODADA_MS / 2);
    }, RODADA_MS / 2);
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
      else tracos.at(-1).pts.push(...pts);
      mesa.todos({ ev: 'traco', id, de: PINGUIM.id, cor: t.cor, larg: t.larg, pts });
      k += porVez;
      if (k * 2 >= t.pts.length) [i, k, pausa] = [i + 1, 0, Math.ceil(6 / porVez)];
    }, 250);
  };
  const acabou = (p) => {
    clearTimeout(timer);
    clearInterval(lapis);
    e = { ...e, fase: 'fim', revelada: palavra, acertou: p ? p.name : null, ate: mesa.agora() + 5000 };
    if (p) {
      const somar = (id, nome, n) => (e.pontos[id] = { nome, n: (e.pontos[id]?.n || 0) + n });
      somar(p.id, p.name, 2);
      if (e.quem !== PINGUIM.id) somar(e.quem, e.nome, 1);
    }
    mesa.estado();
    timer = setTimeout(() => rodada(), 5000);
  };
  const podeDesenhar = (p) => e.fase === 'livre' || (e.fase === 'valendo' && e.quem === p.id);

  return {
    estado: () => e,
    completo: () => ({ tracos }),
    entrou(p) {
      if (e.fase === 'valendo' && e.quem === p.id) mesa.para(p.id, { ev: 'palavra', palavra });
    },
    saiu(p) {
      delete e.pontos[p.id];
      if (e.fase === 'livre') return;
      if (mesa.gente().length < (e.modo === 'pinguim' ? 1 : 2)) return livre();
      if (e.quem === p.id && e.fase === 'valendo') acabou(null);
    },
    fechar() {
      clearTimeout(timer);
      clearInterval(lapis);
    },
    acao(p, m) {
      paradas = 0;
      if (m.acao === 'traco' && podeDesenhar(p)) {
        const pts = Array.isArray(m.pts) ? m.pts.slice(0, 240).map(Number) : [];
        const cor = /^#[0-9a-f]{6}$/i.test(m.cor) ? m.cor : '#1b1b1f';
        const larg = entre(Number(m.larg) || 6, 2, 60);
        const id = String(m.id ?? '').slice(0, 24);
        if (!id || pts.length < 2 || pts.length % 2 || pts.some((v) => !Number.isFinite(v))) return;
        const limpos = pts.map((v) => Math.round(entre(v, -20, 1020)));
        const atual = tracos.findLast((t) => t.id === id && t.de === p.id);
        if (atual) atual.pts.push(...limpos);
        else tracos.push({ id, de: p.id, cor, larg, pts: limpos });
        let total = tracos.reduce((n, t) => n + t.pts.length, 0);
        while (total > PONTOS_MAX && tracos.length > 1) total -= tracos.shift().pts.length;
        return mesa.todos({ ev: 'traco', id, de: p.id, cor, larg, pts: limpos }, p.id);
      }
      if (m.acao === 'desfazer' && podeDesenhar(p)) {
        const i = tracos.findLastIndex((t) => t.de === p.id);
        if (i < 0) return;
        const [t] = tracos.splice(i, 1);
        return mesa.todos({ ev: 'desfazer', id: t.id, de: p.id });
      }
      if (m.acao === 'limpar' && podeDesenhar(p)) return limpar();
      if (m.acao === 'comecar' && e.fase === 'livre') {
        e.pontos = {};
        e.modo = m.modo === 'pinguim' ? 'pinguim' : 'gente';
        return rodada(p.id);
      }
      if (m.acao === 'parar' && e.fase !== 'livre') return livre();
      if (m.acao === 'pular' && e.fase === 'valendo' && (e.quem === p.id || e.quem === PINGUIM.id)) return acabou(null);
      if (m.acao === 'palpite' && e.fase === 'valendo' && e.quem !== p.id) {
        const texto = String(m.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!texto) return;
        if (semAcento(texto) === semAcento(palavra)) return acabou(p);
        const perto = semAcento(texto).length > 3 && distancia(semAcento(texto), semAcento(palavra)) === 1;
        e.palpites = [...e.palpites, { nome: p.name, cor: p.color, texto, perto }].slice(-6);
        mesa.estado();
      }
    },
  };
}

// Quantas letras separam duas palavras (para avisar "quase!").
function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 9;
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++) nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    linha = nova;
  }
  return linha[b.length];
}

// ---------- cozinha: quatro em linha, de duas a quatro cores na mesma mesa (o Pinguim completa) ----------

const LUGARES = 4;
const DEMORA_MS = 30_000;

function quatroEmLinha(mesa) {
  let timer = null;
  const e = { cols: 7, lins: 6, tab: '0'.repeat(42), fase: 'mesa', vez: -1, ordem: [], j: Array(LUGARES).fill(null), venceu: null, casas: null, ultima: -1, placar: Array(LUGARES).fill(0), ate: 0 };
  let comeca = 0;

  const lugares = () => e.j.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  const paraMesa = () => {
    clearTimeout(timer);
    Object.assign(e, { ...tabuleiroPara(2), fase: 'mesa', vez: -1, ordem: [], venceu: null, casas: null, ultima: -1, ate: 0 });
  };
  const comecar = () => {
    const ordem = lugares();
    if (ordem.length < 2) return false;
    // Cada partida começa com alguém diferente.
    const k = comeca++ % ordem.length;
    Object.assign(e, { ...tabuleiroPara(ordem.length), fase: 'jogando', ordem: [...ordem.slice(k), ...ordem.slice(0, k)], venceu: null, casas: null, ultima: -1 });
    e.vez = e.ordem[0];
    mesa.estado();
    pensar();
    return true;
  };
  const jogar = (col) => {
    const r = cair(e.tab, col, String(e.vez + 1), e.cols, e.lins);
    if (!r) return;
    Object.assign(e, { tab: r.tab, ultima: r.i, casas: linhaDe4(r.tab, e.cols, e.lins) });
    if (e.casas || !e.tab.includes('0')) {
      clearTimeout(timer);
      e.fase = 'fim';
      e.venceu = e.casas ? e.vez : -1;
      if (e.casas) e.placar[e.vez]++;
      return mesa.estado();
    }
    e.vez = e.ordem[(e.ordem.indexOf(e.vez) + 1) % e.ordem.length];
    mesa.estado();
    pensar();
  };
  const escolher = () => {
    if (e.ordem.length === 2) return melhorColuna(e.tab, e.vez + 1, e.ordem.find((i) => i !== e.vez) + 1);
    const k = e.ordem.indexOf(e.vez);
    return colunaEntreVarios(e.tab, e.vez + 1, [...e.ordem.slice(k + 1), ...e.ordem.slice(0, k)].map((i) => i + 1), e.cols, e.lins);
  };
  // O Pinguim joga logo; quem demorar demais ganha uma jogada dele, para a mesa não ficar parada.
  const pensar = () => {
    clearTimeout(timer);
    if (e.fase !== 'jogando') return;
    const vez = e.vez;
    timer = setTimeout(() => e.fase === 'jogando' && e.vez === vez && jogar(escolher()), e.j[vez].id === PINGUIM.id ? 750 : DEMORA_MS);
  };
  const levantar = (i) => {
    e.j[i] = null;
    e.placar[i] = 0;
    const gente = lugares().filter((k) => e.j[k].id !== PINGUIM.id);
    // Sem ninguém de verdade, o Pinguim volta para a geladeira.
    if (!gente.length) {
      e.j.fill(null);
      e.placar.fill(0);
      return paraMesa();
    }
    if (e.fase !== 'jogando') return;
    const k = e.ordem.indexOf(i);
    if (k < 0) return;
    e.ordem.splice(k, 1);
    if (e.ordem.length < 2) return paraMesa();
    if (e.vez === i) {
      e.vez = e.ordem[k % e.ordem.length];
      pensar();
    }
  };
  const sentar = (p, lado) => {
    const i = lado !== null && !e.j[lado] ? lado : e.j.indexOf(null);
    if (i < 0) return -1;
    e.j[i] = { id: p.id, nome: p.name };
    return i;
  };

  return {
    estado: () => e,
    saiu(p) {
      const i = e.j.findIndex((x) => x?.id === p.id);
      if (i < 0) return;
      levantar(i);
      mesa.estado();
    },
    fechar: () => clearTimeout(timer),
    acao(p, m) {
      const meu = e.j.findIndex((x) => x?.id === p.id);
      const pinguim = e.j.findIndex((x) => x?.id === PINGUIM.id);
      if (m.acao === 'sentar' && meu < 0) {
        // Mesa cheia com o Pinguim: ele dá o lugar para gente de verdade.
        if (!e.j.includes(null) && pinguim >= 0) levantar(pinguim);
        if (sentar(p, inteiro(m.lado, 0, LUGARES - 1)) >= 0) mesa.estado();
      } else if (m.acao === 'pinguim') {
        if (pinguim >= 0) {
          if (meu < 0) return;
          levantar(pinguim);
          return mesa.estado();
        }
        if (meu < 0 && sentar(p, null) < 0) return;
        const i = e.j.indexOf(null);
        if (i < 0) return;
        e.j[i] = { ...PINGUIM };
        // Só eu e ele: já começa.
        if (e.fase !== 'jogando' && lugares().length === 2) comecar();
        else mesa.estado();
      } else if (meu < 0) {
        return;
      } else if (m.acao === 'levantar') {
        this.saiu(p);
      } else if (m.acao === 'comecar' && e.fase !== 'jogando') {
        comecar();
      } else if (m.acao === 'jogar' && e.fase === 'jogando' && meu === e.vez) {
        const col = inteiro(m.col, 0, e.cols - 1);
        if (col !== null) jogar(col);
      }
    },
  };
}

// Com três ou quatro na mesa: ganha se der, segura quem ganharia na próxima, não abre a casa de cima
// para ninguém e, no resto, junta as próprias peças.
export function colunaEntreVarios(tab, eu, outros, cols, lins) {
  const abertas = Array.from({ length: cols }, (_, c) => c).filter((c) => tab[(lins - 1) * cols + c] === '0');
  const ganha = (t, c, quem) => {
    const r = cair(t, c, String(quem), cols, lins);
    return !!r && !!linhaDe4(r.tab, cols, lins);
  };
  for (const quem of [eu, ...outros]) {
    const c = abertas.find((k) => ganha(tab, k, quem));
    if (c !== undefined) return c;
  }
  let [escolha, melhor] = [abertas[0] ?? 0, -Infinity];
  for (const c of abertas) {
    const r = cair(tab, c, String(eu), cols, lins);
    let v = Math.random() * 3 - Math.abs(c - (cols - 1) / 2) * 0.5;
    if (outros.some((o) => ganha(r.tab, c, o))) v -= 1000;
    const [l0, c0] = [Math.floor(r.i / cols), r.i % cols];
    for (const [dl, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      for (let k = -3; k <= 0; k++) {
        let minhas = 0;
        for (let q = 0; q < 4; q++) {
          const [l, cc] = [l0 + dl * (k + q), c0 + dc * (k + q)];
          const x = l < 0 || l >= lins || cc < 0 || cc >= cols ? 'x' : r.tab[l * cols + cc];
          if (x === String(eu)) minhas++;
          else if (x !== '0') minhas = -9;
        }
        if (minhas > 0) v += [0, 1, 6, 22][Math.min(3, minhas)];
      }
    }
    if (v > melhor) [escolha, melhor] = [c, v];
  }
  return escolha;
}

// O pinguim pensa quatro jogadas à frente, com um tiquinho de sorte: dá trabalho, mas dá para ganhar.
export function melhorColuna(tab, eu, ele = 3 - eu) {
  const casa = Int8Array.from(tab, Number);
  const alto = (c) => {
    for (let l = 0; l < 6; l++) if (!casa[l * 7 + c]) return l * 7 + c;
    return -1;
  };
  const conta = (n, v) => (n === 4 ? 1e5 : n === 3 ? 28 : n === 2 ? 5 : 0) * v;
  const nota = () => {
    let s = 0;
    for (let l = 0; l < 6; l++) {
      s += (casa[l * 7 + 3] === eu ? 3 : 0) - (casa[l * 7 + 3] === ele ? 3 : 0);
      for (let c = 0; c < 7; c++) {
        for (const [dl, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
          if (l + dl * 3 > 5 || c + dc * 3 > 6 || c + dc * 3 < 0) continue;
          let [a, b] = [0, 0];
          for (let k = 0; k < 4; k++) {
            const v = casa[(l + dl * k) * 7 + c + dc * k];
            if (v === eu) a++;
            else if (v === ele) b++;
          }
          if (a && !b) s += conta(a, 1);
          else if (b && !a) s -= conta(b, 1.1);
        }
      }
    }
    return s;
  };
  const busca = (fundo, meu, alfa, beta) => {
    const s = nota();
    if (!fundo || Math.abs(s) > 5e4) return s + (s > 5e4 ? fundo * 10 : s < -5e4 ? -fundo * 10 : 0);
    let melhor = meu ? -Infinity : Infinity;
    for (const c of [3, 2, 4, 1, 5, 0, 6]) {
      const i = alto(c);
      if (i < 0) continue;
      casa[i] = meu ? eu : ele;
      const v = busca(fundo - 1, !meu, alfa, beta);
      casa[i] = 0;
      if (meu) [melhor, alfa] = [Math.max(melhor, v), Math.max(alfa, v)];
      else [melhor, beta] = [Math.min(melhor, v), Math.min(beta, v)];
      if (alfa >= beta) break;
    }
    return Number.isFinite(melhor) ? melhor : 0;
  };
  let [escolha, melhor] = [-1, -Infinity];
  for (const c of [3, 2, 4, 1, 5, 0, 6]) {
    const i = alto(c);
    if (i < 0) continue;
    casa[i] = eu;
    const v = busca(3, false, -Infinity, Infinity) + Math.random() * 9;
    casa[i] = 0;
    if (v > melhor) [escolha, melhor] = [c, v];
  }
  return escolha;
}

// ---------- sala: o fliperama, de uma a quatro pessoas defendendo a casa na mesma tela ----------
// A partida roda aqui, trinta vezes por segundo; quinze vezes por segundo quem está olhando recebe um
// retrato. Cada um manda só onde está e quando jogou o chinelo.

const RECORDES = 5;
const JOGADORES = 4;
const TIQUE = 1000 / 30;

function invasores(mesa) {
  let g = null; // a partida
  let timer = null;
  const olhando = new Set();
  const estado = () => ({
    recordes: mesa.recordes(),
    onda: g?.onda || 0,
    pontos: g?.pontos || 0,
    jogando: g ? Object.fromEntries([...g.j.values()].map((j) => [j.id, { nome: j.nome, cor: j.cor, pontos: j.pontos }])) : {},
  });

  const novaOnda = () => {
    g.onda++;
    Object.assign(g, { vivos: Array(ARENA.filas * ARENA.cols).fill(true), bx: 0, by: Math.min(4, g.onda - 1) * 8, lado: 1, passo: 0, asa: 0, nasce: 0, tiros: [], pingos: [] });
  };
  const bicho = (i) => ({ x: ARENA.x0 + (i % ARENA.cols) * ARENA.dx + g.bx, y: ARENA.y0 + Math.floor(i / ARENA.cols) * ARENA.dy + g.by });
  const comecar = () => {
    g = { j: new Map(), pontos: 0, onda: 0, muros: Array(ARENA.muros.length).fill(2), voa: null, ex: [], n: 0 };
    novaOnda();
    clearInterval(timer);
    timer = setInterval(tique, TIQUE);
  };
  const vivos = () => [...g.j.values()].filter((j) => j.vidas > 0);

  const acabar = () => {
    clearInterval(timer);
    const todos = [...g.j.values()].sort((a, b) => b.pontos - a.pontos);
    const { pontos, onda } = g;
    const nomes = todos.map((j) => j.nome);
    const nome = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0] || '';
    retrato();
    g = null;
    let recorde = false;
    if (pontos > 0 && nome) {
      const antes = mesa.recordes();
      const meu = antes.find((r) => r.nome === nome);
      if (!meu || pontos > meu.pontos) {
        const lista = [...antes.filter((r) => r !== meu), { nome, cor: todos[0].cor, pontos, onda }].sort((a, b) => b.pontos - a.pontos).slice(0, RECORDES);
        mesa.gravarRecordes(lista);
        recorde = lista[0].nome === nome && lista[0].pontos === pontos;
      }
    }
    mesa.todos({ ev: 'fim', nome, pontos, onda, recorde, placar: todos.map((j) => ({ id: j.id, nome: j.nome, cor: j.cor, pontos: j.pontos })) });
    mesa.estado();
  };

  const retrato = () => {
    const r = (v) => Math.round(v * 10) / 10;
    const msg = {
      ev: 'q', onda: g.onda, p: g.pontos, b: g.vivos.map((v) => (v ? 1 : 0)).join(''), bx: g.bx, by: g.by, asa: g.asa, nasce: r(g.nasce), m: g.muros.join(''), voa: g.voa && r(g.voa.x),
      t: g.tiros.map((t) => [t.de, t.n, r(t.x), r(t.y)]), c: g.pingos.map((c) => [r(c.x), r(c.y), Math.round(c.v)]), j: [...g.j.values()].map((j) => [j.id, r(j.x), j.vidas, r(j.inv), j.pontos]), ex: g.ex,
    };
    g.ex = [];
    for (const id of olhando) mesa.para(id, msg);
  };

  const tique = () => {
    // Um erro aqui não pode derrubar a casa: encerra a partida e pronto.
    try {
      andar(TIQUE / 1000);
      if (g && ++g.n % 2 === 0) retrato();
    } catch (err) {
      console.error('[jogos] invasores:', err);
      clearInterval(timer);
      g = null;
      mesa.estado();
    }
  };

  const noMuro = (o) => {
    const i = ARENA.muros.findIndex(([x, y], k) => g.muros[k] > 0 && Math.abs(x + 2 - o.x) < 3.5 && Math.abs(y + 2 - o.y) < 4);
    if (i >= 0) g.muros[i]--;
    return i >= 0;
  };
  const andar = (dt) => {
    const { largura: L, altura: A } = ARENA;
    const n = Math.max(1, vivos().length);
    g.nasce += dt;
    for (const j of g.j.values()) j.inv = Math.max(0, j.inv - dt);
    const sobram = g.vivos.reduce((s, v) => s + v, 0);
    // Os bichos andam em bloco, aos pulinhos: quanto menos sobram (e quanto mais gente joga), mais correm.
    const pressa = (0.57 * (sobram / g.vivos.length) ** 0.8 * 0.92 ** (g.onda - 1)) / (1 + 0.14 * (n - 1)) + 0.035;
    g.passo += dt;
    const lista = g.vivos.map((v, i) => (v ? { i, tipo: ARENA.tipos[Math.floor(i / ARENA.cols)], ...bicho(i) } : null)).filter(Boolean);
    if (g.passo > pressa) {
      g.passo = 0;
      g.asa ^= 1;
      const borda = lista.some((b) => (g.lado > 0 ? b.x > L - 16 : b.x < 16));
      if (borda) [g.lado, g.by] = [-g.lado, g.by + 7];
      else g.bx += g.lado * 4;
    }
    if (g.nasce > 1 && Math.random() < dt * (0.5 + g.onda * 0.16) * (1 + 0.4 * (n - 1))) {
      const b = sortear(lista);
      const frente = lista.filter((o) => Math.abs(o.x - b.x) < 8).sort((p, q) => q.y - p.y)[0];
      g.pingos.push({ x: frente.x, y: frente.y + 6, v: 78 + g.onda * 7 });
    }
    if (!g.voa && Math.random() < dt / 13) g.voa = Math.random() < 0.5 ? { x: -10, v: 46 } : { x: L + 10, v: -46 };
    if (g.voa) {
      g.voa.x += g.voa.v * dt;
      if (g.voa.x < -14 || g.voa.x > L + 14) g.voa = null;
    }
    const ganhar = (de, p) => {
      g.pontos += p;
      const j = g.j.get(de);
      if (j) j.pontos += p;
    };
    g.tiros = g.tiros.filter((t) => {
      t.y -= ARENA.chinelo * dt;
      const b = lista.find((o) => g.vivos[o.i] && Math.abs(o.x - t.x) < 8.5 && Math.abs(o.y - t.y) < 7);
      if (b) {
        g.vivos[b.i] = false;
        ganhar(t.de, ARENA.pontos[b.tipo]);
        g.ex.push([Math.round(b.x), Math.round(b.y), b.tipo, 0]);
        return false;
      }
      if (g.voa && Math.abs(g.voa.x - t.x) < 10 && Math.abs(18 - t.y) < 8) {
        const p = sortear([100, 150, 200, 300]);
        ganhar(t.de, p);
        g.ex.push([Math.round(g.voa.x), 18, 1, p]);
        g.voa = null;
        return false;
      }
      return t.y > 6 && !noMuro(t);
    });
    g.pingos = g.pingos.filter((c) => {
      c.y += c.v * dt;
      if (noMuro(c)) return false;
      const j = vivos().find((o) => !o.inv && Math.abs(c.x - o.x) < 7 && Math.abs(c.y - (A - 23)) < 8);
      if (j) {
        j.vidas--;
        j.inv = 2.2;
        g.ex.push([Math.round(j.x), A - 23, j.id, 0]);
        return false;
      }
      return c.y < A - 10;
    });
    for (const b of lista) ARENA.muros.forEach(([x, y], k) => g.muros[k] && Math.abs(x - b.x) < 9 && Math.abs(y - b.y) < 7 && (g.muros[k] = 0));
    if (!vivos().length || lista.some((b) => g.vivos[b.i] && b.y > A - 34)) return acabar();
    if (!g.vivos.includes(true)) {
      g.pontos += 100;
      // Passou de onda: quem caiu volta, com uma vida.
      for (const j of g.j.values()) j.vidas = g.onda % 3 === 0 ? Math.min(4, j.vidas + 1) : Math.max(1, j.vidas);
      novaOnda();
    }
  };

  const largar = (p) => {
    olhando.delete(p.id);
    if (!g?.j.has(p.id)) return;
    if (g.j.size === 1) return acabar();
    g.j.delete(p.id);
    if (!vivos().length) return acabar();
    mesa.estado();
  };

  return {
    estado,
    saiu: largar,
    fechar: () => clearInterval(timer),
    acao(p, m) {
      if (m.acao === 'olhar') {
        if (m.on) olhando.add(p.id);
        else largar(p);
        return;
      }
      if (m.acao === 'entrar') {
        if (g?.j.has(p.id) || g?.j.size >= JOGADORES) return;
        if (!g) comecar();
        olhando.add(p.id);
        g.j.set(p.id, { id: p.id, nome: p.name, cor: p.color, x: ARENA.largura / 2 + [0, -40, 40, -80][g.j.size], vidas: 3, inv: 1.6, pontos: 0, ultimo: 0 });
        return mesa.estado();
      }
      const j = g?.j.get(p.id);
      const x = Number(m.x);
      if (!j || j.vidas <= 0 || !Number.isFinite(x)) return;
      j.x = entre(x, 10, ARENA.largura - 10);
      const agora = mesa.agora();
      if (m.acao === 'tiro' && agora - j.ultimo > 200 && g.tiros.filter((t) => t.de === j.id).length < 3) {
        j.ultimo = agora;
        g.tiros.push({ de: j.id, n: inteiro(m.n, 0, 1e9) ?? 0, x: j.x, y: ARENA.altura - 34 });
      }
    },
  };
}

// ---------- estúdio: a batida que todo mundo monta junto ----------

function batucada(mesa) {
  const e = { grade: RITMOS.samba.grade.map((l) => parseInt([...l].map((c) => (c === 'x' ? 1 : 0)).join(''), 2)), bpm: RITMOS.samba.bpm, tocando: false, desde: 0, ritmo: 'samba', por: null };
  const passoMs = () => 60_000 / e.bpm / 4;
  return {
    estado: () => e,
    saiu() {
      if (mesa.gente().length || !e.tocando) return;
      e.tocando = false;
    },
    acao(p, m) {
      if (m.acao === 'bater') {
        const i = inteiro(m.i, 0, INSTRUMENTOS.length - 1);
        if (i !== null) mesa.todos({ ev: 'bater', i, id: p.id }, p.id);
        return;
      }
      if (m.acao === 'passo') {
        const i = inteiro(m.i, 0, INSTRUMENTOS.length - 1);
        const s = inteiro(m.s, 0, PASSOS - 1);
        if (i === null || s === null) return;
        const bit = 1 << (PASSOS - 1 - s);
        e.grade[i] = m.on ? e.grade[i] | bit : e.grade[i] & ~bit;
        e.ritmo = null;
      } else if (m.acao === 'bpm') {
        const bpm = entre(Math.round(Number(m.bpm)) || 100, 60, 180);
        // Troca o andamento sem perder o lugar na volta.
        const andou = (mesa.agora() - e.desde) / passoMs();
        e.bpm = bpm;
        e.desde = mesa.agora() - andou * passoMs();
      } else if (m.acao === 'tocar') {
        e.tocando = !!m.on;
        if (e.tocando) e.desde = mesa.agora() + 250;
      } else if (m.acao === 'ritmo') {
        const r = RITMOS[m.ritmo];
        if (!r) return;
        const andou = (mesa.agora() - e.desde) / passoMs();
        e.grade = r.grade.map((l) => parseInt([...l].map((c) => (c === 'x' ? 1 : 0)).join(''), 2));
        e.bpm = r.bpm;
        e.ritmo = m.ritmo;
        if (e.tocando) e.desde = mesa.agora() - andou * passoMs();
      } else return;
      e.por = p.name;
      mesa.estado();
    },
  };
}

// ---------- quintal: a bola ----------

const CENTRO = { x: 0, z: CAMPO.gol.z, vx: 0, vz: 0, vy: 0, t: 0, por: null };

function golzinho(mesa) {
  let timer = null;
  const e = { bola: { ...CENTRO }, placar: [0, 0], artilheiros: {}, gol: null };
  const aoCentro = () => {
    e.bola = { ...CENTRO, t: mesa.agora() };
    e.gol = null;
    mesa.estado();
  };
  return {
    estado: () => e,
    fechar: () => clearTimeout(timer),
    acao(p, m) {
      if (m.acao === 'zerar') {
        e.placar = [0, 0];
        e.artilheiros = {};
        clearTimeout(timer);
        return aoCentro();
      }
      if (m.acao !== 'chutar' || e.gol) return;
      const [x, z, vx, vz, vy] = [m.x, m.z, m.vx, m.vz, m.vy].map(Number);
      if (![x, z, vx, vz, vy].every(Number.isFinite)) return;
      const agora = mesa.agora();
      if (agora - (p.ultimoChute || 0) < 90) return;
      // Chutou onde a bola não estava (atraso grande demais ou esperteza): não vale.
      const onde = bolaEm(e.bola, (agora - e.bola.t) / 1000);
      if (Math.hypot(onde.x - x, onde.z - z) > 1.9) return mesa.para(p.id, { ev: 'bola', bola: e.bola });
      p.ultimoChute = agora;
      const v = Math.hypot(vx, vz) || 1;
      const k = Math.min(1, BOLA.max / v);
      e.bola = {
        x: entre(x, -CAMPO.x, CAMPO.x), z: entre(z, CAMPO.z0, CAMPO.z1),
        vx: Math.round(vx * k * 100) / 100, vz: Math.round(vz * k * 100) / 100, vy: entre(vy, 0, 6), t: agora, por: p.id,
      };
      mesa.todos({ ev: 'bola', bola: e.bola });
      clearTimeout(timer);
      const g = golDe(e.bola);
      if (!g) return;
      timer = setTimeout(() => {
        // Gol na trave da direita é do time que ataca para a direita (e vice-versa).
        const time = g.lado > 0 ? 0 : 1;
        e.placar[time]++;
        const a = e.artilheiros[p.id] || { nome: p.name, cor: p.color, gols: 0 };
        e.artilheiros[p.id] = { ...a, gols: a.gols + 1 };
        e.gol = { id: p.id, nome: p.name, time };
        mesa.estado();
        timer = setTimeout(aoCentro, 2600);
      }, g.t * 1000);
    },
  };
}

const JOGOS = { quarto: cincoLetras, atelie: rabisco, cozinha: quatroEmLinha, sala: invasores, estudio: batucada, quintal: golzinho };

// ---------- as casas ----------

// casa: { gente(canal, comodo), enviar(id, msg), recordes(canal), gravarRecordes(canal, lista) }
export function criarJogos(casa) {
  const abertos = new Map(); // "canal/comodo" -> jogo

  function jogoDe(canal, comodo) {
    const chave = `${canal}/${comodo}`;
    let j = abertos.get(chave);
    if (!j && JOGOS[comodo]) {
      const todos = (msg, menos) => {
        for (const p of casa.gente(canal, comodo)) if (p.id !== menos) casa.enviar(p.id, { type: 'jogo', comodo, ...msg });
      };
      const mesa = {
        gente: () => casa.gente(canal, comodo),
        todos,
        para: (id, msg) => casa.enviar(id, { type: 'jogo', comodo, ...msg }),
        estado: () => todos({ estado: j.estado() }),
        agora: () => Date.now(),
        recordes: () => casa.recordes(canal),
        gravarRecordes: (lista) => casa.gravarRecordes(canal, lista),
      };
      j = JOGOS[comodo](mesa);
      abertos.set(chave, j);
    }
    return j;
  }

  return {
    // Chegou no cômodo: recebe o jogo do jeito que está.
    entrar(p) {
      const j = p.comodo && jogoDe(p.voice, p.comodo);
      if (!j) return;
      casa.enviar(p.id, { type: 'jogo', comodo: p.comodo, estado: j.estado(), ...j.completo?.() });
      j.entrou?.(p);
    },
    // Chamado depois que a pessoa já não conta mais como dentro do cômodo.
    sair(p, canal, comodo) {
      abertos.get(`${canal}/${comodo}`)?.saiu?.(p);
    },
    acao(p, msg) {
      if (!p.voice || !p.comodo || msg.comodo !== p.comodo) return;
      jogoDe(p.voice, p.comodo)?.acao(p, msg);
    },
    fechar(canal) {
      for (const [chave, j] of abertos) {
        if (chave.split('/')[0] !== canal) continue;
        j.fechar?.();
        abertos.delete(chave);
      }
    },
  };
}
