// As câmeras de quem está sentado numa mesa de cartas, cada uma do lado da cadeira da pessoa (no Truco, para os
// sinais). Ficam numa camada só delas: a cadeira é redesenhada a cada jogada, e o vídeo não pode recomeçar junto.
import { icon } from '../icons.js';
import { el, limpo } from './comum.js';

export class Cameras {
  constructor(casa) {
    this.casa = casa;
    this.el = el('<div class="cams"></div>');
    this.abertas = new Map(); // id -> { el, video, recorte, css }
    this.perto = null; // a que está grande, no meio da mesa
    this.liga = el(`<button type="button" class="cam-liga" title="Para fazer os sinais">${icon('video')}<span>Ligar câmera</span></button>`);
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.classList.contains('cam-bola')) {
        const { id } = b.parentElement.dataset;
        this.perto = this.perto === id ? null : id;
        this.marcar();
      } else casa.ligarCamera(); // liga ou desliga a minha
    });
  }

  // lugares: [{ p: quem está sentado, lado: 'cima' | 'baixo' | 'esq' | 'dir', eu }].
  mostrar(lugares) {
    const vistas = new Set();
    let falta = false;
    for (const { p, lado, eu } of lugares) {
      const cam = p && !p.pinguim && !p.foi ? this.casa.camera(p.id) : null;
      if (!cam) {
        falta ||= eu;
        continue;
      }
      vistas.add(p.id);
      const x = this.abertas.get(p.id) || this.abrir(p, eu);
      x.el.dataset.lado = lado;
      x.el.style.setProperty('--c', p.cor);
      x.el.classList.toggle('espelho', cam.espelho);
      x.recorte = cam.recorte;
      if (x.video.srcObject !== cam.stream) x.video.srcObject = cam.stream;
      if (x.video.paused) x.video.play().catch(() => {});
    }
    for (const id of this.abertas.keys()) if (!vistas.has(id)) this.fechar(id);
    if (falta && !this.liga.isConnected) this.el.append(this.liga);
    if (!falta) this.liga.remove();
    this.marcar();
    this.quadro();
  }

  abrir(p, eu) {
    const nome = eu ? 'Sua câmera' : `Câmera de ${limpo(p.nome)}`;
    const x = el(`<div class="cam" data-id="${limpo(p.id)}" data-speaker="${limpo(p.id)}">
      <button type="button" class="cam-bola" aria-label="${nome}: ver de perto" title="${nome}: ver de perto"><video autoplay playsinline muted></video></button>
      ${eu ? `<button type="button" class="cam-desliga" aria-label="Desligar a câmera" title="Desligar a câmera">${icon('video-off')}</button>` : ''}
    </div>`);
    const video = x.querySelector('video');
    video.muted = true;
    this.el.append(x);
    this.abertas.set(p.id, { el: x, video, recorte: null, css: '' });
    return this.abertas.get(p.id);
  }

  fechar(id) {
    const x = this.abertas.get(id);
    x.video.srcObject = null;
    x.el.remove();
    this.abertas.delete(id);
    if (this.perto === id) this.perto = null;
  }

  // O painel fechou: ninguém está olhando, então nenhum vídeo fica rodando à toa.
  parar() {
    for (const id of this.abertas.keys()) this.fechar(id);
    this.liga.remove();
  }

  marcar() {
    for (const [id, x] of this.abertas) {
      x.el.classList.toggle('perto', id === this.perto);
      x.el.querySelector('.cam-bola').setAttribute('aria-pressed', String(id === this.perto));
    }
  }

  // A bolinha do boneco já acha o rosto (enquadro.js): aqui é só copiar o recorte dela.
  quadro() {
    for (const x of this.abertas.values()) {
      const r = x.recorte;
      if (!r || x.css === r.transform + r.width) continue;
      x.css = r.transform + r.width;
      Object.assign(x.video.style, { width: r.width, height: r.height, transform: r.transform });
    }
  }
}
