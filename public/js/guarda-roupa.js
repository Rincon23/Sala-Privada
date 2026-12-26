// O guarda-roupa: chapéu, rosto e roupa do seu boneco, com ele no espelho. Cada clique já vale, e todo mundo vê
// na hora; por isso não tem botão de salvar.

import { icon } from './icons.js';
import { figura, rostoSvg } from './figurino.js';
import { Provador } from './provador.js';
import { GUARDA_ROUPA, LUGARES, TINTAS, escrever, lerPeca, roupaCerta, sortear } from './roupas.js';

const ABAS = { cabeca: 'Cabeça', rosto: 'Rosto', corpo: 'Roupa' };
const CARA = '<i class="olho"></i><i class="olho"></i><i class="boca"></i>';

export class GuardaRoupa {
  // app: { eu() -> { color, name, avatar, roupa }, vestir(roupa) }
  constructor(dialogo, app) {
    this.dialogo = dialogo;
    this.app = app;
    this.aba = 'cabeca';
    this.roupa = {};
    this.corpo = dialogo.querySelector('.gr');
    this.corpo.innerHTML = `
      <div class="gr-espelho">
        <div class="gr-foto"><canvas width="560" height="780" aria-hidden="true"></canvas><div class="gr-cara b-rosto">${CARA}</div><div class="b-camisa" aria-hidden="true"></div><p class="gr-aviso">Sem 3D neste aparelho: chapéu e roupa só aparecem para os outros.</p></div>
        <div class="gr-acoes"><button class="btn secondary small" type="button" data-gr="sortear">${icon('embaralhar')}Sortear</button><button class="btn secondary small" type="button" data-gr="tirar">Tirar tudo</button></div>
      </div>
      <div class="gr-armario">
        <div class="gr-abas" role="tablist" aria-label="O que vestir">${LUGARES.map((l) => `<button type="button" role="tab" id="gr-aba-${l}" aria-controls="gr-pecas" data-aba="${l}">${ABAS[l]}</button>`).join('')}</div>
        <div class="gr-cores" role="radiogroup" aria-label="Cor da peça"></div>
        <div class="gr-pecas" id="gr-pecas" role="tabpanel"></div>
      </div>`;
    this.foto = this.corpo.querySelector('.gr-foto canvas');
    this.cara = this.corpo.querySelector('.gr-cara');
    this.camisa = this.corpo.querySelector('.gr-foto .b-camisa');
    this.corpo.addEventListener('click', (e) => this.clicar(e));
    this.corpo.querySelector('.gr-abas').addEventListener('keydown', (e) => {
      const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!passo) return;
      this.trocarAba(LUGARES[(LUGARES.indexOf(this.aba) + passo + LUGARES.length) % LUGARES.length]);
      this.corpo.querySelector(`[data-aba="${this.aba}"]`).focus();
    });
    dialogo.addEventListener('close', () => clearTimeout(this.revelando));
  }

  abrir() {
    const eu = this.app.eu();
    if (!eu) return;
    this.provador ||= new Provador();
    this.cor = eu.color;
    this.roupa = { ...eu.roupa };
    this.corpo.style.setProperty('--c', eu.color);
    const { x, y, lado } = Provador.cabeca('tudo', this.foto.width, this.foto.height);
    Object.assign(this.cara.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${lado * 100}%` });
    const peito = Provador.cabeca('tudo', this.foto.width, this.foto.height, 0.24);
    Object.assign(this.camisa.style, { left: `${peito.x * 100}%`, top: `${peito.y * 100}%`, backgroundImage: eu.avatar ? `url("${eu.avatar}")` : '' });
    this.camisa.textContent = eu.avatar ? '' : [...eu.name.trim()][0]?.toUpperCase() || '';
    this.camisa.classList.toggle('com-foto', !!eu.avatar);
    this.corpo.classList.toggle('sem-foto', !this.provador.ok);
    this.dialogo.showModal();
    this.foto.parentElement.style.setProperty('--lado', `${lado * this.foto.clientWidth}px`);
    this.trocarAba(this.aba);
    this.mostrar();
    this.corpo.querySelector(`[data-aba="${this.aba}"]`).focus();
  }

  trocarAba(aba) {
    this.aba = aba;
    for (const b of this.corpo.querySelectorAll('[data-aba]')) {
      b.setAttribute('aria-selected', String(b.dataset.aba === aba));
      b.tabIndex = b.dataset.aba === aba ? 0 : -1;
    }
    const pecas = this.corpo.querySelector('.gr-pecas');
    pecas.setAttribute('aria-labelledby', `gr-aba-${aba}`);
    pecas.dataset.lugar = aba;
    pecas.innerHTML = `<button type="button" class="gr-peca nada" data-peca=""><span class="gr-mini">${icon('x')}</span><span>Nada</span></button>${GUARDA_ROUPA[aba]
      .map((p) => `<button type="button" class="gr-peca" data-peca="${p.id}"><span class="gr-mini"></span><span>${p.nome}</span></button>`)
      .join('')}`;
    pecas.scrollTop = 0;
    this.marcar();
    this.revelar();
  }

  // As miniaturas, umas poucas por vez para a janela não engasgar ao abrir.
  revelar() {
    clearTimeout(this.revelando);
    const faltam = [...this.corpo.querySelectorAll('.gr-peca:not(.nada):not(.pronta)')];
    const antes = performance.now();
    while (faltam.length && performance.now() - antes < 24) this.miniatura(faltam.shift());
    if (faltam.length) this.revelando = setTimeout(() => this.revelar(), 16);
  }

  // Cada peça aparece com a cor que está escolhida (a que a pessoa usa) ou com a de fábrica.
  miniatura(botao) {
    const { aba } = this;
    const mini = botao.querySelector('.gr-mini');
    const id = botao.dataset.peca;
    const usando = lerPeca(aba, this.roupa[aba]);
    const valor = usando?.peca.id === id ? this.roupa[aba] : id;
    botao.classList.add('pronta');
    if (aba === 'rosto') {
      mini.innerHTML = `<span class="gr-bola"><span class="b-rosto">${CARA}${rostoSvg(valor)}</span></span>`;
      return;
    }
    if (!this.provador.ok) return;
    const canvas = mini.querySelector('canvas') || Object.assign(document.createElement('canvas'), { width: 168, height: 168 });
    this.provador.fotografar(canvas, { cor: this.cor, roupa: { [aba]: valor }, enquadre: aba });
    mini.replaceChildren(canvas);
    if (aba === 'cabeca') {
      const { x, y, lado } = Provador.cabeca(aba, 1, 1);
      mini.insertAdjacentHTML('beforeend', `<span class="b-rosto" style="left:${x * 100}%;top:${y * 100}%;width:${lado * 100}%">${CARA}</span>`);
    }
  }

  marcar() {
    const usando = lerPeca(this.aba, this.roupa[this.aba]);
    for (const b of this.corpo.querySelectorAll('.gr-peca')) b.setAttribute('aria-pressed', String(b.dataset.peca === (usando?.peca.id || '')));
    const cores = this.corpo.querySelector('.gr-cores');
    const tem = usando && usando.cor !== null;
    if (!tem) return (cores.textContent = usando ? 'Esta peça não troca de cor.' : 'Escolha uma peça; muitas trocam de cor.');
    cores.innerHTML = TINTAS.map(([nome, hex], n) => `<button type="button" role="radio" aria-checked="${n === usando.cor}" aria-label="${nome}" title="${nome}" data-cor="${n}" style="--t:${hex}"></button>`).join('');
  }

  mostrar() {
    this.provador.fotografar(this.foto, { cor: this.cor, roupa: this.roupa });
    this.cara.querySelector('.b-acess')?.remove();
    this.cara.insertAdjacentHTML('beforeend', rostoSvg(this.roupa.rosto));
    const letra = figura('corpo', this.roupa.corpo)?.letra;
    this.camisa.classList.toggle('broche', letra === null);
    this.camisa.style.color = letra || '';
    this.corpo.querySelector('[data-gr="tirar"]').disabled = !roupaCerta(this.roupa);
  }

  vestir(roupa) {
    this.roupa = roupaCerta(roupa) || {};
    this.mostrar();
    this.marcar();
    this.app.vestir(roupaCerta(this.roupa));
  }

  clicar(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const { aba } = this;
    if (b.dataset.aba) return this.trocarAba(b.dataset.aba);
    if (b.dataset.gr) {
      this.vestir(b.dataset.gr === 'sortear' ? sortear() : {});
      return this.trocarAba(aba);
    }
    if (b.dataset.cor) {
      const { peca } = lerPeca(aba, this.roupa[aba]);
      this.vestir({ ...this.roupa, [aba]: escrever(peca.id, Number(b.dataset.cor)) });
      this.corpo.querySelector(`[data-cor="${b.dataset.cor}"]`)?.focus();
      return this.miniatura(this.corpo.querySelector(`[data-peca="${peca.id}"]`));
    }
    if (b.dataset.peca === undefined || b.getAttribute('aria-pressed') === 'true') return;
    const antiga = lerPeca(aba, this.roupa[aba])?.peca.id;
    this.vestir({ ...this.roupa, [aba]: b.dataset.peca });
    // A que saiu volta para a cor de fábrica na miniatura.
    if (antiga) this.miniatura(this.corpo.querySelector(`[data-peca="${antiga}"]`));
  }
}
