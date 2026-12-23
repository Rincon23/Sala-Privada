// Som ambiente de cada clima (chuva, grilos, passarinhos), gerado na hora: nenhum arquivo de áudio.
// Só você ouve, e começa desligado.

let ruido = null;

function bufferDeRuido(ctx) {
  if (ruido?.sampleRate === ctx.sampleRate) return ruido;
  ruido = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
  const d = ruido.getChannelData(0);
  let marrom = 0;
  for (let i = 0; i < d.length; i++) {
    const branco = Math.random() * 2 - 1;
    marrom = (marrom + 0.03 * branco) / 1.03;
    d[i] = branco * 0.55 + marrom * 2.6;
  }
  return ruido;
}

export class Ambiente {
  constructor(contexto) {
    this.contexto = contexto; // função que devolve o AudioContext do app (ou null)
    this.qual = null;
    this.volume = 0.5;
    this.nos = [];
    this.timers = [];
  }

  tocar(qual) {
    if (qual === this.qual) return;
    this.parar();
    const ctx = qual && this.contexto();
    if (!ctx) return;
    this.qual = qual;
    this.saida = ctx.createGain();
    this.saida.gain.setValueAtTime(0, ctx.currentTime);
    this.saida.gain.linearRampToValueAtTime(this.volume ** 2, ctx.currentTime + 1.5);
    this.saida.connect(ctx.destination);
    this[qual]?.(ctx);
  }

  ajustar(volume) {
    this.volume = volume;
    if (this.saida) this.saida.gain.setTargetAtTime(volume ** 2, this.contexto().currentTime, 0.1);
  }

  parar() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    this.qual = null;
    const { saida, nos } = this;
    this.nos = [];
    this.saida = null;
    if (!saida) return;
    const ctx = saida.context;
    saida.gain.cancelScheduledValues(ctx.currentTime);
    saida.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    setTimeout(() => {
      for (const n of nos) n.stop();
      saida.disconnect();
    }, 1500);
  }

  chiado(ctx, tipo, freq, q, ganho) {
    const fonte = ctx.createBufferSource();
    fonte.buffer = bufferDeRuido(ctx);
    fonte.loop = true;
    const filtro = ctx.createBiquadFilter();
    Object.assign(filtro, { type: tipo });
    filtro.frequency.value = freq;
    filtro.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = ganho;
    fonte.connect(filtro).connect(g).connect(this.saida);
    fonte.start(0, Math.random() * 4);
    this.nos.push(fonte);
  }

  nota(ctx, de, ate, dur, ganho, quando = 0) {
    const t = ctx.currentTime + quando;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(de, t);
    o.frequency.exponentialRampToValueAtTime(ate, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(ganho, t + dur * 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.saida);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  repetir(min, max, fazer) {
    const uma = () => {
      if (!this.saida) return;
      if (this.saida.context.state === 'running' && document.visibilityState === 'visible') fazer();
      this.timers.push(setTimeout(uma, min + Math.random() * (max - min)));
      if (this.timers.length > 50) this.timers.splice(0, 40);
    };
    this.timers.push(setTimeout(uma, min));
  }

  chuva(ctx) {
    this.chiado(ctx, 'lowpass', 900, 0.4, 0.5);
    this.chiado(ctx, 'bandpass', 4200, 0.5, 0.12);
    this.repetir(50, 260, () => {
      const f = 900 + Math.random() * 1700;
      this.nota(ctx, f * 1.5, f, 0.03 + Math.random() * 0.03, 0.015 + Math.random() * 0.04);
    });
  }

  grilos(ctx) {
    this.chiado(ctx, 'lowpass', 320, 0.3, 0.12);
    for (const [f, a] of [[4300, 900], [4720, 1300]]) {
      this.repetir(a, a + 900, () => {
        for (let k = 0; k < 3 + Math.floor(Math.random() * 2); k++) this.nota(ctx, f, f * 0.985, 0.035, 0.03, k * 0.055);
      });
    }
  }

  passaros(ctx) {
    this.chiado(ctx, 'lowpass', 420, 0.3, 0.09);
    this.repetir(900, 4200, () => {
      const base = 2300 + Math.random() * 1900;
      const n = 2 + Math.floor(Math.random() * 5);
      for (let k = 0; k < n; k++) this.nota(ctx, base * (0.9 + Math.random() * 0.3), base * (1.05 + Math.random() * 0.4), 0.07 + Math.random() * 0.06, 0.05, k * 0.13);
    });
  }
}
