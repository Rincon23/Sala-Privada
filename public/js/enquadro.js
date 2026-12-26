// Centraliza o rosto de cada câmera na bolinha do boneco. De tempos em tempos manda uma cópia bem pequena da imagem
// para o acha-rosto.js e move o vídeo por CSS: o vídeo que vai pela rede é o mesmo de sempre, e nada passa
// pelo servidor. Sem rosto (ou num navegador que não consegue procurar), a câmera fica centralizada, sem zoom.

const LADO = 160; // tamanho da cópia, no lado maior
const LADO_LONGE = 256; // não achou ninguém: olha com mais detalhe, para rostos pequenos no fundo
const FOLGA = 2.1; // quantas alturas de rosto cabem na bolinha
const PERTO_MAX = 0.34; // o zoom para aqui, senão a imagem fica borrada
const SUMIU = 6000; // tempo sem ver o rosto até voltar para o meio

const entre = (v, a, b) => Math.max(a, Math.min(b, v));

// As medidas usam o menor lado do vídeo como 1: um vídeo 1280x720 tem 1,78 por 1.
export const medidas = (w, h) => ({ w: w / Math.min(w, h), h: h / Math.min(w, h) });

// O pedaço quadrado do vídeo que aparece na bolinha: { x, y, s }, com o meio e o lado.
export function recorte(rosto, q) {
  if (!rosto) return { x: q.w / 2, y: q.h / 2, s: 1 };
  const y0 = rosto.y - rosto.h * 0.06; // o cabelo também conta
  const borda = 2 * Math.min(rosto.x, q.w - rosto.x, y0, q.h - y0);
  // Rosto perto da beirada: chega mais perto, para ele ficar no meio. Mas nunca a ponto de cortar o rosto.
  const s = entre(Math.min(rosto.h * FOLGA, Math.max(borda, rosto.h * 1.35)), PERTO_MAX, 1);
  return { x: entre(rosto.x, s / 2, q.w - s / 2), y: entre(y0, s / 2, q.h - s / 2), s };
}

export class Enquadro {
  constructor() {
    this.trabalhador = null;
    this.ocupado = false;
    this.proxima = 0;
    this.pedido = 0;
    this.falhas = 0;
    this.quebrou = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined';
  }

  // Prepara o vídeo de um boneco. O que se sabe do rosto fica em b.mira.
  novo(b) {
    b.mira = { vez: 0, forma: 0, rosto: null, visto: 0, seguindo: true, parado: 0, corte: null, css: '' };
    b.video.onresize = () => this.aplicar(b); // o celular girou, ou a câmera foi trocada
    this.aplicar(b);
  }

  // A cada quadro da casa: escolhe quem está há mais tempo sem ser olhado. Um por vez, e com descanso no meio.
  olhar(bonecos, agora) {
    if (this.quebrou || this.ocupado || agora < this.proxima) return;
    let vez = null;
    for (const b of bonecos) {
      if (!b.mira || !b.video.srcObject || b.video.readyState < 2 || !b.video.videoWidth || agora < b.mira.vez) continue;
      if (!vez || b.mira.vez < vez.mira.vez) vez = b;
    }
    if (vez) this.procurar(vez, agora);
  }

  async procurar(b, agora) {
    const { mira, video } = b;
    this.ocupado = true;
    // Quem está quieto é olhado menos vezes.
    mira.vez = agora + (mira.parado > 5 ? 900 : 350);
    const [w, h] = [video.videoWidth, video.videoHeight];
    const k = Math.min(1, (mira.falhou ? LADO_LONGE : LADO) / Math.max(w, h));
    let descanso = 100;
    this.aplicar(b);
    const forma = mira.forma;
    try {
      const imagem = await createImageBitmap(video, { resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'medium' });
      const r = await this.perguntar(imagem);
      // Aparelho lento descansa mais: a procura nunca passa de um quinto de um núcleo.
      descanso = Math.max(100, r.custo * 4);
      this.falhas = 0;
      // A câmera pode ter sido desligada ou trocada enquanto a conta rodava.
      if (b.mira === mira && mira.forma === forma && video.videoWidth) this.anotar(b, r.rostos, performance.now());
    } catch (err) {
      // Pode ser a internet, ou a câmera desligando bem na hora: tenta de novo com calma, e depois desiste.
      this.trabalhador?.terminate();
      this.trabalhador = null;
      this.quebrou = ++this.falhas >= 4;
      descanso = 3000 * this.falhas;
      console.warn(`[câmera] não deu para procurar o rosto${this.quebrou ? ', fica sem centralizar' : ''}:`, err?.message || err);
    }
    this.ocupado = false;
    this.proxima = performance.now() + descanso;
  }

  perguntar(imagem) {
    this.trabalhador ||= new Worker(new URL('./acha-rosto.js', import.meta.url), { type: 'module' });
    const id = ++this.pedido;
    return new Promise((ok, falha) => {
      this.trabalhador.onmessage = ({ data }) => data.id === id && (data.erro ? falha(new Error(data.erro)) : ok(data));
      this.trabalhador.onerror = (e) => falha(new Error(e.message || 'o trabalhador não abriu'));
      this.trabalhador.postMessage({ id, imagem }, [imagem]);
    });
  }

  anotar(b, rostos, agora) {
    const { mira } = b;
    const q = medidas(b.video.videoWidth, b.video.videoHeight);
    const lista = rostos.map((r) => ({ x: r.x * q.w, y: r.y * q.h, h: Math.max(r.h * q.h, r.w * q.w * 1.2) }));
    // Mais de uma pessoa na câmera: fica com a que já estava seguindo, ou com a que está mais perto (a maior).
    const nota = (r) => r.h - (mira.rosto ? 0.7 * Math.hypot(r.x - mira.rosto.x, r.y - mira.rosto.y) : 0);
    const r = lista.sort((m, n) => nota(n) - nota(m))[0];
    mira.falhou = !r && !mira.falhou; // alterna entre a cópia pequena e a detalhada
    if (!r) {
      mira.parado = mira.rosto ? 0 : mira.parado + 1;
      if (mira.rosto && agora - mira.visto > SUMIU) {
        mira.rosto = null;
        this.mirar(b, recorte(null, q));
      }
      return;
    }
    const novo = !mira.rosto;
    const saltou = novo || Math.hypot(r.x - mira.rosto.x, r.y - mira.rosto.y) > r.h * 0.3;
    mira.visto = agora;
    // Mistura com a medida anterior, porque a rede treme um pouco. Quem mudou de lugar é seguido na hora.
    mira.rosto = saltou ? r : { x: (mira.rosto.x + r.x) / 2, y: (mira.rosto.y + r.y) / 2, h: mira.rosto.h * 0.65 + r.h * 0.35 };
    const alvo = recorte(mira.rosto, q);
    const c = mira.corte;
    const erro = novo ? 1 : Math.max(Math.hypot(alvo.x - c.x, alvo.y - c.y) / c.s, Math.abs(alvo.s - c.s) / c.s / 2.5);
    // Mexer a cabeça um pouquinho não move a imagem; quando move, vai até o rosto ficar no meio.
    if (erro > 0.06) mira.seguindo = true;
    else if (erro < 0.015) mira.seguindo = false;
    mira.parado = mira.seguindo ? 0 : mira.parado + 1;
    if (mira.seguindo) this.mirar(b, alvo);
  }

  mirar(b, corte) {
    b.mira.corte = corte;
    this.aplicar(b);
  }

  aplicar(b) {
    const { videoWidth: w, videoHeight: h, style } = b.video;
    if (!w || !h) return;
    const q = medidas(w, h);
    const forma = w / h;
    // Outro formato de imagem (o celular virou): o lugar do rosto de antes não vale mais. Quando é só a qualidade
    // que muda com a internet, o formato fica igual, a menos de um arredondamento.
    if (Math.abs(b.mira.forma / forma - 1) > 0.03) {
      Object.assign(b.mira, { forma, rosto: null, corte: recorte(null, q), seguindo: true, parado: 0 });
      [style.width, style.height] = [`${q.w * 100}%`, `${q.h * 100}%`];
    }
    const { x, y, s } = b.mira.corte;
    const css = `scale(${(1 / s).toFixed(4)}) translate(${((-(x - s / 2) / q.w) * 100).toFixed(3)}%, ${((-(y - s / 2) / q.h) * 100).toFixed(3)}%)`;
    if (css !== b.mira.css) style.transform = b.mira.css = css;
  }
}
