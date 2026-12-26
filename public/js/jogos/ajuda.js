// As regras de cada jogo, para o botão de ajuda do painel. O texto conta o que o servidor faz de verdade (server/):
// mudou uma regra lá, muda aqui também.
import { carta } from './cartas.js';
import { MUNDOS, VOLTA } from './golfe-campos.js';
import { GOLFE } from './golfe-regras.js';
import { CHAPA, COBRA, IMPOSTOR, INSTRUMENTOS, LETRAS, PASSOS, QUEMSOU, RASTRO, SINTONIA, TELEFONE, TINTA } from './regras.js';
import { SINUCA } from './sinuca-regras.js';
import { META as META_TRUCO, NOMES_MANILHAS } from './truco-regras.js';
import { cartaUno } from './uno-cartas.js';
import { MODOS, RODA, metaDe } from './uno-regras.js';

const k = (...teclas) => teclas.map((t) => `<kbd>${t}</kbd>`).join(' ');
const s = (ms) => `${ms / 1000} segundos`.replace('.', ',');
const PINGUINS = 'Falta gente? Os pinguins completam a mesa, e quem chega depois pode entrar no lugar de um deles.';

// Uma fila de cartas com o que cada uma faz. itens: [[desenho, nome, texto]].
const cartas = (itens) => `<ul class="aj-cartas">${itens.map(([html, nome, texto]) => `<li>${html}<span><b>${nome}</b>${texto}</span></li>`).join('')}</ul>`;

// As manilhas do truco, da mais forte para a mais fraca, com o sinal que quase todo mundo usa.
const SINAIS = [
  ['4c', 3, 'pisque um olho'],
  ['7h', 2, 'levante as sobrancelhas'],
  ['As', 1, 'empurre a bochecha com a língua'],
  ['7d', 0, 'mostre a ponta da língua'],
].map(([c, n, sinal]) => [carta(c), `${NOMES_MANILHAS[n]} <small>${['ouros', 'espadas', '', 'paus'][n]}</small>`, sinal]);

// O que muda em cada versão do Uno: as regras e as cartas que só ela tem.
const SO_DELA = {
  oficial: [['+2 e +4 não se empilham: quem leva compra e perde a vez.', 'O +4 só vale para quem não tem a cor da mesa. Desconfiou? Desafie.']],
  caseiro: [['Em cima de um +2 vale outro +2 ou um +4. Em cima de um +4, só outro +4.', 'Quem não tiver com o que responder compra tudo o que juntou. Aqui não há desafio.']],
  setezero: [
    ['O resto é igual ao Clássico.', '<b>Cortar</b>: se você tem o mesmo número da mesma cor que está na mesa, jogue mesmo fora da sua vez. O jogo segue a partir de você.'],
    [['r7', '7', 'troque a sua mão inteira com a de alguém'], ['b0', '0', 'todos passam a mão para o lado em que o jogo anda']],
  ],
  perdao: [
    ['Não tem o que jogar? Compre até vir uma que sirva, e jogue essa.', 'Tudo se empilha: responda com uma de comprar igual ou maior, de qualquer cor. Quem não tiver leva a soma.', 'Juntou <b>25 cartas</b>, está fora. Ganha quem bater ou sobrar por último.', 'O <b>7</b> troca de mão com alguém, e o <b>0</b> roda as mãos de todos.'],
    [['rD', 'Descarta a cor', 'todas as suas cartas dessa cor saem junto'], ['gT', 'Pula todos', 'você joga de novo'], ['b+4', '+4 de cor', 'só serve na cor dela ou em outro +4'], ['xI+4', 'Inverte e +4', 'muda o lado, e o novo próximo compra quatro; em dois, volta para você'], ['x+6', '+6 e +10', 'quem leva compra tudo isso ou empilha'], ['xR', 'Roleta', 'o próximo escolhe uma cor e compra até ela aparecer']],
  ],
  flip: [
    ['Toda carta tem dois lados. Começa no claro, e as cores do escuro são rosa, turquesa, laranja e roxo.', 'Nos leques em volta da mesa você vê o <b>outro lado</b> das cartas dos outros. É uma pista do que vem se alguém virar.'],
    [['rV', 'Vira', 'mãos, monte e mesa passam para o outro lado'], ['g+1', '+1', 'o próximo compra uma e perde a vez'], ['x+2', '+2 coringa', 'escolha a cor, e o próximo compra duas; dá para desafiar'], ['o+5', '+5', 'o próximo compra cinco e perde a vez'], ['tT', 'Pula todos', 'você joga de novo'], ['z+C', 'Até a cor', 'escolha a cor, e o próximo compra até ela aparecer; dá para desafiar']],
  ],
  coringas: [
    ['Não há cor nem número: toda carta serve sempre. O segredo é guardar a certa para quando alguém ficar com uma.'],
    [['xPP', 'Pula dois', 'os dois próximos perdem a vez'], ['xA2', '+2 na mira', 'escolha quem compra duas; a pessoa não perde a vez'], ['xH', 'Troca', 'troque de mão com alguém. É obrigatório: se for a sua última, quem recebe ganha!']],
  ],
  ataque: [
    ['Ninguém compra do monte: <b>aperta o lançador</b>, e a vez passa. Pode não sair nada, ou podem voar até sete cartas. Quanto mais tempo quieto, mais perto de disparar.'],
    [['rL2', '2×', 'o próximo aperta duas vezes e perde a vez'], ['xL', 'Todos apertam', 'escolha a cor, e todos os outros apertam uma vez'], ['xLF', 'Até sair', 'o próximo aperta até voar alguma coisa'], ['yD', 'Descarta a cor', 'todas as suas cartas dessa cor saem junto'], ['bH', 'Troca', 'troque de mão com alguém; não serve para bater']],
  ],
  tres: [
    ['A cada vez acendem de uma a três pilhas, e só essas valem.', 'Toda jogada <b>carrega</b> a pilha em que você jogou. Verde é tranquila, amarela já pode estourar, e a vermelha está por um fio.', 'Estourou na sua mão? Você compra a multa que está no meio da mesa, de 1 a 4, e a pilha volta ao zero.', 'Comprou e não quer jogar? Escolha uma pilha acesa para passar. Ela também carrega.', 'Para bater, a última carta não pode estourar a pilha.'],
    [['rD2', 'Descarta duas', 'pode ir mais uma da mesma cor por cima'], ['xC', 'Coringa', 'a próxima carta nessa pilha pode ser qualquer uma'], ['xZ', 'Zera', 'a pilha volta ao zero e não carrega'], ['xG', 'Presente', 'se a pilha estourar, outra pessoa leva a multa']],
  ],
  roleta: [
    ['O resto é igual ao Clássico.', ...RODA.map((r) => `<b>${r.nome}</b>: ${r.tem}.`)],
    [['r3*', 'Número com espiral', 'o próximo gira a roda em vez de jogar']],
  ],
  prendas: [
    ['Não há +2 nem +4: no lugar deles vêm as prendas, sorteadas pelo jogo.', 'Quem leva escolhe: compra duas e perde a vez, ou paga e joga normalmente.', 'Os outros dizem se valeu. Se mais da metade achar que não, a pessoa compra duas.'],
    [['rQ', 'Prenda', 'o próximo paga ou compra duas'], ['xQ', 'Prenda coringa', 'igual, e você ainda escolhe a cor']],
  ],
  relampago: [
    ['A vez é sorteada a cada jogada, e são só <b>9 segundos</b>. Quem demora compra duas.'],
    [['rB', 'Tapa', 'todos os outros batem na mesa, e o último compra duas']],
  ],
  festa: [
    ['<b>Cortar</b>: se você tem o mesmo número da mesma cor que está na mesa, jogue mesmo fora da sua vez.'],
    [['rM', 'Aponta', 'todos apontam para alguém ao mesmo tempo. Cada dedo é uma carta, até cinco'], ['xW', 'Montinho', 'cada um põe uma carta da cor dele, sem efeito nenhum. Quem não tiver leva tudo'], ['xE', 'Elo', 'prenda duas pessoas: quando uma compra, a outra compra igual. Acaba quando alguém joga o Aponta']],
  ],
  duplas: [
    ['Seu parceiro fica na sua frente. Antes da primeira carta, cada um passa uma para o outro.', 'Quem zera a mão recebe metade das cartas do parceiro. Se ele só tiver uma, você fica esperando.', 'A dupla ganha quando os dois estão sem nenhuma.'],
    [['r2~', 'Número com setas', 'você e o parceiro passam uma carta um para o outro'], ['xJ', 'Joga o parceiro', 'escolha a cor, e a vez pula para ele. Se ele não tiver, você compra duas'], ['x+2+2', '+2 na dupla', 'o próximo e o parceiro dele compram duas cada um']],
  ],
  chuva: [['O resto é igual ao Clássico.'], [['xU1', 'Chuva de 1', 'escolha a cor, e todos os outros compram uma'], ['xU2', 'Chuva de 2', 'igual, mas são duas para cada um']]],
};
// Uma dobrinha por versão, para não virar um muro de texto. A que está na mesa já vem aberta.
const VERSOES_UNO = () =>
  Object.entries(MODOS)
    .map(([id, m]) => {
      const [regras, novas] = SO_DELA[id];
      return `<details class="aj-versao" data-versao="${id}"><summary>${m.nome}</summary><p>${m.tem}</p><ul>${regras.map((r) => `<li>${r}</li>`).join('')}</ul>${novas ? cartas(novas.map(([c, nome, texto]) => [cartaUno(c), nome, texto])) : ''}</details>`;
    })
    .join('');

// meta: o objetivo em uma frase. partes: [título, lista de frases ou html pronto].
// teclado e toque: os controles de cada aparelho (só aparece o do aparelho de quem está lendo).
export const AJUDA = {
  quatro: {
    meta: 'Junte quatro fichas da sua cor em linha: deitada, em pé ou na diagonal.',
    partes: [
      ['Como se joga', [
        'Na sua vez, escolha uma coluna. A ficha cai até a primeira casa vazia.',
        'Quem fizer quatro em linha primeiro ganha a partida e um ponto no placar.',
        'Se o tabuleiro encher sem linha nenhuma, empata.',
        'Com três ou quatro pessoas, o tabuleiro cresce de 7 para 9 colunas.',
        'Você tem 30 segundos por jogada. Se o tempo acabar, o jogo escolhe uma coluna por você.',
        'Falta gente? Chame o Pinguim.',
      ]],
    ],
    teclado: `${k('1')} a ${k('9')} escolhem a coluna. Ou clique nela.`,
    toque: 'Toque na coluna.',
  },
  stop: {
    meta: 'Preencha todos os temas com palavras que começam com a letra sorteada, antes dos outros.',
    partes: [
      ['Como se joga', [
        'Antes de começar, escolham os temas (pelo menos três) e o número de rodadas.',
        'Sai uma letra e todo mundo escreve ao mesmo tempo, por até 2 minutos.',
        'Quem preencher todos os temas pode gritar <b>STOP</b>, e aí ninguém escreve mais.',
        'Vale começar com artigo: “O Rei Leão” serve para O e para R.',
        'Na conferência, toque nas respostas que você acha que não valem. A resposta cai se mais da metade dos outros concordar.',
        'Sozinho, você joga contra o Pinguim.',
      ]],
      ['Pontos de cada resposta', ['Só você respondeu o tema: <b>15</b>.', 'Ninguém escreveu a mesma coisa: <b>10</b>.', 'Alguém escreveu igual: <b>5</b>.', 'Em branco, com outra letra ou derrubada: <b>0</b>.']],
    ],
  },
  letras: {
    meta: 'Descubra a palavra de cinco letras. Todo mundo do cômodo joga junto, na mesma grade.',
    partes: [
      ['Como se joga', [
        'Cada chute precisa ser uma palavra que existe. Se não existir, você não perde o chute.',
        'Os acentos não contam: “agua” vale por “água”.',
        'Os chutes são do grupo: o de um ajuda todos, e gasta uma linha para todos.',
      ]],
      ['As cores', '<ul class="aj-cores"><li><i style="--c:#3e9d62"></i>A letra está no lugar certo.</li><li><i style="--c:#f0b93a"></i>A palavra tem essa letra, mas em outro lugar.</li><li><i style="--c:var(--panel-3)"></i>A palavra não tem essa letra.</li></ul>'],
      ['Os três modos', [
        `<b>Termo</b>: uma palavra, ${LETRAS[1]} chutes.`,
        `<b>Dueto</b>: duas palavras ao mesmo tempo, ${LETRAS[2]} chutes. Cada chute vale nas duas.`,
        `<b>Quarteto</b>: quatro palavras ao mesmo tempo, ${LETRAS[4]} chutes.`,
      ]],
    ],
    teclado: `Escreva no teclado e chute com ${k('Enter')}. ${k('←', '→')} ou um clique escolhem a casinha onde a letra entra.`,
    toque: 'Toque nas letras e depois em Chutar. Tocar numa casinha escolhe onde a letra entra.',
  },
  rabisco: {
    meta: 'Um desenha e os outros adivinham. Ganha quem chegar primeiro a 60 pontos.',
    partes: [
      ['Como se joga', [
        'Escolham um tópico e quem vai desenhar: vocês, um de cada vez, ou o Pinguim.',
        'Quem desenha escolhe uma de duas palavras e tem 90 segundos. Não vale escrever a palavra.',
        'Os outros mandam palpites por escrito. Os acentos não contam. Se você errar por uma letra, o jogo avisa só você.',
        'Depois do primeiro acerto, restam no máximo 30 segundos.',
        'Quem desenha pode dar até três letras de dica. Se não der nenhuma, uma aparece na metade do tempo.',
        'Quem ficar 30 segundos sem riscar nada perde a vez.',
        'Sem partida, a tela é livre: todo mundo desenha junto.',
      ]],
      ['Pontos', ['O primeiro a acertar ganha <b>10</b>, o segundo <b>9</b>, e assim por diante, até <b>5</b>.', 'Quem desenha ganha <b>6</b> pelo primeiro acerto e <b>3</b> por cada um dos outros.']],
    ],
  },
  xtudo: {
    meta: 'Monte os lanches na ordem do pedido, antes que os clientes desistam.',
    partes: [
      ['Como se joga', [
        'O lanche é montado de baixo para cima, começando pelo pão.',
        'Cada pessoa cuida de alguns ingredientes. Conversem: o próximo pode estar com outra pessoa.',
        `Hambúrguer, ovo e bacon passam antes pela chapa. Ficam prontos em ${s(CHAPA.pronto)} e queimam depois de ${s(CHAPA.queima)}.`,
        `A chapa é de todos e tem ${CHAPA.lugares} lugares. Toque no que está pronto para servir, ou no que queimou para jogar fora.`,
        'Fritas e bebidas vão na bandeja, a qualquer hora.',
        'Pôr um ingrediente que ninguém está esperando deixa todos os clientes com mais pressa.',
        'O cardápio cresce conforme os lanches saem. Quando três clientes forem embora, a lanchonete fecha.',
      ]],
      ['Dinheiro', ['Lanche maior paga mais, e entregar rápido também.', 'Cada lanche seguido, sem erro e sem perder cliente, aumenta o bônus.']],
    ],
    teclado: `${k('1')} em diante usam os seus ingredientes. ${k('Q', 'W', 'E', 'R')} são os lugares da chapa.`,
    toque: 'Toque no ingrediente e, na chapa, no que já estiver pronto.',
  },
  invasores: {
    meta: 'Acerte os bichos com o chinelo antes que eles cheguem ao chão.',
    partes: [
      ['Como se joga', [
        'Até quatro pessoas defendem a casa na mesma tela, e dá para entrar no meio da partida.',
        'Cada um começa com três vidas. Desvie do que os bichos soltam.',
        'As almofadas protegem, mas vão se desfazendo.',
        'Quanto menos bichos sobram, mais rápido eles andam.',
        'Quem perdeu todas as vidas volta com uma na onda seguinte. A cada três ondas, todos ganham uma vida (até quatro).',
        'Acaba quando ninguém mais tem vida ou quando um bicho chega ao chão.',
      ]],
      ['Pontos', ['Fila de cima: <b>30</b>. As duas do meio: <b>20</b>. As duas de baixo: <b>10</b>.', 'O bicho que passa voando no alto vale de <b>50</b> a <b>300</b>.', 'Limpar a onda dá <b>100</b> para o grupo.']],
    ],
    teclado: `${k('←', '→')} andam e ${k('Espaço')} joga o chinelo.`,
    toque: 'Arraste o dedo na tela: você anda e o chinelo voa sozinho.',
  },
  batucada: {
    meta: 'Aqui ninguém ganha nem perde: o cômodo inteiro monta uma batida junto.',
    partes: [
      ['Como funciona', [
        `Cada linha é um dos ${INSTRUMENTOS.length} instrumentos, e cada coluna é um dos ${PASSOS} passos da batida.`,
        'Toque num quadrado para acender ou apagar. Arraste para pintar vários.',
        'A batida dá voltas sem parar, e todo mundo ouve a mesma coisa na mesma hora.',
        'Escolha um ritmo pronto para começar, ou “Do zero” para limpar tudo.',
        'O andamento muda para todos. O volume é só seu: o alto-falante ao lado do painel silencia a batida para você, e os outros continuam ouvindo.',
        'Os botões de baixo tocam na hora, por cima da batida.',
      ]],
    ],
    teclado: `${k('Espaço')} toca e para. ${k('1')} a ${k(INSTRUMENTOS.length)} tocam os instrumentos na hora.`,
  },
  gol: {
    meta: 'Leve a bola do quintal até um dos dois gols.',
    partes: [
      ['Como se joga', [
        'Encostou na bola, chutou: ela sai na direção em que você vem.',
        'Tocar na bola também vale: o seu boneco corre até ela e chuta.',
        'As paredes devolvem a bola. Se ela passar por cima da trave, não é gol.',
        'Não há times fixos: combinem quem ataca cada lado.',
        'Gol no lado direito soma no placar da esquerda, e gol no lado esquerdo soma no da direita.',
        'O painel também mostra quem fez mais gols. Dá para zerar tudo quando quiser.',
      ]],
    ],
    teclado: `${k('Espaço')} perto da bola dá um chute forte, pelo alto.`,
  },
  uno: {
    meta: 'Fique sem cartas antes dos outros. Antes de começar, escolha embaixo da mesa qual versão vai ser.',
    partes: [
      ['Como se joga', [
        'Cada um começa com sete cartas. Na sua vez, jogue uma da mesma cor, do mesmo número ou do mesmo símbolo que a da mesa.',
        'Não tem nenhuma? Compre uma. Se ela servir, dá para jogar na hora; se não, a vez passa.',
        '<b>Fale UNO</b> quando for ficar com uma carta só. Se esquecer e alguém pegar no flagra antes da próxima jogada, você compra duas.',
        'Você tem 25 segundos por jogada (9 no Flash). Se o tempo acabar, o jogo compra ou passa por você.',
        PINGUINS,
      ]],
      ['Cartas de sempre', cartas([
        [cartaUno('rP'), 'Pula', 'o próximo perde a vez'],
        [cartaUno('gI'), 'Inverte', 'o jogo muda de lado; em dois, você joga de novo'],
        [cartaUno('b+2'), '+2', 'o próximo compra duas e perde a vez'],
        [cartaUno('xC'), 'Coringa', 'serve sempre, e você escolhe a cor'],
        [cartaUno('x+4'), '+4', 'você escolhe a cor, e o próximo compra quatro e perde a vez'],
      ])],
      ['Desafiar', [
        'Alguns coringas de comprar só valem para quem não tem a cor da mesa, mas dá para blefar: o <b>+4</b> no Clássico, 7 e 0, Spin, Flash, Party e H2O, e no Flip o <b>+2</b> e o que <b>compra até a cor</b>.',
        'Era blefe: quem jogou compra no seu lugar, e você joga normalmente.',
        'Não era: você compra tudo, mais duas, e perde a vez.',
      ]],
      ['As versões', VERSOES_UNO()],
      ['Pontos', [
        'Quem bate soma as cartas que sobraram na mão dos outros: número vale o próprio número, carta de ação vale <b>20</b> e coringa vale <b>50</b>. Algumas versões mudam um ou outro valor.',
        `Quem chega a <b>${metaDe('oficial')}</b> leva a mesa, e a conta recomeça. No No Mercy a meta é <b>${metaDe('perdao')}</b>, e cada um que caiu vale <b>250</b>.`,
      ]],
    ],
    teclado: `${k('←', '→')} escolhem a carta e ${k('Enter')} joga. ${k('C')} compra, ${k('U')} fala UNO, os números escolhem a cor ou a pessoa, e ${k('Espaço')} bate na mesa e gira a roda.`,
    toque: 'Toque na carta para jogar. As que servem ficam acesas.',
  },
  ludo: {
    meta: 'Dê a volta no tabuleiro e leve todas as suas peças até o centro.',
    partes: [
      ['Como se joga', [
        'Na partida curta são duas peças, e uma já começa fora da base. Na completa são quatro, todas na base.',
        'A peça sai da base com <b>1</b> ou <b>6</b>.',
        'Tirar 6, comer uma peça ou chegar ao centro dá outra jogada. Mas três 6 seguidos perdem a vez.',
        'Parar na casa de um adversário manda a peça dele de volta para a base.',
        'Nas casas com <b>estrela</b> ninguém é comido.',
        'Duas peças da mesma cor na mesma casa formam uma <b>barreira</b>: as outras cores não param ali nem passam.',
        'Para chegar ao centro, o número do dado precisa ser exato.',
        'Você tem 20 segundos por jogada. Se o tempo acabar, o jogo joga por você.',
        PINGUINS,
      ]],
    ],
    teclado: `${k('Espaço')} rola o dado. ${k('1')} a ${k('4')} escolhem a peça.`,
    toque: 'Toque no dado para rolar e depois na peça.',
  },
  xadrez: {
    meta: 'Dê xeque-mate: ataque o rei do outro de um jeito que ele não tenha como escapar.',
    partes: [
      ['Como cada peça anda', [
        '<b>Peão</b>: uma casa para a frente (ou duas, na primeira vez). Come na diagonal.',
        '<b>Torre</b>: em linha reta, quantas casas quiser.',
        '<b>Bispo</b>: na diagonal, quantas casas quiser.',
        '<b>Cavalo</b>: em L, e é o único que pula as outras peças.',
        '<b>Dama</b>: em linha reta ou na diagonal, quantas casas quiser.',
        '<b>Rei</b>: uma casa para qualquer lado, sem nunca entrar em xeque.',
      ]],
      ['Lances especiais', [
        '<b>Roque</b>: se o rei e a torre nunca saíram do lugar e não há nada entre eles, o rei anda duas casas para o lado e a torre pula para o outro lado dele. Não vale em xeque, nem passando por uma casa atacada.',
        '<b>Promoção</b>: o peão que chega à última fileira vira dama, torre, bispo ou cavalo.',
        '<b>En passant</b>: se um peão andar duas casas e parar ao lado do seu, você pode comê-lo como se ele tivesse andado uma. Só na jogada seguinte.',
      ]],
      ['Empate', ['Quem está na vez não tem lance, mas também não está em xeque (rei afogado).', 'A mesma posição aparece três vezes.', 'São 50 lances sem comer nada nem mexer peão.', 'Não sobraram peças para dar mate.']],
      ['Na mesa', ['As brancas começam, e na revanche a cor troca.', 'Se o outro passar 2 minutos sem jogar, aparece um botão para encerrar a partida.', 'Sem ninguém para jogar? Chame o Pinguim.']],
    ],
    teclado: `Clique na peça para ver aonde ela vai, ou arraste. No teclado, ${k('←', '↑', '→', '↓')} e ${k('Enter')}.`,
    toque: 'Toque na peça para ver aonde ela vai, ou arraste.',
  },
  damas: {
    meta: 'Coma todas as peças do outro, ou deixe ele sem ter o que mexer.',
    partes: [
      ['Como se joga', [
        'As peças andam uma casa na diagonal, sempre para a frente.',
        'Para comer, pule por cima da peça do outro. Vale para a frente e para trás.',
        '<b>Comer é obrigatório</b>. Se houver mais de um jeito, vale o que come mais peças.',
        'Dá para comer várias no mesmo lance, uma atrás da outra.',
        'A peça que termina o lance na última fileira vira <b>dama</b>, que anda quantas casas quiser na diagonal.',
        'As claras começam, e na revanche a cor troca.',
      ]],
      ['Empate', ['A mesma posição aparece três vezes.', 'São 20 lances de cada lado só com damas, sem comer nada.', 'Sobraram pouquíssimas peças (como dama contra dama): são só mais 5 lances de cada lado.']],
      ['Na mesa', ['Se o outro passar 2 minutos sem jogar, aparece um botão para encerrar a partida.', 'Sem ninguém para jogar? Chame o Pinguim.']],
    ],
    teclado: `Clique na peça para ver aonde ela vai, ou arraste. No teclado, ${k('←', '↑', '→', '↓')} e ${k('Enter')}.`,
    toque: 'Toque na peça para ver aonde ela vai, ou arraste.',
  },
  tinta: {
    meta: `Pinte mais chão que os outros em ${s(TINTA.dura)}.`,
    partes: [
      ['Como se joga', [
        'Você anda sem parar e pinta tudo por onde passa. Só dá para escolher o lado.',
        'Passar por cima da cor de outra pessoa troca pela sua.',
        'Os móveis barram o caminho.',
        'São sempre quatro cores. ' + PINGUINS,
      ]],
      ['O que aparece no chão', ['<b>Balde</b>: pinta um círculo grande em volta de você.', `<b>Rolo largo</b>: por ${s(TINTA.efeito)}, você pinta três casas de largura.`, `<b>Raio</b>: por ${s(TINTA.efeito)}, você anda duas vezes mais rápido.`]],
    ],
    teclado: `${k('←', '↑', '→', '↓')} viram.`,
    toque: 'Deslize o dedo na tela para virar.',
  },
  cobrinha: {
    meta: `Faça mais pontos que os outros em ${COBRA.dura / 60_000} minutos.`,
    partes: [
      ['Como se joga', [
        'A cobra anda sozinha e cresce a cada fruta. Só dá para escolher o lado.',
        'Não há parede: quem sai por um lado da tela volta pelo outro.',
        'Bater no próprio corpo ou no de outra cobra derruba você. Em 2 segundos você volta, pequeno, mas com os mesmos pontos.',
        'Quem cai deixa migalhas pelo caminho.',
        PINGUINS,
      ]],
      ['Pontos', [`Morango, banana, uva, kiwi e migalha: <b>${COBRA.vale[0]}</b>. Melancia: <b>${COBRA.vale[4]}</b>.`, `Fazer alguém bater no seu corpo: <b>${COBRA.bote}</b>.`, 'Batida de cabeça com cabeça derruba as duas, e ninguém pontua.']],
    ],
    teclado: `${k('←', '↑', '→', '↓')} viram a cobra.`,
    toque: 'Deslize o dedo na tela para virar.',
  },
  rastro: {
    meta: 'Seja o último de pé. Cada um deixa uma linha que ninguém pode tocar.',
    partes: [
      ['Como se joga', [
        'Você anda sem parar e só faz curvas.',
        'Encostar na borda ou em qualquer linha, até na sua, tira você da rodada.',
        'De vez em quando a linha falha. Dá para passar por esses buracos.',
        PINGUINS,
      ]],
      ['O que aparece no campo', ['<b>Borracha</b>: apaga todas as linhas.', `<b>Fantasma</b>: por ${s(RASTRO.efeito)}, você atravessa as linhas e não deixa a sua.`]],
      ['Pontos', ['A cada pessoa que cai, todos os que continuam de pé ganham <b>1</b>.', 'Ganha quem chegar à meta com dois pontos de vantagem. A meta é 4 pontos para cada adversário: em quatro, vai até 12.']],
    ],
    teclado: `${k('←', '→')} fazem a curva.`,
    toque: 'Segure o lado esquerdo ou o direito da tela para fazer a curva.',
  },
  golfe: {
    meta: 'Acerte os seis buracos do mundo escolhido com o menor número de tacadas.',
    partes: [
      ['Como se joga', [
        'Todo mundo joga o mesmo buraco ao mesmo tempo, cada um com a sua bola. As bolas não batem umas nas outras.',
        `Cada buraco dura até ${s(GOLFE.dura)} e vai até ${GOLFE.limite} tacadas. Quem não acertar fica com ${GOLFE.limite}.`,
        'Quando falta só uma pessoa, ela tem mais 25 segundos.',
        'O <b>par</b> é em quantas tacadas um bom jogador costuma acertar.',
      ]],
      ['Os mundos', [
        'Toque num mundo, antes de começar, para escolher onde vai ser a partida. Cada um tem seis buracos.',
        ...MUNDOS.map((m) => `<b>${m.nome}</b>: ${m.tem}.`),
        `<b>${VOLTA.nome}</b>: ${VOLTA.tem}.`,
      ]],
      ['No caminho', [
        '<b>Areia e neve fofa</b>: seguram a bola. No <b>gelo</b> ela quase não freia.',
        '<b>Água, chocolate, gosma e o vazio do espaço</b>: a bola volta para onde estava, e conta uma tacada a mais. Com o <b>alçapão</b> aberto é igual; ele treme antes de abrir.',
        '<b>Setas</b> empurram, <b>jujubas</b> jogam longe, e o que <b>gira</b> leva a bola junto.',
        '<b>Rampas</b>: com força, a bola voa por cima do que estiver na frente. Devagar, ela volta.',
        '<b>Canhões e portais</b>: a bola entra de um lado e sai do outro. O canhão só vai; o portal também volta, com a mesma cor nas duas pontas.',
        '<b>Planetas</b> puxam a bola e entortam o caminho.',
        '<b>Moinhos, portões e tudo o que rola</b>: espere a hora certa de bater.',
      ]],
    ],
    teclado: `Clique, puxe para trás e solte. Ou mire com ${k('←', '→')}, escolha a força com ${k('↑', '↓')} e bata com ${k('Espaço')}.`,
    toque: 'Toque, puxe para trás e solte. Quanto mais longe, mais forte.',
  },
  truco: {
    meta: `Faça ${META_TRUCO} pontos antes dos outros, mano a mano ou em duplas.`,
    partes: [
      ['A mão', [
        'Cada um recebe três cartas e joga uma por vez. A mais forte leva a rodada, e quem ganhar duas das três leva a mão.',
        'Empatou a primeira? Quem ganhar a segunda leva a mão. Se o empate vier depois, vale quem ganhou a primeira. Empatou tudo, ninguém pontua.',
        'A partir da segunda rodada, dá para jogar uma carta <b>virada</b>: ela não vale nada, mas ninguém vê qual era.',
        'Quem senta na sua frente é o seu parceiro. Dois lado a lado jogam mano a mano.',
        PINGUINS,
      ]],
      ['A força das cartas', '<p>Da mais forte para a mais fraca, sem contar as manilhas:</p><p class="aj-ordem"><b>3</b><b>2</b><b>A</b><b>K</b><b>J</b><b>Q</b><b>7</b><b>6</b><b>5</b><b>4</b></p>'],
      ['As manilhas', [
        'São as quatro cartas mais fortes de todas, e entre elas quem manda é o naipe: paus, copas, espadas e ouros.',
        '<b>Paulista</b>: a manilha é a carta seguinte à que foi virada na mesa. Virou 7, a manilha é a dama. Virou 3, é o 4.',
        '<b>Mineiro</b>: são sempre as mesmas, as quatro do quadro abaixo.',
      ]],
      ['Sinais para o parceiro', `${cartas(SINAIS)}<p>Ligue a câmera no seu lugar da mesa para fazer os sinais, e toque na câmera de alguém para ver de perto. Mas cuidado: os rivais também estão olhando. Cada turma tem os seus sinais, então combinem antes. No paulista, eles valem para o naipe da manilha.</p>`],
      ['Truco!', [
        'A mão vale 1 ponto. Na sua vez, peça <b>truco</b> para ela valer 3. Depois vêm <b>seis</b>, <b>nove</b> e <b>doze</b>.',
        'Quem recebe o pedido aceita, aumenta ou corre. Se correr, os outros levam o que a mão já valia.',
        'Depois de um pedido aceito, só quem aceitou pode aumentar.',
        'Você tem 25 segundos para jogar e 20 para responder. Se não responder, você corre.',
      ]],
      ['No fim da partida', [
        `<b>Mão de onze</b>: com 11 pontos, a dupla vê as cartas um do outro e decide. Se jogar, a mão vale 3. Se correr, os outros ganham 1. Ninguém pode pedir truco.`,
        '<b>Mão de ferro</b>: 11 a 11, todo mundo joga sem ver as próprias cartas.',
      ]],
    ],
    teclado: `${k('1', '2', '3')} jogam a carta e ${k('V')} vira ela para baixo. ${k('T')} pede truco ou aumenta, ${k('A')} aceita e ${k('C')} corre.`,
    toque: 'Toque na carta para jogar.',
  },
  mentiroso: {
    meta: 'Blefe, desconfie e seja o último de pé.',
    partes: [
      ['Como se joga', [
        'Cada rodada pede uma carta: ás, rei ou dama. Cada um recebe cinco cartas.',
        'Na sua vez, baixe de uma a três cartas <b>viradas</b> e jure que são todas da carta pedida. Pode ser mentira.',
        'O coringa serve sempre.',
        'Em vez de jogar, você pode chamar de <b>mentiroso</b> quem jogou antes. As cartas são reveladas.',
        'Se for mentira, quem mentiu puxa o gatilho. Se for verdade, quem duvidou puxa.',
        'Se só você ainda tiver cartas, é obrigado a duvidar.',
        PINGUINS,
      ]],
      ['O gatilho', ['Cada um tem o seu revólver, com uma bala em uma das seis câmaras. A cada clique em falso, a próxima fica mais perigosa.', 'Se a bala sair, você está fora. O último que sobrar ganha.']],
      ['O baralho', ['São 20 cartas: seis ases, seis reis, seis damas e dois coringas.']],
    ],
    teclado: `${k('1')} a ${k('5')} marcam as cartas e ${k('Enter')} joga. ${k('M')} chama de mentiroso. ${k('Enter')} também puxa o gatilho.`,
    toque: 'Toque nas cartas para marcar e depois no botão de jogar.',
  },
  sintonia: {
    meta: 'Leiam o pensamento um do outro: ponham o ponteiro onde a pista manda.',
    partes: [
      ['Como se joga', [
        'A cada rodada aparece uma régua entre dois extremos, como “Frio” e “Quente”. Uma pessoa vê onde está o alvo.',
        'Ela escreve uma pista que fique bem naquele ponto. Alvo quase no quente? “Café”. No meio? “Banho de piscina”.',
        'Os outros conversam por voz e arrastam o ponteiro, que é um só para todos. Quem deu a pista não pode ajudar.',
        'Toque em <b>É aqui!</b> quando concordar. Fecha com mais da metade de acordo, e mexer no ponteiro zera a conta.',
        `Quem dá a pista tem ${s(SINTONIA.pista)}, e pode trocar a régua uma vez. Os outros têm ${s(SINTONIA.ajuste)}.`,
      ]],
      ['Pontos', [`No centro do alvo: <b>4</b>. Ao lado: <b>3</b>. Na beirada: <b>2</b>.`, `Todo mundo joga junto. São ${SINTONIA.rodadas} rodadas, e o melhor resultado vira o recorde da casa.`]],
    ],
    teclado: `${k('←', '→')} mexem o ponteiro, e com ${k('Shift')} ele anda devagar. Ou arraste com o mouse.`,
    toque: 'Arraste o ponteiro com o dedo.',
  },
  quemsou: {
    meta: 'Descubra o que está escrito no papel da sua testa.',
    partes: [
      ['Como se joga', [
        'Todo mundo vê o papel de todo mundo, menos o próprio.',
        'Na sua vez, pergunte em voz alta algo que dê para responder com sim ou não: “Eu sou de verdade?”, “Eu canto?”.',
        `Os outros respondem nos botões, e vale a maioria. Depois da primeira resposta, o resto tem ${s(QUEMSOU.resto)}.`,
        'Deu <b>sim</b> ou <b>mais ou menos</b>: pergunte de novo. Deu <b>não</b>: a vez passa.',
        'Acha que já sabe? Escreva o nome e chute. Se errar, a vez passa. Um errinho de digitação não atrapalha.',
        `Jogam até ${QUEMSOU.max} pessoas. Cada vez dura até ${s(QUEMSOU.vez)}.`,
      ]],
      ['Os papéis', ['Escolham um tema para o jogo sortear ou <b>A gente escreve</b>: cada um escreve o papel de outra pessoa. Quem não escrever a tempo deixa um sorteado.']],
    ],
  },
  telefone: {
    meta: 'Escreva, desenhe e adivinhe. A graça é ver no que a frase virou.',
    partes: [
      ['Como se joga', [
        'Cada um escreve uma frase, e todas as folhas passam para o lado.',
        'Quem recebe uma frase desenha. Quem recebe um desenho diz o que está vendo, sem saber qual era a frase.',
        'As folhas rodam até passar por todo mundo.',
        `São ${s(TELEFONE.frase)} para a frase, ${s(TELEFONE.desenho)} para o desenho e ${s(TELEFONE.descricao)} para dizer o que é. Se todos entregarem antes, já passa.`,
        'No fim, vocês viram as páginas juntos. Não tem pontos.',
      ]],
      ['Falta gente?', [`Funciona com ${TELEFONE.min} a ${TELEFONE.max}. Com menos, os pinguins completam. Eles também fazem a parte de quem saiu ou não entregou nada.`]],
    ],
  },
  sinuca: {
    meta: 'Mate todas as bolas do seu grupo e, por último, a 8.',
    partes: [
      ['Como se joga', [
        'As <b>lisas</b> vão da 1 à 7, e as <b>listradas</b>, da 9 à 15. A primeira bola que cair depois da saída define quem fica com cada grupo.',
        'Matou uma do seu grupo, continua jogando. Não matou, a vez passa.',
        'Derrubar a <b>8</b> antes da hora, ou fazendo falta, perde a partida. Só na saída ela volta para a mesa.',
        `Você tem ${s(SINUCA.dura)} por tacada.`,
        'Com quatro pessoas são duas duplas, que se revezam.',
      ]],
      ['Falta', ['A branca caiu.', 'A branca não acertou nada, ou acertou primeiro uma bola que não era sua.', 'Depois da batida, nenhuma bola caiu nem encostou na tabela.', 'O tempo acabou.', 'Depois de uma falta, o outro lado põe a branca onde quiser.']],
      ['Efeito', ['A bolinha ao lado da mesa mostra onde o taco pega na branca: em cima ela segue, embaixo ela volta, e dos lados ela sai torta da tabela.']],
    ],
    teclado: `Mire com o mouse, segure, puxe para trás e solte. Ou mire com ${k('←', '→')}, escolha a força com ${k('↑', '↓')} e bata com ${k('Espaço')}. ${k('Shift')} mira mais devagar.`,
    toque: 'Arraste na mesa para mirar. Depois puxe o taco ao lado e solte para bater.',
  },
  domino: {
    meta: 'Fique sem nenhuma pedra antes dos outros.',
    partes: [
      ['Como se joga', [
        'Cada um recebe sete pedras. Quem tem a <b>maior carroça</b> (a pedra de dois números iguais) abre com ela.',
        'Na sua vez, encaixe uma pedra em uma das duas pontas da fileira: os números que se encostam têm que ser iguais.',
        'Se a pedra serve nas duas pontas, você escolhe em qual vai.',
        'Não tem pedra que sirva? <b>Compre</b> do monte até achar uma. Acabou o monte, você passa a vez.',
        'De quatro pessoas não há monte: todas as 28 pedras são distribuídas.',
        PINGUINS,
      ]],
      ['Quem ganha', [
        'Quem baixar a última pedra <b>bate</b> e leva 1 ponto.',
        'Se ninguém mais consegue jogar, a mesa <b>fecha</b>: ganha quem tiver menos pontos na mão, somando as bolinhas. Empatou, o ponto vai para todos os empatados.',
      ]],
    ],
    teclado: `${k('←', '→')} escolhem a pedra (ou a ponta) e ${k('Enter')} joga. ${k('C')} compra do monte.`,
    toque: 'Toque na pedra para jogar. Se ela servir nas duas pontas, toque na ponta que quiser.',
  },
  impostor: {
    meta: 'Descubra quem não sabe a palavra. Se for você, disfarce.',
    partes: [
      ['Como se joga', [
        'Todo mundo na roda recebe a <b>mesma palavra</b>, menos um: o impostor, que só fica sabendo o tema.',
        `Um de cada vez dá uma dica <b>em voz alta</b>, em até ${s(IMPOSTOR.falar)}. Quem está sem microfone pode escrever. Só não vale dizer a palavra.`,
        'Dica fácil demais entrega a palavra ao impostor. Dica estranha demais faz os outros desconfiarem de você.',
        `Depois das dicas vem a votação: conversem e toquem em quem parece estar fingindo. Dá para mudar o voto até todo mundo votar ou acabarem os ${s(IMPOSTOR.votar)}.`,
        'Se o mais votado for o impostor, ele foi pego. Deu empate, ele escapa.',
      ]],
      ['Os pontos', [
        'Votou no impostor: <b>1 ponto</b>, mesmo que ele escape.',
        'O impostor escapou: <b>2 pontos</b> para ele.',
        'O impostor foi pego, mas descobriu a palavra entre oito: <b>1 ponto</b> para ele.',
      ]],
      ['Bom saber', [
        `Precisa de pelo menos ${IMPOSTOR.min} pessoas de verdade: pinguim não sabe blefar falando.`,
        'Quem está com a câmera ligada aparece no próprio cartão.',
        'Vai mostrar a sua tela para alguém? Toque na palavra para escondê-la.',
      ]],
    ],
  },
};

// O miolo do diálogo de ajuda. versao: a que está na mesa, nos jogos que têm várias.
export function ajudaDe(jogo, versao = '') {
  const a = AJUDA[jogo];
  const parte = ([titulo, corpo]) => `<section><h3>${titulo}</h3>${Array.isArray(corpo) ? `<ul>${corpo.map((t) => `<li>${t}</li>`).join('')}</ul>` : corpo}</section>`;
  // Sem versão de toque, o texto do teclado some no celular junto com o título.
  const controles = a.teclado ? `<section class="${a.toque ? '' : 'so-teclado'}"><h3>Controles</h3><p><span class="so-teclado">${a.teclado}</span>${a.toque ? `<span class="so-toque">${a.toque}</span>` : ''}</p></section>` : '';
  const html = `<p class="aj-meta">${a.meta}</p>${a.partes.map(parte).join('')}${controles}`;
  return versao ? html.replace(`data-versao="${versao}"`, '$& open') : html;
}
