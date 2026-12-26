// Os campos do minigolfe: seis mundos de seis buracos. Só desenho e medidas; a conta da bola está em
// golfe-regras.js e a pintura em golfe-pintura.js.
//
// Cada campo cabe em 320 x 200, e isto é o que pode ter nele:
//   borda, blocos    polígonos: a madeira em volta e as paredes de dentro
//   areia, agua      elipses [x, y, rx, ry]
//   rios, pontes     polígonos: onde a bola cai, e o chão firme por cima deles
//   gelo             polígonos em que a bola quase não freia (liso: o campo todo)
//   setas            empurram a bola [x, y, largura, altura, ax, ay]
//   moinhos          [x, y, raio, voltas por segundo]
//   portas           vão e vêm [x, y, largura, altura, dx, dy, segundos]
//   rolantes         bolas que vão e vêm [x, y, raio, dx, dy, segundos] ou dão voltas [..., 1, começo de 0 a 1]
//   molas            jogam a bola longe [x, y, raio]
//   discos           giram e levam a bola [x, y, raio, voltas por segundo]
//   morros           [x, y, raio, força]: positiva empurra para fora, negativa puxa (planeta)
//   alcapoes         abrem e fecham [x, y, largura, altura, segundos, começo de 0 a 1]
//   canos            só de ida [entra x, y, sai x, y, ângulo, força, salto]: com salto, vira canhão
//   portais          de ida e volta [x, y, x, y]
//   rampas           a bola voa [x, y, largura, altura, lado]: 0 direita, 1 baixo, 2 esquerda, 3 cima
//   aberto           sem madeira em volta: saiu do chão, caiu. leve: o peso da bola no ar (1 é o normal)

const redondo = (x, y, rx, ry = rx, n = 16) => Array.from({ length: n }, (_, i) => [Math.round((x + Math.cos((i / n) * Math.PI * 2) * rx) * 10) / 10, Math.round((y + Math.sin((i / n) * Math.PI * 2) * ry) * 10) / 10]);
const caixa = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
// Uma tira de um ponto ao outro.
const faixa = (x1, y1, x2, y2, larga) => {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const [nx, ny] = [((y1 - y2) / d) * (larga / 2), ((x2 - x1) / d) * (larga / 2)];
  return [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]];
};
const TUDO = caixa(0, 0, 320, 200);

const QUINTAL = [
  {
    nome: 'Aquecimento', par: 2, saida: [44, 100], buraco: [274, 100],
    borda: [[16, 62], [304, 62], [304, 138], [16, 138]],
    blocos: [[[150, 82], [168, 100], [150, 118], [132, 100]]],
  },
  {
    nome: 'Cotovelo', par: 2, saida: [48, 44], buraco: [270, 160],
    borda: [[16, 16], [118, 16], [150, 48], [150, 124], [304, 124], [304, 188], [92, 188], [72, 168], [72, 72], [16, 72]],
    blocos: [[[196, 124], [212, 124], [212, 150], [196, 150]]],
    areia: [[112, 160, 22, 14]],
  },
  {
    nome: 'Moinho', par: 3, saida: [40, 100], buraco: [282, 100],
    borda: [[16, 44], [304, 44], [304, 156], [16, 156]],
    blocos: [[[150, 44], [170, 44], [170, 72], [150, 72]], [[150, 128], [170, 128], [170, 156], [150, 156]], [[232, 88], [240, 88], [240, 112], [232, 112]]],
    moinhos: [[160, 100, 25, 0.32]],
  },
  {
    nome: 'Prainha', par: 4, saida: [40, 164], buraco: [280, 40],
    borda: [[16, 16], [304, 16], [304, 188], [16, 188]],
    blocos: [[[16, 110], [96, 110], [96, 122], [16, 122]], [[224, 72], [304, 72], [304, 84], [224, 84]]],
    agua: [[160, 100, 46, 30]], areia: [[242, 34, 16, 20], [128, 168, 26, 13]],
  },
  {
    nome: 'Vaivém', par: 4, saida: [38, 40], buraco: [38, 160],
    borda: [[16, 16], [304, 16], [304, 184], [16, 184]],
    blocos: [[[16, 92], [228, 92], [228, 108], [16, 108]]],
    portas: [[120, 40, 10, 32, 0, 22, 2.6], [180, 160, 10, 32, 0, 22, 3.1], [266, 100, 34, 8, 20, 0, 2.2]],
    areia: [[92, 164, 20, 11]],
  },
  {
    nome: 'Esteira', par: 3, saida: [40, 172], buraco: [160, 100],
    borda: [[16, 16], [304, 16], [304, 188], [16, 188]],
    blocos: [[[64, 60], [256, 60], [256, 70], [74, 70], [74, 148], [64, 148]], [[108, 138], [246, 138], [246, 104], [256, 104], [256, 148], [108, 148]]],
    setas: [[20, 70, 40, 60, 0, -210], [90, 20, 130, 36, 210, 0], [262, 64, 38, 60, 0, 190]],
    agua: [[284, 170, 18, 14]], moinhos: [[214, 100, 20, -0.4]],
  },
];

const POLO = [
  {
    nome: 'Escorregão', par: 2, saida: [40, 108], buraco: [278, 62],
    borda: [[16, 76], [190, 76], [234, 34], [304, 34], [304, 94], [262, 94], [214, 140], [16, 140]],
    blocos: [[[140, 94], [154, 108], [140, 122], [126, 108]]],
    gelo: [caixa(84, 20, 128, 130)],
  },
  {
    nome: 'Bola de neve', par: 3, saida: [38, 100], buraco: [284, 100],
    borda: caixa(16, 36, 288, 128),
    blocos: [caixa(92, 36, 8, 42), caixa(92, 122, 8, 42), caixa(204, 36, 8, 42), caixa(204, 122, 8, 42), caixa(250, 84, 8, 32)],
    gelo: [caixa(100, 30, 104, 140)],
    rolantes: [[130, 100, 13, 0, 44, 3.4], [174, 100, 13, 0, -44, 2.6]],
  },
  {
    nome: 'Lago rachado', par: 3, saida: [42, 100], buraco: [278, 100],
    borda: [[60, 18], [260, 18], [304, 60], [304, 140], [260, 182], [60, 182], [16, 140], [16, 60]],
    gelo: [redondo(160, 100, 100, 74, 24)],
    agua: [[116, 74, 20, 14], [130, 146, 22, 14], [194, 106, 18, 17], [206, 46, 17, 11], [226, 156, 18, 11]],
  },
  {
    nome: 'Icebergs', par: 4, saida: [42, 152], buraco: [276, 50],
    borda: caixa(14, 14, 292, 172), rios: [TUDO],
    pontes: [redondo(46, 150, 40, 34, 9), faixa(70, 138, 118, 120, 24), redondo(136, 116, 36, 32, 8), faixa(146, 104, 190, 60, 24), redondo(200, 46, 34, 36, 7), faixa(216, 46, 256, 52, 24), redondo(276, 54, 36, 42, 9)],
    gelo: [faixa(70, 138, 118, 120, 24), faixa(146, 104, 190, 60, 24), faixa(216, 46, 256, 52, 24)],
  },
  {
    nome: 'Curva do pinguim', par: 3, saida: [46, 166], buraco: [274, 168],
    borda: [[16, 186], [16, 84], [30, 44], [64, 20], [106, 14], [214, 14], [256, 20], [290, 44], [304, 84], [304, 186], [244, 186], [244, 104], [226, 74], [94, 74], [76, 104], [76, 186]],
    gelo: [caixa(0, 0, 320, 112)],
    rolantes: [[160, 44, 12, 48, 0, 4.2]],
    areia: [[262, 132, 12, 9]],
  },
  {
    nome: 'Avalanche', par: 5, saida: [38, 162], buraco: [280, 38],
    borda: caixa(16, 14, 288, 172),
    blocos: [caixa(16, 128, 200, 8), caixa(104, 66, 200, 8)],
    gelo: [caixa(104, 74, 112, 54)],
    setas: [[218, 78, 84, 58, 0, 56], [18, 26, 84, 48, 0, 56]],
    rolantes: [[160, 101, 11, 40, 0, 3.8], [190, 40, 10, 0, 14, 2]],
  },
];

const PIRATA = [
  {
    nome: 'Prancha', par: 2, saida: [40, 100], buraco: [272, 100],
    borda: caixa(16, 62, 288, 76), rios: [caixa(128, 50, 56, 100)],
    rampas: [[108, 82, 18, 36, 0]],
  },
  {
    nome: 'Canhão', par: 3, saida: [38, 146], buraco: [272, 54],
    borda: caixa(16, 26, 288, 148), rios: [caixa(126, 20, 72, 160)],
    blocos: [caixa(68, 118, 8, 56), caixa(222, 26, 8, 52)],
    canos: [[98, 56, 114, 56, 24, 190, 1.35], [104, 148, 116, 138, -28, 215, 1.35]],
    areia: [[250, 120, 20, 14]],
  },
  {
    nome: 'Fogo cruzado', par: 4, saida: [38, 136], buraco: [282, 64],
    borda: caixa(16, 40, 288, 120),
    blocos: [caixa(118, 84, 8, 34), caixa(176, 40, 8, 40), caixa(176, 120, 8, 40), caixa(240, 80, 8, 34)],
    rolantes: [[92, 100, 9, 0, 48, 2.3], [150, 100, 9, 0, -48, 1.8], [212, 100, 9, 0, 48, 2.1]],
  },
  {
    nome: 'Arquipélago', par: 5, saida: [36, 152], buraco: [276, 84],
    borda: caixa(14, 14, 292, 172), rios: [TUDO],
    pontes: [caixa(0, 116, 96, 84), caixa(130, 110, 78, 90), caixa(122, 0, 88, 72), faixa(200, 42, 250, 42, 36), caixa(240, 0, 80, 112)],
    blocos: [caixa(200, 116, 8, 70)],
    rampas: [[78, 128, 18, 46, 0], [144, 110, 44, 18, 3]],
    areia: [[256, 90, 9, 13]],
  },
  {
    nome: 'Redemoinho', par: 3, saida: [38, 100], buraco: [284, 100],
    borda: [[16, 70], [80, 70], [104, 34], [216, 34], [240, 70], [304, 70], [304, 130], [240, 130], [216, 166], [104, 166], [80, 130], [16, 130]],
    discos: [[160, 100, 56, 0.24]], morros: [[160, 100, 60, -70]], agua: [[160, 100, 14, 14]],
  },
  {
    nome: 'Galeão', par: 3, saida: [44, 100], buraco: [282, 100],
    borda: [[18, 56], [54, 28], [214, 28], [262, 48], [308, 100], [262, 152], [214, 172], [54, 172], [18, 144]],
    blocos: [redondo(104, 100, 9, 9, 10), redondo(188, 100, 10, 10, 10), caixa(142, 28, 8, 38), caixa(142, 134, 8, 38)],
    alcapoes: [[128, 82, 36, 36, 3.4, 0]],
    rolantes: [[232, 100, 9, 0, 46, 2.7]],
    portas: [[74, 100, 8, 40, 0, 34, 3.8]],
  },
];

const DOCERIA = [
  {
    nome: 'Jujubas', par: 3, saida: [38, 100], buraco: [282, 100],
    borda: caixa(16, 38, 288, 124),
    molas: [[104, 68, 10], [104, 132, 10], [146, 100, 11], [188, 68, 10], [188, 132, 10], [232, 100, 11]],
  },
  {
    nome: 'Rosquinha', par: 2, saida: [38, 100], buraco: [284, 100],
    borda: [[16, 78], [92, 78], [114, 40], [160, 24], [206, 40], [228, 78], [304, 78], [304, 122], [228, 122], [206, 160], [160, 176], [114, 160], [92, 122], [16, 122]],
    discos: [[160, 100, 64, 0.2]], blocos: [redondo(160, 100, 18, 18, 14)],
  },
  {
    nome: 'Rio de chocolate', par: 4, saida: [40, 100], buraco: [280, 100],
    borda: caixa(16, 16, 288, 168),
    rios: [[[92, 0], [136, 0], [228, 200], [184, 200]]],
    pontes: [faixa(100, 52, 168, 52, 32), faixa(148, 148, 224, 148, 32)],
    molas: [[258, 74, 8], [258, 126, 8]],
    rolantes: [[232, 100, 12, 0, 52, 3.2]],
  },
  {
    nome: 'Pirulito', par: 3, saida: [34, 100], buraco: [226, 100],
    borda: [[16, 84], [156, 84], [170, 56], [196, 36], [226, 30], [256, 36], [282, 56], [296, 100], [282, 144], [256, 164], [226, 170], [196, 164], [170, 144], [156, 116], [16, 116]],
    rolantes: [[226, 100, 8, 34, 34, 4, 1, 0], [226, 100, 8, 34, 34, 4, 1, 0.333], [226, 100, 8, 34, 34, 4, 1, 0.667]],
    portas: [[104, 100, 8, 16, 0, 9, 2.2]],
  },
  {
    nome: 'Waffle', par: 4, saida: [34, 34], buraco: [286, 166],
    borda: caixa(16, 16, 288, 168),
    blocos: [caixa(56, 52, 28, 28), caixa(56, 120, 28, 28), caixa(146, 52, 28, 28), caixa(146, 120, 28, 28), caixa(236, 52, 28, 28), caixa(236, 120, 28, 28), caixa(101, 16, 28, 26), caixa(191, 158, 28, 26)],
    molas: [[115, 100, 10], [205, 100, 10], [205, 38, 8], [115, 162, 8]],
  },
  {
    nome: 'Fábrica', par: 5, saida: [36, 42], buraco: [282, 158],
    borda: caixa(16, 16, 288, 168),
    blocos: [caixa(16, 68, 224, 8), caixa(80, 126, 224, 8)],
    setas: [[72, 20, 120, 44, 90, 0], [130, 80, 70, 42, 45, 0], [20, 90, 56, 60, 0, 110]],
    portas: [[272, 74, 24, 8, 18, 0, 2.8]],
    molas: [[134, 159, 9], [210, 142, 7]],
  },
];

const CASARAO = [
  {
    nome: 'Cemitério', par: 3, saida: [38, 100], buraco: [282, 100],
    borda: [[16, 58], [60, 40], [260, 40], [304, 58], [304, 142], [260, 160], [60, 160], [16, 142]],
    blocos: [caixa(84, 58, 14, 24), caixa(84, 118, 14, 24), caixa(126, 88, 14, 24), caixa(168, 58, 14, 24), caixa(168, 118, 14, 24), caixa(210, 88, 14, 24)],
    rolantes: [[246, 100, 9, 0, 40, 3.4]],
  },
  {
    nome: 'Piso falso', par: 4, saida: [44, 56], buraco: [274, 144],
    borda: caixa(16, 28, 288, 144),
    blocos: [caixa(108, 28, 8, 92), caixa(204, 80, 8, 92)],
    alcapoes: [[86, 126, 52, 20, 3.6, 0], [140, 80, 38, 28, 3.6, 0.33], [182, 54, 52, 20, 3.6, 0.66], [232, 104, 32, 24, 3, 0.2]],
  },
  {
    nome: 'Espelhos', par: 3, saida: [34, 100], buraco: [284, 56],
    borda: caixa(16, 24, 288, 152),
    blocos: [caixa(108, 24, 8, 152), caixa(204, 24, 8, 152), caixa(248, 24, 8, 56)],
    portais: [[90, 46, 132, 152], [90, 154, 40, 46], [186, 46, 228, 152], [94, 100, 228, 46]],
    rolantes: [[78, 100, 8, 0, 22, 1.5], [160, 100, 12, 26, 26, 3.4, 1]],
  },
  {
    nome: 'Pêndulos', par: 3, saida: [40, 100], buraco: [280, 100],
    borda: caixa(16, 36, 288, 128),
    rios: [caixa(76, 20, 164, 160)], pontes: [caixa(70, 80, 176, 40)],
    rolantes: [[104, 100, 9, 0, 46, 2.4], [158, 100, 9, 0, -46, 2], [212, 100, 9, 0, 46, 2.2]],
  },
  {
    nome: 'Porão', par: 4, saida: [70, 42], buraco: [276, 158],
    borda: caixa(16, 14, 288, 172),
    blocos: [caixa(102, 14, 8, 112), caixa(196, 68, 8, 118), caixa(16, 88, 42, 8), caixa(154, 112, 42, 8), caixa(204, 100, 40, 8)],
    portais: [[34, 168, 284, 34]],
    alcapoes: [[250, 90, 50, 26, 3.2, 0]],
    rolantes: [[150, 78, 9, 28, 0, 2.8]],
  },
  {
    nome: 'Meia-noite', par: 3, saida: [34, 100], buraco: [246, 100],
    borda: [[16, 80], [72, 80], [86, 50], [116, 24], [160, 14], [204, 24], [234, 44], [262, 72], [270, 100], [262, 128], [234, 156], [204, 176], [160, 186], [116, 176], [86, 150], [72, 120], [16, 120]],
    moinhos: [[160, 100, 50, 0.14]],
    alcapoes: [[138, 20, 44, 26, 3.2, 0], [138, 154, 44, 26, 3.2, 0.5]],
    blocos: [caixa(222, 84, 6, 32)],
  },
];

const ESPACO = [
  {
    nome: 'Decolagem', par: 2, saida: [38, 100], buraco: [264, 100], aberto: true, leve: 0.6,
    borda: TUDO, rios: [TUDO], pontes: [caixa(18, 72, 108, 56), caixa(186, 58, 118, 84)],
    blocos: [caixa(296, 58, 8, 84)],
    rampas: [[106, 80, 20, 40, 0]],
  },
  {
    nome: 'Órbita', par: 2, saida: [40, 100], buraco: [280, 100], leve: 0.6,
    borda: [[16, 60], [60, 22], [260, 22], [304, 60], [304, 140], [260, 178], [60, 178], [16, 140]],
    blocos: [redondo(160, 100, 24, 24, 18)],
    morros: [[160, 100, 76, -190]],
    rolantes: [[160, 100, 7, 52, 52, 4.4, 1, 0.25]],
  },
  {
    nome: 'Passarela', par: 4, saida: [36, 158], buraco: [282, 122], aberto: true, leve: 0.6,
    borda: TUDO, rios: [TUDO],
    pontes: [caixa(18, 140, 126, 36), caixa(108, 34, 36, 142), caixa(108, 34, 116, 36), caixa(188, 34, 36, 106), caixa(188, 104, 114, 36)],
    blocos: [[[144, 144], [144, 176], [112, 176]], [[108, 66], [108, 34], [140, 34]], [[192, 34], [224, 34], [224, 66]], [[188, 108], [220, 140], [188, 140]], caixa(296, 104, 6, 36)],
  },
  {
    nome: 'Buraco de minhoca', par: 4, saida: [36, 100], buraco: [280, 100], aberto: true, leve: 0.6,
    borda: TUDO, rios: [TUDO],
    pontes: [caixa(18, 62, 78, 76), caixa(122, 18, 80, 60), caixa(122, 122, 80, 60), caixa(232, 58, 72, 84)],
    blocos: [caixa(90, 62, 6, 76), caixa(196, 18, 6, 60), caixa(122, 18, 80, 5), caixa(196, 122, 6, 60), caixa(122, 177, 80, 5), caixa(298, 58, 6, 84)],
    portais: [[80, 76, 134, 34], [80, 124, 134, 166], [184, 66, 244, 72], [184, 134, 244, 128]],
    rolantes: [[264, 100, 6, 0, 28, 2.4]],
  },
  {
    nome: 'Engrenagens', par: 3, saida: [34, 100], buraco: [284, 100], aberto: true, leve: 0.6,
    borda: TUDO, rios: [TUDO],
    pontes: [caixa(16, 70, 58, 60), caixa(130, 72, 52, 56), caixa(238, 62, 66, 76)],
    blocos: [caixa(298, 62, 6, 76)],
    discos: [[102, 100, 35, 0.13], [210, 100, 35, -0.13]],
  },
  {
    nome: 'Buraco negro', par: 3, saida: [38, 152], buraco: [282, 48], leve: 0.6,
    borda: [[16, 40], [40, 16], [304, 16], [304, 160], [280, 184], [16, 184]],
    agua: [[160, 100, 17, 17]], morros: [[160, 100, 92, -230]],
    setas: [[24, 40, 30, 70, 0, -120], [186, 144, 80, 32, 130, 0]],
    blocos: [caixa(236, 62, 8, 46), caixa(76, 92, 8, 46)],
  },
];

export const MUNDOS = [
  { id: 'quintal', nome: 'Quintal', campos: QUINTAL, tem: 'moinho, portões e esteiras' },
  { id: 'polo', nome: 'Polo Sul', campos: POLO, tem: 'gelo liso e bolas de neve' },
  { id: 'pirata', nome: 'Ilha Pirata', campos: PIRATA, tem: 'rampas, canhões e redemoinho' },
  { id: 'doce', nome: 'Doceria', campos: DOCERIA, tem: 'jujubas que rebatem e rosquinha que gira' },
  { id: 'casarao', nome: 'Casarão', campos: CASARAO, tem: 'alçapões, pêndulos e espelhos' },
  { id: 'espaco', nome: 'Espaço', campos: ESPACO, tem: 'gravidade, portais e chão sem beirada' },
];
// Todos os buracos numa lista só: o servidor manda o número de cada um.
export const CAMPOS = MUNDOS.flatMap((m) => m.campos.map((c) => Object.assign(c, { mundo: m.id })));
// Um buraco de cada mundo, sorteado na hora.
export const VOLTA = { id: 'volta', nome: 'Volta ao mundo', tem: 'um buraco sorteado de cada mundo' };
export const JEITOS_GOLFE = [...MUNDOS, VOLTA];
export const camposDe = (id) => {
  if (id === VOLTA.id) return MUNDOS.map((m) => CAMPOS.indexOf(m.campos[Math.floor(Math.random() * m.campos.length)]));
  return (MUNDOS.find((m) => m.id === id) || MUNDOS[0]).campos.map((c) => CAMPOS.indexOf(c));
};
