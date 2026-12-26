// A folha de desenho do Ateliê: o papel, as ferramentas e o traço. O Rabisco e o Telefone sem fio desenham nela.
import { icon } from '../icons.js';

const CORES = ['#1b1b1f', '#6b7078', '#b9bec6', '#ffffff', '#7a1f1f', '#e5484d', '#f28c28', '#f5c542', '#fff09a', '#2c6b3a', '#5fc45a', '#1f8f8a', '#6fc9f0', '#2f6fe0', '#2b2f8f', '#8a4fe0', '#f08cc0', '#8a5a34', '#f2c9a0'];
export const PAPEL = '#faf7ef';
const GROSSO = [4, 9, 18, 36];
const FERRAMENTAS = [['lapis', 'Lápis'], ['borracha', 'Borracha'], ['balde', 'Balde de tinta'], ['reta', 'Linha'], ['caixa', 'Retângulo', 'quadrado'], ['bola', 'Círculo', 'circulo']];
export const [L, A] = [1200, 900];

// Pinta a região da mesma cor em volta do ponto. Avança um pixel além da borda, para não sobrar fresta.
function balde(c, x0, y0, cor) {
  x0 = Math.max(0, Math.min(L - 1, Math.round(x0)));
  y0 = Math.max(0, Math.min(A - 1, Math.round(y0)));
  const img = c.getImageData(0, 0, L, A);
  const px = new Uint32Array(img.data.buffer);
  const alvo = px[y0 * L + x0];
  const nova = (0xff000000 | (parseInt(cor.slice(5, 7), 16) << 16) | (parseInt(cor.slice(3, 5), 16) << 8) | parseInt(cor.slice(1, 3), 16)) >>> 0;
  if (alvo === nova) return;
  const [r, g, b] = [alvo & 255, (alvo >> 8) & 255, (alvo >> 16) & 255];
  const igual = (v) => Math.abs((v & 255) - r) + Math.abs(((v >> 8) & 255) - g) + Math.abs(((v >> 16) & 255) - b) < 90;
  const feito = new Uint8Array(L * A);
  const fila = [y0 * L + x0];
  while (fila.length) {
    const i = fila.pop();
    if (feito[i]) continue;
    const linha = i - (i % L);
    let e = i;
    while (e > linha && !feito[e - 1] && igual(px[e - 1])) e--;
    let d = i;
    while (d < linha + L - 1 && !feito[d + 1] && igual(px[d + 1])) d++;
    for (let k = e; k <= d; k++) feito[k] = 1;
    for (const v of [-L, L]) {
      let dentro = false;
      for (let k = e + v; k <= d + v; k++) {
        const serve = k >= 0 && k < L * A && !feito[k] && igual(px[k]);
        if (serve && !dentro) fila.push(k);
        dentro = serve;
      }
    }
  }
  for (let i = 0; i < L * A; i++) if (feito[i] || (i % L && feito[i - 1]) || ((i + 1) % L && feito[i + 1]) || feito[i - L] || feito[i + L]) px[i] = nova;
  c.putImageData(img, 0, 0);
}

// Risca um traço a partir do ponto n, arredondando as quinas; as formas saem inteiras.
export function riscar(c, t, n = 0) {
  const [k, h] = [c.canvas.width / 1000, c.canvas.height / 1000];
  const p = (i) => [t.pts[i * 2] * k, t.pts[i * 2 + 1] * h];
  if (t.forma === 'balde') return balde(c, ...p(0), t.cor);
  const fim = t.pts.length / 2;
  c.strokeStyle = c.fillStyle = t.cor;
  c.lineWidth = t.larg * k;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  if (t.forma) {
    const [[x0, y0], [x1, y1]] = [p(0), p(1)];
    if (t.forma === 'reta') {
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
    } else if (t.forma === 'caixa') c.rect(x0, y0, x1 - x0, y1 - y0);
    else c.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, 7);
    return c.stroke();
  }
  if (fim === 1) {
    c.arc(...p(0), (t.larg * k) / 2, 0, 7);
    return c.fill();
  }
  const i0 = Math.max(0, n - 2);
  c.moveTo(...p(i0));
  for (let i = i0 + 1; i < fim - 1; i++) {
    const [a, b] = [p(i), p(i + 1)];
    c.quadraticCurveTo(...a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  }
  c.lineTo(...p(fim - 1));
  c.stroke();
}

export const caixaDeFerramentas = `<div class="rb-ferramentas">
  <div class="rb-tipos">${FERRAMENTAS.map(([f, nome, ic]) => `<button type="button" data-f="${f}" title="${nome}" aria-label="${nome}">${icon(ic || f)}</button>`).join('')}<button type="button" data-a="desfazer" title="Desfazer" aria-label="Desfazer">${icon('desfazer')}</button><button type="button" data-a="limpar" title="Apagar tudo" aria-label="Apagar tudo">${icon('trash')}</button></div>
  <div class="rb-larguras">${GROSSO.map((g) => `<button type="button" data-larg="${g}" aria-label="Grossura"><i style="--g:${Math.round(4 + g * 0.42)}px"></i></button>`).join('')}</div>
  <div class="rb-cores">${CORES.map((c) => `<button type="button" data-cor="${c}" style="--c:${c}" aria-label="Cor"></button>`).join('')}</div>
</div>`;

// Quem herda põe this.painel, this.q e this.tela, e diz em `desenho` se dá para riscar agora.
export class Prancheta {
  constructor(casa) {
    this.casa = casa;
    this.tracos = [];
    this.ferramenta = 'lapis';
    this.cor = CORES[0];
    this.larg = GROSSO[1];
  }

  // O dedo ou o mouse vira traço; os pontos saem em pacotes, para não falar com o servidor a cada pixel.
  desenhar(tela) {
    let traco = null;
    let enviados = 0;
    let ultimo = 0;
    let fundo = null; // a tela antes da forma que está sendo esticada
    const dados = () => ({ id: traco.id, cor: traco.cor, larg: traco.larg, forma: traco.forma });
    const mandar = (tudo) => {
      const agora = performance.now();
      if (!traco || (!tudo && agora - ultimo < 90) || traco.pts.length <= enviados) return;
      ultimo = agora;
      this.casa.jogar('traco', { ...dados(), pts: traco.pts.slice(enviados, enviados + 240) });
      enviados += Math.min(240, traco.pts.length - enviados);
      if (tudo && traco.pts.length > enviados) mandar(true);
    };
    const ponto = (e) => {
      const r = tela.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * 1000].map((v) => Math.round(Math.max(-20, Math.min(1020, v))));
    };
    const somar = (e) => {
      const antes = traco.pts.length / 2;
      for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
        const [a, b] = ponto(x);
        const n = traco.pts.length;
        if (n && Math.hypot(a - traco.pts[n - 2], b - traco.pts[n - 1]) < 3) continue;
        traco.pts.push(a, b);
      }
      if (traco.pts.length / 2 > antes) this.riscar(traco, antes);
    };
    let dedo = null;
    tela.addEventListener('pointerdown', (e) => {
      if (!this.desenho || e.button || traco) return;
      e.preventDefault();
      tela.setPointerCapture?.(e.pointerId);
      dedo = e.pointerId; // a palma ou um segundo dedo não entram no traço
      const f = this.ferramenta;
      const forma = f === 'lapis' || f === 'borracha' ? undefined : f;
      traco = { id: Math.random().toString(36).slice(2, 12), de: this.casa.eu()?.id, cor: f === 'borracha' ? PAPEL : this.cor, larg: f === 'borracha' ? this.larg * 1.6 : this.larg, forma, pts: [] };
      enviados = 0;
      this.tracos.push(traco);
      if (!forma) {
        somar(e);
        return mandar(true);
      }
      traco.pts = ponto(e);
      if (forma !== 'balde') {
        fundo = this.tela.getImageData(0, 0, L, A);
        return traco.pts.push(...traco.pts);
      }
      this.riscar(traco);
      mandar(true);
      traco = null;
    });
    tela.addEventListener('pointermove', (e) => {
      if (!traco || e.pointerId !== dedo) return;
      if (fundo) {
        traco.pts.splice(2, 2, ...ponto(e));
        this.tela.putImageData(fundo, 0, 0);
        return this.riscar(traco);
      }
      somar(e);
      mandar();
    });
    const soltar = (e) => {
      if (!traco || e.pointerId !== dedo) return;
      mandar(true);
      if (fundo && this.chegou) this.refazer(); // alguém riscou enquanto a forma esticava
      this.chegou = false;
      traco = fundo = null;
    };
    tela.addEventListener('pointerup', soltar);
    tela.addEventListener('pointercancel', soltar);
  }

  riscar(t, n) {
    riscar(this.tela, t, n);
    this.copiar = true;
  }

  refazer() {
    this.tela.fillStyle = PAPEL;
    this.tela.fillRect(0, 0, L, A);
    for (const t of this.tracos) riscar(this.tela, t);
    this.copiar = true;
  }

  ferramentas() {
    const marca = (sel, vale) => this.painel.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', String(vale(b.dataset))));
    marca('.rb-tipos [data-f]', (d) => d.f === this.ferramenta);
    marca('.rb-cores [data-cor]', (d) => d.cor === this.cor);
    marca('.rb-larguras [data-larg]', (d) => Number(d.larg) === this.larg);
  }

  // Um clique na caixa de ferramentas. Devolve true quando era uma delas.
  escolherFerramenta(b) {
    const { f, cor, larg } = b.dataset;
    if (f) this.ferramenta = f;
    else if (cor) {
      this.cor = cor;
      if (this.ferramenta === 'borracha') this.ferramenta = 'lapis';
    } else if (larg) this.larg = Number(larg);
    else return false;
    this.ferramentas();
    return true;
  }
}
