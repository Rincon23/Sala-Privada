// Pequenas contas que os jogos da casa dividem.

export const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
export const embaralhar = (lista) => {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
};
export const entre = (v, a, b) => Math.max(a, Math.min(b, v));
export const inteiro = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : null);

// O Pinguim que mora em cima da geladeira: completa as partidas quando falta gente.
export const PINGUIM = { id: 'pinguim', nome: 'Pinguim', cor: '#7fb7e6' };

// Quantas letras separam duas palavras (para avisar "quase!").
export function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 9;
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++) nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    linha = nova;
  }
  return linha[b.length];
}
