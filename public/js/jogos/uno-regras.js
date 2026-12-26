// As cartas e as versões do Uno, iguais no app (para mostrar quais servem) e no servidor (que decide).
// Uma carta é a cor e o valor: 'r5' cinco vermelho, 'g+2', 'bP' pula azul, 'yI' inverte amarelo.
// As sem cor começam com x ('xC' coringa, 'x+4') ou com z, que são as do lado escuro do Flip.
// Um sinal no fim marca o número especial: 'r3*' gira a roda (Spin) e 'r3~' passa uma carta (Teams).

export const CORES = { r: '#e5484d', y: '#f2b91f', g: '#35a862', b: '#3478e0', k: '#e8479b', t: '#12a5a0', o: '#f07a21', v: '#8450d6' };
export const NOMES_CORES = { r: 'vermelho', y: 'amarelo', g: 'verde', b: 'azul', k: 'rosa', t: 'turquesa', o: 'laranja', v: 'roxo' };
const CLARAS = [...'rygb'];
const ESCURAS = [...'ktov'];

const VALORES = {
  P: 'pula', PP: 'pula dois', T: 'pula todos', I: 'inverte', C: 'coringa', V: 'vira o baralho',
  '+1': 'mais um', '+2': 'mais dois', '+4': 'mais quatro', '+5': 'mais cinco', '+6': 'mais seis', '+10': 'mais dez', 'I+4': 'inverte e mais quatro', '+C': 'compra até a cor', '+2+2': 'mais dois para a dupla',
  D: 'descarta a cor', D2: 'descarta duas', H: 'troca de mão', A2: 'mais dois em quem quiser', R: 'roleta de cor', U1: 'chuva de um', U2: 'chuva de dois',
  L2: 'dois apertos', L: 'todos apertam', LF: 'aperta até sair', Q: 'prenda', B: 'tapa', M: 'aponta', W: 'montinho', E: 'elo', J: 'joga o parceiro', Z: 'zera a pilha', G: 'presente',
};

export const valorDe = (c) => c.slice(1).replace(/[*~]$/, '');
export const coringa = (c) => c[0] === 'x' || c[0] === 'z';
export const ehNumero = (c) => /^\d$/.test(valorDe(c));
export const nomeDaCarta = (c) => `${VALORES[valorDe(c)] || valorDe(c)}${coringa(c) ? '' : ` ${NOMES_CORES[c[0]]}`}${c.endsWith('*') ? ' que gira a roda' : c.endsWith('~') ? ' que passa uma carta' : ''}`;
// Quantas cartas ela manda o próximo comprar.
export const compraDe = (v) => ({ '+1': 1, '+2': 2, '+4': 4, '+5': 5, '+6': 6, '+10': 10, 'I+4': 4, '+2+2': 2 })[v] || 0;

// ---------- os baralhos ----------

const vezes = (n, ...cartas) => cartas.flatMap((c) => Array(n).fill(c));
const porCor = (cores, ...valores) => cores.flatMap((cor) => valores.map((v) => cor + v));
const UM_A_NOVE = [...'123456789'];
const NUMEROS = porCor(CLARAS, '0', ...vezes(2, ...UM_A_NOVE)); // 76
const CLASSICO = [...NUMEROS, ...porCor(CLARAS, ...vezes(2, 'P', 'I', '+2')), ...vezes(4, 'xC', 'x+4')]; // 108
// Um 1 a 5 de cada cor leva o sinal.
const marcados = (sinal) => [...'12345'].map((n) => n + sinal);

// ---------- as versões ----------

// nome e tem: o botão e a frase da mesa. vitrine: as cartas que aparecem antes de começar.
// baralho: as cartas; escuro: o outro lado delas (Flip). meta: com quantos pontos se leva a mesa.
// vale: pontos que fogem da tabela comum. vez: tempo da jogada, em ms.
// desafio: os coringas de comprar que só valem para quem não tem a cor da mesa (e dá para duvidar).
// empilha: 'caseira' (+2 em +2, +4 em qualquer uma) ou 'maior' (de comprar igual ou maior).
// O resto são regras que ligam: abre (a primeira carta já faz efeito), seteZero, corta, ateServir, limite,
// semCor, lancador, tres, sorteia e duplas.
export const MODOS = {
  oficial: { nome: 'Clássico', tem: 'A regra oficial: +2 e +4 não se empilham, e dá para desafiar quem joga +4.', vitrine: ['r7', 'yI', 'x+4', 'gP', 'b2'], baralho: CLASSICO, desafio: ['+4'], abre: true },
  caseiro: { nome: 'Empilhar', tem: 'O clássico, mas dá para responder um +2 ou +4 com outro e jogar tudo no próximo.', vitrine: ['r+2', 'g+2', 'x+4', 'x+4', 'b+2'], baralho: CLASSICO, empilha: 'caseira', abre: true },
  setezero: { nome: '7 e 0', tem: 'O 7 troca a sua mão com a de alguém, o 0 roda as mãos da mesa toda, e quem tem a carta igual corta a vez.', vitrine: ['r7', 'y7', 'b0', 'g0', 'g0'], baralho: CLASSICO, desafio: ['+4'], seteZero: true, corta: true, abre: true },
  perdao: {
    nome: 'No Mercy', tem: 'Sem perdão: +6, +10, tudo se empilha, compra até servir, e quem junta 25 cartas está fora.', vitrine: ['x+10', 'rD', 'xR', 'b+4', 'x+6'], meta: 1000,
    baralho: [...porCor(CLARAS, ...vezes(2, '0', ...UM_A_NOVE), ...vezes(3, 'D', '+2', 'I', 'P'), ...vezes(2, '+4', 'T')), ...vezes(8, 'xR', 'xI+4'), ...vezes(4, 'x+6', 'x+10')], // 168
    empilha: 'maior', seteZero: true, ateServir: true, limite: 25,
  },
  flip: {
    nome: 'Flip', tem: 'Cada carta tem dois lados. Quando alguém vira o baralho, o jogo passa para o lado escuro, bem mais cruel.', vitrine: ['r+1', 'gV', 'x+2', 'vT', 'z+C'],
    baralho: [...porCor(CLARAS, ...vezes(2, ...UM_A_NOVE, '+1', 'I', 'P', 'V')), ...vezes(4, 'xC', 'x+2')], // 112
    escuro: [...porCor(ESCURAS, ...vezes(2, ...UM_A_NOVE, '+5', 'I', 'T', 'V')), ...vezes(4, 'zC', 'z+C')],
    desafio: ['+2', '+C'], vale: { '+1': 10, T: 30, C: 40, '+C': 60 },
  },
  coringas: {
    nome: 'All Wild', tem: 'Só coringa: toda carta serve sempre. O que conta é a hora de usar cada uma.', vitrine: ['xC', 'xPP', 'xA2', 'xH', 'x+4'],
    baralho: [...vezes(54, 'xC'), ...vezes(14, 'xI', 'xP'), ...vezes(6, 'xPP', 'x+4'), ...vezes(10, 'x+2'), ...vezes(4, 'xA2', 'xH')], // 112
    semCor: true, vale: { C: 20 },
  },
  ataque: {
    nome: 'Attack', tem: 'Em vez de comprar, você aperta o lançador: pode não sair nada, ou pode voar carta para todo lado.', vitrine: ['rL2', 'xLF', 'bH', 'xL', 'yD'],
    baralho: [...porCor(CLARAS, ...vezes(2, ...UM_A_NOVE, 'L2', 'I', 'P'), 'D', 'H'), ...vezes(4, 'xC'), ...vezes(2, 'xL', 'xLF')], // 112
    lancador: true, vale: { D: 30, H: 30 },
  },
  tres: {
    nome: 'Triple Play', tem: 'Três pilhas ao mesmo tempo. Só valem as acesas, e a que enche demais estoura na mão de quem jogou.', vitrine: ['rD2', 'xZ', 'y4', 'xG', 'b9'],
    baralho: [...NUMEROS, ...porCor(CLARAS, ...vezes(2, 'D2', 'I', 'P')), ...vezes(4, 'xC', 'xZ', 'xG')], // 112
    tres: true, semCor: true,
  },
  roleta: {
    nome: 'Spin', tem: 'Os números com a espiral fazem o próximo girar a roda, e aí pode acontecer de tudo.', vitrine: ['r3*', 'gI', 'b1*', 'xC', 'y5*'],
    baralho: [...porCor(CLARAS, '0', ...UM_A_NOVE, ...marcados('*'), '6', '7', '8', '9', ...vezes(2, 'P', 'I', '+2')), ...vezes(4, 'xC', 'x+4')], // 108
    desafio: ['+4'],
  },
  prendas: {
    nome: 'Dare', tem: 'Quem leva uma carta de prenda escolhe: paga a prenda na frente de todo mundo ou compra duas.', vitrine: ['rQ', 'y8', 'xQ', 'gI', 'bQ'],
    baralho: [...NUMEROS, ...porCor(CLARAS, ...vezes(2, 'P', 'I', 'Q')), ...vezes(8, 'xQ')], // 108
  },
  relampago: {
    nome: 'Flash', tem: 'Ninguém sabe de quem é a próxima vez: a mesa sorteia. Demorou, comprou duas.', vitrine: ['rB', 'b+2', 'gB', 'xC', 'yP'],
    baralho: [...NUMEROS, ...porCor(CLARAS, ...vezes(2, 'P', '+2', 'B')), ...vezes(4, 'xC', 'x+4')], // 108
    desafio: ['+4'], sorteia: true, vez: 9_000,
  },
  festa: {
    nome: 'Party', tem: 'Todo mundo joga junto: corte a vez com a carta igual, aponte quem vai comprar e prenda dois num elo.', vitrine: ['rM', 'xW', 'b6', 'xE', 'gM'],
    baralho: [...porCor(CLARAS, ...vezes(2, ...UM_A_NOVE, 'P', 'I', '+2', 'M')), ...vezes(4, 'xC', 'x+4', 'xW', 'xE')], // 120
    desafio: ['+4'], corta: true,
  },
  duplas: {
    nome: 'Teams', tem: 'Em duplas, de frente um para o outro: passem cartas e ajudem o parceiro. Só ganha quando os dois ficam sem nenhuma.', vitrine: ['r2~', 'xJ', 'g5~', 'x+2+2', 'bI'],
    baralho: [...porCor(CLARAS, ...UM_A_NOVE, ...marcados('~'), '6', '7', '8', '9', ...vezes(2, 'P', 'I', '+2')), ...vezes(4, 'xC', 'x+2+2'), ...vezes(8, 'xJ')], // 112
    duplas: true,
  },
  chuva: { nome: 'H2O', tem: 'O clássico com a carta da chuva: quem joga escolhe a cor, e todos os outros se molham.', vitrine: ['b4', 'xU1', 'g+2', 'xU2', 'b9'], baralho: [...CLASSICO, ...vezes(2, 'xU1', 'xU2')], desafio: ['+4'], abre: true }, // mais chuva que isso e a partida não acaba
};
export const metaDe = (modo) => MODOS[modo].meta || 500; // quem passa disto leva a mesa, e a conta recomeça
export const VEZ_MS = 25_000;

// Quanto vale para quem ganhou cada carta que sobrou na mão dos outros.
export function pontosDe(c, modo) {
  const v = valorDe(c);
  return MODOS[modo].vale?.[v] ?? (coringa(c) ? 50 : ehNumero(c) ? Number(v) : 20);
}

// As quatro cores do lado que está valendo.
export const coresDe = (e) => (e.escuro ? ESCURAS : CLARAS);

// ---------- o que pode ----------

// A cor '*' é a de uma pilha que aceita qualquer carta (Triple Play).
export const combina = (c, topo, cor) => cor === '*' || coringa(c) || c[0] === cor || valorDe(c) === valorDe(topo);

// A carta serve em cima da mesa, do jeito que ela está?
export function serve(c, e) {
  const { empilha } = MODOS[e.modo];
  const v = valorDe(c);
  if (e.montinho) return coringa(c) || c[0] === e.montinho.cor;
  if (e.acum && empilha === 'maior') return compraDe(v) >= compraDe(valorDe(e.topo));
  if (e.acum && empilha === 'caseira') return v === '+4' || (v === '+2' && valorDe(e.topo) === '+2');
  if (e.acum) return false;
  if (e.pilhas) return e.pilhas.some((p) => p.acesa && combina(c, p.topo, p.cor));
  return combina(c, e.topo, e.cor);
}

// Na vez de i, com esta mão, dá para jogar a carta k? Quem comprou só pode jogar a que veio.
export function pode(mao, k, e, i) {
  if (!mao[k] || e.pede || e.vez !== i || (e.comprou === i && k !== mao.length - 1)) return false;
  if (e.modo === 'ataque' && mao.length === 1 && valorDe(mao[k]) === 'H') return false; // não se bate trocando de mão
  return serve(mao[k], e);
}

// Fora da vez, com a carta igualzinha à da mesa, dá para cortar.
export const corta = (c, e, i) => !!MODOS[e.modo].corta && !e.acum && !e.pede && !e.montinho && e.vez !== i && e.jogada?.i !== i && c === e.topo && ehNumero(c);

// O que quem joga a carta precisa escolher. n: quantas cartas tem na mão, contando esta.
export function pedidoDe(c, e, n) {
  const m = MODOS[e.modo];
  const v = valorDe(c);
  if (e.montinho) return { cor: false, alvos: 0 }; // no montinho nada faz efeito
  const vivos = e.j.filter((x, i) => x && !e.fora[i]).length;
  const troca = v === 'H' || v === 'A2' || (v === '7' && m.seteZero && n > 1);
  return { cor: coringa(c) && !m.semCor && v !== 'R', alvos: troca ? 1 : v === 'E' && vivos > 2 ? 2 : 0 };
}

// Nas duplas, o parceiro é quem está na frente.
export function parceiroDe(j, i) {
  const l = j.map((x, k) => (x ? k : -1)).filter((k) => k >= 0);
  return l.length > 2 ? l[(l.indexOf(i) + l.length / 2) % l.length] : -1;
}

// A roda do Spin, na ordem das fatias.
export const RODA = [
  { id: 'quase', nome: 'Quase UNO', tem: 'fica só com duas cartas' },
  { id: 'azul', nome: 'Até azul', tem: 'compra até sair azul ou coringa' },
  { id: 'numero', nome: 'Um número', tem: 'joga fora todas de um número' },
  { id: 'troca', nome: 'Roda as mãos', tem: 'cada um passa a mão para o lado' },
  { id: 'guerra', nome: 'Guerra', tem: 'o maior número da mesa sai' },
  { id: 'vermelho', nome: 'Até vermelho', tem: 'compra até sair vermelho ou coringa' },
  { id: 'cor', nome: 'Uma cor', tem: 'joga fora todas de uma cor' },
  { id: 'mostra', nome: 'Mostra a mão', tem: 'todo mundo vê as suas cartas' },
  { id: 'grito', nome: 'Grito', tem: 'o mais rápido joga uma fora' },
];
