// O que os jogos de conversa sorteiam: as réguas do Sintonia, os papéis do Quem sou eu? e as frases do Telefone sem fio.

export const REGUAS = `Frio|Quente
Comida ruim|Comida boa
Barato|Caro
Sem graça|Engraçado
Fácil|Difícil
Seguro|Perigoso
Fraco|Forte
Antigo|Moderno
Feio|Bonito
Pequeno|Grande
Silencioso|Barulhento
Lento|Rápido
Inútil|Útil
Saudável|Faz mal
Cheiro ruim|Cheiro bom
Ninguém conhece|Todo mundo conhece
Filme ruim|Filme bom
Coisa de criança|Coisa de adulto
Coisa simples|Coisa luxuosa
Macio|Duro
Triste|Feliz
Normal|Esquisito
Perda de tempo|Vale a pena
Dá sono|Dá energia
Vergonha|Orgulho
Pouco assustador|Muito assustador
Presente ruim|Presente bom
Superestimado|Subestimado
Dura pouco|Dura muito
Pouco nutritivo|Muito nutritivo
Lugar ruim para um encontro|Lugar bom para um encontro
Profissão chata|Profissão legal
Animal fofo|Animal feroz
Crime leve|Crime grave
Pecado leve|Pecado grave
Música para dormir|Música para dançar
Vilão|Herói
Comida de dia de semana|Comida de festa
Seco|Molhado
Leve|Pesado
Redondo|Pontudo
Coisa de calmo|Coisa de nervoso
Não precisa de talento|Precisa de muito talento
Desculpa ruim para faltar|Desculpa boa para faltar
Superpoder inútil|Superpoder útil
Apelido ruim|Apelido bom
Lanche|Refeição
Coisa de manhã|Coisa de madrugada
Fácil de esquecer|Impossível de esquecer
Fácil de achar|Difícil de achar
Coisa de introvertido|Coisa de extrovertido
Fica melhor frio|Fica melhor quente
Só de brincadeira|Muito sério
Limpo|Sujo
Educado|Mal-educado
Não faz falta|Não vivo sem
Pouco brasileiro|Muito brasileiro
Mentirinha|Mentirona
Ruim para levar à praia|Bom para levar à praia
Inútil no fim do mundo|Útil no fim do mundo
Jogo de sorte|Jogo de habilidade
Doce|Salgado
Dá para fazer sozinho|Precisa de muita gente
Cafona|Chique`.split('\n').map((l) => l.split('|'));

const lista = (t) => t.trim().split(/\s*,\s*/);
export const PERSONAGENS = {
  famosos: lista(`Pelé, Neymar, Marta, Ayrton Senna, Silvio Santos, Xuxa, Anitta, Ivete Sangalo, Roberto Carlos, Faustão, Fátima Bernardes, Luciano Huck, Rodrigo Faro, Ana Maria Braga, Raul Seixas, Tim Maia, Cristiano Ronaldo, Messi,
    Michael Jackson, Beyoncé, Shakira, Lady Gaga, Madonna, Elvis Presley, Albert Einstein, Charles Chaplin, Cleópatra, Napoleão, Leonardo da Vinci, Santos Dumont, Dom Pedro, Tiradentes, Isaac Newton, Frida Kahlo, William Shakespeare, Usain Bolt`),
  telas: lista(`Mônica, Cebolinha, Magali, Cascão, Chico Bento, Chaves, Seu Madruga, Quico, Chapolin, Bob Esponja, Patrick, Pikachu, Mario, Luigi, Sonic, Pac-Man, Goku, Naruto, Homer Simpson, Bart Simpson, Scooby-Doo, Salsicha, Pica-Pau, Mickey,
    Pato Donald, Pateta, Shrek, Burro do Shrek, Buzz Lightyear, Woody, Elsa, Olaf, Simba, Nemo, Dory, Ursinho Pooh, Minion, Barbie, Peppa Pig, Garfield, Pantera Cor-de-Rosa, Tom, Jerry, Zé Carioca, Emília, Saci`),
  filmes: lista(`Homem-Aranha, Batman, Coringa, Super-Homem, Mulher-Maravilha, Hulk, Thor, Homem de Ferro, Capitão América, Pantera Negra, Wolverine, Deadpool, Thanos, Flash, Harry Potter, Hermione, Voldemort, Darth Vader, Yoda, Luke Skywalker, Gandalf, Gollum,
    Indiana Jones, James Bond, Jack Sparrow, King Kong, Godzilla, Drácula, Frankenstein, Chucky, E.T., Exterminador do Futuro, Rocky Balboa, Forrest Gump, Sherlock Holmes, Zorro, Tarzan, Robin Hood, Peter Pan, Cinderela, Branca de Neve, Papai Noel, Zé Pequeno, João Grilo, Dona Hermínia`),
  coisas: lista(`Capivara, Girafa, Pinguim, Polvo, Jacaré, Pavão, Preguiça, Tubarão, Barata, Pernilongo, Vaca, Papagaio, Dinossauro, Unicórnio, Geladeira, Ventilador, Guarda-chuva, Escova de dentes, Papel higiênico, Controle remoto, Chinelo, Micro-ondas, Travesseiro, Despertador,
    Coxinha, Brigadeiro, Pão de queijo, Feijoada, Açaí, Pipoca, Abacaxi, Melancia, Violão, Bicicleta, Avião, Vulcão, Lua, Praia, Cristo Redentor, Torre Eiffel, Boleto, Wi-Fi`),
};

export const FRASES = `Um gato dirigindo um ônibus lotado
Uma vovó surfando num pão de queijo
Um pinguim vendendo sorvete na praia
Dois jacarés tomando café da manhã
Um dinossauro com medo de barata
A Mona Lisa comendo pastel na feira
Um astronauta regando uma planta na Lua
Um cachorro passeando com o dono na coleira
Uma girafa presa no elevador
Um polvo tocando bateria
Um robô chorando no casamento
Uma vaca pulando de paraquedas
Um bebê levantando peso na academia
Papai Noel de férias no Nordeste
Um tubarão no dentista
Uma galinha atravessando a rua de patinete
Um vampiro passando protetor solar
Um fantasma com medo do escuro
Um urso fazendo compras no mercado
Uma tartaruga ganhando uma corrida de carros
Um ninja escorregando na banana
Um rei lavando a louça
Uma sereia andando de bicicleta
Um elefante escondido atrás de uma árvore
Um pirata procurando os óculos
Um alienígena pedindo pizza
Um boneco de neve no churrasco
Um cavalo jogando videogame
Uma bruxa parada na blitz com a vassoura
Um zumbi fazendo ioga
Um macaco cortando o cabelo de um leão
Uma formiga carregando uma melancia
Um peixe pescando uma pessoa
Uma capivara no banho de espuma
Um super-herói preso na porta giratória
Um padeiro lutando boxe com uma baguete
Um caracol atrasado para o trabalho
Uma coruja dormindo na aula
Um sapo pedindo um beijo pelo celular
Um dragão apagando as velas do bolo
Um canguru carregando as compras na bolsa
Um mágico que tirou um porco da cartola
Uma múmia que acabou o papel higiênico
Um goleiro segurando um abacaxi
Uma banana fugindo de um macaco
Um camelo numa piscina de bolinhas
Uma abelha com alergia a flor
Um relógio correndo atrás de alguém
Um avião de papel com passageiros
Um cacto querendo um abraço`.split('\n');
