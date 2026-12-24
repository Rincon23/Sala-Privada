// Pequenas ajudas que todos os jogos da casa usam.

export const el = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
export const limpo = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const numero = (n) => Number(n || 0).toLocaleString('pt-BR');
// "Ana, Bia e Caio"
export const juntar = (nomes) => (nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0] || '');
// 95 segundos -> 1:35.
export const minutos = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
// Troca o miolo só quando mudou: não pisca nem tira o foco de um botão.
export function troca(x, html) {
  if (x.miolo === html) return;
  x.miolo = html;
  x.innerHTML = html;
}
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

// O pódio do fim: os três primeiros nos degraus e o resto em lista. lista: [{ nome, cor, n }].
export function podio(lista, unidade = '') {
  const ordem = [...lista].sort((a, b) => b.n - a.n);
  const lugar = (p) => ordem.findIndex((o) => o.n === p.n) + 1; // empate divide o degrau
  const degraus = [ordem[1], ordem[0], ordem[2]].filter(Boolean).map((p) => `<div class="degrau d${lugar(p)}" style="--c:${limpo(p.cor)}"><span>${limpo(p.nome)}</span><b>${numero(p.n)}${unidade}</b><i>${lugar(p)}</i></div>`);
  const resto = ordem.slice(3).map((p) => `<li>${lugar(p)}. ${limpo(p.nome)} <b>${numero(p.n)}${unidade}</b></li>`);
  return `<div class="podio">${degraus.join('')}</div>${resto.length ? `<ul class="podio-resto">${resto.join('')}</ul>` : ''}`;
}
