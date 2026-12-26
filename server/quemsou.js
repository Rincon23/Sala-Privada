// Salão: Quem sou eu? Cada um tem um papel na testa que todo mundo lê, menos o dono. Na sua vez a pessoa
// pergunta em voz alta, os outros respondem sim ou não, e quem acha que já sabe arrisca o nome.
//
// mesa -> escrevendo (se a turma escolheu escrever os papéis) -> jogando -> fim
import { QUEMSOU } from '../public/js/jogos/regras.js';
import { distancia, embaralhar, semAcento } from './ajudas.js';
import { PERSONAGENS } from './banco-festa.js';

const TODOS = Object.values(PERSONAGENS).flat();
const limpar = (t) => semAcento(t).replace(/[^a-z0-9]+/g, ' ').replace(/^(o|a|os|as) /, '').trim();

// Vale o nome certo, com um errinho de digitação, ou a parte dele que já diz tudo ("aranha", mas não só "homem").
export function acertouNome(chute, nome) {
  const [c, n] = [limpar(chute), limpar(nome)];
  if (!c || !n) return false;
  if (c === n || (c.length > 3 && distancia(c, n) <= (n.length > 6 ? 2 : 1))) return true;
  const partes = n.split(' ');
  return c.length >= 4 && c.length >= n.length * 0.45 && c.split(' ').every((x) => partes.includes(x));
}

export function quemSou(mesa) {
  let timer = null;
  let papeis = []; // o nome na testa de cada um: ninguém recebe o próprio
  let parados = 0; // vezes seguidas em que a pessoa da vez não fez nada
  let comTempo = false; // já começou a contagem curta para o resto responder?
  const e = { fase: 'mesa', tema: 'tudo', j: [], vez: -1, n: 0, resp: {}, ultima: null, ate: 0 };

  const depois = (ms, fn) => {
    clearTimeout(timer);
    e.ate = mesa.agora() + ms;
    timer = setTimeout(fn, ms);
  };
  const lugar = (id) => e.j.findIndex((x) => x.id === id);
  const presentes = () => e.j.filter((x) => !x.fora);
  const buscando = (x) => !x.fora && !x.achou && !x.desistiu;
  const mostrarPapel = (p) => {
    const vale = e.fase === 'jogando' || e.fase === 'fim';
    const sabe = (x) => e.fase === 'fim' || x.id !== p.id || x.achou || x.desistiu;
    mesa.para(p.id, { ev: 'papeis', papeis: vale ? Object.fromEntries(e.j.flatMap((x, i) => (sabe(x) ? [[x.id, papeis[i]]] : []))) : {} });
  };
  const avisar = () => {
    mesa.estado();
    for (const p of mesa.gente()) mostrarPapel(p);
  };

  const paraMesa = () => {
    clearTimeout(timer);
    Object.assign(e, { fase: 'mesa', j: [], vez: -1, resp: {}, ultima: null, ate: 0 });
    papeis = [];
    avisar();
  };
  const fim = () => {
    clearTimeout(timer);
    Object.assign(e, { fase: 'fim', vez: -1, resp: {}, ate: 0 });
    avisar();
  };

  const comecar = () => {
    const gente = embaralhar(mesa.gente()).slice(0, QUEMSOU.max);
    if (gente.length < 2) return;
    e.j = gente.map((p) => ({ id: p.id, conta: p.userId, nome: p.name, cor: p.color, fora: false, achou: 0, desistiu: false, perguntas: 0, escreveu: false }));
    const lista = embaralhar(e.tema === 'gente' || !PERSONAGENS[e.tema] ? TODOS : PERSONAGENS[e.tema]);
    papeis = e.j.map((_, i) => lista[i]);
    parados = 0;
    Object.assign(e, { vez: -1, n: 0, resp: {}, ultima: null });
    if (e.tema !== 'gente') return valer();
    e.fase = 'escrevendo';
    depois(QUEMSOU.escrever, valer); // quem não escrever deixa o sorteado
    avisar();
  };
  const valer = () => {
    e.fase = 'jogando';
    proximo();
  };

  // Uma pergunta nova: da mesma pessoa, se a resposta foi sim, ou da próxima que ainda não descobriu.
  const pergunta = (i) => {
    Object.assign(e, { vez: i, n: e.n + 1, resp: {} });
    comTempo = false;
    depois(QUEMSOU.vez, () => {
      parados++;
      e.ultima = null;
      proximo();
    });
    avisar();
  };
  const proximo = () => {
    if (presentes().length < 2 || !e.j.some(buscando)) return fim();
    if (parados > e.j.length) return paraMesa();
    let i = e.vez;
    do i = (i + 1) % e.j.length;
    while (!buscando(e.j[i]));
    pergunta(i);
  };

  const apurar = () => {
    const votos = Object.values(e.resp);
    const conta = (r) => votos.filter((v) => v === r).length;
    const [sim, nao, talvez] = [conta('sim'), conta('nao'), conta('talvez')];
    const r = sim > nao && sim >= talvez ? 'sim' : nao > sim && nao >= talvez ? 'nao' : 'talvez';
    const x = e.j[e.vez];
    x.perguntas++;
    parados = 0;
    e.ultima = { id: x.id, r };
    if (r === 'nao') proximo();
    else pergunta(e.vez);
  };
  const conferir = () => {
    const faltam = presentes().filter((x) => x.id !== e.j[e.vez].id && !e.resp[x.id]);
    if (!faltam.length) return apurar();
    if (!comTempo) {
      comTempo = true;
      depois(Math.min(QUEMSOU.resto, e.ate - mesa.agora()), apurar);
    }
    mesa.estado();
  };

  return {
    estado: () => ({ ...e, j: e.j.map(({ conta, ...x }) => x) }),
    entrou(p) {
      // Voltou pela mesma conta: o papel continua na testa.
      const x = e.j.find((o) => o.fora && (o.id === p.id || (p.userId && o.conta === p.userId)));
      if (x) {
        x.fora = false;
        x.id = p.id;
        return avisar();
      }
      if (e.fase !== 'mesa') mostrarPapel(p);
    },
    saiu(p) {
      if (!mesa.gente().length) return paraMesa();
      const i = lugar(p.id);
      if (i < 0 || e.fase === 'mesa' || e.fase === 'fim') return;
      e.j[i].fora = true;
      delete e.resp[p.id];
      if (presentes().length < 2) return paraMesa();
      if (e.fase === 'escrevendo') return presentes().every((x) => x.escreveu) ? valer() : avisar();
      if (i === e.vez) return proximo();
      if (Object.keys(e.resp).length) conferir();
      else mesa.estado();
    },
    fechar: () => clearTimeout(timer),
    acao(p, m) {
      const parado = e.fase === 'mesa' || e.fase === 'fim';
      if (m.acao === 'tema' && parado && (m.tema === 'gente' || m.tema === 'tudo' || Object.hasOwn(PERSONAGENS, m.tema))) {
        e.tema = m.tema;
        return mesa.estado();
      }
      if (m.acao === 'comecar' && parado) return comecar();
      const i = lugar(p.id);
      if (i < 0) return;
      if (m.acao === 'parar' && !parado) return paraMesa();
      const texto = String(m.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (m.acao === 'papel' && e.fase === 'escrevendo' && texto) {
        papeis[(i + 1) % e.j.length] = texto;
        e.j[i].escreveu = true;
        return presentes().every((x) => x.escreveu) ? valer() : mesa.estado();
      }
      if (e.fase !== 'jogando') return;
      if (m.acao === 'desistir' && buscando(e.j[i])) {
        e.j[i].desistiu = true;
        if (i === e.vez || !e.j.some(buscando)) return proximo();
        return avisar();
      }
      if (m.n !== e.n) return; // um toque atrasado não vale para a pergunta seguinte
      if (i !== e.vez) {
        if (m.acao !== 'resposta' || !['sim', 'nao', 'talvez'].includes(m.r)) return;
        e.resp[p.id] = m.r;
        return conferir();
      }
      if (m.acao === 'passar') {
        parados = 0;
        e.ultima = null;
        return proximo();
      }
      if (m.acao === 'chute' && texto) {
        const x = e.j[i];
        x.perguntas++;
        parados = 0;
        const certo = acertouNome(texto, papeis[i]);
        if (certo) x.achou = 1 + e.j.filter((o) => o.achou).length;
        e.ultima = { id: x.id, r: certo ? 'certo' : 'errado', chute: texto };
        mesa.todos({ ev: certo ? 'achou' : 'errou', id: x.id, nome: x.nome });
        proximo();
      }
    },
  };
}
