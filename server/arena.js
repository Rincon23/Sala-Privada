// Os jogos de correr: cobrinha (cozinha), guerra de tinta (ateliê) e rastro (estúdio). O servidor anda com todo
// mundo num relógio só e conta a cada passo o que mudou; o app desenha e alisa o caminho.
import { COBRA, LADOS, RASTRO, TINTA } from '../public/js/jogos/regras.js';
import { cadeiras, inteiro, sortear } from './ajudas.js';

const CONTAGEM_MS = 3200;

// jogo: { montar(), tique(agora), ganhou?() }. Um erro no meio encerra a partida, sem derrubar a casa.
function arena(mesa, e, { n, min, solo, tique, montar, andar, chegou, aoParar }) {
  let timer = null;
  Object.assign(e, { fase: 'mesa', comeca: 0, acaba: 0 });
  const parar = () => {
    clearInterval(timer);
    aoParar?.();
  };
  const acabar = () => {
    parar();
    e.fase = 'fim';
    mesa.estado();
  };
  const lugares = cadeiras(mesa, e, {
    n,
    min,
    solo,
    parar,
    chegou: chegou || (() => {}),
    comecar() {
      clearInterval(timer);
      for (const x of e.j) if (x) x.pontos = 0;
      Object.assign(e, { fase: 'jogando', comeca: mesa.agora() + CONTAGEM_MS });
      montar();
      timer = setInterval(() => {
        const agora = mesa.agora();
        if (agora < e.comeca) return;
        try {
          andar(agora);
        } catch (err) {
          console.error('[jogos] arena:', err);
          acabar();
        }
      }, tique);
    },
  });
  return { lugares, acabar, parar };
}

const jogo = (a, e, acao, completo) => ({
  estado: () => e,
  completo,
  saiu: (p) => a.lugares.sair(p.id),
  fechar: a.parar,
  acao(p, m) {
    if (a.lugares.acao(p, m)) return;
    const i = a.lugares.lado(p.id);
    if (i >= 0 && e.fase === 'jogando') acao(i, m);
  },
});

// ---------- cobrinha: dois minutos, quem comer mais ganha. As bordas dão a volta ----------

export function cobrinha(mesa) {
  const { cols, lins } = COBRA;
  const casa = (c, l) => ((l + lins) % lins) * cols + ((c + cols) % cols);
  const anda = (i, d) => casa((i % cols) + LADOS[d][0], Math.floor(i / cols) + LADOS[d][1]);
  let fila = []; // as viradas que cada um pediu e ainda não fez
  const e = { cobras: [], frutas: [] }; // cobras: { c: casas (cabeça primeiro), d, viva, volta, novinha }

  const ocupadas = () => new Set(e.cobras.flatMap((s) => (s?.viva ? s.c : [])));
  const livre = (cheias = ocupadas()) => {
    for (let k = 0; k < 60; k++) {
      const i = Math.floor(Math.random() * cols * lins);
      if (!cheias.has(i) && !e.frutas.some((f) => f[0] === i)) return i;
    }
    return null;
  };
  const nascer = (i, agora) => {
    const cheias = ocupadas();
    // Um lugar com caminho livre na frente.
    let [ini, d] = [livre(cheias) ?? 0, 0];
    for (let k = 0; k < 40; k++) {
      const [c, q] = [livre(cheias), Math.floor(Math.random() * 4)];
      if (c === null) break;
      let x = c;
      let bom = true;
      for (let z = 0; z < 6 && bom; z++) bom = !cheias.has((x = anda(x, q)));
      if (bom) {
        [ini, d] = [c, q];
        break;
      }
    }
    const c = [ini];
    for (let k = 1; k < 4; k++) c.push(anda(c[k - 1], (d + 2) % 4));
    fila[i] = [];
    e.cobras[i] = { c, d, viva: true, volta: 0, novinha: agora + 1800, cresce: 0 };
  };
  const repor = () => {
    const quer = 5 + e.j.filter(Boolean).length * 2;
    while (e.frutas.filter((f) => f[1] < 5).length < quer) {
      const i = livre();
      if (i === null) return;
      e.frutas.push([i, Math.random() < 0.09 ? 4 : Math.floor(Math.random() * 4)]);
    }
  };

  // O pinguim vai na fruta mais perto sem entrar em beco.
  const pensar = (i, cheias) => {
    const s = e.cobras[i];
    const cabe = (x) => {
      const [visto, l] = [new Set([x]), [x]];
      for (let k = 0; k < l.length && visto.size < 34; k++) for (let d = 0; d < 4; d++) {
        const y = anda(l[k], d);
        if (!cheias.has(y) && !visto.has(y)) visto.add(y), l.push(y);
      }
      return visto.size;
    };
    const longe = (a, b) => {
      const [dx, dy] = [Math.abs((a % cols) - (b % cols)), Math.abs(Math.floor(a / cols) - Math.floor(b / cols))];
      return Math.min(dx, cols - dx) + Math.min(dy, lins - dy);
    };
    const alvo = e.frutas.reduce((m, f) => (!m || longe(f[0], s.c[0]) - (f[1] === 4 ? 6 : 0) < longe(m[0], s.c[0]) ? f : m), null);
    let [melhor, nota] = [s.d, -Infinity];
    for (const d of [s.d, (s.d + 1) % 4, (s.d + 3) % 4]) {
      const x = anda(s.c[0], d);
      if (cheias.has(x)) continue;
      const v = Math.min(cabe(x), 34) * 3 - (alvo ? longe(x, alvo[0]) : 0) * 1.6 + (d === s.d ? 0.6 : 0) + Math.random() * 2.2;
      if (v > nota) [melhor, nota] = [d, v];
    }
    return melhor;
  };

  const andar = (agora) => {
    if (agora >= e.acaba) return a.acabar();
    const msg = { ev: 't', m: [] };
    const cheias = ocupadas();
    e.cobras.forEach((s, i) => {
      if (!s?.viva) return;
      if (e.j[i].pinguim) fila[i] = [pensar(i, cheias)];
      while (fila[i].length) {
        const d = fila[i].shift();
        if (d === s.d || d === (s.d + 2) % 4) continue;
        s.d = d;
        break;
      }
    });
    // Todo mundo anda junto: primeiro os rabos saem, depois as cabeças chegam.
    const vai = e.cobras.map((s) => (s?.viva ? anda(s.c[0], s.d) : null));
    e.cobras.forEach((s) => {
      if (!s?.viva) return;
      if (s.cresce > 0) s.cresce--;
      else s.c.pop();
    });
    const dono = new Map();
    e.cobras.forEach((s, i) => s?.viva && agora >= s.novinha && s.c.forEach((x) => dono.set(x, i)));
    const morrem = [];
    vai.forEach((x, i) => {
      if (x === null || agora < e.cobras[i].novinha) return;
      const outro = vai.findIndex((y, j) => j !== i && y === x && agora >= e.cobras[j].novinha);
      if (dono.has(x)) morrem.push([i, dono.get(x)]);
      else if (outro >= 0) morrem.push([i, i]); // de cabeça ninguém ganha o bote
    });
    vai.forEach((x, i) => {
      if (x === null) return;
      const s = e.cobras[i];
      s.c.unshift(x);
      const f = e.frutas.findIndex((y) => y[0] === x);
      if (f >= 0 && !morrem.some((k) => k[0] === i)) {
        const v = COBRA.vale[e.frutas[f][1]];
        s.cresce += v;
        e.j[i].pontos += v;
        msg.come = [...(msg.come || []), [i, x, e.frutas[f][1]]];
        e.frutas.splice(f, 1);
      }
      msg.m.push([i, x, s.c.length]);
    });
    for (const [i, por] of morrem) {
      const s = e.cobras[i];
      s.viva = false;
      s.volta = agora + 2000;
      if (por !== i && e.j[por]) e.j[por].pontos += COBRA.bote;
      // O corpo vira migalha para quem estiver por perto.
      s.c.slice(1).forEach((x, k) => k % 2 === 0 && !e.frutas.some((f) => f[0] === x) && e.frutas.push([x, 5]));
      s.c = [];
    }
    if (morrem.length) msg.morre = morrem;
    e.cobras.forEach((s, i) => {
      if (!s || s.viva || agora < s.volta) return;
      nascer(i, agora);
      msg.nasce = [...(msg.nasce || []), [i, e.cobras[i].c, e.cobras[i].d]];
    });
    repor();
    if (msg.come || msg.morre) msg.p = e.j.map((x) => x?.pontos ?? 0);
    if (msg.come || msg.morre) msg.f = e.frutas;
    mesa.todos(msg);
  };
  const a = arena(mesa, e, {
    n: 6, min: 2, solo: 4, tique: COBRA.tique, andar,
    montar() {
      e.acaba = e.comeca + COBRA.dura;
      Object.assign(e, { cobras: e.j.map(() => null), frutas: [] });
      fila = e.j.map(() => []);
      e.j.forEach((x, i) => x && nascer(i, e.comeca));
      repor();
    },
  });
  return jogo(a, e, (i, m) => {
    const d = inteiro(m.d, 0, 3);
    if (m.acao === 'virar' && d !== null && fila[i].length < 3 && fila[i].at(-1) !== d) fila[i].push(d);
  });
}

// ---------- guerra de tinta: quatro cores, um chão. Quem pintar mais em 75 segundos ganha ----------

export function tinta(mesa) {
  const { cols, lins } = TINTA;
  const muros = new Set(TINTA.muros);
  const pode = (c, l) => c >= 0 && l >= 0 && c < cols && l < lins && !muros.has(l * cols + c);
  const anda = (i, d) => {
    const [c, l] = [(i % cols) + LADOS[d][0], Math.floor(i / cols) + LADOS[d][1]];
    return pode(c, l) ? l * cols + c : null;
  };
  let passo = 0;
  let cai = 0; // quando cai o próximo item
  const e = { chao: '', gente: [], itens: [] }; // chao: uma letra por casa ('.' limpo, '0' a '3'); gente: { i: casa, d, quer, rolo, raio }
  let chao = [];
  const estado = () => {
    e.chao = chao.join('');
    return e;
  };

  // O pinguim procura a casa que não é dele mais perto (e desvia para os itens).
  const pensar = (i) => {
    const g = e.gente[i];
    const de = new Map([[g.i, null]]);
    const l = [g.i];
    const quero = (x) => e.itens.some((t) => t[0] === x) || (chao[x] !== String(i) && (chao[x] !== '.' || Math.random() < 0.8));
    for (let k = 0; k < l.length && k < 160; k++) {
      if (k && quero(l[k])) {
        let x = l[k];
        while (de.get(x)[0] !== g.i) [x] = de.get(x);
        return de.get(x)[1];
      }
      const giro = Math.floor(Math.random() * 4);
      for (let q = 0; q < 4; q++) {
        const d = q === 0 ? g.d : (giro + q) % 4;
        const y = anda(l[k], d);
        if (y !== null && !de.has(y)) de.set(y, [l[k], d]), l.push(y);
      }
    }
    return Math.floor(Math.random() * 4);
  };

  const andar = (agora) => {
    if (agora >= e.acaba) return a.acabar();
    passo++;
    const msg = { ev: 't', g: [], t: [] };
    const pintar = (x, i) => {
      if (chao[x] === String(i)) return;
      chao[x] = String(i);
      msg.t.push(x, i);
    };
    e.gente.forEach((g, i) => {
      if (e.j[i].pinguim && (Math.random() < 0.72 || anda(g.i, g.d) === null)) g.quer = pensar(i);
      const passos = agora < g.raio ? 2 : 1;
      for (let k = 0; k < passos; k++) {
        if (g.quer !== null && anda(g.i, g.quer) !== null) g.d = g.quer;
        const x = anda(g.i, g.d);
        if (x === null) break;
        g.i = x;
        g.parado = false;
        pintar(x, i);
        if (agora < g.rolo) for (const lado of [1, 3]) {
          const y = anda(x, (g.d + lado) % 4);
          if (y !== null) pintar(y, i);
        }
        const it = e.itens.findIndex((t) => t[0] === x);
        if (it < 0) continue;
        const [, tipo] = e.itens.splice(it, 1)[0];
        msg.it = e.itens;
        msg.pegou = [...(msg.pegou || []), [i, x, tipo]];
        if (tipo === 1) g.rolo = agora + TINTA.efeito;
        else if (tipo === 2) g.raio = agora + TINTA.efeito;
        else {
          const [c0, l0] = [x % cols, Math.floor(x / cols)];
          for (let l = -3; l <= 3; l++) for (let c = -3; c <= 3; c++) if (c * c + l * l <= 10 && pode(c0 + c, l0 + l)) pintar((l0 + l) * cols + c0 + c, i);
        }
      }
      msg.g.push(g.i, (agora < g.rolo ? 1 : 0) + (agora < g.raio ? 2 : 0));
    });
    if (agora > cai && e.itens.length < 3) {
      cai = agora + 3800 + Math.random() * 2600;
      const x = Math.floor(Math.random() * cols * lins);
      if (!muros.has(x) && !e.itens.some((t) => t[0] === x) && !e.gente.some((g) => g.i === x)) {
        e.itens.push([x, Math.floor(Math.random() * 3)]);
        msg.it = e.itens;
      }
    }
    if (!msg.t.length) delete msg.t;
    mesa.todos(msg);
    if (passo % 4 === 0) contar();
  };
  const contar = () => {
    const n = [0, 0, 0, 0];
    for (const x of chao) if (x !== '.') n[x]++;
    e.j.forEach((x, i) => x && (x.pontos = n[i]));
  };
  const a = arena(mesa, e, {
    n: 4, min: 4, tique: TINTA.tique, andar,
    aoParar: () => e.gente.length && contar(),
    montar() {
      e.acaba = e.comeca + TINTA.dura;
      chao = Array(cols * lins).fill('.');
      passo = 0;
      cai = e.comeca + 5000;
      e.itens = [];
      e.gente = TINTA.saidas.map(([c, l, d], i) => {
        chao[l * cols + c] = String(i);
        return { i: l * cols + c, d, quer: null, rolo: 0, raio: 0 };
      });
    },
  });
  return { ...jogo(a, e, (i, m) => {
    const d = inteiro(m.d, 0, 3);
    if (m.acao === 'virar' && d !== null) e.gente[i].quer = d;
  }), estado };
}

// ---------- rastro: cada um deixa uma linha que não pode ser tocada. O último de pé leva mais pontos ----------

export function rastro(mesa) {
  const { largura: W, altura: H, raio: R } = RASTRO;
  let mapa = new Uint8Array(W * H); // de quem é cada pontinho
  let quando = new Uint32Array(W * H); // e em que passo foi pintado
  let passo = 0;
  let volta = null;
  const e = { rodada: 0, meta: 0, pilotos: [], itens: [], entre: 0, venceu: -1 }; // pilotos: { x, y, a, vira, vivo, furo, ate, limpo }
  let linhas = []; // os rastros da rodada, para quem chega no meio: [i, x, y, x, y…]

  // Ganha quem chega à meta com dois pontos de folga; para não esticar demais, três acima da meta já basta um.
  const levou = () => {
    const [um, dois = 0] = e.j.flatMap((x) => (x ? [x.pontos] : [])).sort((x, y) => y - x);
    return um >= e.meta && um - dois >= (um >= e.meta + 3 ? 1 : 2);
  };
  const novaRodada = (agora) => {
    mapa.fill(0);
    passo = 0;
    linhas = [];
    const ids = e.j.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
    const giro = Math.random() * 6.28;
    Object.assign(e, { rodada: e.rodada + 1, itens: [], entre: 0, venceu: -1 });
    e.pilotos = e.j.map((x, i) => {
      if (!x) return null;
      const k = giro + (ids.indexOf(i) / ids.length) * 6.2832;
      const [px, py] = [W / 2 + Math.cos(k) * W * 0.31, H / 2 + Math.sin(k) * H * 0.31];
      return { x: px, y: py, a: k + Math.PI / 2 + (Math.random() - 0.5) * 0.5, vira: 0, vivo: true, furo: false, muda: agora + 1200 + Math.random() * 1500, limpo: 0 };
    });
    volta = agora + 6000 + Math.random() * 3000;
  };
  const bate = (p, i, x, y) => {
    if (x < R || y < R || x >= W - R || y >= H - R) return true;
    if (p.limpo) return false;
    const k = (y | 0) * W + (x | 0);
    return mapa[k] > 0 && !(mapa[k] === i + 1 && passo - quando[k] < 12);
  };
  const nariz = (p, i, ang, d) => bate(p, i, p.x + Math.cos(ang) * d, p.y + Math.sin(ang) * d);

  // O pinguim olha em leque e vira para onde dá para ir mais longe.
  const pensar = (p, i) => {
    const longe = (ang) => {
      for (let d = 5; d < 92; d += 4) if (nariz(p, i, ang, d)) return d;
      return 92;
    };
    const frente = longe(p.a);
    if (frente > 58 && Math.random() < 0.9) return Math.random() < 0.5 ? 0 : p.vira;
    const [e1, d1, e2, d2] = [longe(p.a - 0.55), longe(p.a + 0.55), longe(p.a - 1.25), longe(p.a + 1.25)];
    const [esq, dir] = [e1 + e2 * 0.7, d1 + d2 * 0.7];
    if (frente > 40 && Math.abs(esq - dir) < 14) return 0;
    return esq > dir ? -1 : 1;
  };

  const andar = (agora) => {
    const dt = RASTRO.tique / 1000;
    if (e.entre) {
      if (agora < e.entre) return;
      if (levou()) return a.acabar();
      novaRodada(agora);
      e.comeca = agora + 1500;
      return mesa.estado();
    }
    passo++;
    const mortos = [];
    e.pilotos.forEach((p, i) => {
      if (!p?.vivo) return;
      if (e.j[i].pinguim && passo % 3 === i % 3) p.vira = pensar(p, i);
      p.a += p.vira * RASTRO.giro * dt;
      p.x += Math.cos(p.a) * RASTRO.vel * dt;
      p.y += Math.sin(p.a) * RASTRO.vel * dt;
      if (agora > p.limpo) p.limpo = 0;
      if (agora > p.muda) {
        p.furo = !p.furo;
        p.muda = agora + (p.furo ? 260 : 1500 + Math.random() * 1700);
      }
      if ([-0.6, 0, 0.6].some((q) => nariz(p, i, p.a + q, R + 0.6))) return mortos.push(i);
      const it = e.itens.findIndex((t) => Math.hypot(t[0] - p.x, t[1] - p.y) < 11);
      if (it >= 0) {
        const [[, , tipo]] = e.itens.splice(it, 1);
        if (tipo === 0) {
          mapa.fill(0);
          linhas = [];
        } else p.limpo = agora + RASTRO.efeito;
        mesa.todos({ ev: 'item', i, tipo, itens: e.itens });
      }
    });
    // Pinta depois de todo mundo andar, para ninguém levar vantagem pela ordem.
    e.pilotos.forEach((p, i) => {
      if (!p?.vivo || p.furo || p.limpo) return;
      for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
        if (x * x + y * y > R * R + 1) continue;
        const [px, py] = [(p.x + x) | 0, (p.y + y) | 0];
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        mapa[py * W + px] = i + 1;
        quando[py * W + px] = passo;
      }
    });
    for (const i of mortos) e.pilotos[i].vivo = false;
    const vivos = e.pilotos.filter((p) => p?.vivo).length;
    if (mortos.length) e.pilotos.forEach((p, i) => p?.vivo && (e.j[i].pontos += mortos.length));
    if (agora > volta && e.itens.length < 2) {
      volta = agora + 5000 + Math.random() * 4000;
      e.itens.push([Math.round(40 + Math.random() * (W - 80)), Math.round(40 + Math.random() * (H - 80)), Math.random() < 0.4 ? 0 : 1]);
      mesa.todos({ ev: 'item', itens: e.itens });
    }
    if (passo % 2 === 0 || mortos.length) {
      const q = [];
      const r = (v) => Math.round(v * 10) / 10;
      e.pilotos.forEach((p, i) => {
        if (!p || (!p.vivo && !mortos.includes(i))) return;
        const risca = !p.furo && !p.limpo;
        q.push([i, r(p.x), r(p.y), risca ? 1 : 0, p.limpo ? 1 : 0]);
        const l = linhas.findLast((x) => x[0] === i);
        if (!risca) p.solto = true;
        else if (!l || p.solto) {
          linhas.push([i, r(p.x), r(p.y)]);
          p.solto = false;
        } else l.push(r(p.x), r(p.y));
      });
      mesa.todos({ ev: 't', q, ...(mortos.length && { morre: mortos, p: e.j.map((x) => x?.pontos ?? 0) }) });
    }
    if (vivos > 1) return;
    e.entre = agora + 2300;
    e.venceu = e.pilotos.findIndex((p) => p?.vivo);
    mesa.estado();
  };
  const a = arena(mesa, e, {
    n: 6, min: 2, solo: 4, tique: RASTRO.tique, andar,
    chegou(i) {
      if (e.pilotos[i]) e.pilotos[i].vira = 0; // não herda a curva do pinguim
    },
    montar() {
      e.rodada = 0;
      e.meta = Math.max(4, (e.j.filter(Boolean).length - 1) * 4);
      novaRodada(e.comeca);
    },
  });
  return jogo(a, e, (i, m) => {
    const p = e.pilotos[i];
    if (m.acao === 'virar' && p) p.vira = inteiro(m.d, -1, 1) ?? 0;
  }, () => (e.fase === 'jogando' ? { linhas } : {}));
}
