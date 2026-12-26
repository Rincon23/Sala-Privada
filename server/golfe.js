// Quintal: minigolfe de 1 a 6. Todo mundo joga o mesmo buraco ao mesmo tempo, cada um com a sua bola; ganha
// quem gastar menos tacadas nos seis buracos do mundo escolhido.
import { CAMPOS, JEITOS_GOLFE, camposDe } from '../public/js/jogos/golfe-campos.js';
import { GOLFE, molhado, noCampo, tacada } from '../public/js/jogos/golfe-regras.js';
import { cadeiras, entre, real } from './ajudas.js';

const RESPIRO_MS = 4200; // o placar entre um buraco e outro
const ULTIMO_MS = 25_000; // quem ficou por último não segura os outros mais que isso
const PASSO = 8; // o tamanho do quadradinho do mapa que o pinguim usa

// Quantos quadradinhos faltam até o buraco a partir de cada canto do campo, desviando de parede e água.
const LONGE = 200; // daqui não se chega
const mapas = new Map();
function mapaDe(c) {
  if (mapas.has(c)) return mapas.get(c);
  const [w, h] = [GOLFE.largura / PASSO, GOLFE.altura / PASSO];
  const d = Array(w * h).fill(Infinity);
  const casa = (x, y) => Math.floor(y / PASSO) * w + Math.floor(x / PASSO);
  const bom = (x, y) => x >= 0 && y >= 0 && x < w && y < h && noCampo(c, (x + 0.5) * PASSO, (y + 0.5) * PASSO) && !molhado(c, (x + 0.5) * PASSO, (y + 0.5) * PASSO);
  // Os atalhos: a cada lugar aonde se chega por cano, portal ou pulo, de onde se sai.
  const atalhos = new Map();
  const ligar = (para, de) => atalhos.set(para, [...(atalhos.get(para) || []), de]);
  for (const [x, y, sx, sy, ang, forca, salta] of c.canos || []) {
    const voa = salta ? forca * 0.38 * salta : 0;
    ligar(casa(sx + Math.cos((ang * Math.PI) / 180) * voa, sy + Math.sin((ang * Math.PI) / 180) * voa), casa(x, y));
  }
  for (const [a, b, x, y] of c.portais || []) {
    ligar(casa(a, b), casa(x, y));
    ligar(casa(x, y), casa(a, b));
  }
  for (const [x, y, rw, rh, lado] of c.rampas || []) {
    const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][lado];
    const [mx, my] = [x + rw / 2, y + rh / 2];
    for (let k = 32; k < 110; k += 6) ligar(casa(mx + dx * (rw / 2 + k), my + dy * (rh / 2 + k)), casa(mx, my));
  }
  const fila = [casa(...c.buraco)];
  d[fila[0]] = 0;
  const chegar = (n, v) => {
    if (d[n] < Infinity) return;
    d[n] = v;
    fila.push(n);
  };
  for (let k = 0; k < fila.length; k++) {
    const n = fila[k];
    const [x, y] = [n % w, Math.floor(n / w)];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (bom(x + dx, y + dy)) chegar(n + dy * w + dx, d[n] + 1);
    for (const de of atalhos.get(n) || []) chegar(de, d[n] + 2);
  }
  const falta = (x, y) => {
    const v = d[casa(x, y)];
    return v === undefined || v === Infinity ? LONGE : v < 3 ? Math.hypot(x - c.buraco[0], y - c.buraco[1]) / PASSO : v;
  };
  mapas.set(c, falta);
  return falta;
}

export function golfe(mesa) {
  let timer = null; // o fim do buraco ou o começo do próximo
  let esperas = []; // a tacada de cada um que ainda está rolando, ou o pinguim pensando
  // mundo: o escolhido para a próxima partida. campos: os buracos da partida de agora. bolas: { x, y, n: tacadas, fim, rola: até quando }
  const e = { fase: 'mesa', mundo: 'quintal', campos: camposDe('quintal'), buraco: 0, entre: false, ate: 0, bolas: [], cartao: [] };
  const parar = () => {
    clearTimeout(timer);
    esperas.forEach(clearTimeout);
    esperas = [];
    Object.assign(e, { entre: false, bolas: [], cartao: [] });
  };
  const campo = () => CAMPOS[e.campos[e.buraco]];
  const somar = () => e.j.forEach((x, i) => x && (x.pontos = e.cartao[i].reduce((a, b) => a + (b || 0), 0)));

  const abrir = (n) => {
    esperas.forEach(clearTimeout);
    Object.assign(e, { buraco: n, entre: false, ate: mesa.agora() + GOLFE.dura });
    const [x, y] = campo().saida;
    e.bolas = e.j.map((p) => (p ? { x, y, n: 0, fim: false, rola: 0 } : null));
    clearTimeout(timer);
    timer = setTimeout(fecharBuraco, GOLFE.dura);
    e.j.forEach((p, i) => p?.pinguim && pensar(i, 1500 + Math.random() * 2500));
  };
  const fecharBuraco = () => {
    clearTimeout(timer);
    esperas.forEach(clearTimeout);
    e.bolas.forEach((b, i) => {
      if (!b) return;
      if (!b.fim) b.n = GOLFE.limite;
      b.fim = true;
      e.cartao[i][e.buraco] = b.n;
    });
    somar();
    if (e.buraco + 1 >= e.campos.length) {
      e.fase = 'fim';
      return mesa.estado();
    }
    Object.assign(e, { entre: true, ate: mesa.agora() + RESPIRO_MS });
    timer = setTimeout(() => {
      if (e.fase !== 'jogando') return;
      abrir(e.buraco + 1);
      mesa.estado();
    }, RESPIRO_MS);
    mesa.estado();
  };

  const bater = (i, ang, forca) => {
    const b = e.bolas[i];
    const agora = mesa.agora();
    if (!b || b.fim || e.entre || agora < b.rola) return;
    const v = GOLFE.forca * entre(forca, 0.04, 1);
    const r = tacada(campo(), b.x, b.y, Math.cos(ang) * v, Math.sin(ang) * v, agora);
    const dura = (r.cam.length / 2 - 1) * (1000 / 30);
    b.n++;
    b.rola = agora + dura + 120;
    mesa.todos({ ev: 'tacada', i, t: agora, n: b.n, ...r });
    clearTimeout(esperas[i]);
    esperas[i] = setTimeout(() => {
      if (e.fase !== 'jogando' || e.bolas[i] !== b) return;
      if (r.caiu) b.n++; // caiu na água ou no alçapão: volta para onde estava, com uma tacada a mais
      else [b.x, b.y] = r.cam.slice(-2);
      b.rola = 0;
      if (r.entrou || b.n >= GOLFE.limite) {
        b.n = Math.min(b.n, GOLFE.limite);
        b.fim = true;
        e.cartao[i][e.buraco] = b.n;
        somar();
      }
      const falta = e.bolas.filter((x) => x && !x.fim).length;
      if (!falta) return fecharBuraco();
      if (falta === 1 && b.fim && e.ate - mesa.agora() > ULTIMO_MS) {
        e.ate = mesa.agora() + ULTIMO_MS;
        clearTimeout(timer);
        timer = setTimeout(fecharBuraco, ULTIMO_MS);
      }
      mesa.estado();
      if (e.j[i]?.pinguim && !b.fim) pensar(i, 900 + Math.random() * 1800);
    }, dura + 120);
  };

  // O pinguim imagina umas tacadas e escolhe uma das boas, com a mão meio trêmula.
  const pensar = (i, espera) => {
    clearTimeout(esperas[i]);
    esperas[i] = setTimeout(async () => {
      const b = e.bolas[i];
      const c = campo();
      const falta = mapaDe(c);
      let melhor = { nota: Infinity, ang: 0, forca: 0.5 };
      for (let k = 0; k < 44; k++) {
        const direto = Math.atan2(c.buraco[1] - b.y, c.buraco[0] - b.x);
        const [ang, forca] = [k % 4 === 0 ? direto + (Math.random() - 0.5) * 0.3 : Math.random() * Math.PI * 2, 0.15 + Math.random() * 0.85];
        const v = GOLFE.forca * forca;
        const r = tacada(c, b.x, b.y, Math.cos(ang) * v, Math.sin(ang) * v, mesa.agora() + 60);
        const nota = r.entrou ? -10 : r.caiu ? LONGE + 50 : falta(...r.cam.slice(-2));
        if (nota < melhor.nota) melhor = { nota, ang, forca };
        if (k % 2) await new Promise((ok) => setImmediate(ok)); // um respiro para o resto do servidor
      }
      if (e.fase !== 'jogando' || e.bolas[i] !== b || !e.j[i]?.pinguim) return;
      bater(i, melhor.ang + (Math.random() - 0.5) * 0.09, melhor.forca * (0.94 + Math.random() * 0.12));
    }, espera);
  };

  const lugares = cadeiras(mesa, e, {
    n: 6,
    min: 1,
    comecar() {
      parar();
      e.fase = 'jogando';
      for (const x of e.j) if (x) x.pontos = 0;
      e.campos = camposDe(e.mundo);
      e.cartao = e.j.map(() => []);
      abrir(0);
    },
    parar,
    chegou(i) {
      if (!e.bolas[i]?.rola) clearTimeout(esperas[i]); // o pinguim que estava mirando larga o taco
    },
  });
  return {
    estado: () => e,
    saiu(p) {
      const i = lugares.lado(p.id);
      lugares.sair(p.id);
      const b = e.bolas[i];
      if (i >= 0 && e.fase === 'jogando' && !e.entre && b && !b.fim && !b.rola) pensar(i, 1500);
    },
    fechar: parar,
    acao(p, m) {
      if (m.acao === 'levantar') return this.saiu(p);
      if (lugares.acao(p, m)) return;
      const i = lugares.lado(p.id);
      if (m.acao === 'mundo') {
        if (e.fase === 'jogando' || i < 0 || !JEITOS_GOLFE.some((x) => x.id === m.mundo)) return;
        e.mundo = m.mundo;
        return mesa.estado();
      }
      if (i < 0 || e.fase !== 'jogando' || m.acao !== 'bater') return;
      const [ang, forca] = [real(m.ang), real(m.forca)];
      if (ang !== null && forca !== null) bater(i, ang, forca);
    },
  };
}
