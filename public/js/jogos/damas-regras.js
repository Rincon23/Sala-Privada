// As regras da dama brasileira: 8x8, peão come para trás, dama voa e é obrigatório comer o máximo.
// O tabuleiro é um texto de 64 letras: b/B claras (peão e dama), p/P escuras. lados: 0 claras (embaixo), 1 escuras.

export const INICIO = [...Array(64)].map((_, i) => (((i >> 3) + (i & 7)) % 2 ? (i < 24 ? 'p' : i > 39 ? 'b' : '.') : '.')).join('');

const QUINAS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const dentro = (l, c) => l >= 0 && l < 8 && c >= 0 && c < 8;
export const ladoDe = (p) => (p === '.' ? -1 : p.toLowerCase() === 'b' ? 0 : 1);
const dama = (p) => p === 'B' || p === 'P';

// Todas as formas de sair comendo a partir de uma casa. As comidas só saem do tabuleiro no fim.
function comendo(t, de, peca, i, comidas, caminho, lista) {
  const [l, c] = [i >> 3, i & 7];
  let seguiu = false;
  for (const [dl, dc] of QUINAS) {
    let k = 1;
    if (dama(peca)) while (dentro(l + dl * k, c + dc * k) && (t[(l + dl * k) * 8 + c + dc * k] === '.' || (l + dl * k) * 8 + c + dc * k === de)) k++;
    if (!dentro(l + dl * (k + 1), c + dc * (k + 1))) continue;
    const alvo = (l + dl * k) * 8 + c + dc * k;
    if (alvo === de || comidas.includes(alvo) || ladoDe(t[alvo]) !== 1 - ladoDe(peca)) continue;
    for (let q = k + 1; dentro(l + dl * q, c + dc * q); q++) {
      const pousa = (l + dl * q) * 8 + c + dc * q;
      if (t[pousa] !== '.' && pousa !== de) break;
      seguiu = true;
      comendo(t, de, peca, pousa, [...comidas, alvo], [...caminho, pousa], lista);
      if (!dama(peca)) break;
    }
  }
  if (!seguiu && comidas.length) lista.push({ cam: caminho, come: comidas });
}

export function lances(t, vez) {
  const capturas = [];
  const livres = [];
  for (let i = 0; i < 64; i++) {
    const p = t[i];
    if (ladoDe(p) !== vez) continue;
    comendo(t, i, p, i, [], [i], capturas);
    if (capturas.length) continue;
    const [l, c] = [i >> 3, i & 7];
    for (const [dl, dc] of QUINAS) {
      if (!dama(p) && dl !== (vez ? 1 : -1)) continue;
      for (let k = 1; dentro(l + dl * k, c + dc * k); k++) {
        const para = (l + dl * k) * 8 + c + dc * k;
        if (t[para] !== '.') break;
        livres.push({ cam: [i, para], come: [] });
        if (!dama(p)) break;
      }
    }
  }
  if (!capturas.length) return livres;
  const max = Math.max(...capturas.map((x) => x.come.length));
  return capturas.filter((x) => x.come.length === max);
}

export function jogar(t, { cam, come }) {
  const n = [...t];
  const [de, para] = [cam[0], cam.at(-1)];
  let p = n[de];
  n[de] = '.';
  for (const c of come) n[c] = '.';
  if (p === 'b' && para < 8) p = 'B';
  if (p === 'p' && para > 55) p = 'P';
  n[para] = p;
  return n.join('');
}

// ---------- o Pinguim ----------

function avaliar(t, vez) {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const p = t[i];
    if (p === '.') continue;
    const claro = ladoDe(p) === 0;
    const l = claro ? 7 - (i >> 3) : i >> 3;
    const v = dama(p) ? 320 : 100 + l * 4 + (l === 0 ? 9 : 0) + ((i & 7) > 1 && (i & 7) < 6 ? 3 : 0);
    s += claro ? v : -v;
  }
  return vez ? -s : s;
}
function buscar(t, vez, alfa, beta, fundo) {
  const lista = lances(t, vez);
  if (!lista.length) return -90000 - fundo;
  if (fundo <= 0 && (!lista[0].come.length || fundo < -4)) return avaliar(t, vez);
  for (const l of lista) {
    const v = -buscar(jogar(t, l), 1 - vez, -beta, -alfa, fundo - 1);
    if (v >= beta) return v;
    if (v > alfa) alfa = v;
  }
  return alfa;
}
export async function pensar(t, vez, respirar, fundo = 3) {
  let melhor = null;
  let alfa = -Infinity;
  for (const l of lances(t, vez)) {
    const v = -buscar(jogar(t, l), 1 - vez, -Infinity, -alfa + 10, fundo) + Math.random() * 8;
    if (v > alfa || !melhor) [melhor, alfa] = [l, v];
    await respirar();
  }
  return melhor;
}
