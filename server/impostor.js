// Estúdio, no cartaz de "Procura-se": o Impostor. Todo mundo recebe a mesma palavra, menos um. Cada um dá uma dica
// por vez, em voz alta (quem está sem microfone escreve), e depois a mesa vota em quem estava fingindo.
// Pego, o impostor ainda tem uma chance: descobrir a palavra entre oito. Aqui não entra pinguim, que
// não sabe blefar falando: precisa de três pessoas de verdade.
//
// mesa -> dicas (uma volta, duas ou três) -> voto -> palpite (só se pegaram) -> fim -> dicas...
import { IMPOSTOR, semEnfeite } from '../public/js/jogos/regras.js';
import { embaralhar, sortear } from './ajudas.js';
import { TOPICOS } from './palavras.js';

const T = IMPOSTOR;
const VOLTA_MS = 25_000; // quem caiu (ou só recarregou a página) tem este tempo para voltar
const OPCOES = 8;
const GERAL = { id: 'geral', nome: 'De tudo um pouco' };
const TEMAS = [GERAL, ...TOPICOS];
const CARTOES = TEMAS.map(({ id, nome }) => ({ id, nome }));

export function impostor(mesa) {
  let timer = null;
  let espera = null;
  let palavra = '';
  let quem = null; // o impostor: segredo até a votação acabar
  let votos = {}; // quem votou -> em quem: segredo também
  const usadas = new Set();
  const contas = new Map(); // conta -> id: quem recarrega a página volta com outro id
  const zero = () => ({ topico: '', ordem: [], volta: 0, vez: -1, dicas: {}, votou: [], ate: 0, impostor: null, palavra: null, votos: null, opcoes: null, palpite: null, resultado: null, ganhos: {} });
  const e = { fase: 'mesa', n: 0, tema: 'geral', voltas: 2, j: {}, aviso: null, ...zero() };

  const depois = (ms, fn) => {
    clearTimeout(timer);
    e.ate = mesa.agora() + ms;
    timer = setTimeout(fn, ms);
  };
  const jogando = () => ['dicas', 'voto', 'palpite'].includes(e.fase);
  const presentes = () => e.ordem.filter((id) => e.j[id] && !e.j[id].fora);
  const falando = () => (e.fase === 'dicas' ? e.ordem[e.vez] : null);

  const contar = (id) => {
    if (!jogando() || !e.ordem.includes(id)) return;
    const eu = id === quem;
    mesa.para(id, { ev: 'papel', n: e.n, impostor: eu, palavra: eu ? null : palavra, voto: votos[id] || null });
  };

  const paraMesa = (aviso = null) => {
    clearTimeout(timer);
    clearTimeout(espera);
    espera = null;
    quem = null;
    Object.assign(e, { fase: 'mesa', aviso }, zero());
    mesa.estado();
  };

  const comecar = () => {
    for (const id of Object.keys(e.j)) if (e.j[id].fora) delete e.j[id];
    const ids = Object.keys(e.j);
    if (ids.length < T.min) return paraMesa();
    const tema = e.tema === 'geral' ? sortear(TOPICOS) : TEMAS.find((t) => t.id === e.tema);
    // A mesma palavra só volta quando as outras do tema já saíram.
    let livres = tema.palavras.filter((p) => !usadas.has(p));
    if (!livres.length) {
      for (const p of tema.palavras) usadas.delete(p);
      livres = tema.palavras;
    }
    palavra = sortear(livres);
    usadas.add(palavra);
    quem = sortear(ids);
    votos = {};
    Object.assign(e, { n: e.n + 1, aviso: null }, zero(), { fase: 'dicas', topico: tema.nome, ordem: embaralhar(ids), volta: 1 });
    for (const id of ids) e.dicas[id] = [];
    ids.forEach(contar);
    chamar();
  };

  // Passa a palavra para o próximo; acabaram as voltas, começa a votação.
  const chamar = () => {
    do {
      e.vez++;
      if (e.vez < e.ordem.length) continue;
      e.vez = 0;
      e.volta++;
    } while (e.volta <= e.voltas && e.j[e.ordem[e.vez]]?.fora && presentes().length);
    if (e.volta > e.voltas || !presentes().length) return votar();
    depois(T.falar, () => falou(''));
    mesa.estado();
  };
  const falou = (texto) => {
    e.dicas[falando()].push(texto);
    chamar();
  };

  const votar = () => {
    Object.assign(e, { fase: 'voto', vez: -1, volta: e.voltas });
    depois(T.votar, revelar);
    mesa.estado();
  };
  const todosVotaram = () => presentes().length > 0 && presentes().every((id) => votos[id]);

  const revelar = () => {
    const conta = {};
    for (const alvo of Object.values(votos)) conta[alvo] = (conta[alvo] || 0) + 1;
    const mais = Math.max(0, ...Object.values(conta));
    // Empatou no alto da lista: ninguém é pego.
    const pego = mais > 0 && conta[quem] === mais && Object.values(conta).filter((n) => n === mais).length === 1;
    for (const [id, alvo] of Object.entries(votos)) if (alvo === quem) e.ganhos[id] = 1;
    Object.assign(e, { impostor: quem, votos });
    if (!pego) return acabar('escapou', 2);
    const tema = TOPICOS.find((t) => t.nome === e.topico);
    e.opcoes = embaralhar([palavra, ...embaralhar(tema.palavras.filter((p) => p !== palavra)).slice(0, OPCOES - 1)]);
    e.fase = 'palpite';
    depois(T.palpite, () => acabar('pego', 0));
    mesa.estado();
  };

  const acabar = (resultado, pontos) => {
    clearTimeout(timer);
    clearTimeout(espera);
    espera = null;
    if (pontos) e.ganhos[quem] = pontos;
    for (const [id, n] of Object.entries(e.ganhos)) if (e.j[id]) e.j[id].pontos += n;
    Object.assign(e, { fase: 'fim', resultado, impostor: quem, palavra, votos, ate: 0, vez: -1 });
    mesa.estado();
  };

  // Alguém saiu no meio. Se não voltar logo e a rodada perdeu o sentido, ela acaba aqui.
  const conferir = () => {
    espera = null;
    if (!jogando()) return;
    if (!e.j[quem] || e.j[quem].fora) {
      e.ganhos = {};
      return acabar('fugiu', 0);
    }
    if (presentes().length < T.min) paraMesa('Saiu gente demais, e a rodada foi cancelada.');
  };

  const sair = (id) => {
    if (!e.j[id]) return;
    if (!jogando() || !e.ordem.includes(id)) {
      if (e.fase === 'fim' && e.ordem.includes(id)) e.j[id].fora = true;
      else delete e.j[id];
      return mesa.estado();
    }
    e.j[id].fora = true;
    espera ??= setTimeout(conferir, VOLTA_MS);
    if (falando() === id) return falou('');
    if (e.fase === 'voto' && todosVotaram()) return revelar();
    mesa.estado();
  };

  // Voltou pela mesma conta: retoma o lugar, os pontos e o papel que eram dela.
  const herdar = (p) => {
    const velho = contas.get(p.userId);
    if (!velho || velho === p.id || !e.j[velho]?.fora) return;
    const troca = (id) => (id === velho ? p.id : id);
    const chaves = (o) => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [troca(k), v]));
    e.j = chaves(e.j);
    e.ordem = e.ordem.map(troca);
    e.dicas = chaves(e.dicas);
    e.ganhos = chaves(e.ganhos);
    e.votou = e.votou.map(troca);
    votos = Object.fromEntries(Object.entries(votos).map(([a, b]) => [troca(a), troca(b)]));
    if (e.votos) e.votos = votos;
    e.impostor = troca(e.impostor);
    quem = troca(quem);
    contas.set(p.userId, p.id);
  };

  return {
    estado: () => e,
    completo: () => ({ temas: CARTOES }),
    entrou(p) {
      herdar(p);
      if (!e.j[p.id]) return;
      e.j[p.id].fora = false;
      contar(p.id);
      mesa.estado();
    },
    saiu(p) {
      if (mesa.gente().length) return sair(p.id);
      e.j = {};
      paraMesa();
    },
    fechar() {
      clearTimeout(timer);
      clearTimeout(espera);
    },
    acao(p, m) {
      const parado = e.fase === 'mesa' || e.fase === 'fim';
      const eu = e.j[p.id];
      if (m.acao === 'entrar') {
        if (eu && !eu.fora) return;
        if (!eu && Object.keys(e.j).length >= T.max) return;
        e.j[p.id] = { nome: p.name, cor: p.color, pontos: eu?.pontos || 0, fora: false };
        if (p.userId) contas.set(p.userId, p.id);
        return mesa.estado();
      }
      if (!eu) return;
      if (m.acao === 'sair') return sair(p.id);
      if (m.acao === 'tema' && parado && TEMAS.some((t) => t.id === m.id)) {
        e.tema = m.id;
        return mesa.estado();
      }
      if (m.acao === 'voltas' && parado && T.voltas.includes(m.n)) {
        e.voltas = m.n;
        return mesa.estado();
      }
      if (m.acao === 'comecar' && parado) return comecar();
      if (m.acao === 'mesa' && e.fase !== 'mesa') return paraMesa(jogando() ? `${eu.nome} parou a rodada.` : null);
      if (m.acao === 'falei' && falando() === p.id && m.volta === e.volta) {
        const texto = String(m.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, T.dica);
        // O impostor pode ter acertado sem saber: recusar a dele entregaria a palavra.
        if (texto && p.id !== quem && semEnfeite(texto).includes(semEnfeite(palavra))) return mesa.para(p.id, { ev: 'recusada' });
        return falou(texto);
      }
      if (m.acao === 'voto' && e.fase === 'voto' && e.ordem.includes(p.id) && m.id !== p.id && e.ordem.includes(m.id)) {
        votos[p.id] = m.id;
        e.votou = Object.keys(votos);
        contar(p.id);
        return todosVotaram() ? revelar() : mesa.estado();
      }
      if (m.acao === 'palpite' && e.fase === 'palpite' && p.id === quem && e.opcoes.includes(m.palavra)) {
        e.palpite = m.palavra;
        return m.palavra === palavra ? acabar('roubou', 1) : acabar('pego', 0);
      }
    },
  };
}
