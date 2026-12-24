// Biblioteca: STOP. Sorteia uma letra, todo mundo preenche os temas, alguém grita STOP e a galera confere
// as respostas uns dos outros. Sozinho, a disputa é com o Pinguim.
//
// mesa -> sorteio -> escrevendo -> parou (chegam as últimas letras) -> votando -> placar -> ... -> fim
import { TEMAS_STOP, comecaCom, semArtigo } from '../public/js/jogos/regras.js';
import { PINGUIM, embaralhar, entre, sortear } from './ajudas.js';
import { LETRAS_STOP, respostasDoPinguim } from './banco-stop.js';

export const TEMPOS_STOP = { sorteio: 2600, escrever: 120_000, parou: 900, votar: 60_000, placar: 12_000 };
const T = TEMPOS_STOP;
const TODOS = Object.keys(TEMAS_STOP);
const PADRAO = ['nome', 'animal', 'comida', 'cor', 'lugar', 'objeto', 'profissao', 'filme'];

export function stop(mesa) {
  let timer = null;
  let bico = null; // o Pinguim escrevendo
  let folhas = new Map(); // id -> { tema: texto }: ninguém vê antes da hora
  let letras = [];
  let vazias = 0; // rodadas seguidas em que ninguém escreveu nada
  let avisar = null;
  const contas = new Map(); // conta -> id: quem recarrega a página volta com outro id
  const e = { fase: 'mesa', temas: [...PADRAO], rodadas: 5, n: 0, letra: '', ate: 0, j: {}, parou: null, resp: null };

  const depois = (ms, fn) => {
    clearTimeout(timer);
    e.ate = mesa.agora() + ms;
    timer = setTimeout(fn, ms);
  };
  // Cada letra digitada muda a contagem de alguém: junta tudo num aviso só.
  const estadoLogo = () => {
    avisar ??= setTimeout(() => {
      avisar = null;
      mesa.estado();
    }, 250);
  };
  const cheias = (id) => {
    const f = folhas.get(id) || {};
    return e.temas.filter((t) => comecaCom(f[t] || '', e.letra)).length;
  };
  const sentar = (p) => {
    e.j[p.id] ??= { nome: p.name, cor: p.color, pontos: 0, feitas: 0, pronto: false };
    e.j[p.id].fora = false;
    if (p.userId) contas.set(p.userId, p.id);
    return e.j[p.id];
  };
  // Voltou pela mesma conta: fica com os pontos e as respostas que já eram dela.
  const herdar = (p) => {
    const velho = contas.get(p.userId);
    if (!velho || velho === p.id || !e.j[velho]?.fora) return;
    e.j[p.id] = e.j[velho];
    delete e.j[velho];
    if (folhas.has(velho)) folhas.set(p.id, folhas.get(velho));
    folhas.delete(velho);
    for (const r of Object.values(e.resp || {}).flat()) if (r.id === velho) r.id = p.id;
    if (e.parou === velho) e.parou = p.id;
    contas.set(p.userId, p.id);
  };
  const presentes = () => mesa.gente().filter((p) => e.j[p.id]);

  const paraMesa = () => {
    clearTimeout(timer);
    clearInterval(bico);
    Object.assign(e, { fase: 'mesa', n: 0, letra: '', ate: 0, j: {}, parou: null, resp: null });
    mesa.estado();
  };

  const rodada = () => {
    clearInterval(bico);
    const gente = mesa.gente();
    if (!gente.length || vazias >= 2) return paraMesa();
    for (const p of gente) sentar(p);
    const sozinho = gente.length < 2;
    if (sozinho) sentar({ id: PINGUIM.id, name: PINGUIM.nome, color: PINGUIM.cor });
    else if (e.j[PINGUIM.id]) delete e.j[PINGUIM.id];
    for (const x of Object.values(e.j)) Object.assign(x, { feitas: 0, pronto: false });
    if (!letras.length) letras = embaralhar(LETRAS_STOP);
    folhas = new Map();
    Object.assign(e, { fase: 'sorteio', n: e.n + 1, letra: letras.pop(), parou: null, resp: null });
    depois(T.sorteio, () => {
      e.fase = 'escrevendo';
      depois(T.escrever, () => parar(null));
      if (sozinho) pinguimEscreve();
      mesa.estado();
    });
    mesa.estado();
  };

  // Um tema de cada vez, sem saber tudo. Se souber todos, ele também grita STOP.
  const pinguimEscreve = () => {
    const folha = {};
    folhas.set(PINGUIM.id, folha);
    const fila = embaralhar(e.temas);
    const cada = entre(70_000 / fila.length, 5000, 12_000);
    bico = setInterval(() => {
      const t = fila.pop();
      if (!t) {
        clearInterval(bico);
        if (e.fase === 'escrevendo' && cheias(PINGUIM.id) === e.temas.length) parar(PINGUIM.id);
        return;
      }
      const sabe = respostasDoPinguim(t, e.letra);
      if (sabe.length && Math.random() < 0.82) folha[t] = sortear(sabe);
      e.j[PINGUIM.id].feitas = cheias(PINGUIM.id);
      mesa.estado();
    }, cada);
  };

  const parar = (id) => {
    clearInterval(bico);
    e.fase = 'parou';
    e.parou = id;
    depois(T.parou, votar);
    mesa.estado();
  };

  const votar = () => {
    const ids = Object.keys(e.j).filter((id) => folhas.has(id) || !e.j[id].fora);
    e.resp = Object.fromEntries(
      e.temas.map((t) => [
        t,
        ids.map((id) => {
          const texto = folhas.get(id)?.[t] || '';
          return { id, texto, serve: comecaCom(texto, e.letra), contra: [], pts: 0 };
        }),
      ]),
    );
    const alguem = ids.some((id) => id !== PINGUIM.id && e.temas.some((t) => folhas.get(id)?.[t]));
    vazias = alguem ? 0 : vazias + 1;
    for (const x of Object.values(e.j)) x.pronto = false;
    e.fase = 'votando';
    depois(alguem ? T.votar : 3000, pontuar);
    mesa.estado();
  };

  // Uma resposta cai quando mais da metade dos outros reclama dela.
  const vale = (r) => r.serve && r.contra.length * 2 <= presentes().filter((p) => p.id !== r.id).length;

  const pontuar = () => {
    for (const lista of Object.values(e.resp)) {
      const boas = lista.filter(vale);
      for (const r of lista) {
        const iguais = boas.filter((o) => semArtigo(o.texto) === semArtigo(r.texto)).length;
        r.vale = boas.includes(r);
        r.pts = !r.vale ? 0 : iguais > 1 ? 5 : boas.length === 1 && lista.length > 1 ? 15 : 10;
        if (e.j[r.id]) e.j[r.id].pontos += r.pts;
      }
    }
    e.fase = 'placar';
    for (const x of Object.values(e.j)) x.pronto = false;
    depois(T.placar, seguir);
    mesa.estado();
  };

  const seguir = () => {
    if (e.n < e.rodadas) return rodada();
    clearTimeout(timer);
    Object.assign(e, { fase: 'fim', ate: 0 });
    mesa.estado();
  };

  const todosProntos = () => {
    const g = presentes();
    return g.length > 0 && g.every((p) => e.j[p.id].pronto);
  };

  return {
    estado: () => e,
    completo: () => ({}),
    entrou(p) {
      herdar(p);
      if (e.j[p.id]) {
        e.j[p.id].fora = false;
        if (folhas.has(p.id)) mesa.para(p.id, { ev: 'folha', n: e.n, folha: folhas.get(p.id) });
        mesa.estado();
      }
    },
    saiu(p) {
      if (!mesa.gente().length) return paraMesa();
      if (!e.j[p.id]) return;
      e.j[p.id].fora = true;
      // O voto de quem foi embora não derruba a resposta de ninguém.
      if (e.fase === 'votando') for (const r of Object.values(e.resp).flat()) r.contra = r.contra.filter((id) => id !== p.id);
      if (e.fase === 'votando' && todosProntos()) return pontuar();
      if (e.fase === 'placar' && todosProntos()) return seguir();
      mesa.estado();
    },
    fechar() {
      clearTimeout(timer);
      clearTimeout(avisar);
      clearInterval(bico);
    },
    acao(p, m) {
      if (m.acao === 'temas' && e.fase === 'mesa') {
        const novos = Array.isArray(m.temas) ? TODOS.filter((t) => m.temas.includes(t)) : [];
        if (novos.length < 3) return;
        e.temas = novos;
        return mesa.estado();
      }
      if (m.acao === 'rodadas' && e.fase === 'mesa' && [3, 5, 8].includes(m.n)) {
        e.rodadas = m.n;
        return mesa.estado();
      }
      if (m.acao === 'comecar' && (e.fase === 'mesa' || e.fase === 'fim')) {
        Object.assign(e, { n: 0, j: {} });
        letras = embaralhar(LETRAS_STOP);
        vazias = 0;
        return rodada();
      }
      if (m.acao === 'mesa' && e.fase !== 'mesa') return paraMesa();
      if (m.acao === 'escrever' && m.n === e.n && (e.fase === 'escrevendo' || e.fase === 'parou')) {
        const eu = sentar(p);
        const folha = folhas.get(p.id) || {};
        for (const t of e.temas) if (typeof m.r?.[t] === 'string') folha[t] = m.r[t].replace(/\s+/g, ' ').trim().slice(0, 30);
        folhas.set(p.id, folha);
        const antes = eu.feitas;
        eu.feitas = cheias(p.id);
        if (e.fase === 'escrevendo' && eu.feitas !== antes) estadoLogo();
        return;
      }
      if (m.acao === 'stop' && e.fase === 'escrevendo' && e.j[p.id] && cheias(p.id) === e.temas.length) return parar(p.id);
      if (m.acao === 'contra' && e.fase === 'votando' && e.j[p.id]) {
        const r = e.temas.includes(m.tema) && e.resp[m.tema]?.find((x) => x.id === m.id);
        if (!r || r.id === p.id || !r.serve) return;
        const i = r.contra.indexOf(p.id);
        if (i < 0) r.contra.push(p.id);
        else r.contra.splice(i, 1);
        return mesa.estado();
      }
      if (m.acao === 'pronto' && (e.fase === 'votando' || e.fase === 'placar') && e.j[p.id]) {
        e.j[p.id].pronto = true;
        if (!todosProntos()) return mesa.estado();
        return e.fase === 'votando' ? pontuar() : seguir();
      }
    },
  };
}
