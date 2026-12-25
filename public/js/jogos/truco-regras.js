// As contas do Truco, iguais no app (para mostrar a força das cartas) e no servidor (que decide).
// Uma carta é o valor e o naipe: '4c' quatro de paus, 'Ad' ás de ouros. '?' é uma carta que ninguém viu.

export const ORDEM = '4567QJKA23'; // da mais fraca para a mais forte
export const NAIPES = 'dshc'; // ouros, espadas, copas e paus: a ordem das manilhas
const FIXAS = ['7d', 'As', '7h', '4c']; // as manilhas do mineiro: pica-fumo, espadilha, copas e zap

export const META = 12;
export const VALORES = [1, 3, 6, 9, 12];
export const PEDIDOS = { 3: 'Truco', 6: 'Seis', 9: 'Nove', 12: 'Doze' };
export const proximo = (valor) => VALORES[VALORES.indexOf(valor) + 1] || null;

export const baralho = () => [...ORDEM].flatMap((v) => [...NAIPES].map((n) => v + n));
// No paulista, a manilha é a carta seguinte à vira (depois do 3 vem o 4).
export const manilhaDe = (vira) => ORDEM[(ORDEM.indexOf(vira[0]) + 1) % ORDEM.length];

// Quanto vale a carta na mesa: de 0 a 9 as comuns, de 10 a 13 as manilhas, -1 a que foi jogada virada.
export function forca(c, { modo, manilha }) {
  if (!c || c === '?') return -1;
  if (modo === 'mineiro') {
    const k = FIXAS.indexOf(c);
    if (k >= 0) return 10 + k;
  } else if (c[0] === manilha) return 10 + NAIPES.indexOf(c[1]);
  return ORDEM.indexOf(c[0]);
}

// Quem leva uma vaza. jogadas: [{ i, f, time }] na ordem em que saíram.
// Empate só existe entre as duplas; aí ninguém leva, e quem começa a próxima é quem empatou primeiro.
export function vaza(jogadas) {
  const maior = Math.max(...jogadas.map((x) => x.f));
  const altas = jogadas.filter((x) => x.f === maior);
  const empate = altas.some((x) => x.time !== altas[0].time);
  return { time: empate ? -1 : altas[0].time, torna: altas[0].i };
}

// Quem leva a mão, pelas vazas já fechadas (0, 1 ou -1 no empate). null: ainda falta jogar. -1: ninguém.
export function levaAMao(vazas) {
  const [a, b, c] = vazas;
  if (vazas.length < 2) return null;
  if (vazas.length === 2) {
    if (a === b) return a >= 0 ? a : null;
    if (a < 0) return b;
    return b < 0 ? a : null;
  }
  return c >= 0 ? c : a; // empatou a última: vale a primeira (que também pode ter empatado)
}

export const timeDe = (e, i) => (e.roda.includes(i) ? e.roda.indexOf(i) % 2 : -1);

// Esta cadeira pode pedir truco (ou aumentar) agora? Nunca com alguém em 11, nem quando o que já está valendo
// basta para ganhar a partida. Depois de um aceite, só quem aceitou pode aumentar.
export function podePedir(e, i) {
  const t = timeDe(e, i);
  if (e.fase !== 'jogando' || t < 0 || e.ferro || e.placar.includes(META - 1)) return false;
  const respondendo = e.passo === 'pedido' && e.pedido.time !== t;
  if (!respondendo && (e.passo !== 'vez' || e.vez !== i || (e.pode >= 0 && e.pode !== t))) return false;
  const valor = respondendo ? e.pedido.valor : e.valor;
  return !!proximo(valor) && e.placar[t] + valor < META;
}

// As manilhas têm nome.
export const NOMES_MANILHAS = ['Pica-fumo', 'Espadilha', 'Copas', 'Zap'];
