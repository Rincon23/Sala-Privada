// As regras do xadrez, iguais no app (para mostrar para onde a peça vai) e no servidor (que decide).
// O tabuleiro é um texto de 64 letras, da casa a8 até a h1: maiúsculas são as brancas, minúsculas as pretas.
// lados: 0 brancas, 1 pretas.

export const INICIO = { t: `rnbqkbnrpppppppp${'.'.repeat(32)}PPPPPPPPRNBQKBNR`, vez: 0, roque: 'KQkq', ep: -1, meio: 0 };

const RETAS = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const DIAGONAIS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const TODAS = [...RETAS, ...DIAGONAIS];
const CAVALO = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const PASSOS = { r: RETAS, b: DIAGONAIS, q: TODAS };

export const ladoDe = (p) => (p === '.' ? -1 : p < 'a' ? 0 : 1);
const dentro = (l, c) => l >= 0 && l < 8 && c >= 0 && c < 8;

// Alguma peça do lado 'por' ataca a casa i?
export function atacada(t, i, por) {
  const [l, c] = [i >> 3, i & 7];
  const e = (x) => (por ? x : x.toUpperCase());
  const peao = por ? -1 : 1; // de onde o peão atacante estaria
  for (const dc of [-1, 1]) if (dentro(l + peao, c + dc) && t[(l + peao) * 8 + c + dc] === e('p')) return true;
  for (const [dl, dc] of CAVALO) if (dentro(l + dl, c + dc) && t[(l + dl) * 8 + c + dc] === e('n')) return true;
  for (const [dl, dc] of TODAS) {
    const reta = !dl || !dc;
    for (let k = 1; dentro(l + dl * k, c + dc * k); k++) {
      const p = t[(l + dl * k) * 8 + c + dc * k];
      if (p === '.') continue;
      if (p === e('q') || p === e(reta ? 'r' : 'b') || (k === 1 && p === e('k'))) return true;
      break;
    }
  }
  return false;
}

const rei = (t, lado) => t.indexOf(lado ? 'k' : 'K');
export const emXeque = (pos, lado = pos.vez) => atacada(pos.t, rei(pos.t, lado), 1 - lado);

// Joga sem conferir se pode.
export function jogar(pos, { de, para, promo }) {
  const t = Array.isArray(pos.t) ? [...pos.t] : [...pos.t];
  const p = t[de];
  const tipo = p.toLowerCase();
  const lado = pos.vez;
  const come = t[para] !== '.';
  t[para] = p;
  t[de] = '.';
  let ep = -1;
  if (tipo === 'p') {
    if (para === pos.ep) t[para + (lado ? -8 : 8)] = '.';
    if (Math.abs(para - de) === 16) ep = (para + de) / 2;
    if (para < 8 || para > 55) t[para] = lado ? promo || 'q' : (promo || 'q').toUpperCase();
  }
  if (tipo === 'k' && Math.abs(para - de) === 2) {
    const torre = para > de ? para + 1 : para - 2;
    t[(para + de) / 2] = t[torre];
    t[torre] = '.';
  }
  let { roque } = pos;
  if (roque) for (const [casa, letras] of [[60, 'KQ'], [63, 'K'], [56, 'Q'], [4, 'kq'], [7, 'k'], [0, 'q']]) if (de === casa || para === casa) for (const x of letras) roque = roque.replace(x, '');
  return { t, vez: 1 - lado, roque, ep, meio: tipo === 'p' || come ? 0 : pos.meio + 1 };
}

// Todos os lances de quem está na vez, já sem os que deixam o próprio rei em xeque.
export function lances(pos, soTomadas = false) {
  const { t, vez } = pos;
  const lista = [];
  const pondera = (de, para, promo) => {
    const l = { de, para, promo };
    const depois = jogar(pos, l);
    if (!atacada(depois.t, rei(depois.t, vez), 1 - vez)) lista.push(l);
  };
  const frente = vez ? 1 : -1;
  for (let i = 0; i < 64; i++) {
    if (ladoDe(t[i]) !== vez) continue;
    const [l, c] = [i >> 3, i & 7];
    const tipo = t[i].toLowerCase();
    if (tipo === 'p') {
      const chega = (para) => (para < 8 || para > 55 ? ['q', 'n', 'r', 'b'].forEach((x) => pondera(i, para, x)) : pondera(i, para));
      const um = i + frente * 8;
      if (t[um] === '.' && (!soTomadas || um < 8 || um > 55)) {
        chega(um);
        if (!soTomadas && l === (vez ? 1 : 6) && t[um + frente * 8] === '.') chega(um + frente * 8);
      }
      for (const dc of [-1, 1]) {
        if (!dentro(l + frente, c + dc)) continue;
        const para = um + dc;
        if (ladoDe(t[para]) === 1 - vez || para === pos.ep) chega(para);
      }
      continue;
    }
    const salto = tipo === 'n' ? CAVALO : tipo === 'k' ? TODAS : null;
    for (const [dl, dc] of salto || PASSOS[tipo])
      for (let k = 1; dentro(l + dl * k, c + dc * k); k++) {
        const para = (l + dl * k) * 8 + c + dc * k;
        const quem = ladoDe(t[para]);
        if (quem === vez) break;
        if (!soTomadas || quem >= 0) pondera(i, para);
        if (salto || quem >= 0) break;
      }
    if (tipo === 'k' && !soTomadas && pos.roque && !atacada(t, i, 1 - vez)) {
      const [curto, longo] = vez ? 'kq' : 'KQ';
      if (pos.roque.includes(curto) && t[i + 1] === '.' && t[i + 2] === '.' && !atacada(t, i + 1, 1 - vez)) pondera(i, i + 2);
      if (pos.roque.includes(longo) && t[i - 1] === '.' && t[i - 2] === '.' && t[i - 3] === '.' && !atacada(t, i - 1, 1 - vez)) pondera(i, i - 2);
    }
  }
  return lista;
}

// Só reis, rei e uma peça leve, ou só bispos em casas da mesma cor: ninguém consegue dar mate.
export function semForca(t) {
  const resto = [...t].flatMap((p, i) => (p === '.' || p.toLowerCase() === 'k' ? [] : [[p.toLowerCase(), ((i >> 3) + i) % 2]]));
  return !resto.length || (resto.length === 1 && 'bn'.includes(resto[0][0])) || resto.every(([p, cor]) => p === 'b' && cor === resto[0][1]);
}

// Como a posição está: null (segue), 'mate', 'afogado', '50 lances' ou 'sem peças'.
export function acabou(pos) {
  if (!lances(pos).length) return emXeque(pos) ? 'mate' : 'afogado';
  if (pos.meio >= 100) return '50 lances';
  return semForca(pos.t) ? 'sem peças' : null;
}

// ---------- o Pinguim ----------

const VALE = { p: 100, n: 315, b: 330, r: 500, q: 900, k: 0 };
function avaliar(pos) {
  let s = 0;
  let pecas = 0;
  for (const p of pos.t) if (p !== '.') pecas++;
  for (let i = 0; i < 64; i++) {
    const p = pos.t[i];
    if (p === '.') continue;
    const tipo = p.toLowerCase();
    const branca = p < 'a';
    const l = branca ? i >> 3 : 7 - (i >> 3); // 0 é a última linha para quem joga
    const c = i & 7;
    const meio = 3.5 - Math.max(Math.abs((i >> 3) - 3.5), Math.abs(c - 3.5));
    let v = VALE[tipo];
    if (tipo === 'p') v += (6 - l) * (pecas < 14 ? 16 : 6) + (c > 1 && c < 6 && l < 5 ? 9 : 0);
    else if (tipo === 'n') v += meio * 13 - (l === 7 ? 9 : 0);
    else if (tipo === 'b') v += meio * 6 - (l === 7 ? 9 : 0);
    else if (tipo === 'q') v += meio * 3;
    else if (tipo === 'k') v += pecas < 12 ? meio * 14 : l === 7 && (c < 3 || c > 5) ? 28 : -meio * 14;
    s += branca ? v : -v;
  }
  return pos.vez ? -s : s;
}
const porTomada = (pos) => (a, b) => (VALE[pos.t[b.para].toLowerCase()] || 0) - (VALE[pos.t[a.para].toLowerCase()] || 0);

function buscar(pos, alfa, beta, fundo) {
  if (fundo <= 0) {
    const parado = avaliar(pos);
    if (parado >= beta || fundo < -3) return parado;
    if (parado > alfa) alfa = parado;
    for (const l of lances(pos, true).sort(porTomada(pos))) {
      const v = -buscar(jogar(pos, l), -beta, -alfa, fundo - 1);
      if (v >= beta) return v;
      if (v > alfa) alfa = v;
    }
    return alfa;
  }
  const lista = lances(pos).sort(porTomada(pos));
  if (!lista.length) return emXeque(pos) ? -90000 - fundo : 0;
  for (const l of lista) {
    const v = -buscar(jogar(pos, l), -beta, -alfa, fundo - 1);
    if (v >= beta) return v;
    if (v > alfa) alfa = v;
  }
  return alfa;
}

// Escolhe um lance sem travar o servidor: depois de cada lance da raiz, devolve a vez.
export async function pensar(pos, respirar, fundo = 1) {
  let melhor = null;
  let alfa = -Infinity;
  for (const l of lances(pos).sort(porTomada(pos))) {
    const v = -buscar(jogar(pos, l), -Infinity, -alfa + 25, fundo) + Math.random() * 18;
    if (v > alfa || !melhor) [melhor, alfa] = [l, v];
    await respirar();
  }
  return melhor;
}
