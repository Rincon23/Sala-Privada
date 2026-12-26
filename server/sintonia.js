// Salão: Sintonia. Uma pessoa vê onde está o alvo entre dois extremos e dá uma pista; os outros conversam e
// põem o ponteiro onde acham que ele está. Todo mundo joga junto, contra o recorde da casa.
//
// mesa -> pista -> ajuste -> revelada -> pista -> ... -> fim
import { SINTONIA, pontosSintonia } from '../public/js/jogos/regras.js';
import { embaralhar, entre, real } from './ajudas.js';
import { REGUAS } from './banco-festa.js';

const RECORDES = 5;

export function sintonia(mesa) {
  let timer = null;
  let alvo = 0; // só quem dá a pista sabe, até a hora de revelar
  let baralho = [];
  let vez = 0; // a posição de quem dá a pista, para a fila seguir mesmo se a pessoa for embora
  let paradas = 0; // vezes seguidas em que ninguém deu pista
  let jogaram = new Set();
  const e = { fase: 'mesa', n: 0, quem: null, nome: '', cor: '', lados: ['', ''], pista: '', pos: 50, prontos: [], trocou: false, alvo: null, pts: 0, soma: 0, ate: 0, recorde: null, bateu: false };

  const depois = (ms, fn) => {
    clearTimeout(timer);
    e.ate = mesa.agora() + ms;
    timer = setTimeout(fn, ms);
  };
  const outros = () => mesa.gente().filter((p) => p.id !== e.quem);
  const contar = () => mesa.para(e.quem, { ev: 'alvo', alvo });
  const regua = () => {
    if (!baralho.length) baralho = embaralhar(REGUAS);
    e.lados = baralho.pop();
    alvo = Math.round(4 + Math.random() * 92);
  };

  const paraMesa = () => {
    clearTimeout(timer);
    Object.assign(e, { fase: 'mesa', n: 0, quem: null, nome: '', pista: '', alvo: null, ate: 0, soma: 0, prontos: [] });
    mesa.estado();
  };

  // repetir: a rodada não valeu (quem ia dar a pista sumiu), então o número não anda.
  const rodada = (repetir = false) => {
    const gente = mesa.gente();
    if (gente.length < 2 || paradas >= 3) return paraMesa();
    const antes = gente.findIndex((p) => p.id === e.quem);
    vez = (antes < 0 ? vez : antes + 1) % gente.length;
    const p = gente[vez];
    regua();
    Object.assign(e, { fase: 'pista', n: e.n + (repetir ? 0 : 1), quem: p.id, nome: p.name, cor: p.color, pista: '', pos: 50, prontos: [], trocou: false, alvo: null, pts: 0 });
    depois(SINTONIA.pista, () => {
      paradas++;
      rodada(true);
    });
    mesa.estado();
    contar();
  };

  const revelar = () => {
    e.pts = pontosSintonia(alvo, e.pos);
    Object.assign(e, { fase: 'revelada', alvo, soma: e.soma + e.pts });
    for (const p of mesa.gente()) jogaram.add(p.name);
    depois(SINTONIA.revelada, seguir);
    mesa.estado();
  };

  const seguir = () => {
    if (e.n < SINTONIA.rodadas) return rodada();
    clearTimeout(timer);
    const lista = mesa.recordes();
    e.bateu = e.soma > (lista[0]?.pontos || 0);
    if (e.soma) mesa.gravarRecordes([...lista, { pontos: e.soma, nomes: [...jogaram].slice(0, 8) }].sort((a, b) => b.pontos - a.pontos).slice(0, RECORDES));
    Object.assign(e, { fase: 'fim', ate: 0, quem: null });
    mesa.estado();
  };

  // Mais da metade de quem está adivinhando concordou: quem saiu para o banheiro não prende a mesa.
  const conferir = () => {
    const ids = outros().map((p) => p.id);
    e.prontos = e.prontos.filter((id) => ids.includes(id));
    if (e.prontos.length * 2 > ids.length) revelar();
    else mesa.estado();
  };

  return {
    estado: () => ({ ...e, recorde: mesa.recordes()[0] || null }),
    entrou(p) {
      if (p.id === e.quem) contar();
      if (e.fase === 'mesa') mesa.estado();
    },
    saiu(p) {
      if (e.fase === 'mesa' || e.fase === 'fim') return mesa.gente().length ? undefined : paraMesa();
      if (mesa.gente().length < 2) return paraMesa();
      if (e.fase === 'pista' && p.id === e.quem) return rodada(true);
      if (e.fase === 'ajuste') conferir();
    },
    fechar: () => clearTimeout(timer),
    acao(p, m) {
      if (m.acao === 'comecar' && (e.fase === 'mesa' || e.fase === 'fim')) {
        Object.assign(e, { n: 0, soma: 0, quem: null, bateu: false });
        vez = Math.max(0, mesa.gente().findIndex((o) => o.id === p.id));
        paradas = 0;
        jogaram = new Set();
        return rodada();
      }
      if (m.acao === 'parar' && e.fase !== 'mesa') return paraMesa();
      if (e.fase === 'pista' && p.id === e.quem) {
        if (m.acao === 'trocar' && !e.trocou) {
          regua();
          e.trocou = true;
          mesa.estado();
          return contar();
        }
        const pista = m.acao === 'pista' && String(m.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!pista) return;
        paradas = 0;
        Object.assign(e, { fase: 'ajuste', pista });
        depois(SINTONIA.ajuste, revelar);
        return mesa.estado();
      }
      if (e.fase === 'ajuste' && p.id !== e.quem) {
        if (m.acao === 'mover') {
          const pos = real(m.pos);
          if (pos === null) return;
          e.pos = Math.round(entre(pos, 0, 100) * 10) / 10;
          mesa.todos({ ev: 'pos', pos: e.pos, nome: p.name, cor: p.color }, p.id);
          // O ponteiro andou: quem tinha concordado precisa ver de novo.
          if (e.prontos.length) {
            e.prontos = [];
            mesa.estado();
          }
        } else if (m.acao === 'pronto') {
          e.prontos = e.prontos.includes(p.id) ? e.prontos.filter((id) => id !== p.id) : [...e.prontos, p.id];
          conferir();
        }
        return;
      }
      if (m.acao === 'seguir' && e.fase === 'revelada' && m.n === e.n) seguir();
    },
  };
}
