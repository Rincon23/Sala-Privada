// Salão: sinuca de lisas e listradas, mano a mano ou em duplas. O servidor faz a conta de cada tacada (a mesma que
// cada app faz para mostrar as bolas rolando), aplica as regras e passa a vez.
import { CACAPAS, Rolagem, SINUCA, grupoDe, lugarDaBranca, mirar, restam, tacada } from '../public/js/jogos/sinuca-regras.js';
import { cadeiras, embaralhar, entre, real, sortear } from './ajudas.js';

const { w: W, h: H, r: R } = SINUCA;
const RESPIRO = 350; // depois que a última bola para
const SONO = 2; // quantas vezes o tempo de alguém acaba até um pinguim jogar no lugar

// O triângulo: a 8 no meio, uma de cada grupo nos cantos de trás e o resto ao acaso.
function arrumar() {
  const [lisas, listradas] = [embaralhar([1, 2, 3, 4, 5, 6, 7]), embaralhar([9, 10, 11, 12, 13, 14, 15])];
  const cantos = embaralhar([lisas.pop(), listradas.pop()]);
  const resto = embaralhar([...lisas, ...listradas]);
  const bolas = Array(16).fill(null);
  bolas[0] = [SINUCA.saida - 6, H / 2];
  for (let f = 0; f < 5; f++) {
    for (let c = 0; c <= f; c++) {
      const n = f === 2 && c === 1 ? 8 : f === 4 && c === 0 ? cantos[0] : f === 4 && c === 4 ? cantos[1] : resto.pop();
      // Um fio de cabelo entre elas: nenhuma saída é igual à outra.
      const treme = () => (Math.random() - 0.5) * 0.05;
      bolas[n] = [SINUCA.pe + f * (R * 1.7321 + 0.06) + treme(), H / 2 + (c - f / 2) * (R * 2 + 0.07) + treme()];
    }
  }
  return bolas;
}

const caminhoLivre = (bolas, [ax, ay], [bx, by], menos) => {
  const [dx, dy] = [bx - ax, by - ay];
  const l2 = dx * dx + dy * dy || 1;
  return bolas.every((p, i) => {
    if (!p || menos.includes(i)) return true;
    const t = entre(((p[0] - ax) * dx + (p[1] - ay) * dy) / l2, 0, 1);
    return (p[0] - ax - dx * t) ** 2 + (p[1] - ay - dy * t) ** 2 > (2 * R + 0.15) ** 2;
  });
};
const BOCAS = CACAPAS.map(([x, y]) => [entre(x, 1.6, W - 1.6), entre(y, x === W / 2 ? 0 : 1.6, x === W / 2 ? H : H - 1.6)]);

// As tacadas que dão para matar uma das bolas-alvo, da mais fácil para a mais difícil.
function chances(bolas, alvos, branca) {
  const l = [];
  for (const n of alvos) {
    for (const boca of BOCAS) {
      const [tx, ty] = [boca[0] - bolas[n][0], boca[1] - bolas[n][1]];
      const ate = Math.hypot(tx, ty) || 1;
      const [ux, uy] = [tx / ate, ty / ate];
      if (boca[0] === W / 2 && Math.abs(uy) < 0.45) continue; // para a do meio, de raspão não entra
      const bate = [bolas[n][0] - ux * 2 * R, bolas[n][1] - uy * 2 * R];
      if (bate[0] < R || bate[0] > W - R || bate[1] < R || bate[1] > H - R || !caminhoLivre(bolas, bolas[n], boca, [0, n])) continue;
      const [dx, dy] = [bate[0] - branca[0], bate[1] - branca[1]];
      const d = Math.hypot(dx, dy) || 0.01;
      const corte = (dx * ux + dy * uy) / d;
      if (corte < 0.22 || !caminhoLivre(bolas, branca, bate, [0, n])) continue;
      l.push({ n, ang: Math.atan2(dy, dx), forca: entre((d + ate / corte) / 560 + 0.16, 0.22, 0.85), nota: corte * corte - (d + ate * 1.3) / 420 });
    }
  }
  return l.sort((a, b) => b.nota - a.nota);
}

export function sinuca(mesa) {
  let timer = null;
  let sono = []; // quantas vezes seguidas o tempo de cada um acabou
  const vazio = () => ({ passo: '', roda: [], vez: -1, grupos: [null, null], bolas: [], mao: false, saida: false, ate: 0, tacada: null, recado: null, venceu: null });
  const e = { fase: 'mesa', n: 0, ...vazio() };
  const parar = () => {
    clearTimeout(timer);
    Object.assign(e, vazio());
  };
  // Os dois times se alternam na roda: no mano a mano, um contra o outro; em duplas, as cadeiras do mesmo lado.
  const timeDe = (i) => e.roda.indexOf(i) % 2;
  const donos = (t) => e.roda.filter((_, k) => k % 2 === t);
  const alvosDe = (t) => {
    const g = e.grupos[t];
    if (!g) return e.bolas.flatMap((p, i) => (p && i && i !== 8 ? [i] : []));
    const l = restam(e.bolas, g);
    return l.length ? l : [8];
  };

  const vezDe = (i, mao = false) => {
    Object.assign(e, { passo: 'mira', vez: i, mao, tacada: null, ate: mesa.agora() + SINUCA.dura });
    clearTimeout(timer);
    if (e.j[i]?.pinguim || sono[i] >= SONO) return pensar(i);
    timer = setTimeout(() => {
      if (e.fase !== 'jogando' || e.passo !== 'mira' || e.vez !== i) return;
      sono[i]++;
      passar({ tipo: 'tempo', i });
      mesa.estado();
    }, SINUCA.dura + 400);
  };
  const proximo = () => e.roda[(e.roda.indexOf(e.vez) + 1) % e.roda.length];
  const repor = () => (e.bolas[0] = lugarDaBranca(e.bolas, e.saida ? SINUCA.saida - 6 : W / 4, H / 2, e.saida));
  // Falta (ou tempo): a vez passa e o outro time põe a branca onde quiser.
  const passar = (recado) => {
    e.recado = recado;
    if (!e.bolas[0]) repor();
    vezDe(proximo(), true);
  };

  const bater = (i, ang, forca, efeito, onde) => {
    if (e.passo !== 'mira' || e.vez !== i) return;
    clearTimeout(timer);
    if (e.mao && onde) e.bolas[0] = lugarDaBranca(e.bolas, ...onde, e.saida);
    const [l, a] = efeito;
    const longe = Math.max(1, Math.hypot(l, a));
    const t = tacada(ang, entre(forca, 0, 1), [l / longe, a / longe]);
    const r = new Rolagem(e.bolas, t).ate(Infinity);
    Object.assign(e, { passo: 'rolando', mao: false, recado: null, ate: 0, n: e.n + 1 });
    e.tacada = { n: e.n, t: mesa.agora(), ...t };
    timer = setTimeout(() => {
      julgar(i, r);
      mesa.estado();
    }, r.n * SINUCA.passo * 1000 + RESPIRO);
    mesa.estado();
  };

  const julgar = (i, r) => {
    const t = timeDe(i);
    const alvos = alvosDe(t); // antes de tirar as que caíram
    const primeiro = r.eventos.find((x) => x.tipo === 'choque' && x.a === 0);
    const depois = primeiro ? r.eventos.filter((x) => x.n >= primeiro.n) : [];
    const cairam = r.eventos.filter((x) => x.tipo === 'caiu').map((x) => x.a);
    const minhas = cairam.filter((n) => n && n !== 8);
    const eraSaida = e.saida;
    e.bolas = r.bolas;
    let falta = null;
    if (cairam.includes(0)) falta = 'suicidio';
    else if (!primeiro) falta = 'nada';
    else if (!eraSaida && !alvos.includes(primeiro.b)) falta = 'errada';
    else if (!depois.some((x) => x.tipo !== 'choque')) falta = 'tabela';

    if (cairam.includes(8)) {
      if (eraSaida) {
        // Na saída a 8 volta para a mesa e o jogo segue.
        e.bolas[8] = [SINUCA.pe, H / 2];
        for (let k = 0; k < 40 && e.bolas.some((p, n) => p && n !== 8 && Math.hypot(p[0] - e.bolas[8][0], p[1] - H / 2) < 2 * R); k++) e.bolas[8][0] += 1;
      } else {
        const boa = !falta && alvos.includes(8);
        e.fase = 'fim';
        e.venceu = donos(boa ? t : 1 - t);
        e.recado = { tipo: boa ? 'oito' : 'oitoErrada', i };
        Object.assign(e, { passo: '', tacada: null, vez: -1, ate: 0 });
        return;
      }
    }
    e.saida = eraSaida && !!falta && !primeiro; // nem encostou no triângulo: o outro sai
    if (falta) return passar({ tipo: falta, i });
    if (!eraSaida && !e.grupos[t] && minhas.length) {
      e.grupos[t] = grupoDe(minhas[0]);
      e.grupos[1 - t] = e.grupos[t] === 'lisas' ? 'listradas' : 'lisas';
      e.recado = { tipo: 'grupo', i, grupo: e.grupos[t] };
      return vezDe(i);
    }
    const matou = eraSaida || !e.grupos[t] ? minhas.length : minhas.filter((n) => grupoDe(n) === e.grupos[t]).length;
    e.recado = matou ? { tipo: 'matou', i, q: matou } : null;
    vezDe(matou ? i : proximo());
  };

  // O pinguim olha as chances, imagina as melhores e bate com a mão um pouco trêmula.
  const pensar = (i) => {
    const vale = e.n;
    const segue = () => e.fase === 'jogando' && e.passo === 'mira' && e.vez === i && e.n === vale && (e.j[i]?.pinguim || sono[i] >= SONO);
    timer = setTimeout(async () => {
      if (!segue()) return;
      const alvos = alvosDe(timeDe(i));
      let onde = null;
      let ideia = null;
      if (e.saida) {
        onde = [SINUCA.saida - 4 - Math.random() * 8, H / 2 + (Math.random() - 0.5) * 34];
        ideia = { ang: Math.atan2(H / 2 - onde[1], SINUCA.pe - onde[0]) + (Math.random() - 0.5) * 0.012, forca: 0.92 + Math.random() * 0.08 };
      } else {
        const lugares = e.mao ? [e.bolas[0], ...Array.from({ length: 36 }, () => lugarDaBranca(e.bolas, Math.random() * W, Math.random() * H, false))] : [e.bolas[0]];
        const l = lugares.flatMap((p) => chances(e.bolas, alvos, p).slice(0, 3).map((x) => ({ ...x, onde: p }))).sort((a, b) => b.nota - a.nota);
        for (const x of l.slice(0, 5)) {
          const bolas = e.bolas.map((p, n) => (n ? p : x.onde));
          const r = new Rolagem(bolas, tacada(x.ang, x.forca, [0, 0])).ate(Infinity);
          const foi = r.eventos.filter((y) => y.tipo === 'caiu').map((y) => y.a);
          if (foi.includes(x.n) && !foi.includes(0) && (x.n === 8 || !foi.includes(8))) {
            ideia = x;
            break;
          }
          await new Promise((ok) => setImmediate(ok));
          if (!segue()) return;
        }
        ideia ||= l[0];
        onde = ideia?.onde || lugares.at(-1);
        // Sem bola para matar: pelo menos encosta numa das suas.
        if (!ideia) {
          const da = alvos.map((n) => ({ n, ang: Math.atan2(e.bolas[n][1] - onde[1], e.bolas[n][0] - onde[0]) })).filter((x) => mirar(e.bolas, ...onde, x.ang).bola === x.n);
          ideia = { ang: da.length ? sortear(da).ang : Math.random() * Math.PI * 2, forca: 0.45 + Math.random() * 0.3 };
        }
        ideia = { ang: ideia.ang + (Math.random() + Math.random() - 1) * 0.022, forca: ideia.forca * (0.94 + Math.random() * 0.12) };
      }
      mesa.todos({ ev: 'mira', i, ang: ideia.ang, forca: 0, x: onde[0], y: onde[1] });
      timer = setTimeout(() => {
        if (!segue()) return;
        mesa.todos({ ev: 'mira', i, ang: ideia.ang, forca: ideia.forca, x: onde[0], y: onde[1] });
        timer = setTimeout(() => segue() && bater(i, ideia.ang, ideia.forca, [0, 0], onde), 650);
      }, 900);
    }, 700 + Math.random() * 700);
  };

  const lugares = cadeiras(mesa, e, {
    n: 4,
    comecar() {
      const antes = e.venceu;
      const comecou = e.comecou;
      parar();
      const aqui = e.j.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
      e.roda = aqui;
      sono = e.j.map(() => 0);
      e.fase = 'jogando';
      Object.assign(e, { bolas: arrumar(), saida: true });
      // Quem não saiu na partida passada sai nesta.
      e.comecou = antes && aqui.includes(comecou) ? aqui[(aqui.indexOf(comecou) + 1) % aqui.length] : sortear(aqui);
      vezDe(e.comecou, true);
    },
    parar,
    chegou(i) {
      sono[i] = 0;
      if (e.vez === i && e.passo === 'mira') vezDe(i, e.mao);
    },
  });

  return {
    estado: () => e,
    saiu(p) {
      const i = lugares.lado(p.id);
      lugares.sair(p.id);
      if (i >= 0 && e.fase === 'jogando' && e.passo === 'mira' && e.vez === i) vezDe(i, e.mao); // o pinguim assumiu
    },
    fechar: parar,
    acao(p, m) {
      if (m.acao === 'levantar') return this.saiu(p);
      // Com três na mesa, um pinguim fecha a segunda dupla.
      if (m.acao === 'comecar' && lugares.lado(p.id) >= 0 && e.fase !== 'jogando' && e.j.filter((x) => x && !x.foi).length === 3) lugares.acao(p, { acao: 'pinguim' });
      if (lugares.acao(p, m)) return;
      const i = lugares.lado(p.id);
      if (i < 0 || e.fase !== 'jogando' || e.passo !== 'mira' || e.vez !== i) return;
      const [ang, forca, x, y] = [real(m.ang), real(m.forca), real(m.x), real(m.y)];
      if (ang === null || forca === null) return;
      const onde = e.mao && x !== null && y !== null ? [x, y] : null;
      if (m.acao === 'mira') return mesa.todos({ ev: 'mira', i, ang, forca, ...(onde && { x: onde[0], y: onde[1] }) }, p.id);
      if (m.acao !== 'bater' || sono[i] >= SONO) return;
      sono[i] = 0;
      bater(i, ang, forca, [entre(real(m.lado) ?? 0, -1, 1), entre(real(m.alto) ?? 0, -1, 1)], onde);
    },
  };
}
