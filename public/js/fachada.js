// A fachada da casa, na tela de entrar: cada janela acesa é uma pessoa online de verdade
// (/api/presence). A sua janela acende enquanto você preenche o formulário, e entrar é ir até ela.

import { PARES } from './azulejo.js';

const COL = 6;
const LIN = 4;
const SUA = 14; // terceira fila, terceira janela

function sorteio(s) {
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return (s >>> 8) / 16777216;
  };
}

// O que se vê dentro de uma janela acesa.
const DENTRO = [
  '<path d="M20 100V74c0-9 6-14 13-14s13 5 13 14v26z"/><circle cx="33" cy="48" r="10"/>',
  '<path d="M52 100V62h4v38zM42 62l5-18h14l5 18z"/><path d="M12 100V82h22v18z"/>',
  '<path d="M30 100l3-16h14l3 16z"/><path d="M40 86C22 80 18 62 22 50c10 6 16 16 18 30 0-18 6-32 20-38 2 18-4 36-20 44z"/>',
  '<path d="M10 100V78h60v22z"/><path d="M50 78c-2-10 1-16 5-18l1-6 4 5h5l4-5 1 7c2 4 1 12-3 17z"/>',
  '<path d="M14 100V72c0-8 5-12 11-12s11 4 11 12v28zM44 100V76c0-8 5-12 11-12s11 4 11 12v24z"/><circle cx="25" cy="49" r="9"/><circle cx="55" cy="54" r="9"/>',
  '<path d="M14 58h52v32H14zM36 90h8v10h-8z"/>',
];

export class Fachada {
  constructor(raiz) {
    this.raiz = raiz;
    this.acesas = 0;
    const rnd = sorteio(77);
    const janelas = [];
    for (let j = 0; j < LIN; j++) {
      for (let i = 0; i < COL; i++) {
        const n = j * COL + i;
        const [x, y] = [122 + i * 112, 196 + j * 138];
        const tv = n !== SUA && rnd() > 0.8;
        const dentro = n === SUA ? DENTRO[1] : DENTRO[tv ? 5 : Math.floor(rnd() * 5)];
        const cortina = rnd() > 0.45 ? `<path class="cortina" d="M0 0h${14 + rnd() * 14}c-4 40-2 70-8 100H0z"/>` : '';
        janelas.push(`<g class="jan${n === SUA ? ' sua' : ''}${tv ? ' tv' : ''}" data-n="${n}" transform="translate(${x} ${y})">
          <rect class="halo" x="-26" y="-26" width="132" height="152" rx="30"/>
          <rect class="vidro" width="80" height="100"/><g class="dentro">${dentro}</g>${cortina}
          <path class="caixilho" d="M0 0H80V100H0ZM40 0V100M0 30H80"/><rect class="peitoril" x="-6" y="100" width="92" height="7"/></g>`);
      }
    }
    // Painel de azulejo no térreo.
    let azulejos = '';
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 12; i++) {
        azulejos += `<path transform="translate(${470 + i * 26} ${752 + j * 26}) rotate(${Math.floor(rnd() * 4) * 90} 13 13)" d="${rnd() > 0.5 ? 'M0 0H26A26 26 0 0 1 0 26Z' : 'M0 0H26A26 26 0 0 1 0 26V14A14 14 0 0 0 14 0Z'}"/>`;
      }
    }
    let cobogo = '';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) cobogo += `<circle cx="${135 + i * 26}" cy="${765 + j * 26}" r="8.5"/>`;
    let estrelas = '';
    for (let i = 0; i < 150; i++) estrelas += `<circle cx="${(rnd() * 2800 - 700).toFixed(1)}" cy="${(rnd() * 820 - 400).toFixed(1)}" r="${0.7 + rnd() * 1.3}" style="--d:${(rnd() * 5).toFixed(1)}s"/>`;
    const folhagem = (x, s) => `<g transform="translate(${x} 858) scale(${s})">${[-70, -48, -24, 0, 22, 46, 68].map((a) => `<path d="M0 0C-12 -30 -10 -62 0 -92C10 -62 12 -30 0 0Z" transform="rotate(${a})"/>`).join('')}</g>`;
    raiz.innerHTML = `
      <svg viewBox="20 40 960 860" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <defs><linearGradient id="luz-janela" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd98f"/><stop offset="1" stop-color="#ff9f45"/></linearGradient>
        <radialGradient id="halo-janela"><stop offset="0" stop-color="#ffb84a" stop-opacity=".5"/><stop offset="1" stop-color="#ffb84a" stop-opacity="0"/></radialGradient></defs>
        <g class="estrelas">${estrelas}</g>
        <circle class="astro" cx="862" cy="112" r="38"/>
        <path class="morro" d="M-3000 900V700H-900C-700 700 -640 600 -520 600C-400 600 -340 690 -200 690C-60 640 20 520 90 520C170 520 190 640 300 660C420 680 560 690 700 660C800 640 820 480 900 470C990 460 1040 620 1200 690C1300 700 1360 610 1480 600C1620 590 1700 700 1900 700H4000V900Z"/>
        <g class="predio">
          <rect class="laje" x="66" y="128" width="764" height="16"/><rect class="parede" x="84" y="144" width="728" height="584"/>
          <rect class="laje" x="66" y="728" width="764" height="14"/>
          ${[0, 1, 2].map((j) => `<rect class="faixa" x="84" y="${317 + j * 138}" width="728" height="5"/>`).join('')}
          <g class="caixa-dagua"><rect x="650" y="84" width="104" height="44"/><path d="M640 84h124"/><path d="M700 84V38M700 48l22-10M700 58l-20-10"/></g>
          <g class="cobogo"><rect x="118" y="748" width="166" height="112"/>${cobogo}</g>
          <rect class="fundo-az" x="470" y="752" width="312" height="104"/><g class="azulejos">${azulejos}</g>
          ${[96, 296, 452, 792].map((x) => `<rect class="pilar" x="${x}" y="742" width="12" height="120"/>`).join('')}
          <g class="porta"><rect x="330" y="756" width="92" height="104"/><path d="M376 756v104M330 786h92"/></g>
          ${janelas.join('')}
        </g>
        <rect class="rua" x="-3000" y="858" width="7000" height="80"/>
        <g class="folhas">${folhagem(64, 1.05)}${folhagem(846, 1.25)}${folhagem(300, 0.55)}${folhagem(916, 0.8)}</g>
      </svg>`;
    raiz.style.setProperty('--azulejo', PARES[0][0]);
    // A ordem em que as janelas acendem.
    const ordem = [...Array(COL * LIN).keys()].filter((n) => n !== SUA);
    for (let k = ordem.length - 1; k > 0; k--) {
      const j = Math.floor(rnd() * (k + 1));
      [ordem[k], ordem[j]] = [ordem[j], ordem[k]];
    }
    this.ordem = ordem.map((n) => raiz.querySelector(`[data-n="${n}"]`));
    this.sua = raiz.querySelector('.sua');
  }

  // Uma janela por pessoa online.
  acender(quantas) {
    this.ordem.forEach((el, i) => {
      el.style.transitionDelay = `${(i % 7) * 90}ms`;
      el.classList.toggle('acesa', i < quantas);
    });
  }

  // 0 a 1: o quanto do formulário já foi preenchido.
  minha(quanto) {
    this.sua.style.setProperty('--quanto', quanto.toFixed(2));
    this.sua.classList.toggle('acesa', quanto > 0);
  }

  // Entra pela sua janela.
  async entrar() {
    const svg = this.raiz.querySelector('svg');
    this.minha(1);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !svg.clientWidth) return;
    const j = this.sua.querySelector('.vidro').getBoundingClientRect();
    const b = svg.getBoundingClientRect();
    const escala = Math.max(b.width / j.width, b.height / j.height) * 1.15;
    svg.style.transformOrigin = `${j.left + j.width / 2 - b.left}px ${j.top + j.height / 2 - b.top}px`;
    const dx = innerWidth / 2 - (j.left + j.width / 2);
    const dy = innerHeight / 2 - (j.top + j.height / 2);
    await svg.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(${escala})` }], { duration: 950, easing: 'cubic-bezier(.6,0,.25,1)', fill: 'forwards' }).finished.catch(() => {});
  }
}
