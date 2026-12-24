// As cartas do Uno, iguais no app (para mostrar quais servem) e no servidor (que decide).
// Uma carta é a cor e o valor: 'r5' cinco vermelho, 'g+2', 'bP' pula azul, 'yI' inverte amarelo.
// As sem cor começam com x: 'xC' coringa e 'x+4'.

export const CORES = { r: '#e5484d', y: '#f2b91f', g: '#35a862', b: '#3478e0' };
export const NOMES_CORES = { r: 'vermelho', y: 'amarelo', g: 'verde', b: 'azul' };
const VALORES = { P: 'pula', I: 'inverte', '+2': 'mais dois', C: 'coringa', '+4': 'mais quatro' };

export const valorDe = (c) => c.slice(1);
export const nomeDaCarta = (c) => `${VALORES[valorDe(c)] || valorDe(c)}${c[0] === 'x' ? '' : ` ${NOMES_CORES[c[0]]}`}`;

export function baralho() {
  const l = [];
  for (const cor of Object.keys(CORES)) {
    l.push(`${cor}0`);
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'P', 'I', '+2']) l.push(cor + v, cor + v);
  }
  for (let k = 0; k < 4; k++) l.push('xC', 'x+4');
  return l;
}

// Quanto vale para quem ganhou cada carta que sobrou na mão dos outros.
export const pontosDe = (c) => (c[0] === 'x' ? 50 : /^\d$/.test(valorDe(c)) ? Number(valorDe(c)) : 20);
export const META = 500; // quem passa disto leva a mesa, e a conta recomeça

// A carta serve em cima da mesa? Com cartas para comprar, na regra oficial nada serve; na caseira, só outra
// de comprar: +2 em cima de +2, +4 em cima de qualquer uma.
export function serve(carta, { topo, cor, acum, modo }) {
  const v = valorDe(carta);
  if (acum && modo !== 'caseiro') return false;
  if (acum) return v === '+4' || (v === '+2' && valorDe(topo) === '+2');
  return carta[0] === 'x' || carta[0] === cor || v === valorDe(topo);
}
