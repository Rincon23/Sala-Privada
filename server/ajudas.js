// Pequenas contas que os jogos da casa dividem.

export const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
export const embaralhar = (lista) => {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
};
export const entre = (v, a, b) => Math.max(a, Math.min(b, v));
// Só número de verdade: null e texto não viram zero.
export const real = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const inteiro = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : null);

// Um pedaço de traço que veio do app (Rabisco e Telefone sem fio), conferido. null = não serve.
const FORMAS = ['balde', 'reta', 'caixa', 'bola'];
export function lerTraco(m) {
  const pts = Array.isArray(m.pts) ? m.pts.slice(0, 240).map(Number) : [];
  const forma = FORMAS.includes(m.forma) ? m.forma : undefined;
  const id = String(m.id ?? '').slice(0, 24);
  if (!id || pts.length < 2 || pts.length % 2 || pts.some((v) => !Number.isFinite(v))) return null;
  if (forma && pts.length !== (forma === 'balde' ? 2 : 4)) return null;
  const cor = /^#[0-9a-f]{6}$/i.test(m.cor) ? m.cor : '#1b1b1f';
  return { id, cor, larg: entre(Number(m.larg) || 6, 2, 60), forma, pts: pts.map((v) => Math.round(entre(v, -20, 1020))) };
}

// O Pinguim que mora em cima da geladeira: completa as partidas quando falta gente.
export const PINGUIM = { id: 'pinguim', nome: 'Pinguim', cor: '#7fb7e6' };

// Quantas letras separam duas palavras (para avisar "quase!").
export function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 9;
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++) nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    linha = nova;
  }
  return linha[b.length];
}

// Quando falta gente, a família toda desce da geladeira.
const PINGUINS = [PINGUIM, { id: 'pingo', nome: 'Pingo', cor: '#f29ac0' }, { id: 'iglu', nome: 'Iglu', cor: '#9ad8c4' }, { id: 'sardinha', nome: 'Sardinha', cor: '#c3b6ee' }, { id: 'gelinho', nome: 'Gelinho', cor: '#f0cf86' }];

// As cadeiras de um jogo com lugares marcados: quem senta, quem levanta e os pinguins que completam.
//   n, min: quantas cadeiras e com quantos dá para começar (os pinguins completam o que faltar).
//   solo: com quantos começa quem está sozinho e não chamou ninguém.
//   duelo: começa por conta própria quando as duas cadeiras enchem.
//   comecar(): dá a partida. parar(): não sobrou ninguém de verdade, a partida some.
//   chegou(i): alguém sentou no meio da partida, no lugar de um pinguim (só nos jogos que deixam).
//   vale(i): se dá para tomar o lugar deste pinguim no meio da partida (quem já foi eliminado não serve).
//   abandonou(i, quem): alguém saiu no meio. Sem isto, um pinguim assume o lugar com os mesmos pontos.
export function cadeiras(mesa, e, { n, min = 2, solo = min, duelo = false, comecar, parar, chegou, vale = () => true, abandonou }) {
  e.j = Array(n).fill(null);
  const contas = Array(n).fill(null); // a conta de quem sentou por último em cada lugar
  const lado = (id) => e.j.findIndex((x) => x?.id === id);
  const contar = () => e.j.filter(Boolean).length;
  const reais = () => e.j.filter((x) => x && !x.pinguim && !x.foi).length;
  const pinguim = (i, pontos = 0) => {
    e.j[i] = { ...PINGUINS.find((q) => lado(q.id) < 0), pinguim: true, pontos };
  };
  const completar = (ate) => {
    for (let i = 0; i < n && contar() < ate; i++) if (!e.j[i]) pinguim(i);
  };
  const dispensar = () => {
    e.j = e.j.map((x) => (x?.pinguim ? null : x));
  };
  // Quem saiu depois do fim continua no pódio até a próxima partida.
  const esquecer = () => {
    e.j = e.j.map((x) => (x?.foi ? null : x));
  };
  // Do pódio de volta para a mesa: o tabuleiro da partida que acabou sai junto.
  const recolher = () => {
    if (e.fase !== 'fim') return;
    e.fase = 'mesa';
    parar?.();
  };
  // Devolve a cadeira em que a pessoa ficou, ou -1. Gente de verdade tira pinguim do lugar.
  const sentar = (p, qual) => {
    if (lado(p.id) >= 0) return -1;
    let i = inteiro(qual, 0, n - 1);
    if (i === null || (e.j[i] && !e.j[i].pinguim)) i = e.j.findIndex((x) => !x);
    if (i < 0) i = e.j.findIndex((x) => x.pinguim);
    if (i < 0) return -1;
    e.j[i] = { id: p.id, nome: p.name, cor: p.color, pontos: 0 };
    contas[i] = p.userId;
    return i;
  };
  const sair = (id) => {
    const i = lado(id);
    if (i < 0) return;
    const quem = e.j[i];
    e.j[i] = null;
    if (e.fase === 'jogando') {
      if (abandonou) abandonou(i, quem);
      else if (reais()) pinguim(i, quem.pontos);
      else {
        e.fase = 'mesa';
        parar?.();
      }
    }
    if (e.fase === 'fim') e.j[i] = { ...quem, id: `foi:${id}`, foi: true };
    if (!reais()) {
      dispensar();
      esquecer();
      recolher();
    }
    mesa.estado();
  };
  return {
    lado,
    contar,
    reais,
    sair,
    // Trata as ações da mesa. Devolve true quando era uma delas (valendo ou não).
    acao(p, m) {
      const parado = e.fase !== 'jogando';
      if (m.acao === 'levantar') {
        sair(p.id);
        return true;
      }
      if (m.acao === 'sentar') {
        if (!parado) {
          // Quem caiu e voltou mais tarde retoma o próprio lugar, se um pinguim estiver guardando.
          const minha = e.j.findIndex((x, i) => x?.pinguim && p.userId && contas[i] === p.userId);
          const vaga = !chegou ? -1 : minha >= 0 ? minha : e.j.findIndex((x, i) => x?.pinguim && vale(i));
          if (vaga < 0 || lado(p.id) >= 0) return true;
          const { pontos } = e.j[vaga];
          e.j[vaga] = { id: p.id, nome: p.name, cor: p.color, pontos };
          contas[vaga] = p.userId;
          chegou(vaga);
          mesa.estado();
          return true;
        }
        if (lado(p.id) < 0) esquecer();
        if (sentar(p, m.lado) < 0) return true;
        if (duelo && contar() === n) comecar();
        else recolher();
      } else if (m.acao === 'trocar') {
        // Mudou de cadeira antes de começar (no truco, é assim que se escolhe a dupla).
        const [i, k] = [lado(p.id), inteiro(m.lado, 0, n - 1)];
        if (!parado || i < 0 || k === null || (e.j[k] && !e.j[k].pinguim && !e.j[k].foi)) return true;
        esquecer();
        [e.j[i], e.j[k]] = [e.j[k], e.j[i]];
        [contas[i], contas[k]] = [contas[k], contas[i]];
        recolher();
      } else if (m.acao === 'pinguim') {
        if (!parado) return true;
        esquecer();
        if (lado(p.id) < 0 && sentar(p) < 0) return true;
        if (duelo) {
          completar(n);
          comecar();
        } else completar(contar() + 1);
      } else if (m.acao === 'dispensar') {
        if (!parado || lado(p.id) < 0) return true;
        esquecer();
        dispensar();
        recolher();
      } else if (m.acao === 'comecar') {
        if (!parado || lado(p.id) < 0) return true;
        esquecer();
        completar(contar() === 1 ? Math.max(min, solo) : min);
        e.j.forEach((x, i) => x?.pinguim && (contas[i] = null));
        comecar();
      } else return false;
      mesa.estado();
      return true;
    },
  };
}
