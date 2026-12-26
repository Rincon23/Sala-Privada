// Acha rostos numa imagem. Roda à parte (Web Worker), no navegador de quem está vendo: o servidor não faz conta
// nenhuma e a imagem não sai daqui. A rede é o YuNet (licença em public/modelos/LICENCA-yunet.txt), com os pesos
// em public/modelos/rosto.bin, gerado por scripts/make-rosto.mjs.

const CERTEZA = 0.6;

// Uma imagem aqui é { w, h, c, d }: largura, altura, canais e os números, um ponto depois do outro.
const nova = (w, h, c) => ({ w, h, c, d: new Float32Array(w * h * c) });

// Mistura os canais de cada ponto (convolução 1x1).
function misturar(e, c, pesos, soma) {
  const s = nova(e.w, e.h, c);
  const [a, d, n] = [e.d, s.d, e.c];
  for (let p = 0, o = 0; p < a.length; p += n) {
    for (let k = 0, q = 0; k < c; k++) {
      let [v0, v1, v2, v3] = [soma[k], 0, 0, 0];
      for (let i = p; i < p + n; i += 4, q += 4) {
        v0 += a[i] * pesos[q];
        v1 += a[i + 1] * pesos[q + 1];
        v2 += a[i + 2] * pesos[q + 2];
        v3 += a[i + 3] * pesos[q + 3];
      }
      d[o++] = v0 + v1 + v2 + v3;
    }
  }
  return s;
}

// A mesma imagem com uma borda de zeros, para as contas 3x3 não precisarem cuidar das beiradas.
function comBorda(e) {
  const s = nova(e.w + 2, e.h + 2, e.c);
  const linha = e.w * e.c;
  for (let y = 0; y < e.h; y++) s.d.set(e.d.subarray(y * linha, (y + 1) * linha), ((y + 1) * s.w + 1) * e.c);
  return s;
}

// Olha os vizinhos de cada ponto, um canal por vez (convolução 3x3 em profundidade).
function vizinhos(e, pesos, soma, corta) {
  const { d: a, w: l, c } = comBorda(e);
  const s = nova(e.w, e.h, c);
  const L = l * c;
  const menor = corta ? 0 : -Infinity;
  for (let k = 0; k < c; k++) {
    const [p0, p1, p2, p3, p4, p5, p6, p7, p8] = pesos.subarray(k * 9, k * 9 + 9);
    const b = soma[k];
    let o = k;
    for (let y = 0; y < e.h; y++) {
      let i = y * L + k;
      for (let x = 0; x < e.w; x++, i += c, o += c) {
        const [j, m] = [i + L, i + 2 * L];
        const v =
          b + a[i] * p0 + a[i + c] * p1 + a[i + 2 * c] * p2 + a[j] * p3 + a[j + c] * p4 + a[j + 2 * c] * p5 + a[m] * p6 + a[m + c] * p7 + a[m + 2 * c] * p8;
        s.d[o] = v > menor ? v : menor;
      }
    }
  }
  return s;
}

// A primeira camada: junta as três cores e já sai com metade do tamanho.
function entrada(e, c, pesos, soma) {
  const { d: a, w: l } = comBorda(e);
  const s = nova(e.w / 2, e.h / 2, c);
  let o = 0;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const i = (y * 2 * l + x * 2) * 3;
      for (let k = 0; k < c; k++) {
        let v = soma[k];
        let q = k * 27;
        for (let cor = 0; cor < 3; cor++) for (let j = 0; j < 3; j++) for (let t = 0; t < 3; t++) v += a[i + (j * l + t) * 3 + cor] * pesos[q++];
        s.d[o++] = v > 0 ? v : 0;
      }
    }
  }
  return s;
}

function metade(e) {
  const s = nova(e.w / 2, e.h / 2, e.c);
  const [a, c, L] = [e.d, e.c, e.w * e.c];
  let o = 0;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      for (let i = y * 2 * L + x * 2 * c, fim = i + c; i < fim; i++) s.d[o++] = Math.max(a[i], a[i + c], a[i + L], a[i + L + c]);
    }
  }
  return s;
}

// Soma, em cada ponto da imagem grande, o ponto correspondente da que tem metade do tamanho.
function somarDobro(grande, pequena) {
  const s = nova(grande.w, grande.h, grande.c);
  const c = grande.c;
  let o = 0;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      let i = ((y >> 1) * pequena.w + (x >> 1)) * c;
      for (let k = 0; k < c; k++, o++) s.d[o] = grande.d[o] + pequena.d[i++];
    }
  }
  return s;
}

function abrirPesos(bytes) {
  return Float32Array.from(new Uint16Array(bytes), (m) => {
    const [exp, resto] = [(m >> 10) & 31, m & 1023];
    return (m & 0x8000 ? -1 : 1) * (exp ? 2 ** (exp - 15) * (1 + resto / 1024) : 2 ** -24 * resto);
  });
}

// Monta a rede. Devolve a função que recebe os pontos (RGBA) de uma imagem com lados múltiplos de 32 e responde
// com os rostos, do mais certo para o menos: { x, y, w, h, certeza }, com x e y no meio do rosto.
export function montar(bytes) {
  const pesos = abrirPesos(bytes);
  let li = 0;
  const pegar = (n) => pesos.subarray(li, (li += n));
  const bloco = (de, para, corta = true) => {
    const [p1, s1, p2, s2] = [pegar(de * para), pegar(para), pegar(para * 9), pegar(para)];
    return (e) => vizinhos(misturar(e, para, p1, s1), p2, s2, corta);
  };
  const [p0, s0] = [pegar(16 * 27), pegar(16)];
  const tronco = [[16, 16], [16, 16], [16, 32], [32, 32], [32, 64], [64, 64], [64, 64], [64, 64], [64, 64], [64, 64], [64, 64]].map(([de, para]) => bloco(de, para));
  const pescoco = [0, 1, 2].map(() => bloco(64, 64));
  const cabecas = [1, 4, 1].map((para) => [0, 1, 2].map(() => bloco(64, para, false)));
  if (li !== pesos.length) throw new Error('rosto.bin não é o arquivo que esta versão espera');
  const passar = (e, de, ate) => tronco.slice(de, ate).reduce((x, f) => f(x), e);

  return (rgba, w, h) => {
    const e = nova(w, h, 3);
    for (let i = 0, o = 0; o < e.d.length; i += 4) {
      e.d[o++] = rgba[i + 2]; // a rede foi treinada com azul, verde e vermelho, nesta ordem
      e.d[o++] = rgba[i + 1];
      e.d[o++] = rgba[i];
    }
    const a = passar(metade(passar(entrada(e, 16, p0, s0), 0, 1)), 1, 5);
    const n8 = passar(metade(a), 5, 7);
    const n16 = passar(metade(n8), 7, 9);
    const n32 = passar(metade(n16), 9, 11);
    const f32 = pescoco[0](n32);
    const f16 = pescoco[1](somarDobro(n16, f32));
    const f8 = pescoco[2](somarDobro(n8, f16));

    const achados = [];
    [f8, f16, f32].forEach((f, nivel) => {
      const passo = 8 << nivel;
      const [classe, caixa, objeto] = cabecas.map((c) => c[nivel](f).d);
      for (let i = 0; i < classe.length; i++) {
        const certeza = 1 / Math.sqrt((1 + Math.exp(-classe[i])) * (1 + Math.exp(-objeto[i])));
        if (certeza < CERTEZA) continue;
        const [dx, dy, lw, lh] = caixa.subarray(i * 4, i * 4 + 4);
        achados.push({ x: ((i % f.w) + dx) * passo, y: (Math.floor(i / f.w) + dy) * passo, w: Math.exp(lw) * passo, h: Math.exp(lh) * passo, certeza });
      }
    });
    // O mesmo rosto aparece várias vezes, em pontos vizinhos: fica só o mais certo.
    return achados.sort((p, q) => q.certeza - p.certeza).filter((r, i, lista) => !lista.slice(0, i).some((q) => Math.abs(q.x - r.x) < (q.w + r.w) / 4 && Math.abs(q.y - r.y) < (q.h + r.h) / 4));
  };
}

// ---------- o trabalhador ----------

if (typeof WorkerGlobalScope !== 'undefined') {
  const rede = fetch(new URL('../modelos/rosto.bin', import.meta.url))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`rosto.bin: ${r.status}`))))
    .then(montar);
  rede.catch(() => {}); // quem avisa é o primeiro pedido
  let tela = null;
  self.onmessage = async ({ data: { id, imagem } }) => {
    try {
      const achar = await rede;
      // Os lados precisam ser múltiplos de 32: o que falta fica preto.
      const [w, h] = [imagem.width, imagem.height].map((n) => Math.ceil(n / 32) * 32);
      if (tela?.canvas.width !== w || tela.canvas.height !== h) tela = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
      tela.drawImage(imagem, 0, 0);
      const inicio = performance.now();
      const rostos = achar(tela.getImageData(0, 0, w, h).data, w, h).map((r) => ({ ...r, x: r.x / imagem.width, y: r.y / imagem.height, w: r.w / imagem.width, h: r.h / imagem.height }));
      self.postMessage({ id, rostos, custo: performance.now() - inicio });
    } catch (err) {
      self.postMessage({ id, erro: err.message });
    } finally {
      imagem.close();
    }
  };
}
