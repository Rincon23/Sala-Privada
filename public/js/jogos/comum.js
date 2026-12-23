// Pequenas ajudas que todos os jogos da casa usam.

export const el = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
export const limpo = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const numero = (n) => Number(n || 0).toLocaleString('pt-BR');
export const semPressa = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Um somzinho curto, sem arquivo: uma nota que pode escorregar para outra.
export function bip(som, de, dura, { ate = de, tipo = 'square', vol = 0.06, atraso = 0 } = {}) {
  if (!som) return;
  const { ctx, saida } = som;
  const t = ctx.currentTime + atraso;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(de, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, ate), t + dura);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  o.connect(g).connect(saida);
  o.start(t);
  o.stop(t + dura + 0.02);
}
