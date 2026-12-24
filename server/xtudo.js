// Cozinha: X-tudo. Os pedidos chegam, e cada pessoa cuida só de alguns ingredientes: para montar o lanche
// na ordem é preciso conversar. A chapa é de todos, e queima. Três clientes embora, fecha a lanchonete.
import { CHAPA, INGREDIENTES } from '../public/js/jogos/regras.js';
import { embaralhar, entre, inteiro, sortear } from './ajudas.js';

const RECORDES = 5;
// O cardápio cresce conforme os lanches saem: [quantos servidos, o que entra].
const CARDAPIO = [[0, 'pao'], [0, 'carne'], [0, 'queijo'], [0, 'alface'], [0, 'tomate'], [3, 'fritas'], [5, 'ovo'], [8, 'guarana'], [11, 'bacon'], [14, 'cebola'], [18, 'palha'], [22, 'molho'], [26, 'suco'], [30, 'picles']];
const CLIENTES = ['#7fb7e6', '#ff8fd0', '#ffc83d', '#6edc9c', '#c58bff', '#ff9d6b', '#5fd0d6', '#e5e0d4'];

export function xtudo(mesa) {
  let relogio = null;
  let proximo = 0; // quando chega o próximo cliente
  let serie = 0;
  const e = { fase: 'mesa', j: {}, pedidos: [], chapa: Array(CHAPA.lugares).fill(null), dono: {}, vidas: 3, grana: 0, servidos: 0, combo: 0, recordes: mesa.recordes(), fim: null };

  const jogando = () => Object.keys(e.j);
  // Com mais gente na cozinha o cardápio já começa maior, para ninguém ficar de mãos vazias.
  const experiencia = () => e.servidos + Math.max(0, jogando().length - 1) * 4;
  const cardapio = () => CARDAPIO.filter(([n]) => n <= experiencia()).map(([, t]) => t);

  // Cada ingrediente tem um dono. Quem entra pega um pouco de quem tem mais; quem sai devolve.
  const repartir = () => {
    const ids = jogando();
    if (!ids.length) return;
    const novos = [];
    for (const t of cardapio()) {
      if (t in e.dono) continue;
      novos.push(t);
      e.dono[t] = null;
    }
    for (const t in e.dono) if (!ids.includes(e.dono[t])) e.dono[t] = null;
    const quantos = (id) => Object.values(e.dono).filter((d) => d === id).length;
    const menos = () => ids.reduce((a, b) => (quantos(b) < quantos(a) ? b : a));
    const mais = () => ids.reduce((a, b) => (quantos(b) > quantos(a) ? b : a));
    for (const t of embaralhar(Object.keys(e.dono))) if (!e.dono[t]) e.dono[t] = menos();
    while (quantos(mais()) - quantos(menos()) > 1) {
      const m = mais();
      e.dono[sortear(Object.keys(e.dono).filter((t) => e.dono[t] === m))] = menos();
    }
    return novos;
  };

  const pedir = () => {
    const tem = cardapio();
    const recheios = tem.filter((t) => t !== 'pao' && !INGREDIENTES[t].lado);
    const lados = tem.filter((t) => INGREDIENTES[t].lado);
    const x = experiencia();
    const n = entre(2 + Math.floor(Math.random() * (1.6 + x / 7)), 2, Math.min(6, recheios.length));
    const meio = embaralhar(recheios).slice(0, n);
    if (!meio.includes('carne') && Math.random() < 0.7) meio[0] = 'carne';
    const lado = lados.length && Math.random() < 0.55 ? sortear(lados) : null;
    const pilha = ['pao', ...embaralhar(meio), 'pao'];
    const folga = jogando().length < 2 ? 1.15 : 1;
    const paciencia = (Math.max(11, 33 - x * 0.42) + pilha.length * 2.6 + (lado ? 2 : 0)) * 1000 * folga;
    const agora = mesa.agora();
    e.pedidos.push({ id: ++serie, cor: sortear(CLIENTES.filter((c) => !e.pedidos.some((p) => p.cor === c))), pilha, feitos: 0, lado, ladoOk: !lado, chegou: agora, ate: agora + paciencia });
    const ritmo = 0.72 + jogando().length * 0.28;
    proximo = agora + (Math.max(3.6, 13.5 - x * 0.24) * 1000) / ritmo;
  };

  const lotacao = () => Math.min(5, 2 + Math.floor(experiencia() / 6));
  const passo = () => {
    const agora = mesa.agora();
    let mudou = false;
    for (const p of e.pedidos.filter((x) => x.ate <= agora)) {
      e.pedidos.splice(e.pedidos.indexOf(p), 1);
      e.vidas--;
      e.combo = 0;
      mudou = true;
      mesa.todos({ ev: 'foi', id: p.id });
    }
    if (e.vidas <= 0) return acabar();
    if (!e.pedidos.length ? agora > proximo - 9000 : agora >= proximo && e.pedidos.length < lotacao()) {
      pedir();
      mudou = true;
      mesa.todos({ ev: 'chegou' });
    }
    if (mudou) mesa.estado();
  };

  const abrir = () => {
    Object.assign(e, { fase: 'jogando', pedidos: [], chapa: Array(CHAPA.lugares).fill(null), dono: {}, vidas: 3, grana: 0, servidos: 0, combo: 0, fim: null });
    repartir();
    proximo = mesa.agora();
    clearInterval(relogio);
    relogio = setInterval(passo, 250);
  };
  const acabar = () => {
    clearInterval(relogio);
    const nome = Object.values(e.j).map((x) => x.nome).slice(0, 4).join(', ');
    const recorde = e.grana > (mesa.recordes()[0]?.pontos || 0);
    if (e.grana > 0) {
      const lista = [...mesa.recordes(), { nome, cor: Object.values(e.j)[0]?.cor || '#ffc83d', pontos: e.grana, servidos: e.servidos }].sort((a, b) => b.pontos - a.pontos).slice(0, RECORDES);
      mesa.gravarRecordes(lista);
      e.recordes = lista;
    }
    Object.assign(e, { fase: 'fim', pedidos: [], fim: { grana: e.grana, servidos: e.servidos, recorde, equipe: Object.values(e.j).map(({ nome, cor, n }) => ({ nome, cor, n })) }, j: {}, dono: {} });
    mesa.estado();
  };

  // O ingrediente vai para o pedido mais apressado que está esperando por ele.
  const servir = (p, t) => {
    const alvo = [...e.pedidos].sort((a, b) => a.ate - b.ate).find((x) => x.pilha[x.feitos] === t || (x.lado === t && !x.ladoOk));
    if (!alvo) return false;
    if (INGREDIENTES[t].lado) alvo.ladoOk = true;
    else alvo.feitos++;
    e.j[p.id].n++;
    if (alvo.feitos < alvo.pilha.length || !alvo.ladoOk) {
      mesa.todos({ ev: 'pos', id: alvo.id, t });
      return true;
    }
    const sobra = Math.max(0, (alvo.ate - mesa.agora()) / (alvo.ate - alvo.chegou));
    e.combo++;
    const ganho = alvo.pilha.length * 2 + (alvo.lado ? 3 : 0) + Math.round(sobra * 8) + Math.min(10, e.combo - 1);
    e.grana += ganho;
    e.servidos++;
    e.pedidos.splice(e.pedidos.indexOf(alvo), 1);
    const novos = repartir();
    mesa.todos({ ev: 'pronto', id: alvo.id, ganho, combo: e.combo, novos });
    return true;
  };
  const errar = (p, motivo) => {
    if (motivo === 'ninguem') {
      e.combo = 0;
      for (const x of e.pedidos) x.ate -= 1500;
    }
    mesa.para(p.id, { ev: 'errou', motivo });
  };

  const sair = (id) => {
    if (!e.j[id]) return;
    delete e.j[id];
    if (e.fase !== 'jogando') return;
    if (!jogando().length) {
      clearInterval(relogio);
      Object.assign(e, { fase: 'mesa', pedidos: [], dono: {} });
    } else repartir();
    mesa.estado();
  };

  return {
    estado: () => e,
    saiu: (p) => sair(p.id),
    fechar: () => clearInterval(relogio),
    acao(p, m) {
      if (m.acao === 'entrar') {
        if (e.j[p.id] || jogando().length >= 4) return;
        const nova = e.fase !== 'jogando';
        if (nova) e.j = {};
        e.j[p.id] = { nome: p.name, cor: p.color, n: 0 };
        if (nova) abrir();
        else repartir();
        return mesa.estado();
      }
      if (e.fase !== 'jogando' || !e.j[p.id]) return;
      if (m.acao === 'sair') return sair(p.id);
      if (m.acao === 'por' && e.dono[m.t] === p.id) {
        if (INGREDIENTES[m.t].chapa) {
          const i = e.chapa.indexOf(null);
          if (i < 0) return errar(p, 'cheia');
          e.chapa[i] = { t: m.t, desde: mesa.agora() };
        } else if (!servir(p, m.t)) errar(p, 'ninguem');
        return mesa.estado();
      }
      if (m.acao === 'chapa') {
        const i = inteiro(m.i, 0, CHAPA.lugares - 1);
        const x = i === null ? null : e.chapa[i];
        const quanto = x ? mesa.agora() - x.desde : 0;
        if (!x || quanto < CHAPA.pronto - 80) return;
        if (quanto > CHAPA.queima) e.chapa[i] = null;
        else if (servir(p, x.t)) e.chapa[i] = null;
        else return errar(p, 'espera');
        return mesa.estado();
      }
    },
  };
}
