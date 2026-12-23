// Quintal: a bola é de verdade no gramado. Encostou, chutou; Espaço dá um chute forte.
import { bip, el, limpo } from './comum.js';
import { bolaEm, golDe } from './regras.js';

export class Golzinho {
  constructor(casa) {
    this.casa = casa;
    this.e = { bola: { x: 0, z: 0.9, vx: 0, vz: 0, vy: 0, t: 0 }, placar: [0, 0], artilheiros: {}, gol: null };
    this.versao = 0;
    this.peca = el('<div class="gz-placar"><span></span><i>×</i><span></span><em hidden></em></div>');
    this.painel = el(`<div class="gz">
      <div class="gz-placar grande"><span></span><i>×</i><span></span></div>
      <p>Ande até a bola para chutar: ela sai na direção em que você vem. <span class="so-teclado"><b>Espaço</b> perto dela dá um chute forte.</span> Tocar na bola também vale: você corre e chuta.</p>
      <h3 class="section-title">Artilharia</h3>
      <ol class="gz-gols"></ol>
      <div class="jogo-botoes"><button class="btn" type="button" data-a="jogar">Bora jogar</button><button class="btn secondary" type="button" data-a="zerar">Zerar o placar</button></div>
    </div>`);
    this.painel.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'zerar') casa.jogar('zerar');
      if (a === 'jogar') casa.fechar();
    });
    this.mostrar();
  }

  resumo() {
    return '';
  }

  onde() {
    return bolaEm(this.e.bola, (this.casa.agora() - this.e.bola.t) / 1000);
  }

  chutar(c) {
    if (this.e.gol || !this.recebeu) return;
    const forca = Math.hypot(c.vx, c.vz);
    const k = Math.min(1, 11.5 / (forca || 1));
    // Já anda aqui; o servidor confirma (e avisa os outros) logo depois.
    this.trocar({ ...c, vx: Math.round(c.vx * k * 100) / 100, vz: Math.round(c.vz * k * 100) / 100, t: this.casa.agora(), por: this.casa.eu()?.id });
    this.casa.jogar('chutar', c);
    bip(this.casa.som(), 150 + forca * 6, 0.09, { ate: 60, tipo: 'sine', vol: 0.12 + forca * 0.012 });
  }

  trocar(bola) {
    this.e = { ...this.e, bola };
    golDe(bola); // já deixa a conta pronta
    this.versao++;
  }

  receber(msg) {
    if (msg.ev === 'bola') {
      if (msg.bola.por !== this.casa.eu()?.id) bip(this.casa.som(), 170, 0.08, { ate: 70, tipo: 'sine', vol: 0.09 });
      return this.trocar(msg.bola);
    }
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    if (this.e.bola.t !== antes.bola.t) this.versao++;
    if (this.e.gol && !antes.gol && this.recebeu) {
      [392, 523, 659, 784, 1047].forEach((f, i) => bip(this.casa.som(), f, 0.26, { tipo: 'sawtooth', vol: 0.06, atraso: i * 0.07 }));
      this.casa.festejar('gol');
    }
    this.recebeu = true;
    this.mostrar();
  }

  mostrar() {
    const { placar, gol, artilheiros } = this.e;
    for (const raiz of [this.peca, this.painel]) {
      raiz.querySelectorAll('.gz-placar span, :scope > span').forEach((s, i) => (s.textContent = placar[i % 2]));
    }
    const grito = this.peca.querySelector('em');
    grito.hidden = !gol;
    if (gol) grito.innerHTML = `GOL<small>${limpo(gol.nome)}</small>`;
    const lista = Object.values(artilheiros).sort((a, b) => b.gols - a.gols).slice(0, 5);
    this.painel.querySelector('.gz-gols').innerHTML = lista.length ? lista.map((a) => `<li style="--c:${limpo(a.cor)}"><span>${limpo(a.nome)}</span><b>${a.gols}</b></li>`).join('') : '<li class="vazio">Ninguém marcou ainda.</li>';
    this.casa.mudou();
  }
}
