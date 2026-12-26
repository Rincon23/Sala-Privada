// O que tem no guarda-roupa dos bonecos. O servidor usa esta mesma lista para só guardar o que existe;
// o desenho de cada peça está em figurino.js.
//
// A roupa de alguém é { cabeca, rosto, corpo }, cada um com 'peça' ou 'peça:cor' (a cor é o lugar dela em TINTAS).

// Só acrescentar no fim: o número da cor fica guardado na conta de quem a escolheu.
export const TINTAS = [
  ['Vermelho', '#d93a3f'], ['Laranja', '#f07f2e'], ['Amarelo', '#f5c52c'], ['Verde', '#2f9e57'], ['Turquesa', '#23a7a4'], ['Azul', '#2f6fd6'],
  ['Marinho', '#26345f'], ['Roxo', '#7a48c0'], ['Rosa', '#ee6fa8'], ['Marrom', '#7b4a2a'], ['Preto', '#22232b'], ['Branco', '#f1ede4'],
];

// tinta: a cor de fábrica de quem aceita outra. Sem tinta, a peça tem as cores dela e pronto.
const peca = (id, nome, tinta = null) => ({ id, nome, tinta });
export const GUARDA_ROUPA = {
  cabeca: [
    peca('bone', 'Boné', 0), peca('gorro', 'Gorro', 5), peca('palha', 'Chapéu de palha', 0), peca('cartola', 'Cartola', 10), peca('coroa', 'Coroa'),
    peca('festa', 'Chapéu de festa', 8), peca('cozinheiro', 'Cozinheiro'), peca('bruxo', 'Bruxo', 7), peca('vaqueiro', 'Vaqueiro', 9), peca('cangaceiro', 'Cangaceiro'),
    peca('pirata', 'Pirata', 10), peca('viking', 'Viking'), peca('natal', 'Papai Noel', 0), peca('gato', 'Orelhas de gato', 10), peca('flores', 'Coroa de flores'),
    peca('fones', 'Fones', 0), peca('aureola', 'Auréola'), peca('pinguim', 'Touca de pinguim'), peca('dino', 'Touca de dinossauro', 3),
  ],
  rosto: [
    peca('redondos', 'Óculos redondos', 10), peca('quadrados', 'Óculos quadrados', 0), peca('escuros', 'Óculos escuros'), peca('coracao', 'Óculos de coração', 8), peca('pixel', 'Óculos pixelados'),
    peca('tresd', 'Óculos 3D'), peca('monoculo', 'Monóculo'), peca('tapaolho', 'Tapa-olho'), peca('mascara', 'Máscara de herói', 0), peca('bigode', 'Bigode', 9),
    peca('barba', 'Barba', 9), peca('nariz', 'Nariz de palhaço'), peca('bochechas', 'Bochechas coradas'),
  ],
  corpo: [
    peca('listrada', 'Camiseta listrada', 6), peca('time', 'Camisa de time', 2), peca('moletom', 'Moletom', 5), peca('terno', 'Terno', 10), peca('vestido', 'Vestido', 8),
    peca('macacao', 'Macacão', 0), peca('cachecol', 'Cachecol', 0), peca('capa', 'Capa de herói', 0), peca('havaiana', 'Camisa havaiana', 4), peca('pijama', 'Pijama', 5),
    peca('avental', 'Avental', 11), peca('quimono', 'Quimono', 6), peca('bailarina', 'Bailarina', 8), peca('sueter', 'Suéter de Natal', 0), peca('astronauta', 'Astronauta'),
    peca('pinguim', 'Fantasia de pinguim'), peca('dino', 'Fantasia de dinossauro', 3),
  ],
};
export const LUGARES = Object.keys(GUARDA_ROUPA);

const porId = new Map(LUGARES.map((l) => [l, new Map(GUARDA_ROUPA[l].map((p) => [p.id, p]))]));

// 'bone:3' -> { peca, cor }. null quando não existe nada assim.
export function lerPeca(lugar, valor) {
  const [id, n] = String(valor || '').split(':');
  const p = porId.get(lugar)?.get(id);
  if (!p) return null;
  const cor = p.tinta === null ? null : /^\d{1,2}$/.test(n) && TINTAS[Number(n)] ? Number(n) : p.tinta;
  return { peca: p, cor };
}

export const escrever = (id, cor) => (cor === null || cor === undefined ? id : `${id}:${cor}`);

// Só o que existe, escrito sempre do mesmo jeito; null para quem não está usando nada.
export function roupaCerta(roupa) {
  const certa = {};
  for (const lugar of LUGARES) {
    const x = lerPeca(lugar, typeof roupa?.[lugar] === 'string' ? roupa[lugar] : '');
    if (x) certa[lugar] = escrever(x.peca.id, x.cor);
  }
  return Object.keys(certa).length ? certa : null;
}

export function sortear(acaso = Math.random) {
  const um = (l) => l[Math.floor(acaso() * l.length)];
  const roupa = {};
  for (const lugar of LUGARES) {
    if (lugar === 'rosto' && acaso() < 0.4) continue;
    const p = um(GUARDA_ROUPA[lugar]);
    roupa[lugar] = escrever(p.id, p.tinta === null ? null : Math.floor(acaso() * TINTAS.length));
  }
  return roupa;
}
