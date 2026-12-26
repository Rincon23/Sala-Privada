// O baralho do Uno em SVG, com as cartas de todas as versões. Cada carta cabe em 200 x 300.
import { CORES, coringa, valorDe } from './uno-regras.js';

const PAPEL = '#fffaf0';
const PRETO = '#17181d';
const NOITE = '#23242e'; // o papel do lado escuro do Flip
const inclinada = 'transform="rotate(28 100 150)"';

// Um círculo (ou elipse) das quatro cores, em quatro fatias.
const quatro = (cores, cx, cy, rx, ry) =>
  [cores[0], cores[3], cores[2], cores[1]]
    .map((cor, k) => {
      const [x0, y0] = [[-rx, 0], [0, -ry], [rx, 0], [0, ry]][k];
      const [x1, y1] = [[0, -ry], [rx, 0], [0, ry], [-rx, 0]][k];
      return `<path d="M${cx} ${cy}L${cx + x0} ${cy + y0}A${rx} ${ry} 0 0 1 ${cx + x1} ${cy + y1}Z" fill="${CORES[cor]}"/>`;
    })
    .join('');
const mini = (x, y, g, cor, k, papel = PAPEL) => `<g transform="translate(${x} ${y}) rotate(${g}) scale(${k})"><rect x="-23" y="-35" width="46" height="70" rx="8" fill="${papel}" stroke="${PRETO}" stroke-width="3"/><rect x="-17" y="-29" width="34" height="58" rx="5" fill="${cor}"/><ellipse rx="10" ry="22" transform="rotate(28)" fill="${papel}" fill-opacity="0.900"/></g>`;
const SETA = 'M-46-9H8V-29L46 2 8 33V13H-46Z';
const setas = (cor, k, x, y, t, g = -52) => `<g transform="translate(${x} ${y}) rotate(${g}) scale(${k})" fill="${cor}" stroke="${PRETO}" stroke-width="${t}" stroke-linejoin="round" paint-order="stroke"><path d="${SETA}" transform="translate(8 -26)"/><path d="${SETA}" transform="translate(-8 26) rotate(180)"/></g>`;
const proibido = (cor, k, x, y, t) => `<g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke-linecap="round"><g stroke="${PRETO}" stroke-width="${22 + t}"><circle r="40"/><path d="M-27 27 27-27"/></g><g stroke="${cor}" stroke-width="20"><circle r="40"/><path d="M-27 27 27-27"/></g></g>`;
const texto = (t, x, y, tam, tinta, grosso, extra = '') => `<text x="${x}" y="${y}" font-size="${tam}" font-weight="900" text-anchor="middle" fill="${tinta}" stroke="${PRETO}" stroke-width="${grosso}" stroke-linejoin="round" paint-order="stroke"${extra}>${t}</text>`;
const traco = `stroke="${PRETO}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`;
// A mão: dedos são linhas grossas com contorno. dedos: [x de baixo, y de baixo, x de cima, y de cima].
const maozinha = (cor, dedos, g = 0) => {
  const d = dedos.map(([x, y, a, b]) => `M${x} ${y}L${a} ${b}`).join('');
  return `<g transform="translate(100 158) rotate(${g}) scale(1.250)" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="${PRETO}" stroke-width="25"/><rect x="-32" y="-8" width="64" height="54" rx="20" fill="${cor}" ${traco}/><path d="${d}" stroke="${cor}" stroke-width="16"/></g>`;
};
const TAPA = [[-24, 4, -30, -40], [-8, 0, -10, -54], [8, 0, 11, -52], [24, 4, 32, -38], [-26, 28, -52, 6]];
const DEDO = [[-22, 0, -22, -62], [-3, 0, -3, -14], [13, 0, 13, -12], [26, 6, 26, -4], [-26, 32, -44, 14]];
const pequeno = (centro) => `<g transform="translate(37 44) scale(0.300) translate(-100 -150)">${centro}</g>`;
const espiral = (x, y, k, cor, t) => {
  let d = 'M0 0';
  for (let a = 0.4; a < 15; a += 0.4) d += `L${(a * 3 * Math.cos(a)).toFixed(1)} ${(a * 3 * Math.sin(a)).toFixed(1)}`;
  return `<path d="${d}" transform="translate(${x} ${y}) scale(${k})" fill="none" stroke="${cor}" stroke-width="${t}" stroke-linecap="round" stroke-linejoin="round"/>`;
};
const estrela = (x, y, fora, dentro, n, cor) => `<path d="M${[...Array(n * 2)].map((_, k) => `${(x + Math.sin((k * Math.PI) / n) * (k % 2 ? dentro : fora)).toFixed(1)} ${(y - Math.cos((k * Math.PI) / n) * (k % 2 ? dentro : fora)).toFixed(1)}`).join('L')}Z" fill="${cor}" ${traco}/>`;
const botao = (y, k) => `<g transform="translate(100 ${y}) scale(${k})"><path d="M-56 12v16c0 34 112 34 112 0V12Z" fill="#3b3e4c" ${traco}/><ellipse cy="12" rx="56" ry="25" fill="#565a6c" ${traco}/><path d="M-36 8v-14c0-32 72-32 72 0V8c0 20-72 20-72 0Z" fill="#e5484d" ${traco}/><path d="M-22-16c6-8 20-10 28-9" fill="none" stroke="#fff" stroke-opacity="0.700" stroke-width="6" stroke-linecap="round"/></g>`;
const gota = (x, y, k) => `<path d="M0-54C20-22 36 0 36 20A36 36 0 1 1-36 20C-36 0-20-22 0-54Z" transform="translate(${x} ${y}) scale(${k})" fill="#4aa8ee" ${traco}/>`;
const pessoa = (x, y, k, cor) => `<g transform="translate(${x} ${y}) scale(${k})" fill="${cor}" ${traco}><path d="M-34 52c0-32 14-46 34-46s34 14 34 46Z"/><circle cy="-18" r="21"/></g>`;

// Umas cartinhas espalhadas: cores, uma para cada.
const PONTOS = { 1: [[100, 150]], 2: [[80, 172], [118, 130]], 4: [[66, 190], [88, 126], [112, 178], [132, 112]], 5: [[60, 176], [82, 120], [102, 192], [122, 134], [142, 100]] };
const cartinhas = (cores) => PONTOS[cores.length].map(([x, y], k) => mini(x, y, 14, cores[k], { 1: 1.7, 2: 1.3 }[cores.length] || 1.1)).join('');

// O miolo de cada valor. Recebe a cor da carta e as quatro cores do lado. canto: um texto para os cantos; sem ele,
// o canto é o próprio miolo, pequenininho.
const MIOLOS = {
  '+1': (cor) => [cartinhas([cor]), '+1'],
  '+2': (cor, [, y, , b], sem) => [cartinhas(sem ? [CORES[b], CORES[y]] : [cor, cor]), '+2'],
  '+4': (cor, [r, y, g, b], sem) => [cartinhas(sem ? [CORES[g], CORES[b], CORES[r], CORES[y]] : [cor, cor, cor, cor]), '+4'],
  '+5': (cor) => [cartinhas(Array(5).fill(cor)), '+5'],
  '+6': (_, [r, y, g, b]) => [cartinhas([r, y, g, b, r].map((c) => CORES[c])) + texto('+6', 98, 188, 104, '#ffd13a', 15), '+6'],
  '+10': (_, [r, y, g, b]) => [cartinhas([b, r, y, g, b].map((c) => CORES[c])) + texto('+10', 97, 180, 82, '#ff6a5c', 14), '+10'],
  'I+4': (_, [r]) => [setas(CORES[r], 0.8, 100, 112, 11) + texto('+4', 100, 232, 82, '#ffd13a', 13), '+4'],
  '+C': (_, cores) => [mini(76, 178, -10, CORES[cores[1]], 1.25) + mini(98, 168, 4, CORES[cores[0]], 1.25) + `${quatro(cores, 126, 122, 36, 36)}<circle cx="126" cy="122" r="36" fill="none" ${traco}/>` + texto('?', 126, 138, 46, '#fff', 8), '+?'],
  '+2+2': (_, [r, , , b]) => [mini(70, 172, -8, CORES[r], 1.25) + mini(130, 128, 8, CORES[b], 1.25) + texto('+2', 68, 188, 50, '#fff', 11) + texto('+2', 132, 146, 50, '#fff', 11), '+2'],
  P: (cor, [r], sem) => [proibido(sem ? CORES[r] : cor, 1.15, 100, 150, 9), proibido(PAPEL, 0.33, 36, 42, 14)],
  PP: (_, [r]) => [proibido(CORES[r], 0.8, 76, 122, 11) + proibido(CORES[r], 0.8, 124, 182, 11), proibido(PAPEL, 0.26, 28, 34, 16) + proibido(PAPEL, 0.26, 43, 53, 16)],
  T: (cor) => [proibido(cor, 0.68, 100, 92, 13) + proibido(cor, 0.68, 68, 164, 13) + proibido(cor, 0.68, 132, 200, 13), proibido(PAPEL, 0.22, 36, 28, 18) + proibido(PAPEL, 0.22, 26, 52, 18) + proibido(PAPEL, 0.22, 47, 52, 18)],
  I: (cor, [, , , b], sem) => [setas(sem ? CORES[b] : cor, 1.02, 100, 150, 9), setas(PAPEL, 0.34, 37, 43, 14)],
  D: (cor) => [mini(58, 162, -20, cor, 1.2) + mini(142, 162, 20, cor, 1.2) + mini(100, 146, 0, cor, 1.35) + `<path d="M100 196v28M84 212l16 18 16-18" fill="none" stroke="${PRETO}" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/><path d="M100 196v28M84 212l16 18 16-18" fill="none" stroke="#ffd13a" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`],
  D2: (cor) => [mini(78, 158, -10, cor, 1.4) + mini(120, 146, 10, cor, 1.4), '−2'],
  V: (cor) => [mini(74, 128, -16, cor, 1.4) + mini(126, 172, -16, '#e8479b', 1.4, '#0c0d12') + setas('#ffd13a', 0.42, 100, 150, 16, -40)],
  H: (cor, [r, , , b], sem) => [mini(64, 108, -12, sem ? CORES[r] : cor, 1.05) + mini(136, 192, -12, sem ? CORES[b] : cor, 1.05) + setas('#ffd13a', 0.72, 100, 150, 13, 0), setas(PAPEL, 0.36, 37, 43, 14, 0)],
  A2: () => [`<g ${traco}><circle cx="100" cy="150" r="58" fill="#e5484d"/><circle cx="100" cy="150" r="39" fill="#fff"/><circle cx="100" cy="150" r="20" fill="#e5484d"/></g>` + texto('+2', 132, 214, 62, '#ffd13a', 12), '+2'],
  R: (_, cores) => [`${quatro(cores, 100, 156, 56, 56)}<circle cx="100" cy="156" r="56" fill="none" ${traco}/><circle cx="100" cy="156" r="13" fill="#fff" ${traco}/><path d="M100 116 84 80h32Z" fill="#ffd13a" ${traco}/>`],
  U1: () => [gota(100, 154, 1.45) + texto('+1', 100, 198, 58, '#fff', 11), '+1'],
  U2: () => [gota(72, 134, 1.02) + gota(122, 172, 1.2) + texto('+2', 122, 212, 50, '#fff', 11), '+2'],
  L2: () => [botao(176, 1.05) + texto('2×', 100, 128, 64, '#ffd13a', 13), '2×'],
  L: () => [estrela(100, 150, 78, 48, 9, '#ffd13a') + botao(152, 0.68)],
  LF: () => [`<path d="M100 72c10 26 44 42 44 84 0 30-20 52-44 52s-44-22-44-52c0-20 10-30 18-44 4 12 10 16 14 18-2-22 2-42 12-58Z" fill="#f07a21" ${traco}/><path d="M100 136c4 14 22 22 22 42 0 16-10 24-22 24s-22-8-22-24c0-18 18-26 22-42Z" fill="#ffd13a"/>`],
  Q: (cor, [r], sem) => [texto('?!', 100, 196, 128, sem ? CORES[r] : cor, 14, ' letter-spacing="-6"'), '?!'],
  B: (cor) => [maozinha(cor, TAPA, 12), pequeno(maozinha(PAPEL, TAPA, 12))],
  M: (cor) => [maozinha(cor, DEDO, 34), pequeno(maozinha(PAPEL, DEDO, 34))],
  W: (_, [r, y, g, b]) => [mini(100, 196, 84, CORES[b], 1.25) + mini(98, 174, 98, CORES[g], 1.25) + mini(103, 150, 86, CORES[y], 1.25) + mini(99, 126, 95, CORES[r], 1.25)],
  E: () => [`<g transform="translate(100 150) rotate(-42)" fill="none" stroke-linecap="round"><g stroke="${PRETO}" stroke-width="27"><rect x="-70" y="-24" width="78" height="48" rx="24"/><rect x="-8" y="-24" width="78" height="48" rx="24"/></g><g stroke-width="14"><rect x="-70" y="-24" width="78" height="48" rx="24" stroke="#ffd13a"/><rect x="-8" y="-24" width="78" height="48" rx="24" stroke="#e8479b"/><path d="M-46-24h30a24 24 0 0 1 22 15" stroke="#ffd13a"/></g></g>`],
  J: (_, [r, , , b]) => [pessoa(72, 164, 0.95, CORES[b]) + pessoa(128, 178, 0.95, CORES[r]) + setas('#ffd13a', 0.36, 100, 98, 16, 0)],
  Z: () => [`<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M136 116a50 50 0 1 0 14 34M140 86v32h-32" stroke="${PRETO}" stroke-width="31"/><path d="M136 116a50 50 0 1 0 14 34M140 86v32h-32" stroke="#35a862" stroke-width="17"/></g>`],
  G: () => [`<g ${traco}><rect x="50" y="146" width="100" height="70" rx="8" fill="#e5484d"/><rect x="42" y="120" width="116" height="32" rx="8" fill="#ff6f73"/><path d="M90 120h20v96H90Z" fill="#ffd13a"/><path d="M100 118c-10-36-50-36-46-14 2 14 28 16 46 14 18 2 44 0 46-14 4-22-36-22-46 14Z" fill="#ffd13a"/></g>`],
};

function face(c, pintada) {
  const v = valorDe(c);
  const escura = 'ktovz'.includes(c[0]);
  const cores = [...(escura ? 'ktov' : 'rygb')];
  const sem = coringa(c);
  const papel = escura ? NOITE : PAPEL;
  const cor = sem ? (pintada ? CORES[pintada] : PRETO) : CORES[c[0]];
  const moldura = (tinta) => `<rect x="9" y="9" width="182" height="282" rx="15" fill="${tinta}"/>`;
  let elipse = `<ellipse cx="100" cy="150" rx="70" ry="124" ${inclinada} fill="${papel}"/>`;
  let centro;
  let canto;
  if (v === 'C') {
    elipse = `<g ${inclinada}>${quatro(cores, 100, 150, 68, 122)}<ellipse cx="100" cy="150" rx="68" ry="122" fill="none" stroke="${papel}" stroke-width="7"/></g>`;
    centro = '';
    canto = `<g transform="rotate(28 34 42)">${quatro(cores, 34, 42, 11, 18)}<ellipse cx="34" cy="42" rx="11" ry="18" fill="none" stroke="${PAPEL}" stroke-width="3"/></g>`;
  } else if (MIOLOS[v]) {
    [centro, canto] = MIOLOS[v](cor, cores, sem);
    if (!canto) canto = pequeno(centro);
    else if (!canto.startsWith('<')) canto = texto(canto, 39, 54, canto.length > 2 ? 30 : 38, PAPEL, 7);
  } else {
    // O número tem uma sombra dura para o lado, como nas cartas impressas.
    const sinal = v === '6' || v === '9' ? ' text-decoration="underline"' : '';
    const n = (x, y, tinta, g) => texto(v, x, y, 158, tinta, g, sinal);
    const marca = c.at(-1);
    const gira = marca === '*' ? `<g opacity="0.550">${espiral(100, 150, 2.05, cor, 5)}</g>` : '';
    const passa = marca === '~' ? setas('#ffd13a', 0.52, 74, 236, 15, 0) : '';
    centro = `${gira}<g transform="translate(100 150) skewX(-8) translate(-100 -150)">${n(94, 211, PRETO, 12)}${n(101, 205, cor, 10)}</g>${passa}`;
    canto = texto(v, 32, 55, 46, PAPEL, 8, sinal) + (marca === '*' ? espiral(32, 80, 0.32, PAPEL, 13) : marca === '~' ? setas('#ffd13a', 0.28, 33, 80, 18, 0) : '');
  }
  return `${moldura(cor)}${elipse}${centro}${canto}<g transform="rotate(180 100 150)">${canto}</g>`;
}

const VERSO = `<rect x="9" y="9" width="182" height="282" rx="15" fill="${PRETO}"/><ellipse cx="100" cy="150" rx="70" ry="124" ${inclinada} fill="${CORES.r}"/>
  <g transform="rotate(-24 100 150)" font-size="74" font-weight="900" text-anchor="middle" stroke-linejoin="round" paint-order="stroke"><text x="95" y="180" fill="${PRETO}" stroke="${PRETO}" stroke-width="13">UNO</text><text x="100" y="175" fill="#ffd13a" stroke="${PRETO}" stroke-width="9">UNO</text></g>`;

const pronta = new Map(); // cada desenho é montado uma vez só
const desenho = (chave, faz) => {
  if (!pronta.has(chave)) pronta.set(chave, `<svg viewBox="0 0 200 300" aria-hidden="true">${faz()}</svg>`);
  return pronta.get(chave);
};

export const cartaUno = (c, pintada = '', classe = '') => `<span class="ct ct-uno ${'ktovz'.includes(c[0]) ? 'ct-noite' : ''} ${classe}">${desenho(c + pintada, () => face(c, pintada))}</span>`;
export const versoUno = (classe = '') => `<span class="ct ct-uno ${classe}">${desenho('verso', () => VERSO)}</span>`;

// O lançador do Attack, que fica no lugar do monte: a fenda por onde as cartas voam e o botão.
export const LANCADOR = `<svg viewBox="0 0 200 300" aria-hidden="true"><path d="M22 292V120C22 44 60 14 100 14s78 30 78 106v172Z" fill="#2b2e3b" stroke="${PRETO}" stroke-width="7" stroke-linejoin="round"/><path d="M40 284V126c0-60 28-86 60-90" fill="none" stroke="#fff" stroke-opacity="0.140" stroke-width="9" stroke-linecap="round"/>
  <rect x="44" y="70" width="112" height="26" rx="13" fill="#08090d"/><rect x="52" y="60" width="96" height="22" rx="5" fill="${PAPEL}"/><rect x="58" y="66" width="84" height="16" fill="${CORES.r}"/><path d="M40 82h120v8a13 13 0 0 1-13 13H53a13 13 0 0 1-13-13Z" fill="#3b3e4c"/>
  <g font-weight="900" text-anchor="middle" stroke-linejoin="round" paint-order="stroke"><text x="100" y="148" font-size="38" fill="#ffd13a" stroke="${PRETO}" stroke-width="8">UNO</text></g>${botao(218, 1.02)}</svg>`;
