// Salão: Quem sou eu? O papel aparece na testa do boneco e aqui no painel; o da própria pessoa é sempre um "?".
import { icon } from '../icons.js';
import { bip, el, limpo, troca } from './comum.js';
import { QUEMSOU } from './regras.js';

const TEMAS = { tudo: 'De tudo', famosos: 'Famosos', telas: 'Desenhos e jogos', filmes: 'Filmes e heróis', coisas: 'Bichos e coisas', gente: 'A gente escreve' };
const DISSE = { sim: 'Sim!', nao: 'Não.', talvez: 'Mais ou menos.' };

export class QuemSou {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', tema: 'tudo', j: [], vez: -1, n: 0, resp: {}, ultima: null, ate: 0 };
    this.papeis = {};
    this.cartoes = new Map(); // id -> { el, video, recorte, css }
    this.peca = el('<div class="qs-peca"><i>?</i><i>?</i><i>?</i></div>');
    this.painel = el(`<div class="qs">
      <div class="qs-recado" role="status"></div>
      <div class="qs-relogio rb-relogio"><i></i></div>
      <div class="qs-gente"></div>
      <form class="qs-chute" hidden><input class="input" maxlength="40" autocomplete="off" enterkeyhint="send"><button class="btn" type="submit"></button></form>
      <div class="jogo-botoes ms-botoes"></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.painel.addEventListener('click', (e) => {
      const { a, r, tema } = e.target.closest('button')?.dataset || {};
      if (tema) casa.jogar('tema', { tema });
      else if (r) casa.jogar('resposta', { r, n: this.e.n });
      else if (a) casa.jogar(a, { n: this.e.n });
    });
    this.q('.qs-chute').addEventListener('submit', (e) => {
      e.preventDefault();
      const campo = this.q('.qs-chute input');
      if (!campo.value.trim()) return;
      casa.jogar(this.e.fase === 'escrevendo' ? 'papel' : 'chute', { texto: campo.value, n: this.e.n });
      campo.value = '';
    });
    this.mostrar();
  }

  get eu() {
    return this.casa.eu()?.id;
  }

  // O que está escrito na testa de alguém (o boneco pergunta). null = não está jogando.
  papel(id) {
    if (this.e.fase !== 'jogando' || !this.e.j.some((x) => x.id === id && !x.fora)) return null;
    return this.papeis[id] || '?';
  }

  receber(msg) {
    if (msg.ev === 'papeis') {
      this.papeis = msg.papeis;
      this.mostrar();
      return this.casa.trocou(); // os bonecos põem (ou tiram) o papel da testa
    }
    const notas = (l) => l.forEach((f, i) => bip(this.casa.som(), f, 0.17, { tipo: 'triangle', vol: 0.09, atraso: i * 0.09 }));
    if (msg.ev === 'achou') {
      notas([523, 659, 784, 1047]);
      this.casa.festejar();
    } else if (msg.ev === 'errou') notas([330, 247]);
    if (msg.estado) {
      const antes = this.e;
      this.e = msg.estado;
      if (this.recebeu) {
        const { fase, vez, j, ultima, n } = this.e;
        const jogo = j.some((x) => x.id === this.eu);
        if (jogo && antes.fase !== fase && (fase === 'escrevendo' || (fase === 'jogando' && antes.fase !== 'escrevendo')) && !this.casa.aberto()) {
          this.casa.aviso(fase === 'escrevendo' ? 'Quem sou eu? Escreva um papel para alguém.' : 'Quem sou eu? Tem um papel na sua testa!', 'Jogar');
        } else if (fase === 'jogando' && j[vez]?.id === this.eu && antes.j[antes.vez]?.id !== this.eu) {
          notas([659, 880]);
          if (!this.casa.aberto()) this.casa.aviso('Quem sou eu? É a sua vez de perguntar.', 'Jogar');
        } else if (n !== antes.n && DISSE[ultima?.r]) notas(ultima.r === 'sim' ? [587, 784] : ultima.r === 'nao' ? [392, 311] : [440]);
      }
      this.recebeu = true;
    }
    this.mostrar();
  }

  resumo() {
    const { fase, vez, j } = this.e;
    if (fase === 'mesa') return '';
    if (fase === 'escrevendo') return 'escrevendo os papéis';
    if (fase === 'fim') return 'fim de jogo';
    return j[vez]?.id === this.eu ? 'sua vez!' : `vez de ${j[vez]?.nome || ''}`;
  }

  mostrar() {
    const { fase, tema, j, vez, resp, ultima } = this.e;
    const eu = j.findIndex((x) => x.id === this.eu);
    const parado = fase === 'mesa' || fase === 'fim';
    const minha = fase === 'jogando' && vez === eu && eu >= 0;
    const so = this.casa.gente().length < 2;
    const nome = (x) => limpo(x?.id === this.eu ? 'você' : x?.nome || 'alguém');
    this.painel.dataset.fase = fase;
    const partes = [];
    if (fase === 'mesa') {
      partes.push('<p>Cada um ganha um papel na testa, e só o dono não sabe o que está escrito. Faça perguntas de sim ou não até descobrir quem você é.</p>');
      if (so) partes.push('<p>Precisa de pelo menos duas pessoas: toque o sino para chamar alguém.</p>');
    } else if (fase === 'escrevendo') {
      const para = eu >= 0 && j[(eu + 1) % j.length];
      partes.push(para ? (j[eu].escreveu ? '<p>Papel pronto! Esperando os outros…</p>' : `<p>Escreva um personagem para a testa de <b>${limpo(para.nome)}</b>. Alguém que todo mundo conheça.</p>`) : '<p>Estão escrevendo os papéis…</p>');
    } else if (fase === 'jogando') {
      const dono = ultima && j.find((x) => x.id === ultima.id);
      if (dono && ultima.r === 'certo') partes.push(`<p class="qs-ultima certo"><b>${nome(dono)}</b> acertou: ${limpo(ultima.chute)}!</p>`);
      else if (dono && ultima.r === 'errado') partes.push(`<p class="qs-ultima"><b>${nome(dono)}</b> chutou “${limpo(ultima.chute)}” e errou.</p>`);
      else if (dono) partes.push(`<p class="qs-ultima" data-r="${ultima.r}">${DISSE[ultima.r]}</p>`);
      partes.push(minha ? '<p><b>Sua vez.</b> Pergunte em voz alta algo de sim ou não, ou arrisque o nome.</p>' : `<p>Vez de <b>${limpo(j[vez]?.nome || '')}</b>. ${eu >= 0 ? 'Ouça a pergunta e responda.' : 'Você entra na próxima partida.'}</p>`);
    } else {
      const ordem = [...j].sort((a, b) => (a.achou || 99) - (b.achou || 99));
      partes.push(`<ol class="qs-fim">${ordem.map((x) => `<li style="--c:${limpo(x.cor)}"><b>${limpo(x.id === this.eu ? 'Você' : x.nome)}</b> era <b>${limpo(this.papeis[x.id] || '?')}</b><small>${x.achou ? `descobriu com ${x.perguntas} pergunta${x.perguntas === 1 ? '' : 's'}` : x.desistiu ? 'desistiu' : 'não descobriu'}</small></li>`).join('')}</ol>`);
    }
    if (parado) partes.push(`<div class="st-temas" role="group" aria-label="De onde saem os papéis">${Object.entries(TEMAS).map(([id, n]) => `<button type="button" class="chip-btn" data-tema="${id}" aria-pressed="${id === tema}">${n}</button>`).join('')}</div>`);
    troca(this.q('.qs-recado'), partes.join(''));
    this.mostrarGente(parado ? [] : j, vez, resp);

    const form = this.q('.qs-chute');
    const escreve = fase === 'escrevendo' && eu >= 0 && !j[eu].escreveu;
    const estava = !form.hidden;
    form.hidden = !(escreve || minha);
    form.firstElementChild.placeholder = escreve ? 'Quem vai ser?' : 'Já sei! Eu sou…';
    form.firstElementChild.setAttribute('aria-label', escreve ? 'O papel de quem está ao lado' : 'Seu chute');
    form.lastElementChild.textContent = escreve ? 'Colar na testa' : 'Chutar';
    if (!form.hidden && !estava && this.casa.aberto() && matchMedia('(hover: hover)').matches) form.firstElementChild.focus({ preventScroll: true });
    const botao = (dados, texto, classe = 'secondary', extra = '') => `<button class="btn ${classe}" type="button" ${dados} ${extra}>${texto}</button>`;
    const responde = fase === 'jogando' && eu >= 0 && !minha;
    troca(
      this.q('.ms-botoes'),
      parado
        ? botao('data-a="comecar"', fase === 'fim' ? 'Jogar de novo' : 'Começar', '', so ? 'disabled' : '')
        : (responde ? ['sim', 'nao', 'talvez'].map((r) => botao(`data-r="${r}"`, { sim: 'Sim', nao: 'Não', talvez: 'Mais ou menos' }[r], `qs-${r}`, `aria-pressed="${resp[this.eu] === r}"`)).join('') : '') +
            (minha ? botao('data-a="passar"', 'Passar a vez') : '') +
            (fase === 'jogando' && eu >= 0 && !j[eu].achou && !j[eu].desistiu ? botao('data-a="desistir"', 'Desisto, quem eu sou?') : '') +
            (eu >= 0 ? botao('data-a="parar"', 'Parar o jogo') : ''),
    );
    this.casa.mudou();
  }

  // Os cartões não são refeitos: a câmera de cada um não pode recomeçar a cada resposta.
  mostrarGente(j, vez, resp) {
    const caixa = this.q('.qs-gente');
    for (const [id, c] of this.cartoes) {
      if (j.some((x) => x.id === id)) continue;
      c.video.srcObject = null;
      c.el.remove();
      this.cartoes.delete(id);
    }
    j.forEach((x, i) => {
      let c = this.cartoes.get(x.id);
      if (!c) {
        const novo = el(`<div class="qs-cartao" data-speaker="${limpo(x.id)}"><span class="qs-papel"></span><div class="qs-rosto"><b></b><video autoplay playsinline muted hidden></video></div><span class="qs-nome"></span><small></small></div>`);
        c = { el: novo, video: novo.querySelector('video'), recorte: null, css: '' };
        c.video.muted = true;
        this.cartoes.set(x.id, c);
      }
      if (caixa.children[i] !== c.el) caixa.insertBefore(c.el, caixa.children[i] || null);
      const q = (s) => c.el.querySelector(s);
      const papel = this.papeis[x.id];
      c.el.style.setProperty('--c', x.cor);
      c.el.className = `qs-cartao${i === vez ? ' vez' : ''}${x.fora ? ' fora' : ''}${x.achou ? ' achou' : ''}`;
      q('.qs-papel').textContent = this.e.fase === 'escrevendo' ? (x.escreveu ? '✓' : '…') : papel || '?';
      q('.qs-rosto b').textContent = [...x.nome.trim()][0]?.toUpperCase() || '';
      q('.qs-nome').textContent = x.id === this.eu ? 'Você' : x.nome;
      const r = resp[x.id];
      q('small').textContent = r ? { sim: 'Sim', nao: 'Não', talvez: 'Mais ou menos' }[r] : x.achou ? 'descobriu!' : x.desistiu ? 'desistiu' : `${x.perguntas} pergunta${x.perguntas === 1 ? '' : 's'}`;
      q('small').dataset.r = r || '';
    });
    this.cameras();
  }

  cameras() {
    const aberto = this.casa.aberto();
    for (const [id, c] of this.cartoes) {
      const cam = aberto ? this.casa.camera(id) : null;
      c.video.hidden = !cam;
      c.el.querySelector('.qs-rosto').classList.toggle('espelho', !!cam?.espelho);
      c.recorte = cam?.recorte || null;
      if (c.video.srcObject !== (cam?.stream || null)) c.video.srcObject = cam?.stream || null;
      if (cam && c.video.paused) c.video.play().catch(() => {});
    }
  }

  quadro() {
    const { fase, ate } = this.e;
    const total = { escrevendo: QUEMSOU.escrever, jogando: QUEMSOU.vez }[fase];
    const resta = total ? Math.max(0, Math.min(1, (ate - this.casa.agora()) / total)) : 0;
    this.q('.qs-relogio i').style.transform = `scaleX(${resta.toFixed(3)})`;
    for (const c of this.cartoes.values()) {
      const r = c.recorte;
      if (!r || c.css === r.transform + r.width) continue;
      c.css = r.transform + r.width;
      Object.assign(c.video.style, { width: r.width, height: r.height, transform: r.transform });
    }
  }

  gente() {
    this.mostrar();
  }

  aoAbrir() {
    this.cameras();
    if (!this.q('.qs-chute').hidden && matchMedia('(hover: hover)').matches) this.q('.qs-chute input').focus({ preventScroll: true });
  }

  aoSair() {
    for (const c of this.cartoes.values()) c.video.srcObject = null;
  }
}
