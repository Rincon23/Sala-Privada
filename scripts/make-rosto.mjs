// Gera public/modelos/rosto.bin: os pesos do YuNet (o modelo que acha rostos na câmera, usado na casa),
// tirados do ONNX oficial e guardados em 16 bits, na ordem em que public/js/acha-rosto.js lê.
// Origem: https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet (licença MIT)
// Uso: node scripts/make-rosto.mjs face_detection_yunet_2026may.onnx
import { readFile, writeFile } from 'node:fs/promises';

// O ONNX é um protobuf: cada campo vem com o número, o tipo e o valor.
function* campos(b) {
  let i = 0;
  const varint = () => {
    let r = 0;
    for (let p = 1; ; p *= 128) {
      const c = b[i++];
      r += (c & 127) * p;
      if (c < 128) return r;
    }
  };
  while (i < b.length) {
    const chave = varint();
    const tipo = chave & 7;
    let v;
    if (tipo === 0) v = varint();
    else {
      const n = tipo === 2 ? varint() : tipo === 1 ? 8 : 4;
      v = b.subarray(i, (i += n));
    }
    yield [chave >> 3, v];
  }
}
const todos = (b, campo) => [...campos(b)].filter(([n]) => n === campo).map(([, v]) => v);

const [, , origem] = process.argv;
if (!origem) throw new Error('Diga onde está o .onnx do YuNet.');
const [grafo] = todos(await readFile(origem), 7);

const pesos = new Map(); // nome → bytes (float32)
for (const t of todos(grafo, 5)) pesos.set(todos(t, 8)[0].toString(), todos(t, 9)[0]);

function meio(v) {
  const [bits] = new Uint32Array(new Float32Array([v]).buffer);
  const sinal = (bits >>> 16) & 0x8000;
  const exp = ((bits >>> 23) & 255) - 112;
  if (exp >= 31) throw new Error(`O peso ${v} não cabe em 16 bits.`);
  if (exp <= 0) return sinal | Math.round(Math.abs(v) * 2 ** 24);
  return sinal | ((exp << 10) + Math.round((bits & 0x7fffff) / 8192));
}

const saida = [];
for (const no of todos(grafo, 1)) {
  if (todos(no, 4)[0].toString() !== 'Conv') continue;
  const [, ...nomes] = todos(no, 1).map(String);
  if (nomes[0].includes('_kps')) continue; // os pontos do rosto (olhos, nariz, boca) não são usados
  for (const nome of nomes) {
    const b = pesos.get(nome);
    for (let i = 0; i < b.length; i += 4) saida.push(meio(b.readFloatLE(i)));
  }
}
const destino = new URL('../public/modelos/rosto.bin', import.meta.url);
await writeFile(destino, Buffer.from(new Uint16Array(saida).buffer));
console.log(`${saida.length} pesos, ${saida.length * 2} bytes`);
