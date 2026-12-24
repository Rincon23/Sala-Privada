// Xadrez (na biblioteca) e damas (na sala): duelos de dois, com quem quiser assistindo. As regras moram em
// public/js/jogos/*-regras.js; aqui ficam as cadeiras, a vez de cada um e o Pinguim, que joga quando falta gente.
import * as D from '../public/js/jogos/damas-regras.js';
import * as X from '../public/js/jogos/xadrez-regras.js';
import { cadeiras } from './ajudas.js';

const respirar = () => new Promise((r) => setImmediate(r));
const PACIENCIA_MS = 120_000; // depois disto sem jogar, quem espera pode encerrar

// O que os dois jogos têm em comum. regras: { zerar(), tentar(m), pensar(), fim() }.
function duelo(mesa, e, regras) {
  let partida = 0;
  let timer = null;
  Object.assign(e, { fase: 'mesa', vez: 0, primeiro: 0, venceu: null, motivo: '', ultimo: null, cobra: 0 });
  const acabar = (quem, motivo) => {
    clearTimeout(timer);
    Object.assign(e, { fase: 'fim', venceu: quem, motivo });
    if (quem >= 0 && e.j[quem]) e.j[quem].pontos++;
    mesa.estado();
  };
  const passar = () => {
    const f = regras.fim();
    if (f) return acabar(f.venceu, f.motivo);
    e.cobra = mesa.agora() + PACIENCIA_MS;
    mesa.estado();
    pinguim();
  };
  // O Pinguim finge que pensa um pouco, para dar tempo de ver o que ele fez.
  const pinguim = () => {
    if (e.fase !== 'jogando' || !e.j[e.vez]?.pinguim) return;
    const n = partida;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const l = await regras.pensar();
      if (n !== partida || e.fase !== 'jogando' || !e.j[e.vez]?.pinguim || !regras.tentar(l)) return;
      passar();
    }, 650 + Math.random() * 500);
  };
  const lugares = cadeiras(mesa, e, {
    n: 2,
    duelo: true,
    parar() {
      partida++;
      clearTimeout(timer);
      regras.zerar();
      Object.assign(e, { venceu: null, motivo: '', ultimo: null });
    },
    comecar() {
      partida++;
      clearTimeout(timer);
      regras.zerar();
      // Cada revanche troca quem sai jogando.
      Object.assign(e, { fase: 'jogando', primeiro: e.venceu === null ? e.primeiro : 1 - e.primeiro, venceu: null, motivo: '', ultimo: null });
      e.vez = e.primeiro;
      e.cobra = mesa.agora() + PACIENCIA_MS;
      pinguim();
    },
    abandonou: (i, quem) => {
      partida++;
      acabar(1 - i, `${quem.nome} saiu da mesa.`);
    },
  });
  return {
    estado: () => e,
    saiu: (p) => lugares.sair(p.id),
    fechar() {
      partida++;
      clearTimeout(timer);
    },
    acao(p, m) {
      if (lugares.acao(p, m)) return;
      const lado = lugares.lado(p.id);
      if (e.fase !== 'jogando' || lado < 0) return;
      if (m.acao === 'desistir') {
        partida++;
        return acabar(1 - lado, `${p.name} desistiu.`);
      }
      if (m.acao === 'cobrar' && lado !== e.vez && mesa.agora() >= e.cobra) {
        partida++;
        return acabar(lado, `${e.j[e.vez].nome} demorou demais.`);
      }
      if (m.acao === 'jogar' && lado === e.vez && regras.tentar(m)) passar();
    },
  };
}

// primeiro: a cadeira que joga com as brancas. No tabuleiro, lado 0 são sempre as brancas.
export function xadrez(mesa) {
  let pos = X.INICIO;
  let vistas = {};
  // Para a repetição, o en passant só conta quando alguém pode mesmo fazê-lo.
  const anotar = () => {
    const ep = X.lances(pos).some((l) => l.para === pos.ep && pos.t[l.de].toLowerCase() === 'p') ? pos.ep : -1;
    const chave = [...pos.t].join('') + pos.vez + pos.roque + ep;
    vistas[chave] = (vistas[chave] || 0) + 1;
  };
  const e = { t: X.INICIO.t, roque: 'KQkq', ep: -1, xeque: false };
  return duelo(mesa, e, {
    zerar() {
      pos = { ...X.INICIO, t: [...X.INICIO.t] };
      vistas = {};
      anotar();
      Object.assign(e, { t: X.INICIO.t, roque: pos.roque, ep: -1, xeque: false });
    },
    tentar(m) {
      const l = X.lances(pos).find((x) => x.de === m?.de && x.para === m?.para && (!x.promo || x.promo === (m.promo || 'q')));
      if (!l) return false;
      pos = X.jogar(pos, l);
      Object.assign(e, { t: pos.t.join(''), roque: pos.roque, ep: pos.ep, xeque: X.emXeque(pos), ultimo: [l.de, l.para], vez: 1 - e.vez });
      anotar();
      return true;
    },
    pensar: () => X.pensar(pos, respirar),
    fim() {
      const f = X.acabou(pos);
      if (f === 'mate') return { venceu: 1 - e.vez, motivo: 'Xeque-mate!' };
      if (f) return { venceu: -1, motivo: { afogado: 'Empate: rei afogado.', '50 lances': 'Empate: 50 lances sem comer nem mexer peão.', 'sem peças': 'Empate: ninguém tem peças para dar mate.' }[f] };
      return Object.values(vistas).some((n) => n >= 3) ? { venceu: -1, motivo: 'Empate: a mesma posição pela terceira vez.' } : null;
    },
  });
}

// Finais em que ninguém costuma ganhar (d: dama, p: peão): valem cinco lances de cada lado e a partida empata.
const FINAIS = ['d-d', 'd-dd', 'd-dp', 'dd-dd', 'dd-dp'];
const pecasDe = (t, lado) => [...t].filter((p) => D.ladoDe(p) === lado).map((p) => (p === p.toUpperCase() ? 'd' : 'p')).sort().join('');

export function damas(mesa) {
  let parados = 0; // lances seguidos só de dama, sem comer
  let vistas = {};
  let final = { quais: '', n: 0 }; // as peças que sobraram e há quantos lances são as mesmas
  const anotar = () => {
    const chave = e.t + cor();
    vistas[chave] = (vistas[chave] || 0) + 1;
    const quais = [pecasDe(e.t, 0), pecasDe(e.t, 1)].sort().join('-');
    final = { quais, n: quais === final.quais ? final.n + 1 : 0 };
  };
  const e = { t: D.INICIO };
  const cor = () => (e.vez === e.primeiro ? 0 : 1); // quem sai joga com as claras
  return duelo(mesa, e, {
    zerar() {
      parados = 0;
      vistas = {};
      final = { quais: '', n: 0 };
      e.t = D.INICIO;
    },
    tentar(m) {
      const cam = Array.isArray(m?.cam) ? m.cam.join() : '';
      const l = D.lances(e.t, cor()).find((x) => x.cam.join() === cam);
      if (!l) return false;
      parados = l.come.length || 'bp'.includes(e.t[l.cam[0]]) ? 0 : parados + 1;
      e.t = D.jogar(e.t, l);
      e.ultimo = l.cam;
      e.vez = 1 - e.vez;
      anotar();
      return true;
    },
    pensar: () => D.pensar(e.t, cor(), respirar),
    fim() {
      const lista = D.lances(e.t, cor());
      if (!lista.length) return { venceu: 1 - e.vez, motivo: [...e.t].some((p) => D.ladoDe(p) === cor()) ? 'Sem lances: ficou preso.' : 'Comeu todas as peças!' };
      if (Object.values(vistas).some((n) => n >= 3)) return { venceu: -1, motivo: 'Empate: a mesma posição pela terceira vez.' };
      if (lista[0].come.length) return null; // tem peça para comer agora: ainda não empatou
      if (final.n >= 10 && FINAIS.includes(final.quais)) return { venceu: -1, motivo: 'Empate: com tão poucas peças, valem só 5 lances de cada lado.' };
      return parados >= 40 ? { venceu: -1, motivo: 'Empate: 20 lances de dama sem comer nada.' } : null;
    },
  });
}
