// Os baralhos da casa e a mesa de feltro onde eles são jogados (Uno, Truco e Mentiroso).
// Tudo é desenhado em SVG, para a carta ficar nítida na mão, na mesa e no leque dos outros.
import { limpo, semPressa } from './comum.js';
import { CORES, valorDe } from './uno-regras.js';

const TINTA = '#1b1b22';
const PAPEL = '#fffaf0';

// ---------- o baralho comum ----------
// Uma carta é o valor e o naipe: 'Ac' ás de paus, '7h' sete de copas, 'Ks' rei de espadas, 'Qd' dama de ouros.
// 'X' é o coringa.

// Cada naipe cabe num quadrado de 100, com o centro em 0,0.
const NAIPES = {
  h: 'M0 44C-13 26-46 7-46-18-46-35-34-46-21-46-11-46-3-40 0-30 3-40 11-46 21-46 34-46 46-35 46-18 46 7 13 26 0 44Z',
  d: 'M0-50C9-30 24-12 38 0 24 12 9 30 0 50-9 30-24 12-38 0-24-12-9-30 0-50Z',
  s: 'M0-48C13-28 44-9 44 14 44 29 33 37 23 37 14 37 7 32 4 24 5 36 9 44 16 48H-16C-9 44-5 36-4 24-7 32-14 37-23 37-33 37-44 29-44 14-44-9-13-28 0-48Z',
  c: 'M-21-26a21 21 0 1 1 42 0a21 21 0 1 1-42 0ZM-45 9a21 21 0 1 1 42 0a21 21 0 1 1-42 0ZM3 9a21 21 0 1 1 42 0a21 21 0 1 1-42 0ZM-9-14H9V12H-9ZM-4 4H4C5 30 8 42 16 48H-16C-8 42-5 30-4 4Z',
};
const VERMELHO = '#c9252d';
const corDoNaipe = (n) => (n === 'h' || n === 'd' ? VERMELHO : TINTA);
const naipe = (n, x, y, k, extra = '') => `<path d="${NAIPES[n]}" transform="translate(${x} ${y}) ${extra} scale(${k})" fill="${corDoNaipe(n)}"/>`;

const NOMES = { A: 'ás', K: 'rei', Q: 'dama', J: 'valete' };
export const NOMES_NAIPES = { c: 'paus', h: 'copas', s: 'espadas', d: 'ouros' };
export const nomeDaCarta = (c) => (c === 'X' ? 'coringa' : `${NOMES[c[0]] || c[0]} de ${NOMES_NAIPES[c[1]]}`);

// Onde vai cada naipe no miolo, como nas cartas de verdade (os de baixo ficam de ponta-cabeça).
const [E, M, D] = [87, 125, 163];
const [ALTO, MEIO, BAIXO] = [82, 175, 268];
const MIOLO = {
  2: [[M, ALTO], [M, BAIXO]],
  3: [[M, ALTO], [M, MEIO], [M, BAIXO]],
  4: [[E, ALTO], [D, ALTO], [E, BAIXO], [D, BAIXO]],
  5: [[E, ALTO], [D, ALTO], [M, MEIO], [E, BAIXO], [D, BAIXO]],
  6: [[E, ALTO], [D, ALTO], [E, MEIO], [D, MEIO], [E, BAIXO], [D, BAIXO]],
  7: [[E, ALTO], [D, ALTO], [M, 128], [E, MEIO], [D, MEIO], [E, BAIXO], [D, BAIXO]],
};

// As figuras: meia pessoa, repetida de cabeça para baixo. A roupa segue a cor do naipe.
const PELE = '#f8dcc1';
const OURO = '#f2ba3c';
const AZUL = '#23509a';
const contorno = `stroke="${TINTA}" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round"`;
const rosto = (sobrancelha) => `<path d="M103 74h44v24c0 15-9 25-22 25s-22-10-22-25Z" fill="${PELE}" ${contorno}/>
  <path d="M109 ${sobrancelha}q6-4 11 0M130 ${sobrancelha}q6-4 11 0" fill="none" ${contorno}/>
  <circle cx="115" cy="91" r="2.600" fill="${TINTA}"/><circle cx="135" cy="91" r="2.600" fill="${TINTA}"/>
  <path d="M125 91l-4 11h6" fill="none" ${contorno}/>`;
const veste = (a, b) => `<path d="M54 176v-18c4-20 26-30 46-35h50c20 5 42 15 46 35v18Z" fill="${a}" ${contorno}/>
  <path d="M74 176l10-46M176 176l-10-46" fill="none" stroke="${OURO}" stroke-width="5"/>
  <path d="M100 122h50l-9 54h-32Z" fill="${b}" ${contorno}/>
  <path d="M125 128v46M113 132l3 42M137 132l-3 42" fill="none" stroke="${OURO}" stroke-width="3"/>`;
const FIGURAS = {
  K: (a, b) => `<path d="M93 72c-9 20-9 42 2 54h60c11-12 11-34 2-54Z" fill="#e6dcc6" ${contorno}/>
    ${veste(a, b)}${rosto(84)}
    <path d="M102 98c2 24 11 38 23 43 12-5 21-19 23-43-7 9-14 8-23 8s-16 1-23-8Z" fill="#e6dcc6" ${contorno}/>
    <path d="M117 113q8 5 16 0" fill="none" stroke="${VERMELHO}" stroke-width="3" stroke-linecap="round"/>
    <path d="M97 76l-7-31 18 14 17-21 17 21 18-14-7 31Z" fill="${OURO}" ${contorno}/>
    <path d="M97 76h56v-7H98Z" fill="${b}" ${contorno}/>
    <circle cx="90" cy="44" r="4" fill="${a}"/><circle cx="125" cy="37" r="4.500" fill="${a}"/><circle cx="160" cy="44" r="4" fill="${a}"/>
    <path d="M176 48l5-10 5 10v88h-10Z" fill="#e9edf2" ${contorno}/><path d="M167 136h28v7h-28Z" fill="${OURO}" ${contorno}/><path d="M172 143h18v14h-18Z" fill="${PELE}" ${contorno}/>`,
  Q: (a, b) => `<path d="M92 66c-20 26-16 56-8 66h82c8-10 12-40-8-66-14-18-52-18-66 0Z" fill="${OURO}" ${contorno}/>
    <path d="M92 84c-6 14-6 30-2 42M158 84c6 14 6 30 2 42" fill="none" stroke="#b9801d" stroke-width="2.500"/>
    ${veste(a, b)}<path d="M96 126q29 18 58 0" fill="none" stroke="${PAPEL}" stroke-width="7"/><path d="M96 126q29 18 58 0" fill="none" stroke="${TINTA}" stroke-width="1.500" stroke-dasharray="1 7" stroke-linecap="round"/>
    ${rosto(85)}
    <path d="M119 110q6 6 12 0-6-4-12 0Z" fill="${VERMELHO}" stroke="${VERMELHO}" stroke-width="2"/>
    <circle cx="109" cy="103" r="3.500" fill="#f0a493"/><circle cx="141" cy="103" r="3.500" fill="#f0a493"/>
    <path d="M103 74c4-10 13-12 22-12s18 2 22 12c-10-4-34-4-44 0Z" fill="${OURO}" ${contorno}/>
    <path d="M101 65l-3-22 14 10 13-15 13 15 14-10-3 22Z" fill="${b}" ${contorno}/>
    <circle cx="98" cy="42" r="3.500" fill="${PAPEL}" ${contorno}/><circle cx="125" cy="37" r="3.500" fill="${PAPEL}" ${contorno}/><circle cx="152" cy="42" r="3.500" fill="${PAPEL}" ${contorno}/>
    <path d="M180 156V112" stroke="#2f7d46" stroke-width="4"/><path d="M180 134q-12-2-13-12 12 0 13 12Z" fill="#2f7d46"/>
    ${[0, 72, 144, 216, 288].map((g) => `<ellipse cx="180" cy="94" rx="6.500" ry="10" transform="rotate(${g} 180 104)" fill="${a}" ${contorno}/>`).join('')}<circle cx="180" cy="104" r="5.500" fill="${OURO}" ${contorno}/>`,
  J: (a, b) => `<path d="M96 70c-8 18-8 38-3 50h64c5-12 5-32-3-50Z" fill="#8a4b22" ${contorno}/>
    ${veste(b, a)}${rosto(84)}
    <path d="M117 111q8 6 16 0" fill="none" stroke="${VERMELHO}" stroke-width="3" stroke-linecap="round"/>
    <path d="M92 76c-6-24 12-38 34-38s40 12 33 38c-18-7-48-7-67 0Z" fill="${a}" ${contorno}/>
    <path d="M91 77c18-9 51-9 69 0l-1-10c-18-8-49-8-67 0Z" fill="${OURO}" ${contorno}/>
    <path d="M150 58c6-22 24-28 38-20-4 14-18 22-34 26Z" fill="${b}" ${contorno}/><path d="M152 62c8-10 18-17 30-21" fill="none" stroke="${PAPEL}" stroke-width="2"/>
    <path d="M66 158V46" stroke="#8a5a2b" stroke-width="6"/><path d="M66 34l12 20-12 8-12-8Z" fill="#e9edf2" ${contorno}/><path d="M58 134h16v14H58Z" fill="${PELE}" ${contorno}/>`,
};
function figura(v, n) {
  const claro = n === 'h' || n === 'd';
  const [a, b] = claro ? [VERMELHO, AZUL] : [AZUL, VERMELHO];
  // O naipe da figura vai no canto que ela deixa livre: o valete segura a lança do outro lado.
  const meia = `${FIGURAS[v](a, b)}${naipe(n, v === 'J' ? 180 : 72, v === 'J' ? 88 : 62, 0.34)}`;
  return `<rect x="50" y="26" width="150" height="298" rx="7" fill="#fdf3dc" stroke="${AZUL}" stroke-width="2.500"/>
    <g>${meia}</g><g transform="rotate(180 125 175)">${meia}</g>
    <path d="M51 168h148v14H51Z" fill="${OURO}" ${contorno}/><path d="${[60, 86, 112, 138, 164, 190].map((x) => `M${x - 7} 175l7-5 7 5-7 5Z`).join('')}" fill="${a}"/>`;
}
const CORINGA = `<g ${contorno}>
    <path d="M125 222c-34 0-46-24-46-50v-24h92v24c0 26-12 50-46 50Z" fill="${PELE}"/>
    <path d="M78 152C66 96 34 98 28 138c-3-46 40-74 72-40 8-34 42-34 50 0 32-34 75-6 72 40-6-40-38-42-50 14-26-12-68-12-94 0Z" fill="${VERMELHO}"/>
    <path d="M100 98c-14 14-20 32-22 54 14-6 30-9 47-9V72c-13 0-22 9-25 26Z" fill="${AZUL}"/><path d="M150 98c14 14 20 32 22 54-14-6-30-9-47-9" fill="${OURO}"/>
    <circle cx="28" cy="142" r="10" fill="${OURO}"/><circle cx="222" cy="142" r="10" fill="${OURO}"/><circle cx="125" cy="66" r="10" fill="${OURO}"/>
    <path d="M100 172q8-9 16 0M134 172q8-9 16 0" fill="none"/><circle cx="125" cy="186" r="8" fill="${VERMELHO}"/>
    <path d="M96 194q29 30 58 0-29 12-58 0Z" fill="${PAPEL}"/>
    <path d="M78 226l22-12 25 22 25-22 22 12-14 34-20-14-13 22-13-22-20 14Z" fill="${OURO}"/></g>`;

function facaBaralho(c) {
  if (c === 'X') {
    const canto = `<g fill="${VERMELHO}" font-size="25" font-weight="800" text-anchor="middle">${[...'CORINGA'].map((l, k) => `<text x="22" y="${36 + k * 25}">${l}</text>`).join('')}</g>`;
    return `${canto}<g transform="rotate(180 125 175)">${canto}</g><g transform="translate(13 15) scale(0.9 1)">${CORINGA}</g>`;
  }
  const [v, n] = c;
  const canto = `<text x="28" y="53" font-size="50" font-weight="700" text-anchor="middle" fill="${corDoNaipe(n)}">${v}</text>${naipe(n, 28, 80, 0.34)}`;
  let miolo;
  if (v === 'A') miolo = `<circle cx="125" cy="175" r="78" fill="none" stroke="${corDoNaipe(n)}" stroke-opacity="0.160" stroke-width="3"/>${naipe(n, 125, 175, 1.25)}`;
  else if (FIGURAS[v]) miolo = figura(v, n);
  else miolo = MIOLO[v].map(([x, y]) => naipe(n, x, y, 0.62, y > 180 ? 'rotate(180)' : '')).join('');
  return `${canto}<g transform="rotate(180 125 175)">${canto}</g>${miolo}`;
}

// ---------- o baralho do Uno ----------

const PRETO = '#17181d';
const inclinada = 'transform="rotate(28 100 150)"';
// A elipse das quatro cores do coringa, em quatro fatias.
const QUATRO = (cx, cy, rx, ry) =>
  Object.values({ a: CORES.r, b: CORES.b, c: CORES.g, d: CORES.y })
    .map((cor, k) => {
      const [x0, y0] = [[-rx, 0], [0, -ry], [rx, 0], [0, ry]][k];
      const [x1, y1] = [[0, -ry], [rx, 0], [0, ry], [-rx, 0]][k];
      return `<path d="M${cx} ${cy}L${cx + x0} ${cy + y0}A${rx} ${ry} 0 0 1 ${cx + x1} ${cy + y1}Z" fill="${cor}"/>`;
    })
    .join('');
const mini = (x, y, g, cor, k) => `<g transform="translate(${x} ${y}) rotate(${g}) scale(${k})"><rect x="-23" y="-35" width="46" height="70" rx="8" fill="${PAPEL}" stroke="${PRETO}" stroke-width="3"/><rect x="-17" y="-29" width="34" height="58" rx="5" fill="${cor}"/><ellipse rx="10" ry="22" transform="rotate(28)" fill="${PAPEL}" fill-opacity="0.900"/></g>`;
const seta = 'M-46-9H8V-29L46 2 8 33V13H-46Z';
const giro = (cor, k, x, y, t) => `<g transform="translate(${x} ${y}) rotate(-52) scale(${k})" fill="${cor}" stroke="${PRETO}" stroke-width="${t}" stroke-linejoin="round" paint-order="stroke"><path d="${seta}" transform="translate(8 -26)"/><path d="${seta}" transform="translate(-8 26) rotate(180)"/></g>`;
const proibido = (cor, k, x, y, t) => `<g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke-linecap="round"><g stroke="${PRETO}" stroke-width="${22 + t}"><circle r="40"/><path d="M-27 27 27-27"/></g><g stroke="${cor}" stroke-width="20"><circle r="40"/><path d="M-27 27 27-27"/></g></g>`;

function facaUno(c, pintada) {
  const v = valorDe(c);
  const cor = c[0] === 'x' ? (pintada ? CORES[pintada] : PRETO) : CORES[c[0]];
  const sinal = '6' === v || '9' === v ? ` text-decoration="underline"` : '';
  const texto = (t, x, y, tam, tinta, grosso) => `<text x="${x}" y="${y}" font-size="${tam}" font-weight="900" text-anchor="middle" fill="${tinta}" stroke="${PRETO}" stroke-width="${grosso}" stroke-linejoin="round" paint-order="stroke"${sinal}>${t}</text>`;
  let centro;
  let canto;
  if (v === 'P') [centro, canto] = [proibido(cor, 1.15, 100, 150, 9), proibido(PAPEL, 0.33, 36, 42, 14)];
  else if (v === 'I') [centro, canto] = [giro(cor, 1.02, 100, 150, 9), giro(PAPEL, 0.34, 37, 43, 14)];
  else if (v === 'C') [centro, canto] = ['', `<g transform="rotate(28 34 42)">${QUATRO(34, 42, 11, 18)}<ellipse cx="34" cy="42" rx="11" ry="18" fill="none" stroke="${PAPEL}" stroke-width="3"/></g>`];
  else if (v === '+2') [centro, canto] = [mini(80, 172, 14, cor, 1.3) + mini(118, 130, 14, cor, 1.3), texto('+2', 38, 54, 38, PAPEL, 7)];
  else if (v === '+4') [centro, canto] = [mini(66, 190, 14, CORES.g, 1.15) + mini(88, 126, 14, CORES.b, 1.15) + mini(112, 178, 14, CORES.r, 1.15) + mini(132, 112, 14, CORES.y, 1.15), texto('+4', 38, 54, 38, PAPEL, 7)];
  else {
    // O número tem uma sombra dura para o lado, como nas cartas impressas.
    const n = (x, y, tinta, g) => texto(v, x, y, 158, tinta, g);
    [centro, canto] = [`<g transform="translate(100 150) skewX(-8) translate(-100 -150)">${n(94, 211, PRETO, 12)}${n(101, 205, cor, 10)}</g>`, texto(v, 32, 55, 46, PAPEL, 8)];
  }
  const elipse = v === 'C' ? `<g ${inclinada}>${QUATRO(100, 150, 68, 122)}<ellipse cx="100" cy="150" rx="68" ry="122" fill="none" stroke="${PAPEL}" stroke-width="7"/></g>` : `<ellipse cx="100" cy="150" rx="70" ry="124" ${inclinada} fill="${PAPEL}"/>`;
  return `<rect x="9" y="9" width="182" height="282" rx="15" fill="${cor}"/>${elipse}${centro}${canto}<g transform="rotate(180 100 150)">${canto}</g>`;
}
const VERSO_UNO = `<rect x="9" y="9" width="182" height="282" rx="15" fill="${PRETO}"/><ellipse cx="100" cy="150" rx="70" ry="124" ${inclinada} fill="${CORES.r}"/>
  <g transform="rotate(-24 100 150)" font-size="74" font-weight="900" text-anchor="middle" stroke-linejoin="round" paint-order="stroke"><text x="95" y="180" fill="${PRETO}" stroke="${PRETO}" stroke-width="13">UNO</text><text x="100" y="175" fill="#ffd13a" stroke="${PRETO}" stroke-width="9">UNO</text></g>`;

// ---------- as cartas prontas ----------

const pronta = new Map(); // cada desenho é montado uma vez só
const guardar = (chave, faz) => pronta.get(chave) || (pronta.set(chave, faz()), pronta.get(chave));

export const cartaUno = (c, pintada = '', classe = '') =>
  `<span class="ct ct-uno ${classe}">${guardar(`u${c}${pintada}`, () => `<svg viewBox="0 0 200 300" aria-hidden="true">${facaUno(c, pintada)}</svg>`)}</span>`;
export const versoUno = (classe = '') => `<span class="ct ct-uno ${classe}">${guardar('uverso', () => `<svg viewBox="0 0 200 300" aria-hidden="true">${VERSO_UNO}</svg>`)}</span>`;
export const carta = (c, classe = '') => `<span class="ct ct-fr ${classe}">${guardar(`b${c}`, () => `<svg viewBox="0 0 250 350" aria-hidden="true">${facaBaralho(c)}</svg>`)}</span>`;
export const verso = (classe = '') => `<span class="ct ct-fr ct-verso ${classe}"><i></i></span>`;

// ---------- a mesa ----------

// Onde senta cada um, em volta da mesa, contando a partir da esquerda: [x%, y%, para onde o leque aponta].
// O último lugar é sempre o de baixo, o de quem está olhando.
const EM_VOLTA = {
  1: [],
  2: [[50, 0, 0]],
  3: [[20, 4, -18], [80, 4, 18]],
  4: [[2, 50, -90], [50, 0, 0], [98, 50, 90]],
  5: [[3, 62, -78], [25, 2, -12], [75, 2, 12], [97, 62, 78]],
  6: [[3, 64, -78], [18, 6, -24], [50, 0, 0], [82, 6, 24], [97, 64, 78]],
};

// Diz o lugar de cada cadeira: { i: [x, y, ângulo] }. quais: as cadeiras que aparecem, na ordem do jogo.
// aoContrario: o próximo a jogar fica à direita (como no truco), e não à esquerda.
export function emVolta(quais, eu, aoContrario = false) {
  const base = quais.includes(eu) ? eu : quais[0];
  const k = quais.indexOf(base);
  const outros = [...quais.slice(k + 1), ...quais.slice(0, k)];
  if (aoContrario) outros.reverse();
  const l = {};
  outros.forEach((i, j) => (l[i] = EM_VOLTA[quais.length][j]));
  if (base !== undefined) l[base] = [50, 100, 180];
  return l;
}

// Em que lado da mesa fica um lugar.
export const ladoDaMesa = ([x, y]) => (x < 12 ? 'esq' : x > 88 ? 'dir' : y > 90 ? 'baixo' : 'cima');

const PINGUIM = (cor) => `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3c9 0 14 7 14 17v20H6V20C6 10 11 3 20 3Z" fill="#26303f"/><path d="M20 13c3-4 11-2 11 6 0 7-3 9-3 21H12c0-12-3-14-3-21 0-8 8-10 11-6Z" fill="#f7f5ee"/><circle cx="15.500" cy="18" r="2" fill="#1b1b22"/><circle cx="24.500" cy="18" r="2" fill="#1b1b22"/><path d="M16.500 22h7L20 27Z" fill="#f2a03c"/><path d="M8 31c8 4 16 4 24 0v6c-8 4-16 4-24 0Z" fill="${limpo(cor)}"/></svg>`;

// A plaquinha de quem está sentado: a foto (ou o pinguim), o nome e o que mais o jogo quiser mostrar.
// leque: quantas cartas a pessoa tem na mão, viradas para baixo. costas: o desenho do verso.
export function lugar({ i, p, onde, eu = false, vez = false, classe = '', leque = 0, costas = verso, conta = '', extra = '', foto = '', vago = 'Sentar' }) {
  const [x, y, ang] = onde;
  const estilo = `--x:${x}%;--y:${y}%;--ang:${ang}deg;--c:${limpo(p?.cor || 'var(--panel-3)')}`;
  const lado = ladoDaMesa(onde);
  if (!p) return `<button type="button" class="mc-lugar livre ${classe}" data-i="${i}" data-lado="${lado}" data-senta="${i}" style="${estilo}"><span class="mc-placa"><i class="mc-foto">+</i><span>${vago}</span></span></button>`;
  const n = Math.min(leque, 9);
  const cartas = n ? `<span class="mc-leque" style="--n:${n}" aria-hidden="true">${[...Array(n)].map((_, k) => `<span style="--k:${k - (n - 1) / 2}">${costas()}</span>`).join('')}</span>` : '';
  const cara = p.pinguim ? PINGUIM(p.cor) : foto ? '' : limpo([...String(p.nome).trim()][0]?.toUpperCase() || '');
  const fundo = foto ? ` style="background-image:url(&quot;${limpo(foto)}&quot;)"` : '';
  return `<div class="mc-lugar ${vez ? 'vez' : ''} ${eu ? 'eu' : ''} ${classe}" data-i="${i}" data-lado="${lado}" style="${estilo}">${cartas}<span class="mc-placa"><i class="mc-foto"${fundo}>${cara}</i><span>${limpo(eu ? 'Você' : p.nome)}</span>${conta === '' ? '' : `<b>${conta}</b>`}</span>${extra}</div>`;
}

export const fotoDe = (casa, p) => (p && !p.pinguim && casa.gente().find((g) => g.id === p.id)?.avatar) || '';

// O leque da minha mão. cartas: [{ html, classe, nome, pode }].
export const minhaMao = (cartas) => {
  const n = cartas.length;
  return cartas
    .map(({ html, classe = '', nome, pode = false }, k) => `<button type="button" class="${classe} ${pode ? 'boa' : ''}" data-k="${k}" style="--k:${k - (n - 1) / 2}" aria-label="${limpo(nome)}${pode ? ', pode jogar' : ''}" ${pode ? '' : 'aria-disabled="true"'}>${html}</button>`)
    .join('');
};

// Uma carta sai de um elemento e chega em outro. alvo: some enquanto a carta voa e aparece quando ela pousa.
export function voar(painel, html, de, para, { w = 80, wDe = w * 0.6, gira = 0, dura = 300, atraso = 0, alvo = null, vezes = 1 } = {}) {
  if (!de || !para || semPressa()) return;
  const [a, b, base] = [de, para, painel].map((x) => x.getBoundingClientRect());
  if (!a.width || !b.width) return;
  const x = document.createElement('div');
  x.className = 'mc-voa';
  x.innerHTML = html;
  x.style.setProperty('--w', `${w}px`);
  Object.assign(x.style, { left: `${b.left + b.width / 2 - base.left}px`, top: `${b.top + b.height / 2 - base.top}px` });
  painel.append(x);
  if (alvo) alvo.style.opacity = 0;
  const longe = `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px)`;
  const fim = () => {
    x.remove();
    if (alvo) alvo.style.opacity = '';
  };
  const v = x.animate(
    [
      { transform: `translate(-50%, -50%) ${longe} rotate(${gira - 40}deg) scale(${wDe / w})` },
      { transform: `translate(-50%, -50%) rotate(${gira}deg) scale(1.060)`, offset: 0.86 },
      { transform: `translate(-50%, -50%) rotate(${gira}deg)` },
    ],
    { duration: dura, delay: atraso, fill: 'backwards', easing: 'cubic-bezier(.25,.75,.3,1)', iterations: vezes },
  );
  v.onfinish = fim;
  v.oncancel = fim;
}

// Um grito em cima de alguém: "UNO!", "TRUCO!", "Mentiroso!". Fica na mesa, e não na cadeira, porque a
// cadeira é redesenhada a cada jogada.
export function gritar(painel, i, texto, classe = '') {
  const quem = painel.querySelector(`.mc-lugares [data-i="${i}"]`);
  if (!quem) return;
  painel.querySelector(`.mc-grito[data-de="${i}"]`)?.remove();
  const x = document.createElement('span');
  x.className = `mc-grito ${classe}`;
  x.dataset.de = i;
  x.dataset.lado = quem.dataset.lado;
  x.style.setProperty('--x', quem.style.getPropertyValue('--x'));
  x.style.setProperty('--y', quem.style.getPropertyValue('--y'));
  x.textContent = texto;
  painel.querySelector('.mc-mesa').append(x);
  setTimeout(() => x.remove(), 1700);
}

// Um giro pequeno e sempre igual para a mesma carta: a pilha fica bagunçada, mas não treme a cada jogada.
export const torto = (n, forca = 14) => (((n * 7919) % 101) / 100 - 0.5) * 2 * forca;
