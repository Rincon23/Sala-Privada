// Azulejos: cada servidor tem uma parede só dele, com quartos de círculo girados ao acaso (como nos
// painéis do Athos Bulcão). A mesma semente dá o desenho da barra, do topo da lista e da sala em 3D.

export const PARES = [
  ['#1f55b8', '#f1ece0'], // azul de azulejo
  ['#1c7a5c', '#f0ecdf'], // verde
  ['#c9552f', '#f5eadb'], // barro
  ['#d29a17', '#fbf3dd'], // ipê
  ['#8a2f52', '#f5e8e6'], // vinho
  ['#1b7d92', '#eaf2ee'], // mar
];

export function semente(id = '') {
  let h = 2166136261;
  for (const c of String(id)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h;
}

// O servidor principal é sempre azul; os outros sorteiam um par pela identidade deles.
export function parDe(id) {
  return id === 'principal' || !id ? PARES[0] : PARES[semente(id) % PARES.length];
}

const guardados = new Map();

export function azulejo(id, colunas = 4, linhas = 4, lado = 24) {
  const chave = `${id}|${colunas}|${linhas}|${lado}`;
  if (guardados.has(chave)) return guardados.get(chave);
  const [cor, claro] = parDe(id);
  let s = semente(id) || 1;
  const rnd = () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return (s >>> 8) / 16777216;
  };
  let pecas = '';
  for (let j = 0; j < linhas; j++) {
    for (let i = 0; i < colunas; i++) {
      const giro = Math.floor(rnd() * 4) * 90;
      const anel = rnd() > 0.55;
      const L = lado;
      const m = L * 0.52;
      const forma = anel ? `M0 0H${L}A${L} ${L} 0 0 1 0 ${L}ZM0 0V${m}A${m} ${m} 0 0 0 ${m} 0Z` : `M0 0H${L}A${L} ${L} 0 0 1 0 ${L}Z`;
      pecas += `<path transform="translate(${i * L} ${j * L}) rotate(${giro} ${L / 2} ${L / 2})" fill-rule="evenodd" d="${forma}"/>`;
    }
  }
  const [w, h] = [colunas * lado, linhas * lado];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${claro}"/><g fill="${cor}">${pecas}</g></svg>`;
  const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  guardados.set(chave, url);
  return url;
}
