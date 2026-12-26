# Sala Privada

Uma sala só para a galera: canais de texto que guardam mensagens e imagens, salas de voz com câmera e quantas telas e janelas quiser, vídeos do YouTube sincronizados em cada sala de voz. Cada pessoa entra com a própria conta (e-mail e senha) e dá para instalar como app no PC e no celular.

- **Foto de perfil:** em Configurações, "Trocar foto" põe uma foto no lugar das iniciais (o app recorta quadrada e pequena, 256 px). Todo mundo vê na lista de pessoas, nas salas de voz, no palco e nas conversas privadas.
- **Contas:** qualquer pessoa se cadastra com nome (ou apelido), e-mail e senha, e a conta só é criada quando ela abre o link que chega no e-mail (vale 24 h). Até lá não existe conta nenhuma: e-mail digitado errado não vira conta, e é só se cadastrar de novo com o certo (o link anterior para de valer). Quem veio por um convite já cai no servidor dele ao abrir o link, mesmo em outro aparelho. Depois é só e-mail e senha, e o aparelho fica lembrado por 180 dias. Quem esquece a senha recebe um link para trocar (vale 1 h). Dá para trocar o nome e a senha em Configurações.
- **Host e admins:** quem criar a conta com o `ADMIN_EMAIL` (e confirmar) é o host. Só ele vê **Gerenciar servidores** (no menu do nome do servidor ou em Configurações): cria, renomeia e apaga servidores, copia ou troca o link de convite, coloca e tira membros e desbane. Só o host dá e tira o cargo de admin. Admins (e o host) clicam numa pessoa em **Pessoas** (ou numa sala de voz), ou usam o botão direito nela, para mutar, tirar da sala de voz, expulsar ou banir do servidor; em Configurações → Painel de admin apagam contas. Trocar a senha de quem esqueceu é só com o host (no mesmo painel), ou a pessoa usa "Esqueci minha senha". Admin não mexe em outro admin nem no host.
- **Barra de servidores:** como no Discord, uma barra à esquerda com as mensagens privadas em cima e um ícone por servidor (com um pontinho quando tem mensagem nova). O host escolhe o ícone de cada servidor em Gerenciar servidores; servidores com "game" ou "reunião" no nome já ganham o controle e a reunião.
- **Mensagens privadas:** botão direito em alguém → Mensagem privada (ou o ícone de balão no topo da barra → Nova conversa). Só as duas pessoas veem, dá para mandar imagens e arquivos, e as mensagens somem sozinhas depois de 7 dias (`DM_TTL_DAYS`) para não lotar o disco. Chega um aviso e um contador no ícone quando alguém te escreve.
- **Botão direito numa pessoa:** na lista de Pessoas, numa sala de voz ou no palco abre um menu com mensagem privada, volume, fixar no palco e, para admins, mutar, tirar da sala, expulsar e banir. Passar o mouse acende a pessoa.
- **Servidores e convites:** cada servidor tem um link de convite (`https://site/convite/CODIGO`). Quem abre o link entra ou cria a conta e já cai no servidor; também dá para colar o código em "Entrar com um convite", no menu do nome do servidor. Uma conta pode estar em quantos servidores quiser. Quem ainda não está em nenhum vê uma tela pedindo um convite ao dono do site. Expulso pode voltar pelo convite; banido não (até o host desbanir). Trocar o link faz o antigo parar de funcionar.
- **Passe de visita:** um admin cria, no menu do nome do servidor, um link (`https://site/visita/CODIGO`) que vale até a hora escolhida (de 1 minuto a 7 dias). Quem abre só escolhe um nome e entra, sem e-mail nem senha. Quando o passe vence, a visita sai sozinha; cancelar o passe fecha o link, mas quem já entrou fica até a hora marcada. Visita não vira admin, não manda mensagem privada nem entra em outros servidores, e pode criar a conta dela quando quiser.
- **Canais de texto:** só admins (e o host) criam, renomeiam e apagam canais de texto e de voz, pelo **+** e pela engrenagem na lista à esquerda. Tudo fica guardado: texto, imagens (dá para colar com Ctrl+V ou arrastar para o chat) e arquivos de até 25 MB. Quem mandou pode apagar a própria mensagem.
- **Salas de voz:** clicar numa sala entra nela. Cada sala tem a sua voz, câmeras, telas, vídeos, mesa de sons e um chat ao lado. Quem está em outra sala não ouve nem vê nada, e o servidor também barra isso. Quando todo mundo sai e a sala fica vazia por 10 s, o chat dela e a fila de vídeos zeram (os canais de texto nunca são apagados).

- **Site e sinalização:** Node.js num container, publicado pelo Cloudflare Tunnel (sem abrir portas).
- **Voz, vídeo e telas:** Cloudflare Realtime (SFU). Grátis até 1.000 GB por mês; o app para câmera e telas em 900 GB para nunca passar disso.
- **Lives:** quando alguém da sala de voz começa a compartilhar a tela, ela já abre no palco (e as que já estão rolando abrem ao entrar na sala). Na casa elas não abrem sozinhas. Quem quiser gastar menos dados desliga em Configurações → "Abrir as telas dos amigos automaticamente" e passa a clicar em Assistir.
- **Dois tipos de sala de voz:** o admin escolhe ao criar (ou editar) o canal. O **Palco** mostra todo mundo em quadros, com câmeras e telas. A **Casa** é para esperar a galera: nove cômodos em 3D, com jogos e um cinema.
- **Casa:** quarto, biblioteca, ateliê, cozinha, sala, cinema, salão, estúdio e quintal, desenhados em WebGL (sem biblioteca nenhuma). Só quem está no mesmo cômodo se ouve e se vê, e o servidor barra quem tentar puxar a voz de outro. Quem liga **Ouvir a casa toda** ouve também a voz (câmera e tela não) de quem está nos outros cômodos, e isso aparece para todo mundo na lista de pessoas. Dá para trocar de cômodo andando até a porta ou pela barra embaixo, que mostra quem está onde; o sino chama todo mundo para o seu cômodo. Clicar no chão anda, Espaço pula e as teclas 1 a 6 reagem. A foto de perfil fica na roupa do boneco, e a câmera, quando ligada, aparece no rosto. O app acha o rosto na câmera e deixa ele no meio da bolinha, chegando mais perto quando precisa; isso roda no navegador de quem está vendo (`public/js/enquadro.js` e `acha-rosto.js`, com o modelo [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet), MIT, em `public/modelos/rosto.bin`), então não pesa no servidor nem manda a imagem para outro lugar. "Som por distância" deixa mais baixo quem está longe. O botão do abajur troca o clima (luz, chuva, festa...) para todo mundo.
- **Guarda-roupa:** cada um escolhe o chapéu, o rosto (óculos, barba, bigode...) e a roupa do seu boneco no botão da camiseta, na casa, ou em Configurações. Tudo é liberado para todo mundo, muitas peças trocam de cor, e a escolha fica na conta. A lista das peças está em `public/js/roupas.js` (é por ela que o servidor confere o que chega) e o desenho de cada uma, feito por código, em `public/js/figurino.js`. Para criar uma peça, acrescente nos dois.
- **Casa grande:** no computador, o botão **Tela cheia** faz a casa ocupar o monitor inteiro; o mapa e os controles vão para os lados, e o painel e os canais abrem por cima quando alguém pede. No celular, **Virar a tela** abre deitado mesmo com o giro automático desligado (no iPhone, que não deixa, basta virar o aparelho). Sair da casa sai da tela cheia.
- **Nitidez da casa:** ela começa na resolução da tela e, se a placa de vídeo tiver folga, sobe até 1,5x para tirar o serrilhado. Se os quadros atrasam, desce sozinha. Não tem o que configurar.
- **Jogos da casa** (a etiqueta de cada jogo mostra quantas pessoas cabem). A aba **Jogos**, no painel ao lado, lista todos: um clique leva o boneco até o cômodo e abre o jogo. O **?** no alto de cada jogo abre as regras e os controles; os textos ficam em `public/js/jogos/ajuda.js`, e quem mudar uma regra no servidor precisa mudar ali também.
  - Quarto: Quatro em linha (1 a 4), Uno (2 a 6, em 14 versões: Clássico, Empilhar, 7 e 0, No Mercy, Flip, All Wild, Attack, Triple Play, Spin, Dare, Flash, Party, Teams e H2O; quem esquece de gritar UNO é pego) e Ludo (4, com partida curta ou completa).
  - Biblioteca: STOP na lousa (escolher os temas, gritar STOP e conferir as respostas uns dos outros), Cinco letras no quadro ao lado (adivinhar juntos uma palavra, duas no Dueto ou quatro no Quarteto, com 6, 7 e 9 chutes; como no Termo, dá para clicar numa casinha e deixar a letra fixa nela; as três grades correm ao mesmo tempo; só valem palavras do dicionário, tiradas do [VERO](https://pt-br.libreoffice.org/projetos/projeto-vero-verificador-ortografico/), LGPLv3/MPL) e Xadrez na mesa de estudo (2).
  - Ateliê: Rabisco, Guerra de tinta e Telefone sem fio (3 a 8), em que cada folha passa de mão em mão, uma frase vira desenho, o desenho vira frase, e no fim todo mundo folheia junto. No Rabisco escolhe-se um tópico (animais, comidas, filmes...), cada um desenha na sua vez e os outros adivinham no texto; sozinho, quem desenha é o Pinguim. Na Guerra de tinta (4), ganha quem pintar mais chão.
  - Cozinha: X-tudo (1 a 4), montar os lanches na ordem do pedido sem queimar a chapa, Cobrinha (2 a 6) e, na mesinha, Dominó (2 a 4), cada um por si, com as 28 pedras: quem não tem o que jogar compra do monte.
  - Sala: Invasores no fliperama (1 a 4), Damas nas regras brasileiras (2) e Mentiroso no balcão (2 a 4), no estilo do Liar's Bar: cada um baixa de 1 a 3 cartas viradas e jura que são da mesa; quem for pego mentindo, ou duvidar à toa, puxa o gatilho de um revólver com bala em uma das seis câmaras (o som do tiro é gerado por código em `public/js/jogos/arma.js`). O último de pé ganha.
  - Salão: Sinuca (2 a 4, um contra o outro ou em duplas), lisas contra listradas e a 8 no fim. As bolas seguem uma física própria, com efeito, tabela e bola na mão depois da falta; a conta fica em `public/js/jogos/sinuca-regras.js` e é a mesma no servidor e em cada tela. Na lousa, Sintonia (2 ou mais): uma pessoa vê o alvo e dá uma pista, os outros acertam o ponteiro juntos. Na mesinha, Quem sou eu? (2 a 8), com o papel na testa do boneco. As réguas, os personagens e as frases ficam em `server/banco-festa.js`.
  - Estúdio: Batucada, Rastro (2 a 6), em que ninguém pode encostar nas linhas, e, no cartaz de "Procura-se", Impostor (3 ou mais): todo mundo recebe a mesma palavra, menos um. Cada um dá uma dica em voz alta e depois a mesa vota em quem estava fingindo. As palavras são as do Rabisco (`server/palavras.js`).
  - Quintal: Golzinho, Minigolfe (1 a 6) em seis mundos de seis buracos, cada um com os seus obstáculos, ou a Volta ao mundo, com um buraco sorteado de cada (os campos estão em `public/js/jogos/golfe-campos.js`), e Truco na mesa de bar (mano a mano ou em duplas, até 12), paulista com vira ou mineiro com manilha fixa, com mão de onze e mão de ferro. Quem senta de frente é parceiro. A câmera de quem está sentado aparece ao lado do nome, na mesa, para os sinais; clicar nela mostra de perto (`public/js/jogos/cameras.js`).
  - Faltou gente? Os pinguins completam (menos no Impostor, que é só de gente). Quem perde a internet tem 15 segundos para voltar na mesma partida; depois disso um pinguim assume o lugar (no xadrez e nas damas, quem ficou ganha). Quando todo mundo sai, o jogo volta para o começo.
  - As regras que valem ficam no servidor, um arquivo por jogo em `server/`; a parte da tela está em `public/js/jogos/`. Um cômodo pode ter até três jogos (ou nenhum, como o Cinema): a lista está em `public/js/jogos/regras.js`. Os baralhos do Truco e do Mentiroso são desenhados por código em `public/js/jogos/cartas.js`, e o do Uno em `uno-cartas.js`. Cada versão do Uno é uma linha em `MODOS`, no `uno-regras.js`: o baralho e as regras que mudam.
- **Cinema:** o cômodo só para filme, com telão fixo, poltronas e pipoca. O que está na fila de vídeos passa ali já de perto, e as luzes baixam enquanto o filme roda. Passando o mouse na tela, o botão **Afastar** mostra a sala inteira, e **Aproximar** volta. Nos outros cômodos não há tela fixa: um telão desce quando alguém assiste a alguma coisa.
- **Tela dentro da casa:** quem compartilha a tela ganha um botão **Assistir** em cima do boneco. Quem aperta vê um telão descer no cômodo e a câmera chegar perto; a luz da tela colore as paredes. Nada baixa até alguém apertar, e sair do cômodo fecha o telão.
- **Palco:** cada câmera, tela e pessoa sem câmera vira um quadro. O alfinete de um quadro fixa ele em cima, grande; dá para fixar quantos quiser (duas telas de alguém lado a lado, por exemplo) e os outros viram uma faixa de quadros menores. Esc desafixa tudo. Dá para arrastar os quadros (com o mouse, ou segurando com o dedo): como os widgets do celular, enquanto arrasta os outros já abrem espaço. Soltar um quadro na área dos fixados fixa ele ali, e tirar de lá desafixa. O vídeo do YouTube também pode ir para o palco: o botão no canto do vídeo (na aba Vídeo) leva ele para junto das telas e das pessoas, sem recarregar; lá ele é um quadro como os outros (dá para fixar, arrastar ou mandar de volta). Fixar e arrumar só muda a sua tela.
- **Vídeo:** player do YouTube em cada pessoa, sincronizado pelo servidor. O botão no canto do vídeo (ou dois cliques nele) põe em tela cheia; Esc sai. Link de playlist (ou de um vídeo dentro de uma playlist) põe a playlist inteira na fila, até 300 vídeos por sala: o app lista os vídeos pelo player do YouTube (playlists comuns e Mix) e, quando ele não lista (como os Envios de um canal), o servidor lê a página da playlist. Vídeos privados ou removidos saem da fila sozinhos. Dá para arrastar os vídeos da fila (no celular, segurando com o dedo) para mudar a ordem, e **Embaralhar** mistura todos. No palco, qualquer um pula o vídeo; na casa é por votação: pula quando mais da metade de quem está no cômodo votar.
- **Anexos:** imagens e arquivos de até 25 MB, mandados no chat (dá para arrastar para qualquer chat aberto). Não existe mais envio de arquivos grandes.
- **Mesa de sons:** 11 efeitos gerados por código (`npm run sounds`) e qualquer pessoa pode adicionar os seus, de até 3 minutos (WAV grande demais vira um WAV menor antes de subir). Só um admin tira sons da mesa.
- **Conectando a voz:** ao entrar numa sala de voz, um quadrinho no palco mostra o que já funciona (ouvir, ver câmeras e telas, ligar a câmera, falar) e some quando tudo fica pronto. Quem já está na sala vê três pontinhos e a foto mais clara de quem ainda está conectando. O console do navegador mostra quanto cada etapa levou (`[voz] ...`). Sair de uma sala (ou trocar de sala) não desmonta a voz na hora: por 10 s o microfone fica pronto, desligado e sem ninguém ouvir, e voltar nesse tempo põe a voz no ar de novo sem reconectar. Depois disso tudo fecha e o navegador apaga o aviso de microfone em uso.
- **Microfone que ninguém ouve:** se o navegador bloqueou o microfone, ainda espera a permissão, não conseguiu abrir o aparelho ou ele só manda silêncio, aparece um aviso com o que fazer. No Chrome, no Edge e no Brave atuais o botão do aviso pede a permissão de novo mesmo depois de um "Nunca permitir", inclusive no app instalado. Os outros veem "sem microfone" no lugar de "na call", e o motivo vai para o log.
- **Navegadores:** a sala é testada no Google Chrome e no Brave (computador e Android). Nos outros (Edge, Opera, Firefox, Safari, Chrome antigo, iPhone, navegador de dentro do Instagram) aparece um aviso com o motivo e o link para baixar um dos dois; fechado, ele só volta depois de 14 dias. As regras estão em `public/js/navegador.js`.
- **Uma conta, um lugar:** entrar na voz por outra aba ou outro aparelho leva a voz para lá, sem deixar um fantasma na sala.
- **Monitor:** se o áudio ou a câmera de alguém para de chegar, o app refaz a conexão sozinho; se o problema é de quem transmite, o servidor pede para o app dessa pessoa reconectar.

## Lendo os logs

```bash
docker logs -f sala-privada
```

Cada problema aparece com o que aconteceu e, logo abaixo, **→ O que fazer**. Erros que se repetem viram um contador em vez de lotar o log.

## Rodando no servidor

O app roda no Orange Pi (`orangepi@100.81.141.54`, Tailscale) e monta o app a partir da `main` no GitHub, nunca do PC: só entra no ar o que já teve **push** na `main`.

Primeira vez:

```bash
git clone https://github.com/Rincon23/Sala-Privada.git ~/sala-privada
cd ~/sala-privada
cp .env.example .env   # e preencha as chaves do Realtime, ADMIN_EMAIL e o SMTP
docker compose up -d --build
```

Para atualizar, depois do push:

```bash
ssh orangepi@100.81.141.54 'cd ~/sala-privada && ./update.sh'
```

O `update.sh` puxa a `main`, remonta o container e mostra qual commit ficou no ar, com o status e o log. O `.env` fica só no servidor e nunca vai para o GitHub.

No Cloudflare Tunnel, a rota de `live.rincon.dev.br` aponta para `http://172.17.0.1:8380` , no túnel **Orangepi** (o cloudflared roda em Docker na rede padrão).

### Chaves do Cloudflare Realtime

No painel da Cloudflare: **Realtime → Serverless SFU → Create**. Copie o App ID e o App Secret para o `.env`:

```
REALTIME_APP_ID=...
REALTIME_APP_SECRET=...
```

Depois recrie o container: `docker compose up -d --force-recreate`.

### Outras opções do `.env`

| Variável | Para quê |
|---|---|
| `ADMIN_EMAIL` | E-mail do host. Quem criar a conta com ele e confirmar é o host. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Por onde saem os e-mails de confirmar conta e de trocar senha. No Gmail: `smtp.gmail.com`, `465`, o Gmail e uma senha de app ([myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)). Sem isso, os e-mails só aparecem no log. |
| `MAIL_FROM` | Remetente dos e-mails (padrão `Sala Privada <SMTP_USER>`). |
| `PUBLIC_URL` | Endereço do site nos links dos e-mails (padrão: o endereço por onde a pessoa entrou). |
| `MONTHLY_LIMIT_GB` | Quanto do plano grátis pode ser usado antes de pausar câmera e telas (padrão 900). |
| `DM_TTL_DAYS` | Depois de quantos dias as mensagens privadas somem (padrão 7). |
| `CHAT_FILE_MAX_MB` | Tamanho máximo de cada imagem ou arquivo mandado no chat (padrão 25). |

### O que fica guardado

Tudo fica no volume `dados` do Docker (`/data` no container): `users.json` (as contas, com as senhas só em hash), `signups.json` (cadastros esperando o clique no link, somem em 24 h), `sessions.json` (os aparelhos logados), `servers.json` (os servidores e membros), `channels.json` (os canais), `messages/` (uma linha por mensagem, um arquivo por canal) e `attachments/` (as imagens e arquivos do chat) e `avatars/` (as fotos de perfil). Para fazer backup das mensagens, copie essa pasta. Apagar um canal apaga as mensagens e imagens dele de vez. O chat das salas de voz é apagado sozinho sempre que a sala esvazia, e as conversas privadas (também em `messages/`) perdem as mensagens com mais de 7 dias.

## Desenvolvendo

```bash
npm install
npm start          # http://localhost:8380
npm run icons      # regera os PNGs do app a partir do desenho em scripts/make-icons.mjs
```

Sem as chaves do Realtime, o chat e os vídeos funcionam; voz e vídeo ficam desligados.
