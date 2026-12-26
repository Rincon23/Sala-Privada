// Ateliê: Telefone sem fio desenhado. Cada um escreve uma frase; a folha passa para o lado e o próximo desenha,
// o outro descreve só o desenho, e assim até a folha voltar. No fim todo mundo vê junto o que cada frase virou.
//
// mesa -> frase -> desenho -> descricao -> desenho -> ... -> album -> mesa
import { TELEFONE } from '../public/js/jogos/regras.js';
import { PINGUIM, lerTraco, semAcento, sortear } from './ajudas.js';
import { FRASES } from './banco-festa.js';
import { DESENHOS_DO_PINGUIM } from './desenhos.js';

const PONTOS_MAX = 30_000; // por folha: o álbum inteiro vai de uma vez para todo mundo
const PINGUINS = [PINGUIM, { id: 'pingo', nome: 'Pingo', cor: '#f29ac0' }];

export function telefone(mesa) {
  let timer = null;
  let folhas = []; // cada folha é a fila do que já foi feito nela
  let agora = []; // o que cada um está fazendo neste passo: { texto, tracos }
  let vazios = 0; // passos seguidos em que ninguém fez nada
  const e = { fase: 'mesa', passo: 0, passos: 0, j: [], ate: 0, folha: 0, mostra: 0 };

  const lugar = (id) => e.j.findIndex((x) => x.id === id);
  const naMao = (i) => folhas[(i - e.passo + e.j.length) % e.j.length];
  const gente = () => e.j.filter((x) => !x.pinguim && !x.fora);
  const nada = (i) => (e.fase === 'desenho' ? !agora[i].tracos.length : !agora[i].texto);

  const paraMesa = () => {
    clearTimeout(timer);
    folhas = [];
    Object.assign(e, { fase: 'mesa', j: [], passo: 0, passos: 0, ate: 0, folha: 0, mostra: 0 });
    mesa.estado();
  };
  const tarefa = (i) => {
    const x = e.j[i];
    if (x.pinguim || x.fora) return;
    const antes = naMao(i)?.at(-1);
    mesa.para(x.id, { ev: 'tarefa', passo: e.passo, antes: antes ? { texto: antes.texto, tracos: antes.tracos } : null, meu: agora[i] });
  };

  const passo = (n) => {
    e.passo = n;
    e.fase = n === 0 ? 'frase' : n % 2 ? 'desenho' : 'descricao';
    agora = e.j.map(() => ({ texto: '', tracos: [] }));
    for (const x of e.j) x.pronto = !!x.pinguim || x.fora;
    clearTimeout(timer);
    e.ate = mesa.agora() + TELEFONE[e.fase];
    // Uma folga para os últimos traços e letras chegarem.
    timer = setTimeout(fechar, TELEFONE[e.fase] + 900);
    mesa.estado();
    e.j.forEach((_, i) => tarefa(i));
  };

  // O Pinguim faz a parte dele, a de quem saiu e a de quem não entregou nada.
  const pinguimFaz = (i) => {
    if (e.fase !== 'desenho') return { texto: sortear(FRASES), tracos: [] };
    const pedido = semAcento(naMao(i).at(-1).texto);
    const achou = DESENHOS_DO_PINGUIM.find((d) => new RegExp(`\\b${semAcento(d.palavra)}`).test(pedido));
    return { texto: '', tracos: (achou || sortear(DESENHOS_DO_PINGUIM)).tracos };
  };
  const fechar = () => {
    clearTimeout(timer);
    const parado = e.j.every((x, i) => x.pinguim || nada(i));
    vazios = parado ? vazios + 1 : 0;
    if (vazios >= 2) return paraMesa();
    const feitas = e.j.map((x, i) => {
      const pinguim = nada(i);
      const { nome, cor } = pinguim && !x.pinguim ? PINGUIM : x;
      const por = pinguim && !x.pinguim ? x.nome : null; // no lugar de quem
      return { tipo: e.fase === 'desenho' ? 'desenho' : 'texto', nome, cor, por, ...(pinguim ? pinguimFaz(i) : agora[i]) };
    });
    e.j.forEach((_, i) => naMao(i).push(feitas[i]));
    if (e.passo + 1 < e.passos) return passo(e.passo + 1);
    Object.assign(e, { fase: 'album', ate: 0, folha: 0, mostra: 1 });
    mesa.todos({ folhas });
    mesa.estado();
  };
  const conferir = () => (gente().every((x) => x.pronto) ? fechar() : mesa.estado());

  return {
    estado: () => ({ ...e, j: e.j.map(({ conta, ...x }) => x) }),
    completo: () => (e.fase === 'album' ? { folhas } : {}),
    entrou(p) {
      const i = e.j.findIndex((x) => x.fora && (x.id === p.id || (p.userId && x.conta === p.userId)));
      if (i < 0) {
        const eu = lugar(p.id);
        if (eu >= 0 && e.fase !== 'album') tarefa(eu); // só a conexão caiu
        return;
      }
      Object.assign(e.j[i], { id: p.id, fora: false });
      if (e.fase !== 'album') {
        e.j[i].pronto = false;
        tarefa(i);
      }
      mesa.estado();
    },
    saiu(p) {
      if (!mesa.gente().length) return paraMesa();
      const i = lugar(p.id);
      if (i < 0) return;
      e.j[i].fora = true;
      e.j[i].pronto = true;
      if (e.fase === 'album') return mesa.estado();
      if (!gente().length) return paraMesa();
      conferir();
    },
    fechar: () => clearTimeout(timer),
    acao(p, m) {
      if (m.acao === 'comecar' && (e.fase === 'mesa' || e.fase === 'album')) {
        const quem = mesa.gente().slice(0, TELEFONE.max);
        e.j = quem.map((o) => ({ id: o.id, conta: o.userId, nome: o.name, cor: o.color, pronto: false, fora: false }));
        for (let k = 0; e.j.length < TELEFONE.min; k++) e.j.push({ ...PINGUINS[k], pinguim: true, pronto: true, fora: false });
        folhas = e.j.map(() => []);
        e.passos = e.j.length;
        vazios = 0;
        return passo(0);
      }
      if (m.acao === 'mesa' && e.fase === 'album') return paraMesa();
      // Quem vira a página diz de onde, para dois toques juntos não pularem uma.
      if (m.acao === 'virar' && e.fase === 'album' && m.folha === e.folha && m.mostra === e.mostra) {
        if (e.mostra < folhas[e.folha].length) e.mostra++;
        else if (e.folha + 1 < folhas.length) Object.assign(e, { folha: e.folha + 1, mostra: 1 });
        else return;
        return mesa.estado();
      }
      const i = lugar(p.id);
      if (i < 0 || !['frase', 'desenho', 'descricao'].includes(e.fase)) return;
      if (m.acao === 'parar') return paraMesa();
      if (m.passo !== e.passo && m.acao !== 'traco') return;
      const meu = agora[i];
      if (e.fase === 'desenho') {
        if (m.acao === 'traco') {
          const t = lerTraco(m);
          if (!t || meu.tracos.reduce((n, x) => n + x.pts.length, 0) + t.pts.length > PONTOS_MAX) return;
          const atual = t.forma ? null : meu.tracos.findLast((x) => x.id === t.id);
          if (atual) atual.pts.push(...t.pts);
          else meu.tracos.push(t);
          return;
        }
        if (m.acao === 'desfazer') return void meu.tracos.pop();
        if (m.acao === 'limpar') return void (meu.tracos = []);
      } else if (typeof m.texto === 'string') meu.texto = m.texto.replace(/\s+/g, ' ').trim().slice(0, TELEFONE.letras);
      if (m.acao === 'ideia' && e.fase === 'frase') return mesa.para(p.id, { ev: 'ideia', texto: sortear(FRASES) });
      if (m.acao === 'pronto') {
        if (nada(i)) return;
        e.j[i].pronto = true;
        return conferir();
      }
      if (m.acao === 'voltar' && e.j[i].pronto) {
        e.j[i].pronto = false;
        mesa.estado();
      }
    },
  };
}
