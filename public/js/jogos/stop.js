// Biblioteca: STOP. O servidor sorteia a letra e guarda as folhas; aqui ficam o papel, a conferência e a lousa.
import { bip, el, limpo, podio, semPressa } from './comum.js';
import { TEMAS_STOP, comecaCom } from './regras.js';

const TOTAL = { sorteio: 2600, escrevendo: 120_000, votando: 60_000, placar: 12_000 };
const LETRAS = 'ABCDEFGIJLMNOPRSTV';

export class Stop {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', temas: [], rodadas: 5, n: 0, letra: '', ate: 0, j: {}, parou: null, resp: null };
    this.folha = {};
    this.peca = el('<div class="st-lousa"><div class="st-giz"></div></div>');
    this.painel = el('<div class="st"></div>');
    this.q = (s) => this.painel.querySelector(s);
    this.painel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const { tema, rodadas, a, de, t } = b.dataset;
      if (tema) {
        const tem = this.e.temas.includes(tema);
        casa.jogar('temas', { temas: tem ? this.e.temas.filter((x) => x !== tema) : [...this.e.temas, tema] });
      } else if (rodadas) casa.jogar('rodadas', { n: Number(rodadas) });
      else if (de) casa.jogar('contra', { tema: t, id: de });
      else if (a === 'stop') this.gritar();
      else if (a) casa.jogar(a);
    });
    this.painel.addEventListener('input', (e) => {
      const { campo } = e.target.dataset;
      if (!campo) return;
      this.folha[campo] = e.target.value;
      this.conferir();
      this.salvar ??= setTimeout(() => this.mandar(), 350);
    });
    // Enter pula para o próximo tema; no último, grita STOP.
    this.painel.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !e.target.dataset.campo) return;
      e.preventDefault();
      const campos = [...this.painel.querySelectorAll('[data-campo]')];
      const vazio = campos.find((c) => !comecaCom(c.value, this.e.letra));
      if (vazio) (campos[campos.indexOf(e.target) + 1] || vazio).focus();
      else this.gritar();
    });
    this.mostrar();
  }

  get eu() {
    return this.casa.eu()?.id;
  }

  get cheias() {
    return this.e.temas.filter((t) => comecaCom(this.folha[t] || '', this.e.letra)).length;
  }

  mandar() {
    clearTimeout(this.salvar);
    this.salvar = null;
    this.casa.jogar('escrever', { n: this.e.n, r: this.folha });
  }

  gritar() {
    if (this.e.fase !== 'escrevendo' || this.cheias < this.e.temas.length) return;
    this.mandar();
    this.casa.jogar('stop');
  }

  resumo() {
    const { fase, letra, n, rodadas, j } = this.e;
    if (fase === 'mesa') return '';
    if (fase === 'fim') {
      const [a, b] = Object.values(j).sort((x, y) => y.pontos - x.pontos);
      return a && a.pontos !== b?.pontos ? `${a.nome} ganhou` : 'deu empate';
    }
    return fase === 'sorteio' ? 'sorteando a letra…' : `letra ${letra}, rodada ${n} de ${rodadas}`;
  }

  receber(msg) {
    if (msg.ev === 'folha' && msg.n === this.e.n) {
      // O que foi escrito sem internet vale mais do que a cópia do servidor, e vai para lá agora.
      const minhas = Object.entries(this.folha).filter(([, x]) => x.trim());
      const junta = { ...msg.folha, ...Object.fromEntries(minhas) };
      const igual = (a, b) => this.e.temas.every((x) => (a[x] || '').trim() === (b[x] || '').trim());
      if (!igual(junta, this.folha)) this.rodada = null; // só refaz o papel (e perde o cursor) se veio algo novo
      this.folha = junta;
      if (!igual(junta, msg.folha)) this.mandar();
    }
    if (msg.estado) {
      const antes = this.e;
      this.e = msg.estado;
      const mudou = antes.fase !== this.e.fase;
      if (this.e.n !== antes.n) this.folha = {};
      // Alguém gritou: o que estava no meio do caminho ainda vale.
      if (mudou && this.e.fase === 'parou' && Object.keys(this.folha).length) this.mandar();
      if (this.recebeu && mudou) this.anunciar();
      this.recebeu = true;
    }
    this.mostrar();
  }

  anunciar() {
    const { fase, j, parou } = this.e;
    const nota = (f, i, dura = 0.16) => bip(this.casa.som(), f, dura, { tipo: 'triangle', vol: 0.1, atraso: i * 0.09 });
    if (fase === 'sorteio') {
      if (!this.casa.aberto()) this.casa.aviso(`STOP: rodada ${this.e.n} vai começar!`, 'Jogar');
    } else if (fase === 'escrevendo') [523, 784].forEach((f, i) => nota(f, i));
    else if (fase === 'parou' && parou) [880, 880, 587].forEach((f, i) => nota(f, i, 0.2));
    else if (fase === 'fim') {
      const melhor = Math.max(...Object.values(j).map((x) => x.pontos));
      if (melhor > 0 && j[this.eu]?.pontos === melhor) {
        [523, 659, 784, 1047].forEach((f, i) => nota(f, i, 0.22));
        this.casa.festejar();
      }
    }
  }

  mostrar() {
    const { fase, n } = this.e;
    const escrita = fase === 'sorteio' || fase === 'escrevendo' || fase === 'parou';
    this.painel.dataset.fase = fase;
    if (escrita) {
      if (this.rodada !== n) this.papel();
      this.conferir();
    } else {
      this.rodada = null;
      const rolou = this.painel.parentElement?.scrollTop || 0;
      this.painel.innerHTML = fase === 'mesa' ? this.mesa() : fase === 'fim' ? this.fim() : this.conferencia();
      if (this.painel.parentElement) this.painel.parentElement.scrollTop = rolou;
    }
    this.lousa();
    this.casa.mudou();
  }

  mesa() {
    const { temas, rodadas } = this.e;
    const sozinho = this.casa.gente().length < 2;
    return `<p class="st-ajuda">Sai uma letra e cada um preenche todos os temas com ela. Quem terminar primeiro grita <b>STOP</b>. ${sozinho ? 'Enquanto você estiver só, a disputa é com o Pinguim.' : ''}</p>
      <p class="section-title">Temas</p>
      <div class="st-temas">${Object.entries(TEMAS_STOP).map(([id, nome]) => `<button type="button" class="chip-btn" data-tema="${id}" aria-pressed="${temas.includes(id)}">${nome}</button>`).join('')}</div>
      <div class="st-pe"><div class="st-rodadas" role="group" aria-label="Rodadas">${[3, 5, 8].map((x) => `<button type="button" class="chip-btn" data-rodadas="${x}" aria-pressed="${x === rodadas}">${x} rodadas</button>`).join('')}</div>
      <button class="btn" type="button" data-a="comecar">Começar</button></div>`;
  }

  // O papel é montado uma vez por rodada, para ninguém perder o cursor.
  papel() {
    const { n, temas } = this.e;
    this.rodada = n;
    this.painel.innerHTML = `<div class="st-topo"><b class="st-letra"></b><div class="st-relogio"><i></i></div><span class="st-seg"></span></div>
      <div class="st-campos">${temas.map((t) => `<label class="st-campo"><span>${TEMAS_STOP[t]}</span><input class="input" data-campo="${t}" maxlength="30" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="next" disabled></label>`).join('')}</div>
      <div class="st-pe"><ul class="st-gente"></ul><button class="btn st-stop" type="button" data-a="stop" disabled>STOP!</button></div>`;
    for (const c of this.painel.querySelectorAll('[data-campo]')) c.value = this.folha[c.dataset.campo] || '';
  }

  conferir() {
    const { fase, letra, temas, j, parou } = this.e;
    if (this.rodada === null) return;
    const pode = fase === 'escrevendo';
    let liberou = false;
    for (const c of this.painel.querySelectorAll('[data-campo]')) {
      liberou ||= pode && c.disabled;
      c.disabled = !pode;
      c.placeholder = pode ? `${letra}…` : '';
      c.parentElement.classList.toggle('ok', pode && comecaCom(c.value, letra));
      c.parentElement.classList.toggle('ruim', pode && c.value.trim().length > 1 && !comecaCom(c.value, letra));
    }
    if (liberou && this.casa.aberto()) this.q('[data-campo]').focus({ preventScroll: true });
    const falta = temas.length - this.cheias;
    const b = this.q('.st-stop');
    b.disabled = !pode || falta > 0;
    b.textContent = fase === 'parou' ? (parou ? `${parou === this.eu ? 'Você' : j[parou]?.nome || 'Alguém'} gritou STOP!` : 'Acabou o tempo!') : pode && falta ? `Falta${falta > 1 ? 'm' : ''} ${falta}` : 'STOP!';
    this.q('.st-gente').innerHTML = Object.entries(j)
      .filter(([id, x]) => id !== this.eu && !x.fora)
      .map(([, x]) => `<li style="--c:${limpo(x.cor)}">${limpo(x.nome)} <b>${x.feitas}/${temas.length}</b></li>`)
      .join('');
    if (fase !== 'sorteio') this.q('.st-letra').textContent = letra;
  }

  conferencia() {
    const { fase, letra, temas, resp, j, n, rodadas } = this.e;
    const votando = fase === 'votando';
    const nome = (id) => (id === this.eu ? 'Você' : j[id]?.nome || 'Quem saiu');
    const linhas = temas
      .map((t) => {
        const itens = (resp?.[t] || [])
          .map((r) => {
            const contra = r.contra.length;
            const caiu = votando ? !r.serve : !r.vale;
            const texto = r.texto ? limpo(r.texto) : '<em>em branco</em>';
            const extra = votando ? (contra ? `<small>${contra} contra</small>` : '') : `<small class="st-pts">${r.pts ? `+${r.pts}` : '0'}</small>`;
            const miolo = `<span>${limpo(nome(r.id))}</span><b>${texto}</b>${extra}`;
            const meu = r.contra.includes(this.eu);
            return votando && r.serve && r.id !== this.eu && j[this.eu]
              ? `<button type="button" class="st-resp${meu ? ' contra' : ''}" style="--c:${limpo(j[r.id]?.cor || '#888')}" data-t="${t}" data-de="${limpo(r.id)}" aria-pressed="${meu}" title="Toque se não vale">${miolo}</button>`
              : `<div class="st-resp${caiu ? ' caiu' : ''}" style="--c:${limpo(j[r.id]?.cor || '#888')}">${miolo}</div>`;
          })
          .join('');
        return `<section><h4>${TEMAS_STOP[t]}</h4><div>${itens}</div></section>`;
      })
      .join('');
    const lista = Object.entries(j).sort(([, a], [, b]) => b.pontos - a.pontos);
    const eu = j[this.eu];
    const esperando = lista.filter(([id, x]) => id !== 'pinguim' && !x.fora && !x.pronto).length;
    return `<div class="st-topo"><b class="st-letra">${letra}</b><div class="st-relogio"><i></i></div><span class="st-seg"></span></div>
      <p class="st-ajuda">${votando ? 'Achou alguma que não vale? Toque nela. Cai se mais da metade dos outros concordar.' : 'Só você respondeu: 15. Ninguém repetiu: 10. Repetiu: 5.'}</p>
      <div class="st-respostas">${linhas}</div>
      <div class="st-pe"><ul class="st-gente">${lista.map(([id, x]) => `<li style="--c:${limpo(x.cor)}">${limpo(nome(id))} <b>${x.pontos}</b>${x.pronto ? ' ✓' : ''}</li>`).join('')}</ul>
      ${eu ? `<button class="btn" type="button" data-a="pronto" ${eu.pronto ? 'disabled' : ''}>${eu.pronto ? `Esperando ${esperando}…` : votando ? 'Tudo certo' : n < rodadas ? 'Próxima letra' : 'Ver quem ganhou'}</button>` : ''}</div>`;
  }

  fim() {
    const lista = Object.entries(this.e.j).map(([id, x]) => ({ nome: id === this.eu ? 'Você' : x.nome, cor: x.cor, n: x.pontos }));
    return `${podio(lista)}<div class="jogo-botoes st-fim"><button class="btn" type="button" data-a="comecar">Jogar de novo</button><button class="btn secondary" type="button" data-a="mesa">Mudar os temas</button></div>`;
  }

  lousa() {
    const { fase, letra, j, n, rodadas, temas } = this.e;
    const giz = this.peca.firstElementChild;
    const lista = Object.values(j).sort((a, b) => b.pontos - a.pontos).slice(0, 4);
    const html =
      fase === 'mesa'
        ? `<strong class="st-nome">STOP</strong><p>${temas.slice(0, 6).map((t) => TEMAS_STOP[t]).join(' · ')}</p>`
        : `<strong class="st-grande">${fase === 'sorteio' ? '?' : letra}</strong><div class="st-canto"><span>${fase === 'fim' ? 'Fim de jogo' : `${n}ª de ${rodadas}`}</span><b class="st-seg"></b><ol>${lista.map((x) => `<li>${limpo(x.nome)} <b>${x.pontos}</b></li>`).join('')}</ol></div>`;
    if (giz.dataset.html !== html) {
      giz.dataset.html = html;
      giz.innerHTML = html;
    }
  }

  quadro(t) {
    const { fase, ate } = this.e;
    if (!TOTAL[fase]) return;
    const resta = Math.max(0, ate - this.casa.agora());
    if (fase === 'sorteio' && t - (this.girou || 0) > 70) {
      this.girou = t;
      const l = semPressa() ? '?' : LETRAS[Math.floor(Math.random() * LETRAS.length)];
      for (const x of [this.q('.st-letra'), this.peca.querySelector('.st-grande')]) if (x) x.textContent = l;
    }
    const barra = this.q('.st-relogio i');
    if (barra) barra.style.transform = `scaleX(${Math.min(1, resta / TOTAL[fase])})`;
    const s = fase === 'sorteio' ? '' : String(Math.ceil(resta / 1000));
    for (const x of [this.q('.st-seg'), this.peca.querySelector('.st-seg')]) {
      if (!x || x.textContent === s) continue;
      x.textContent = s;
      x.classList.toggle('acabando', fase === 'escrevendo' && resta < 11_000);
    }
  }

  gente() {
    if (this.e.fase === 'mesa') this.mostrar();
  }

  aoAbrir() {
    if (this.e.fase === 'escrevendo') this.q('[data-campo]')?.focus({ preventScroll: true });
  }
}
