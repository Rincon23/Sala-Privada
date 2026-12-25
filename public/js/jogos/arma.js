// O som do revólver do Mentiroso, feito por código como os outros. Um tiro gravado é uma soma de camadas: a onda
// de pressão que sai do cano (seca, de poucos milésimos), o estalo cheio de agudos, o corpo grave que empurra o
// peito e a sala devolvendo tudo, primeiro em batidas separadas nas paredes e depois num rabo que vai escurecendo.
// `disparo` e `emFalso` só fazem conta (dão as amostras, esquerda e direita); quem toca é `tocarArma`.

const ruido = () => Math.random() * 2 - 1;

// Tira os agudos acima do corte, que pode mudar com o tempo. Duas passadas: a queda fica mais natural.
function abafar(x, taxa, corte) {
  for (let v = 0; v < 2; v++) {
    let y = 0;
    for (let n = 0; n < x.length; n++) x[n] = y += (1 - Math.exp((-2 * Math.PI * corte(n / taxa)) / taxa)) * (x[n] - y);
  }
  return x;
}

// Deixa o pico no volume pedido, tirando antes o que é grave demais para se ouvir (só empurraria o alto-falante).
function acertar(lados, taxa, pico) {
  const r = Math.exp((-2 * Math.PI * 28) / taxa);
  let maior = 0;
  for (const x of lados) {
    let [antes, y] = [0, 0];
    for (let n = 0; n < x.length; n++) {
      y = r * (y + x[n] - antes);
      antes = x[n];
      x[n] = y;
      maior = Math.max(maior, Math.abs(y));
    }
    const some = Math.min(x.length, Math.round(taxa * 0.05));
    for (let n = 0; n < some; n++) x[x.length - 1 - n] *= n / some;
  }
  for (const x of lados) for (let n = 0; n < x.length; n++) x[n] *= pico / maior;
  return lados;
}

// As paredes do bar: atraso (ms) e força de cada batida, um pouco diferentes em cada ouvido.
const PAREDES = [
  [[6.9, 0.5], [12.7, 0.42], [21.3, 0.36], [33.1, 0.27], [49.7, 0.2], [73.9, 0.13]],
  [[8.3, 0.46], [14.9, 0.44], [19.1, 0.33], [37.3, 0.28], [55.1, 0.18], [81.7, 0.13]],
];

export function disparo(taxa) {
  const total = Math.round(taxa * 1.9);
  const seco = new Float32Array(Math.round(taxa * 0.5));
  const corpo = abafar(seco.map(ruido), taxa, (t) => 900 + 8000 * Math.exp(-t / 0.05));
  let fase = 0;
  for (let n = 0; n < seco.length; n++) {
    const t = n / taxa;
    const onda = (1 - t / 0.0016) * Math.exp(-t / 0.0011); // sobe de uma vez e puxa para trás
    const estalo = ruido() * Math.exp(-t / 0.007);
    fase += (2 * Math.PI * (48 + 150 * Math.exp(-t / 0.028))) / taxa;
    const grave = Math.sin(fase) * Math.exp(-t / 0.1);
    seco[n] = Math.tanh(2.6 * (1.3 * onda + 0.8 * estalo + 3.4 * corpo[n] * Math.exp(-t / 0.045) + 0.5 * grave));
  }
  const volta = abafar(seco.slice(), taxa, () => 3600); // parede não devolve os agudos
  return acertar(
    PAREDES.map((batidas) => {
      const x = new Float32Array(total);
      x.set(seco);
      for (const [ms, quanto] of batidas) {
        const d = Math.round((ms / 1000) * taxa);
        for (let n = 0; n < volta.length; n++) x[n + d] += volta[n] * quanto * 0.8;
      }
      const rabo = abafar(new Float32Array(total).map(ruido), taxa, (t) => 500 + 3400 * Math.exp(-t / 0.35));
      for (let n = 0; n < total; n++) {
        const t = n / taxa;
        x[n] += rabo[n] * (1 - Math.exp(-t / 0.018)) * (2.2 * Math.exp(-t / 0.15) + 0.8 * Math.exp(-t / 0.4));
      }
      return x;
    }),
    taxa,
    0.8,
  );
}

// Câmara vazia: o tambor anda um passo e o cão bate no metal.
export function emFalso(taxa) {
  const x = new Float32Array(Math.round(taxa * 0.32));
  const batida = (quando, forca, notas) => {
    for (let n = Math.round(quando * taxa); n < x.length; n++) {
      const t = n / taxa - quando;
      let v = ruido() * Math.exp(-t / 0.0014) + 0.7 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t / 0.012);
      for (const [hz, some] of notas) v += 0.35 * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / some);
      x[n] += v * forca;
    }
  };
  batida(0, 0.3, [[2650, 0.006], [4300, 0.004]]);
  batida(0.085, 1, [[1870, 0.016], [3140, 0.011], [4720, 0.008], [6900, 0.005]]);
  return acertar([x, x.slice()], taxa, 0.34);
}

const FEITOS = { disparo, emFalso };
const prontos = new Map();

// Faz o som uma vez só. Chamar antes da hora evita o engasgo bem no disparo.
export function prepararArma(som, qual) {
  if (!som) return null;
  const chave = `${qual} ${som.ctx.sampleRate}`;
  if (!prontos.has(chave)) {
    const lados = FEITOS[qual](som.ctx.sampleRate);
    const b = som.ctx.createBuffer(2, lados[0].length, som.ctx.sampleRate);
    lados.forEach((x, k) => b.copyToChannel(x, k));
    prontos.set(chave, b);
  }
  return prontos.get(chave);
}

export function tocarArma(som, qual) {
  const buffer = prepararArma(som, qual);
  if (!buffer) return;
  const f = som.ctx.createBufferSource();
  f.buffer = buffer;
  f.playbackRate.value = 0.97 + Math.random() * 0.06; // nenhum tiro sai igual ao outro
  f.connect(som.saida);
  f.start();
}
