// Os desenhos do Pinguim, para o Rabisco funcionar com uma pessoa só: ele desenha aos poucos e a
// galera adivinha. Coordenadas numa folha de 1000 x 750; os detalhes que entregam ficam para o fim.

const PRETO = '#1b1b1f';
const VERM = '#e5484d';
const LARA = '#f28c28';
const AMAR = '#f5c542';
const VERDE = '#3fa65a';
const AZUL = '#2f7de1';
const ROXO = '#7c4dff';
const ROSA = '#e75aa0';
const MARR = '#8a5a34';
const CINZA = '#9aa0aa';

const arco = (cx, cy, rx, ry = rx, de = 0, ate = 360) => {
  const n = Math.max(6, Math.ceil(Math.abs(ate - de) / 14));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((de + ((ate - de) * i) / n) * Math.PI) / 180;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  }).flat();
};
// Liga os pontos com retas cheias de pontinhos, para o traço nascer devagar como uma mão desenhando.
const reta = (...p) => {
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const [x0, y0, x1, y1] = [p[i - 2], p[i - 1], p[i], p[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 34));
    for (let k = 1; k <= n; k++) out.push(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
  }
  return out;
};
const onda = (x0, x1, y, h, voltas) => Array.from({ length: voltas * 8 + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / (voltas * 8), y + Math.sin((i / 8) * Math.PI * 2) * h]).flat();

const D = {
  sol: [[LARA, 14, arco(500, 375, 120)], ...[0, 45, 90, 135, 180, 225, 270, 315].map((a) => [AMAR, 14, reta(500 + Math.cos((a * Math.PI) / 180) * 165, 375 + Math.sin((a * Math.PI) / 180) * 165, 500 + Math.cos((a * Math.PI) / 180) * 250, 375 + Math.sin((a * Math.PI) / 180) * 250)])],
  casa: [[PRETO, 12, reta(300, 640, 300, 370, 700, 370, 700, 640, 300, 640)], [PRETO, 12, reta(460, 640, 460, 500, 560, 500, 560, 640)], [AZUL, 10, reta(350, 430, 430, 430, 430, 500, 350, 500, 350, 430)], [VERM, 14, reta(260, 380, 500, 180, 740, 380)], [CINZA, 10, reta(620, 270, 620, 190, 670, 190, 670, 315)]],
  peixe: [[AZUL, 12, arco(460, 375, 210, 120)], [AZUL, 12, reta(660, 375, 800, 270, 780, 375, 800, 480, 660, 375)], [PRETO, 14, arco(340, 340, 12)], [AZUL, 9, arco(400, 375, 50, 80, -70, 70)], [PRETO, 9, arco(290, 400, 40, 30, 20, 100)]],
  flor: [[VERDE, 14, reta(500, 700, 500, 400)], [VERDE, 12, arco(560, 560, 60, 30, 180, 540)], ...[0, 72, 144, 216, 288].map((a) => [ROSA, 12, arco(500 + Math.cos((a * Math.PI) / 180) * 85, 290 + Math.sin((a * Math.PI) / 180) * 85, 52)]), [AMAR, 34, arco(500, 290, 18)]],
  barco: [[AZUL, 10, onda(150, 850, 600, 14, 6)], [MARR, 14, reta(280, 490, 720, 490, 640, 585, 360, 585, 280, 490)], [MARR, 12, reta(500, 490, 500, 150)], [VERM, 12, reta(515, 170, 690, 440, 515, 440, 515, 170)], [VERM, 12, reta(485, 220, 350, 440, 485, 440, 485, 220)]],
  árvore: [[MARR, 16, reta(460, 690, 470, 450)], [MARR, 16, reta(545, 690, 535, 450)], [VERDE, 14, arco(390, 380, 95, 90, 60, 280)], [VERDE, 14, arco(500, 260, 120, 105, 190, 350)], [VERDE, 14, arco(615, 380, 95, 90, -100, 120)], [VERDE, 14, reta(430, 460, 570, 460)], [VERM, 24, arco(430, 350, 8)], [VERM, 24, arco(560, 310, 8)], [VERM, 24, arco(590, 410, 8)]],
  gato: [[PRETO, 12, arco(500, 400, 170, 150)], [VERDE, 16, arco(435, 370, 16, 24)], [VERDE, 16, arco(565, 370, 16, 24)], [ROSA, 14, reta(485, 425, 515, 425, 500, 442, 485, 425)], [PRETO, 9, arco(475, 445, 25, 25, 0, 150)], [PRETO, 9, arco(525, 445, 25, 25, 30, 180)], [PRETO, 7, reta(390, 430, 270, 410)], [PRETO, 7, reta(390, 450, 270, 465)], [PRETO, 7, reta(610, 430, 730, 410)], [PRETO, 7, reta(610, 450, 730, 465)], [PRETO, 12, reta(350, 330, 340, 190, 440, 260)], [PRETO, 12, reta(650, 330, 660, 190, 560, 260)]],
  carro: [[PRETO, 16, arco(340, 560, 60)], [PRETO, 16, arco(670, 560, 60)], [VERM, 14, reta(275, 555, 190, 545, 190, 440, 330, 420, 410, 310, 610, 310, 700, 420, 820, 445, 820, 550, 735, 558)], [VERM, 12, reta(402, 560, 608, 560)], [AZUL, 10, reta(375, 420, 430, 340, 500, 340, 500, 420, 375, 420)], [AZUL, 10, reta(530, 420, 530, 340, 600, 340, 650, 420, 530, 420)]],
  coração: [[VERM, 18, [...arco(420, 300, 90, 85, 150, 330), ...arco(580, 300, 90, 85, 210, 390), ...reta(658, 343, 500, 560, 342, 343)]]],
  estrela: [[AMAR, 16, reta(500, 150, 560, 320, 740, 325, 597, 435, 648, 610, 500, 505, 352, 610, 403, 435, 260, 325, 440, 320, 500, 150)]],
  'guarda-chuva': [[MARR, 14, reta(500, 260, 500, 620)], [MARR, 14, arco(460, 620, 40, 45, 0, 170)], [ROXO, 14, arco(500, 380, 260, 220, 180, 360)], [ROXO, 12, arco(327, 380, 87, 34, 180, 360)], [ROXO, 12, arco(500, 380, 87, 34, 180, 360)], [ROXO, 12, arco(673, 380, 87, 34, 180, 360)], [AZUL, 8, reta(180, 130, 160, 180)], [AZUL, 8, reta(840, 110, 820, 160)], [AZUL, 8, reta(130, 300, 110, 350)], [AZUL, 8, reta(890, 270, 870, 320)]],
  sorvete: [[MARR, 12, reta(400, 370, 500, 680, 600, 370, 400, 370)], [MARR, 7, reta(440, 375, 535, 570)], [MARR, 7, reta(560, 375, 465, 570)], [ROSA, 14, arco(500, 300, 105, 100, 145, 395)], [AMAR, 14, arco(500, 170, 75, 75, 140, 400)], [VERM, 28, arco(500, 85, 9)]],
  foguete: [[CINZA, 13, [...reta(430, 520, 430, 300), ...arco(500, 300, 70, 180, 180, 360), ...reta(570, 300, 570, 520, 430, 520)]], [AZUL, 12, arco(500, 320, 32)], [VERM, 12, reta(430, 420, 350, 540, 430, 520)], [VERM, 12, reta(570, 420, 650, 540, 570, 520)], [LARA, 16, reta(455, 540, 440, 640, 480, 590, 500, 690, 520, 590, 560, 640, 545, 540)]],
  cacto: [[LARA, 12, reta(400, 560, 600, 560, 570, 690, 430, 690, 400, 560)], [VERDE, 14, [...reta(450, 555, 450, 230), ...arco(500, 230, 50, 60, 180, 360), ...reta(550, 230, 550, 555)]], [VERDE, 13, reta(450, 440, 370, 440, 350, 420, 350, 330)], [VERDE, 13, reta(550, 400, 630, 400, 650, 380, 650, 290)], [ROSA, 20, arco(500, 155, 14)], [PRETO, 5, reta(480, 300, 470, 290)], [PRETO, 5, reta(520, 360, 530, 350)], [PRETO, 5, reta(485, 430, 475, 420)]],
  lua: [[AMAR, 15, arco(500, 375, 210, 210, 40, 320)], [AMAR, 15, arco(610, 375, 160, 145, 68, 292)], [AMAR, 9, reta(740, 190, 740, 240)], [AMAR, 9, reta(715, 215, 765, 215)], [AMAR, 9, reta(820, 420, 820, 460)], [AMAR, 9, reta(800, 440, 840, 440)]],
  óculos: [[PRETO, 15, arco(350, 390, 110)], [PRETO, 15, arco(650, 390, 110)], [PRETO, 14, arco(500, 385, 42, 35, 190, 350)], [PRETO, 14, reta(240, 370, 150, 320)], [PRETO, 14, reta(760, 370, 850, 320)]],
  cogumelo: [[MARR, 13, reta(440, 420, 425, 640, 575, 640, 560, 420)], [VERM, 15, arco(500, 420, 230, 230, 180, 360)], [VERM, 14, reta(270, 420, 730, 420)], [VERM, 11, arco(420, 300, 34)], [VERM, 11, arco(560, 260, 40)], [VERM, 11, arco(630, 365, 26)]],
  borboleta: [[PRETO, 18, reta(500, 260, 500, 540)], [PRETO, 7, arco(450, 215, 45, 50, 0, -90)], [PRETO, 7, arco(550, 215, 45, 50, 180, 270)], [ROXO, 13, arco(385, 310, 115, 95)], [ROXO, 13, arco(615, 310, 115, 95)], [ROSA, 13, arco(410, 480, 85, 75)], [ROSA, 13, arco(590, 480, 85, 75)]],
  pipa: [[VERM, 14, reta(560, 110, 700, 270, 560, 470, 420, 270, 560, 110)], [PRETO, 7, reta(560, 110, 560, 470)], [PRETO, 7, reta(420, 270, 700, 270)], [PRETO, 6, [560, 470, 540, 520, 570, 570, 520, 620, 470, 650, 400, 660, 330, 700]], [AZUL, 11, reta(520, 505, 560, 535)], [AZUL, 11, reta(500, 600, 545, 625)], [AZUL, 11, reta(420, 630, 440, 685)]],
  bicicleta: [[PRETO, 13, arco(310, 510, 115)], [PRETO, 13, arco(690, 510, 115)], [AZUL, 12, reta(310, 510, 420, 330, 610, 330, 500, 510, 310, 510)], [AZUL, 12, reta(500, 510, 405, 290)], [AZUL, 12, reta(690, 510, 595, 270)], [PRETO, 14, reta(365, 285, 445, 285)], [PRETO, 12, reta(595, 270, 660, 260)]],
  chave: [[AMAR, 18, arco(290, 375, 110)], [AMAR, 12, arco(290, 375, 45)], [AMAR, 18, reta(400, 375, 790, 375)], [AMAR, 18, reta(770, 375, 770, 460)], [AMAR, 18, reta(690, 375, 690, 440)]],
  xícara: [[AZUL, 14, reta(330, 330, 350, 540, 400, 580, 580, 580, 630, 540, 650, 330)], [AZUL, 12, arco(490, 330, 160, 28)], [AZUL, 13, arco(655, 430, 70, 65, -85, 95)], [CINZA, 9, [430, 260, 415, 230, 445, 200, 430, 165]], [CINZA, 9, [500, 250, 485, 220, 515, 190, 500, 150]], [CINZA, 9, [570, 260, 555, 230, 585, 200, 570, 165]]],
  caracol: [[MARR, 14, reta(230, 610, 760, 610)], [MARR, 13, arco(745, 545, 65, 65, 90, -60)], [LARA, 13, Array.from({ length: 46 }, (_, i) => [460 + Math.cos(i * 0.42) * (165 - i * 3.4), 440 + Math.sin(i * 0.42) * (165 - i * 3.4)]).flat()], [MARR, 8, reta(770, 490, 800, 410)], [MARR, 8, reta(745, 485, 740, 400)], [PRETO, 18, arco(801, 405, 5)], [PRETO, 18, arco(740, 395, 5)]],
  fantasma: [[CINZA, 14, [...reta(340, 620, 340, 330), ...arco(500, 330, 160, 170, 180, 360), ...reta(660, 330, 660, 620, 607, 570, 553, 620, 500, 570, 447, 620, 393, 570, 340, 620)]], [PRETO, 26, arco(445, 330, 10, 16)], [PRETO, 26, arco(555, 330, 10, 16)], [PRETO, 14, arco(500, 430, 22, 30)]],
  pizza: [[MARR, 24, arco(500, 230, 270, 70, 200, 340)], [LARA, 13, reta(255, 215, 500, 660, 745, 215)], [VERM, 14, arco(430, 300, 36)], [VERM, 14, arco(580, 290, 36)], [VERM, 14, arco(505, 430, 34)], [VERDE, 14, reta(500, 330, 520, 350)], [VERDE, 14, reta(455, 390, 440, 410)]],
  violão: [[MARR, 14, arco(500, 560, 130, 115, -55, 235)], [MARR, 14, arco(500, 400, 90, 75, 130, 410)], [MARR, 13, reta(480, 325, 480, 120)], [MARR, 13, reta(520, 325, 520, 120)], [PRETO, 13, arco(500, 470, 34)], [PRETO, 14, reta(455, 580, 545, 580)], [MARR, 13, reta(465, 120, 465, 60, 535, 60, 535, 120, 465, 120)], [CINZA, 4, reta(494, 120, 494, 578)], [CINZA, 4, reta(507, 120, 507, 578)]],
  relógio: [[PRETO, 16, arco(500, 375, 220)], ...[0, 90, 180, 270].map((a) => [PRETO, 13, reta(500 + Math.cos((a * Math.PI) / 180) * 180, 375 + Math.sin((a * Math.PI) / 180) * 180, 500 + Math.cos((a * Math.PI) / 180) * 208, 375 + Math.sin((a * Math.PI) / 180) * 208)]), [PRETO, 14, reta(500, 375, 500, 235)], [VERM, 14, reta(500, 375, 600, 430)]],
  pinguim: [[PRETO, 14, arco(500, 420, 150, 230)], [LARA, 14, reta(420, 650, 390, 680, 460, 675)], [LARA, 14, reta(580, 650, 610, 680, 540, 675)], [CINZA, 11, arco(500, 480, 95, 150)], [PRETO, 13, reta(360, 380, 290, 500)], [PRETO, 13, reta(640, 380, 710, 500)], [PRETO, 18, arco(455, 270, 6)], [PRETO, 18, arco(545, 270, 6)], [LARA, 14, reta(475, 305, 525, 305, 500, 345, 475, 305)]],
};

// Do jeito que o jogo usa: x e y de 0 a 1000.
export const DESENHOS_DO_PINGUIM = Object.entries(D).map(([palavra, tracos]) => ({
  palavra,
  tracos: tracos.map(([cor, larg, pts]) => ({ cor, larg, pts: pts.map((v, i) => Math.round(i % 2 ? (v * 4) / 3 : v)) })),
}));
