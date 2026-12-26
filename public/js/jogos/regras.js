// O que o app e o servidor precisam calcular igual: a ordem dos cômodos da casa, por onde se entra
// neles e a física da bola do quintal. Só contas, sem página nem rede (o servidor importa este arquivo).

// Cada cômodo tem até três jogos (o Cinema, nenhum: é só para filme); a ordem é a de quem mora ao lado de quem.
export const COMODOS = [
  { id: 'quarto', nome: 'Quarto', icone: 'bed', jogos: ['quatro', 'uno', 'ludo'] },
  { id: 'biblioteca', nome: 'Biblioteca', icone: 'books', jogos: ['stop', 'letras', 'xadrez'] },
  { id: 'atelie', nome: 'Ateliê', icone: 'brush', jogos: ['rabisco', 'tinta', 'telefone'] },
  { id: 'cozinha', nome: 'Cozinha', icone: 'pot', jogos: ['xtudo', 'cobrinha', 'domino'] },
  { id: 'sala', nome: 'Sala', icone: 'sofa', jogos: ['invasores', 'damas', 'mentiroso'] },
  { id: 'cinema', nome: 'Cinema', icone: 'film', jogos: [] },
  { id: 'salao', nome: 'Salão', icone: 'bola8', jogos: ['sinuca', 'sintonia', 'quemsou'] },
  { id: 'estudio', nome: 'Estúdio', icone: 'music', jogos: ['batucada', 'rastro', 'impostor'] },
  { id: 'quintal', nome: 'Quintal', icone: 'ball', jogos: ['gol', 'golfe', 'truco'] },
];
export const JOGOS = {
  quatro: 'Quatro em linha', stop: 'STOP', letras: 'Cinco letras', rabisco: 'Rabisco', xtudo: 'X-tudo', invasores: 'Invasores', batucada: 'Batucada', gol: 'Golzinho',
  uno: 'Uno', ludo: 'Ludo', xadrez: 'Xadrez', damas: 'Damas', tinta: 'Guerra de tinta', cobrinha: 'Cobrinha', rastro: 'Rastro', golfe: 'Minigolfe', truco: 'Truco', mentiroso: 'Mentiroso', sinuca: 'Sinuca',
  sintonia: 'Sintonia', quemsou: 'Quem sou eu?', telefone: 'Telefone sem fio', domino: 'Dominó', impostor: 'Impostor',
};
// Quantas pessoas jogam ao mesmo tempo. Sem limite: todo o cômodo joga junto.
// Nos de cadeira, os pinguins completam quando falta gente.
const CABEM = { quatro: '1 a 4', xtudo: '1 a 4', invasores: '1 a 4', xadrez: '2', damas: '2', ludo: '4', tinta: '4', uno: '2 a 6', cobrinha: '2 a 6', rastro: '2 a 6', golfe: '1 a 6', truco: '2 ou 4', mentiroso: '2 a 4', sinuca: '2 a 4', sintonia: '2 ou mais', quemsou: '2 a 8', telefone: '3 a 8', domino: '2 a 4', impostor: '3 ou mais' };
// Outros jeitos de jogar um jogo que já existe: na aba Jogos eles aparecem ao lado dele e abrem direto.
export const JEITOS = { dueto: { nome: 'Dueto', jogo: 'letras', modo: 2 }, quarteto: { nome: 'Quarteto', jogo: 'letras', modo: 4 } };
// Cinco letras: quantos chutes para cada quantidade de palavras (os mesmos do Termo, do Dueto e do Quarteto).
export const LETRAS = { 1: 6, 2: 7, 4: 9 };
export const cabem = (jogo) => CABEM[jogo] || '1 ou mais';
export const jogosDe = (comodo) => comodoDe(comodo)?.jogos || [];
export const ENTRADA = 'sala'; // quem chega na casa aparece aqui
export const indiceDe = (id) => COMODOS.findIndex((c) => c.id === id);
export const comodoDe = (id) => COMODOS[indiceDe(id)] || null;

// O chão de todo cômodo tem o mesmo tamanho, e a frente do meio fica livre para quem chega.
export const CHAO = { x: 5.2, z: 4.2 };
export const PORTA = { x: 5.05, z: -2.3, meia: 0.72 };
const CHEGADAS = [[0, 2.5], [-1.4, 2.7], [1.4, 2.7], [-0.7, 3.4], [0.8, 3.4], [-2.2, 3.4], [2.2, 3.5], [0, 1.8], [-1.5, 3.9], [1.6, 3.9], [-0.1, 4], [-2.6, 2.6]];

// O primeiro lugar livre para quem entra num cômodo. ocupados: [{ x, z }] de quem já está lá.
export function lugarDeChegada(ocupados) {
  const livre = CHEGADAS.find(([x, z]) => ocupados.every((o) => Math.hypot(o.x - x, o.z - z) > 0.7));
  const [x, z] = livre || CHEGADAS[Math.floor(Math.random() * CHEGADAS.length)];
  return { x, z, seat: -1 };
}

// ---------- a bola do quintal ----------
// Cada chute é { x, z, vx, vz, vy, t } e o resto é conta: todo app chega no mesmo lugar sem ninguém
// ficar mandando a posição da bola pela rede. As paredes devolvem; o atrito vai parando.

export const CAMPO = { x: 4.95, z0: -3.2, z1: 4.05, gol: { z: 0.9, meia: 1.05, alto: 1.35 } };
export const BOLA = { r: 0.24, max: 11.5 };
const ATRITO = 0.95;
const GRAVIDADE = 13;

const dobrar = (v, a, b) => {
  const n = b - a;
  const u = (((v - a) % (2 * n)) + 2 * n) % (2 * n);
  return a + (u < n ? u : 2 * n - u);
};

function altura(vy, t) {
  let v = vy;
  let resta = t;
  for (let i = 0; i < 5 && v > 0.6; i++) {
    const voo = (2 * v) / GRAVIDADE;
    if (resta < voo) return v * resta - (GRAVIDADE * resta * resta) / 2;
    resta -= voo;
    v *= 0.52;
  }
  return 0;
}

// Onde a bola está t segundos depois do chute, e com que velocidade.
export function bolaEm(c, t) {
  t = Math.max(0, t);
  const resto = Math.exp(-ATRITO * t);
  const anda = (1 - resto) / ATRITO;
  const g = golDe(c);
  if (g && t >= g.t) {
    // Entrou: fica balançando na rede.
    const dentro = Math.min(1, (t - g.t) * 5);
    return { x: Math.sign(g.lado) * (CAMPO.x + 0.12 * dentro), z: g.z, y: g.y * (1 - dentro), v: 0, vx: 0, vz: 0, gol: true, anda: g.anda };
  }
  const x = dobrar(c.x + c.vx * anda, -CAMPO.x, CAMPO.x);
  const z = dobrar(c.z + c.vz * anda, CAMPO.z0, CAMPO.z1);
  const e = 0.01;
  const vx = (dobrar(c.x + c.vx * (anda + e), -CAMPO.x, CAMPO.x) - x) / e * resto;
  const vz = (dobrar(c.z + c.vz * (anda + e), CAMPO.z0, CAMPO.z1) - z) / e * resto;
  return { x, z, y: altura(c.vy || 0, t), v: Math.hypot(c.vx, c.vz) * resto, vx, vz, gol: false, anda };
}

// O chute entra? Devolve { t, lado: -1 | 1, z, y } da primeira vez que a bola cruza uma das linhas dentro do gol.
export function golDe(c) {
  if (c.cache !== undefined) return c.cache;
  let achou = null;
  const alcance = Math.abs(c.vx) / ATRITO; // o quanto ela anda em x até parar
  const s = Math.sign(c.vx);
  if (s) {
    for (let k = 0; k < 6; k++) {
      const d = s > 0 ? CAMPO.x - c.x + k * 2 * CAMPO.x : c.x + CAMPO.x + k * 2 * CAMPO.x;
      if (d >= alcance) break;
      const anda = Math.max(0, d) / Math.abs(c.vx);
      const t = -Math.log(1 - anda * ATRITO) / ATRITO;
      const z = dobrar(c.z + c.vz * anda, CAMPO.z0, CAMPO.z1);
      const y = altura(c.vy || 0, t);
      if (Math.abs(z - CAMPO.gol.z) < CAMPO.gol.meia - BOLA.r * 0.5 && y < CAMPO.gol.alto) {
        achou = { t, lado: k % 2 ? -s : s, z, y, anda };
        break;
      }
    }
  }
  Object.defineProperty(c, 'cache', { value: achou, enumerable: false, configurable: true });
  return achou;
}

// ---------- quatro em linha ----------
// O tabuleiro é um texto com uma letra por casa ('0' vazia, '1' a '4' a peça de cada lugar), linha 0
// embaixo. Com três ou quatro pessoas ele cresce.

export const FICHAS = ['#ff5d52', '#ffc83d', '#3ecf8e', '#ff8fd0'];
export const tabuleiroPara = (n) => (n > 2 ? { cols: 9, lins: 8, tab: '0'.repeat(72) } : { cols: 7, lins: 6, tab: '0'.repeat(42) });

export function cair(tab, col, peca, cols = 7, lins = 6) {
  for (let l = 0; l < lins; l++) {
    const i = l * cols + col;
    if (tab[i] === '0') return { tab: tab.slice(0, i) + peca + tab.slice(i + 1), i };
  }
  return null;
}

export function linhaDe4(tab, cols = 7, lins = 6) {
  for (let l = 0; l < lins; l++) {
    for (let c = 0; c < cols; c++) {
      const p = tab[l * cols + c];
      if (p === '0') continue;
      for (const [dl, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        if (l + dl * 3 >= lins || c + dc * 3 >= cols || c + dc * 3 < 0) continue;
        const casas = [0, 1, 2, 3].map((k) => (l + dl * k) * cols + c + dc * k);
        if (casas.every((i) => tab[i] === p)) return casas;
      }
    }
  }
  return null;
}

// ---------- o fliperama ----------
// O tamanho da tela e onde ficam os bichos e as almofadas (os muros), em pontinhos.

const almofadas = [];
for (let m = 0; m < 4; m++) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) if (!(j === 2 && (i === 2 || i === 3))) almofadas.push([26 + m * 48 + i * 4, 202 + j * 4, m]);
export const ARENA = { largura: 220, altura: 264, cols: 8, filas: 5, tipos: [0, 1, 1, 2, 2], pontos: [30, 20, 10], x0: 18, y0: 34, dx: 21, dy: 16, chinelo: 235, muros: almofadas };

// ---------- a batucada ----------

export const PASSOS = 16;
export const INSTRUMENTOS = [
  { id: 'surdo', nome: 'Surdo', cor: '#ff6b5e' },
  { id: 'caixa', nome: 'Caixa', cor: '#ffc04a' },
  { id: 'chocalho', nome: 'Chocalho', cor: '#f4e6b0' },
  { id: 'tamborim', nome: 'Tamborim', cor: '#6edc9c' },
  { id: 'agogo', nome: 'Agogô', cor: '#5aa9ff' },
  { id: 'cuica', nome: 'Cuíca', cor: '#c58bff' },
  { id: 'baixo', nome: 'Baixo', cor: '#ff8fc7' },
  { id: 'teclado', nome: 'Teclado', cor: '#7fe3e0' },
];

// ---------- o STOP ----------

export const TEMAS_STOP = {
  nome: 'Nome', animal: 'Animal', comida: 'Comida ou bebida', fruta: 'Fruta', cor: 'Cor', lugar: 'Cidade, estado ou país', objeto: 'Objeto', profissao: 'Profissão',
  filme: 'Filme ou série', jogo: 'Jogo', musica: 'Cantor ou banda', marca: 'Marca', corpo: 'Parte do corpo', sogra: 'Minha sogra é',
};
const ARTIGOS = /^(o|a|os|as|um|uma|the) +(?=\S)/;
export const semEnfeite = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim();
export const semArtigo = (t) => semEnfeite(t).replace(ARTIGOS, '');
// Vale começar com artigo: "O Rei Leão" serve para O e para R.
export const comecaCom = (texto, letra) => {
  const x = semEnfeite(texto);
  const l = letra.toLowerCase();
  return x.length > 1 && (x[0] === l || semArtigo(x)[0] === l);
};

// ---------- o X-tudo ----------
// chapa: precisa fritar antes. lado: vai na bandeja, a qualquer hora.

export const INGREDIENTES = {
  pao: { nome: 'Pão' }, carne: { nome: 'Hambúrguer', chapa: true }, queijo: { nome: 'Queijo' }, alface: { nome: 'Alface' }, tomate: { nome: 'Tomate' },
  fritas: { nome: 'Fritas', lado: true }, ovo: { nome: 'Ovo', chapa: true }, guarana: { nome: 'Guaraná', lado: true }, bacon: { nome: 'Bacon', chapa: true },
  cebola: { nome: 'Cebola' }, palha: { nome: 'Batata palha' }, molho: { nome: 'Molho' }, suco: { nome: 'Suco', lado: true }, picles: { nome: 'Picles' },
};
export const CHAPA = { lugares: 4, pronto: 3000, queima: 8500 };

// ---------- ludo ----------
// Cada peça guarda quantas casas já andou: -1 na base, 0 a 50 na rua, 51 a 55 na reta final e 56 chegou.

export const LUDO = { fim: 56, seguras: [0, 8, 13, 21, 26, 34, 39, 47], cores: ['#35a862', '#f2b91f', '#3478e0', '#e5484d'] };
// Em que casa da rua (0 a 51, contando da saída do verde) a peça do lugar i está; null fora da rua.
export const naRua = (i, p) => (p >= 0 && p <= 50 ? (p + 13 * i) % 52 : null);

// ---------- dominó ----------
// Uma pedra são dois números: '63'. Na mesa elas ficam numa fileira só, da esquerda para a direita, já viradas do
// jeito que encostam: o segundo número de uma é o primeiro da seguinte. Lado 0 é a ponta esquerda, e 1, a direita.

export const PEDRAS = [0, 1, 2, 3, 4, 5, 6].flatMap((a) => Array.from({ length: a + 1 }, (_, b) => `${a}${b}`));
export const pontosDa = (p) => Number(p[0]) + Number(p[1]);
export const ehCarroca = (p) => p[0] === p[1];
// Como a pedra fica se entrar deste lado (virada, se precisar), ou null se não encaixa.
export function encaixa(linha, p, lado) {
  if (!linha.length) return p;
  const virada = p[1] + p[0];
  const ponta = lado ? linha[linha.length - 1][1] : linha[0][0];
  const encosta = lado ? 0 : 1; // o número que toca na fileira
  return p[encosta] === ponta ? p : virada[encosta] === ponta ? virada : null;
}
export const ladosDa = (linha, p) => (linha.length ? [0, 1].filter((l) => encaixa(linha, p, l)) : [1]);

// ---------- o impostor ----------

export const IMPOSTOR = { min: 3, max: 16, falar: 40_000, votar: 90_000, palpite: 25_000, voltas: [1, 2, 3], dica: 40 };

// ---------- as arenas: cobrinha, guerra de tinta e rastro ----------

export const LADOS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // cima, direita, baixo, esquerda
export const CORES_ARENA = ['#ff5d52', '#3f9bff', '#ffc83d', '#3ecf8e', '#c58bff', '#ff8fd0'];
// vale: quanto rende cada fruta (morango, banana, uva, kiwi, melancia e migalha). bote: derrubar alguém.
export const COBRA = { cols: 32, lins: 20, tique: 125, dura: 120_000, vale: [1, 1, 1, 1, 4, 1], bote: 5 };
export const RASTRO = { largura: 480, altura: 300, raio: 2, vel: 66, giro: 2.9, tique: 1000 / 30, efeito: 3500 };

const [TC, TL] = [28, 17];
const moveis = [];
for (const [c0, l0, w, h] of [[6, 4, 3, 1], [19, 4, 3, 1], [6, 12, 3, 1], [19, 12, 3, 1], [12, 7, 1, 3], [15, 7, 1, 3], [3, 7, 1, 3], [24, 7, 1, 3]]) for (let l = 0; l < h; l++) for (let c = 0; c < w; c++) moveis.push((l0 + l) * TC + c0 + c);
export const TINTA = { cols: TC, lins: TL, tique: 130, dura: 75_000, efeito: 5000, muros: moveis, saidas: [[1, 1, 1], [TC - 2, 1, 3], [1, TL - 2, 1], [TC - 2, TL - 2, 3]] };

// ---------- sintonia, quem sou eu e telefone sem fio: os tempos (em ms) e os tamanhos ----------

// faixas: [meia largura no mostrador de 0 a 100, pontos], da mais larga para a mais estreita.
export const SINTONIA = { rodadas: 8, pista: 75_000, ajuste: 120_000, revelada: 12_000, faixas: [[13, 2], [8, 3], [3, 4]] };
export const pontosSintonia = (alvo, pos) => SINTONIA.faixas.findLast(([meia]) => Math.abs(alvo - pos) <= meia)?.[1] || 0;
export const QUEMSOU = { max: 8, escrever: 60_000, vez: 75_000, resto: 8000 };
export const TELEFONE = { min: 3, max: 8, letras: 80, frase: 60_000, desenho: 90_000, descricao: 50_000 };
