// As palavras e os ritmos dos jogos da casa (server/jogos.js e server/rabisco.js).

// Cinco letras: as respostas. O acento não conta na hora de chutar.
export const CINCO = [
  'abrir', 'acaso', 'achar', 'ácido', 'adeus', 'agora', 'águia', 'ajuda', 'álbum', 'algum', 'aluno', 'amigo', 'amora', 'andar', 'anjos', 'antes',
  'areia', 'arena', 'arroz', 'assim', 'atlas', 'aviso', 'azeda', 'bacon', 'baile', 'baixo', 'balão', 'banco', 'banho', 'barco', 'barro', 'beijo',
  'berço', 'bicho', 'bloco', 'bolha', 'bolsa', 'bomba', 'brasa', 'bravo', 'breve', 'brisa', 'busca', 'cabra', 'cacau', 'calça', 'caldo', 'calma',
  'campo', 'canal', 'canto', 'carta', 'carro', 'casal', 'casca', 'causa', 'cedro', 'cheio', 'chuva', 'ciclo', 'cinza', 'circo', 'claro', 'clima',
  'cobra', 'coisa', 'colar', 'comer', 'conto', 'coral', 'corda', 'corpo', 'costa', 'couro', 'creme', 'crise', 'curso', 'curva', 'dança', 'dente',
  'dever', 'disco', 'dobro', 'doido', 'drama', 'dupla', 'duplo', 'época', 'errar', 'extra', 'faixa', 'falar', 'farol', 'fases', 'favor', 'feira',
  'feliz', 'festa', 'ficha', 'final', 'firme', 'fluxo', 'fogão', 'folga', 'folha', 'força', 'forma', 'forno', 'forte', 'fraco', 'frase', 'freio',
  'frota', 'fruta', 'funil', 'gaita', 'galho', 'ganso', 'garfo', 'gemas', 'gente', 'globo', 'golpe', 'grade', 'grama', 'grana', 'graça', 'grito',
  'grupo', 'haste', 'herói', 'hiena', 'hotel', 'ideia', 'igual', 'ilhas', 'irmão', 'jaula', 'jeito', 'jogar', 'jovem', 'julho', 'junho', 'junto',
  'justo', 'lápis', 'largo', 'laser', 'lazer', 'leite', 'lenda', 'lenha', 'letra', 'licor', 'limão', 'linda', 'linha', 'livro', 'lousa', 'lugar',
  'luvas', 'macio', 'magia', 'maior', 'malha', 'manga', 'manhã', 'manta', 'marca', 'março', 'massa', 'medir', 'melão', 'menta', 'metal', 'metro',
  'miado', 'milho', 'missa', 'moeda', 'molho', 'morar', 'morro', 'motor', 'mouse', 'mudar', 'multa', 'mundo', 'museu', 'nação', 'navio', 'nervo',
  'nobre', 'noite', 'norte', 'nuvem', 'obras', 'oeste', 'ondas', 'ontem', 'ordem', 'ostra', 'ouvir', 'pasta', 'padre', 'palco', 'palha', 'palma',
  'papel', 'parar', 'parte', 'passo', 'pausa', 'pavão', 'pedra', 'peixe', 'pente', 'perna', 'pesca', 'piada', 'piano', 'pinga', 'pilha', 'pista',
  'pizza', 'placa', 'plano', 'poder', 'poema', 'ponte', 'porta', 'porto', 'posse', 'pouco', 'praia', 'prato', 'prazo', 'prego', 'preto', 'prima',
  'prova', 'pulga', 'punho', 'quase', 'quilo', 'radar', 'rádio', 'rampa', 'ramos', 'razão', 'refém', 'regra', 'reino', 'resto', 'ritmo', 'rival',
  'rocha', 'rosto', 'ronco', 'rumor', 'sabão', 'saber', 'sabor', 'sacos', 'sagaz', 'salsa', 'salto', 'samba', 'santo', 'saúde', 'secar', 'selva',
  'senha', 'série', 'sinal', 'sítio', 'sobra', 'sogra', 'solar', 'sonho', 'sopro', 'sorte', 'subir', 'suave', 'sujar', 'surdo', 'susto', 'talco',
  'tampa', 'tango', 'tarde', 'tecla', 'tempo', 'tenda', 'terra', 'tênis', 'texto', 'tigre', 'tinta', 'tocar', 'toldo', 'tomar', 'tosse', 'traço',
  'traje', 'trama', 'trava', 'treze', 'tribo', 'trigo', 'troca', 'troco', 'tropa', 'truco', 'turma', 'urubu', 'usina', 'vagão', 'valsa', 'vapor',
  'varal', 'vazio', 'vento', 'verão', 'verde', 'verso', 'vidro', 'vinho', 'viola', 'visão', 'viver', 'volta', 'vozes', 'xampu', 'zebra', 'órgão',
  'neném', 'ninho', 'roupa', 'queda', 'couve', 'pudim', 'grilo', 'tatuí', 'polvo', 'aveia', 'barba', 'cofre', 'chave', 'trena',
];

// Rabisco: os tópicos e o que dá para desenhar em cada um. icone: o desenho do Pinguim que ilustra o cartão.
const lista = (t) => t.trim().split(/\s*,\s*/);
export const TOPICOS = [
  {
    id: 'animais', nome: 'Animais', icone: 'gato',
    palavras: lista(`abelha, aranha, avestruz, baleia, barata, bicho-preguiça, borboleta, burro, cachorro, camaleão, camelo, canguru, capivara, caracol, caranguejo, cavalo, cavalo-marinho, cobra, coelho, coruja, elefante,
      escorpião, esquilo, flamingo, foca, formiga, galinha, gato, girafa, golfinho, hipopótamo, jacaré, joaninha, leão, lobo, macaco, morcego, mosquito, onça, ovelha, papagaio, pato, pavão, peixe, pinguim, polvo, porco, porco-espinho, raposa, rato,
      rinoceronte, sapo, tamanduá, tartaruga, tatu, tigre, tubarão, tucano, urso, vaca, zebra`),
  },
  {
    id: 'comidas', nome: 'Comidas', icone: 'pizza',
    palavras: lista(`abacaxi, açaí, algodão-doce, banana, batata frita, bolo, brigadeiro, cachorro-quente, café, cenoura, cereja, chocolate, churrasco, coco, cogumelo, cookie, coxinha, espetinho, feijoada, hambúrguer, limão, macarrão, maçã, melancia,
      milho, morango, omelete, ovo frito, panqueca, pão de queijo, pastel, picolé, pimenta, pipoca, pizza, pudim, queijo, rosquinha, salada, sanduíche, sopa, sorvete, sushi, taco, tapioca, tomate, torta, uva`),
  },
  {
    id: 'objetos', nome: 'Objetos', icone: 'chave',
    palavras: lista(`abajur, âncora, balde, bigorna, boné, bota, bússola, cadeado, cadeira, caderno, câmera, caneta, capacete, carta, chapéu, chave, chinelo, controle remoto, coroa, dado, escada, escova de dente, espada, espelho, fone de ouvido, garfo,
      geladeira, guarda-chuva, guitarra, ímã, lâmpada, lanterna, lápis, livro, lupa, luva, martelo, microfone, mochila, óculos, panela, pente, piano, presente, relógio, sofá, tambor, telefone, televisão, tesoura, tomada, troféu, vassoura, vela,
      ventilador, violão, xícara, zíper`),
  },
  {
    id: 'filmes', nome: 'Filmes e séries', icone: 'claquete',
    palavras: lista(`A Bela e a Fera, A Pequena Sereia, Aladdin, Avatar, Barbie, Batman, Bob Esponja, Branca de Neve, Carros, Chapolin, Chaves, Cinderela, De Volta para o Futuro, Divertida Mente, Encanto, Frozen, Godzilla, Harry Potter, Homem-Aranha,
      Homem de Ferro, Jurassic Park, King Kong, La Casa de Papel, Madagascar, Matrix, Moana, Naruto, O Rei Leão, Os Simpsons, Peter Pan, Pinóquio, Piratas do Caribe, Procurando Nemo, Ratatouille, Round 6, Scooby-Doo, Shrek, Star Wars, Stranger Things,
      Superman, Tartarugas Ninja, Titanic, Tom e Jerry, Toy Story, Transformers, Tubarão, Up, Velozes e Furiosos, Wandinha`),
  },
  {
    id: 'jogos', nome: 'Videogames', icone: 'controle',
    palavras: lista(`Among Us, Angry Birds, Bomberman, Candy Crush, Counter-Strike, Crash Bandicoot, Cuphead, Donkey Kong, Fall Guys, FIFA, Fortnite, Free Fire, God of War, Gran Turismo, GTA, Guitar Hero, Just Dance, League of Legends, Mario Kart,
      Minecraft, Mortal Kombat, Pac-Man, Plants vs. Zombies, Pokémon, Pong, Resident Evil, Roblox, Rocket League, Sonic, Space Invaders, Street Fighter, Subway Surfers, Super Mario, Tetris, The Sims, Valorant, Zelda`),
  },
  {
    id: 'lugares', nome: 'Lugares e natureza', icone: 'casa',
    palavras: lista(`acampamento, aeroporto, arco-íris, árvore, biblioteca, cachoeira, cacto, casa, castelo, caverna, cemitério, chuva, cinema, circo, coqueiro, deserto, escola, estrela, farol, fazenda, flor, floresta, fogueira, hospital, igreja, iglu,
      ilha, labirinto, lua, montanha, nuvem, padaria, parque de diversões, piscina, ponte, praia, prédio, raio, rio, semáforo, sol, supermercado, tornado, vulcão, zoológico`),
  },
  {
    id: 'transportes', nome: 'Transportes', icone: 'barco',
    palavras: lista(`ambulância, avião, balão, barco, bicicleta, caminhão, canoa, carro, carroça, carrinho de bebê, carrinho de supermercado, charrete, disco voador, elevador, escada rolante, fórmula 1, foguete, helicóptero, jangada, jet ski, metrô, moto,
      navio, ônibus, paraquedas, patinete, patins, skate, submarino, táxi, teleférico, trator, trem, trenó, triciclo`),
  },
  {
    id: 'profissoes', nome: 'Profissões e pessoas', icone: 'martelo',
    palavras: lista(`astronauta, bailarina, barbeiro, bombeiro, bruxa, caçador, cantor, carteiro, cavaleiro, cientista, cozinheiro, dentista, detetive, eletricista, enfermeira, esqueleto, fada, fantasma, faxineiro, fotógrafo, garçom, jardineiro,
      jogador de futebol, juiz, ladrão, mágico, maquinista, marinheiro, mecânico, médico, mergulhador, motorista, múmia, noiva, padeiro, palhaço, pedreiro, pescador, pintor, pirata, policial, professor, rainha, rei, robô, sereia, soldado,
      surfista, vampiro, vaqueiro, zumbi`),
  },
  {
    id: 'esportes', nome: 'Esportes e brincadeiras', icone: 'pipa',
    palavras: lista(`amarelinha, arco e flecha, basquete, boliche, boxe, cabo de guerra, cabra-cega, capoeira, corrida, dominó, esconde-esconde, escalada, esgrima, futebol, futebol americano, ginástica, golfe, gol de bicicleta, handebol, judô,
      levantamento de peso, natação, paraquedismo, peteca, pião, pingue-pongue, pipa, pular corda, quebra-cabeça, queimada, remo, salto em altura, salto com vara, sinuca, skate, surfe, tênis, tiro ao alvo, truco, vôlei, xadrez, ioga`),
  },
  {
    id: 'acoes', nome: 'Ações', icone: 'coração',
    palavras: lista(`abraçar, acordar, beber, beijar, brigar, cair, cantar, casar, chorar, chutar, comer, correr, cozinhar, dançar, desenhar, dirigir, dormir, escalar, escorregar, escovar os dentes, escrever, espirrar, estudar, fotografar, fugir, gritar,
      jogar videogame, lavar louça, ler, mergulhar, nadar, passar roupa, pedir carona, pensar, pentear, pescar, pintar, pular, remar, rezar, rir, roncar, soprar, sonhar, subir escada, tomar banho, tropeçar, varrer, voar`),
  },
  {
    id: 'brasil', nome: 'Brasil', icone: 'bandeira',
    palavras: lista(`acarajé, açaí, arara, baiana, bandeira, berimbau, biquíni, bumba meu boi, cachaça, caipirinha, cangaceiro, capivara, capoeira, carnaval, carro de som, chimarrão, churrasco, coco, Cristo Redentor, curupira, escola de samba, feijoada,
      festa junina, filtro de barro, fusca, futebol, garoa, guaraná, jangada, mandioca, mula sem cabeça, onça, orelhão, pandeiro, pão de açúcar, pão de queijo, pastel de feira, Pelé, pipa, quadrilha, rede, saci, samba, sertão, tucano, trio elétrico,
      Vitória-régia`),
  },
];

// Batucada: ritmos prontos. Uma linha por instrumento, na ordem de INSTRUMENTOS (public/js/jogos/regras.js).
export const RITMOS = {
  samba: { nome: 'Samba', bpm: 104, grade: ['....x..x....x..x', 'x..x.xx.x..x.xx.', 'xxxxxxxxxxxxxxxx', 'x.x.xx.x.x.xx.x.', 'x..x..x...x.x...', '..x..x....x..x..', 'x..xx..xx..xx..x', '..x...x...x..x..'] },
  funk: { nome: 'Funk', bpm: 130, grade: ['x..x..x...x.x...', '....x..x....x..x', '..x...x...x...x.', 'x.....x..x......', '...x......x.....', '................', 'x..x..x...x.x...', 'x...........x...'] },
  baiao: { nome: 'Baião', bpm: 112, grade: ['x..x....x..x....', '......x.......x.', 'x.xxx.xxx.xxx.xx', '................', '..x...x...x...x.', '............x.x.', 'x..x....x..x....', '..x..x....x..x..'] },
  rock: { nome: 'Rock', bpm: 118, grade: ['x.....x.x.x.....', '....x.......x...', 'x.x.x.x.x.x.x.x.', '................', '................', '................', 'x.x.x.x.x.x.x.x.', 'x.....x.....x...'] },
  lofi: { nome: 'Lo-fi', bpm: 78, grade: ['x......x..x.....', '....x.......x...', 'x.x.x.xxx.x.x.xx', '..............x.', '................', '................', 'x......x..x.....', 'x.....x...x.....'] },
  vazio: { nome: 'Do zero', bpm: 100, grade: ['................', '................', '................', '................', '................', '................', '................', '................'] },
};
