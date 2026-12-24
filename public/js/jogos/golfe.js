// Quintal: minigolfe. Todo mundo joga o mesmo buraco ao mesmo tempo: puxa para trás, solta, e a bola vai. O
// servidor manda o caminho inteiro de cada tacada; aqui ela rola em cima dele.
import { folha, mistura } from './arcade.js';
import { bip, el, limpo, minutos, semPressa, troca } from './comum.js';
import { CAMPOS, GOLFE, pas, portao } from './golfe-regras.js';
import { Mesa } from './mesa.js';
import { CORES_ARENA } from './regras.js';

const E = 3.4; // pontinhos por unidade do campo
const { largura: W, altura: H } = GOLFE;
const caminho = (c, p) => {
  c.beginPath();
  p.forEach(([x, y], i) => (i ? c.lineTo(x * E, y * E) : c.moveTo(x * E, y * E)));
  c.closePath();
};

export class Minigolfe {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', j: Array(6).fill(null), buraco: 0, entre: false, ate: 0, bolas: [], cartao: [] };
    this.peca = el('<div class="peca-solta"></div>');
    this.mesa = new Mesa(casa, { nome: 'minigolfe', cores: CORES_ARENA, noMeio: true });
    this.painel = el(`<div class="gf">
      <div class="gf-topo"><strong></strong><span class="gf-par"></span><span class="gf-tempo"></span></div>
      <div class="ar-tela" style="--r:${W / H}"><canvas width="${W * E}" height="${H * E}" aria-label="Minigolfe"></canvas><div class="ar-capa"></div></div>
      <p class="ar-dica"><span class="so-teclado">Clique em qualquer lugar, puxe para trás e solte. Ou mire com as setas e bata com espaço.</span><span class="so-toque">Toque em qualquer lugar, puxe para trás e solte. Quanto mais longe, mais forte.</span></p>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.q('.ar-tela').after(this.mesa.gente);
    this.painel.append(this.mesa.botoes);
    this.tela = this.q('canvas');
    this.c = this.tela.getContext('2d');
    this.rolando = []; // a tacada que cada bola está fazendo
    this.fundos = [];
    this.ondas = [];
    this.mirar();
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  get minha() {
    const b = this.e.fase === 'jogando' && !this.e.entre && this.lado >= 0 ? this.e.bolas[this.lado] : null;
    return b && !b.fim && !this.rolando[this.lado] ? b : null;
  }

  mirar() {
    const p = (e) => {
      const r = this.tela.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
    };
    const alvo = this.q('.ar-tela');
    alvo.addEventListener('pointerdown', (e) => {
      if (e.button || e.target.closest('button') || !this.minha) return;
      e.preventDefault();
      alvo.setPointerCapture?.(e.pointerId);
      this.teclado = null; // pegou no mouse: a mira das setas sai
      this.mira = { de: p(e), a: p(e) };
    });
    alvo.addEventListener('pointermove', (e) => this.mira && (this.mira.a = p(e)));
    alvo.addEventListener('pointerup', () => {
      const m = this.tiro();
      this.mira = null;
      if (m && this.minha) this.casa.jogar('bater', m);
    });
    alvo.addEventListener('pointercancel', () => (this.mira = null));
  }

  // A mira de agora: ângulo e força (de 0 a 1), ou null se puxou pouco.
  tiro() {
    if (this.teclado) return { ang: this.teclado.ang, forca: this.teclado.forca };
    if (!this.mira) return null;
    const [dx, dy] = [this.mira.de[0] - this.mira.a[0], this.mira.de[1] - this.mira.a[1]];
    const d = Math.hypot(dx, dy);
    return d < 5 ? null : { ang: Math.atan2(dy, dx), forca: Math.min(1, d / 95) };
  }

  tecla(e, desceu) {
    if (!desceu || !this.minha) return false;
    const c = CAMPOS[this.e.buraco];
    const t = this.teclado || { ang: Math.atan2(c.buraco[1] - this.minha.y, c.buraco[0] - this.minha.x), forca: 0.5 };
    if (e.key === 'ArrowLeft') t.ang -= e.shiftKey ? 0.02 : 0.07;
    else if (e.key === 'ArrowRight') t.ang += e.shiftKey ? 0.02 : 0.07;
    else if (e.key === 'ArrowUp') t.forca = Math.min(1, t.forca + 0.04);
    else if (e.key === 'ArrowDown') t.forca = Math.max(0.06, t.forca - 0.04);
    else if (e.key === ' ' || e.key === 'Enter') {
      this.teclado = null;
      this.casa.jogar('bater', t);
      return true;
    } else return false;
    this.teclado = t;
    return true;
  }

  resumo() {
    const { e } = this;
    return e.fase === 'jogando' ? `buraco ${e.buraco + 1} de ${CAMPOS.length}` : this.mesa.resumo(e);
  }

  receber(msg) {
    if (msg.ev === 'tacada') {
      this.rolando[msg.i] = { ...msg, k: 0 };
      const b = this.e.bolas[msg.i];
      if (b) b.n = msg.n;
      if (msg.i === this.lado) this.mira = this.teclado = null;
      if (this.casa.aberto()) bip(this.casa.som(), msg.i === this.lado ? 240 : 190, 0.06, { ate: 110, tipo: 'triangle', vol: msg.i === this.lado ? 0.2 : 0.07 });
      return this.mostrar();
    }
    if (!msg.estado) return;
    const antes = this.e;
    this.e = msg.estado;
    const { e } = this;
    if (e.buraco !== antes.buraco || e.fase !== antes.fase || (antes.entre && !e.entre)) {
      this.rolando = [];
      this.mira = this.teclado = null;
    }
    if (e.fase === 'fim') {
      const l = e.j.map((x) => x?.pontos ?? Infinity);
      e.venceu = l.flatMap((n, i) => (n === Math.min(...l) ? [i] : []));
      if (this.recebeu && antes.fase === 'jogando' && e.venceu.includes(this.lado)) this.casa.festejar();
    }
    this.recebeu = true;
    this.suja = true;
    this.mostrar();
  }

  mostrar() {
    const { e, lado } = this;
    const c = CAMPOS[e.buraco];
    const jogando = e.fase === 'jogando';
    this.painel.dataset.fase = e.fase;
    this.q('.gf-topo strong').textContent = jogando ? `${e.buraco + 1}. ${c.nome}` : 'Seis buracos';
    this.q('.gf-par').textContent = jogando ? `par ${c.par}` : 'menos tacadas ganha';
    const nota = (n, par) => (n ? `<td class="${n < par ? 'boa' : n > par ? 'ruim' : ''}">${n}</td>` : '<td>·</td>');
    const cartao = () => {
      const l = e.j.map((x, i) => x && { x, i }).filter(Boolean).sort((a, b) => a.x.pontos - b.x.pontos);
      return `<table class="gf-cartao"><tr><th></th>${CAMPOS.map((k, n) => `<th>${n + 1}<small>par ${k.par}</small></th>`).join('')}<th>Total</th></tr>${l.map(({ x, i }) => `<tr class="${i === lado ? 'eu' : ''}" style="--c:${CORES_ARENA[i]}"><th><i></i>${limpo(i === lado ? 'Você' : x.nome)}</th>${CAMPOS.map((k, n) => nota(e.cartao[i]?.[n], k.par)).join('')}<td><b>${x.pontos}</b></td></tr>`).join('')}</table>`;
    };
    const l = e.j.map((x) => x?.pontos ?? Infinity);
    const ganhou = l[lado] === Math.min(...l) ? lado : l.indexOf(Math.min(...l));
    const empate = l.filter((n) => n === Math.min(...l)).length > 1;
    troca(
      this.q('.ar-capa'),
      e.fase === 'mesa'
        ? '<p>De 1 a 6 jogadores, todos ao mesmo tempo. Seis buracos, até oito tacadas em cada um. Cair na água custa uma a mais.</p>'
        : e.fase === 'fim'
          ? `<h3>${empate ? 'Empate no primeiro lugar!' : ganhou === lado ? 'Você ganhou!' : `${limpo(this.mesa.nomeDe(e, ganhou))} ganhou`}</h3>${cartao()}`
          : e.entre
            ? cartao()
            : '',
    );
    this.mesa.mostrar(e, { conta: (p, i) => (jogando && !e.entre && e.bolas[i] ? (e.bolas[i].fim ? `${e.bolas[i].n} ✓` : e.bolas[i].n) : e.fase === 'mesa' ? '' : p.pontos) });
    this.casa.mudou();
  }

  // ---------- desenho ----------

  // O gramado de cada buraco, pintado uma vez só.
  fundo(n) {
    if (this.fundos[n]) return this.fundos[n];
    const k = CAMPOS[n];
    const [f, c] = folha(W * E, H * E);
    c.fillStyle = '#2f6b3a';
    c.fillRect(0, 0, f.width, f.height);
    const acaso = (i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    for (let i = 0; i < 260; i++) {
      c.fillStyle = i % 3 ? 'rgba(20, 60, 30, 0.35)' : 'rgba(150, 210, 110, 0.18)';
      c.beginPath(); c.ellipse(acaso(i) * f.width, acaso(i + 500) * f.height, 9 + (i % 5) * 3, 4 + (i % 3) * 2, i, 0, 6.29); c.fill();
    }
    for (let i = 0; i < 16; i++) {
      const [x, y] = [(i * 173 + 40) % f.width, (i % 2 ? 12 : f.height - 14) + ((i * 7) % 9) - 4];
      for (let q = 0; q < 5; q++) {
        c.fillStyle = ['#ffd76a', '#ff9fc4', '#ffffff'][i % 3];
        c.beginPath(); c.arc(x + Math.cos(q * 1.257) * 5, y + Math.sin(q * 1.257) * 5, 3.400, 0, 6.29); c.fill();
      }
      c.fillStyle = '#f08a2c';
      c.beginPath(); c.arc(x, y, 3, 0, 6.29); c.fill();
    }
    // a madeira em volta, com sombra
    const madeira = (p, larg, cor) => {
      caminho(c, p);
      c.lineJoin = 'round';
      c.lineWidth = larg;
      c.strokeStyle = cor;
      c.stroke();
    };
    c.save();
    c.translate(0, 9);
    madeira(k.borda, 34, 'rgba(10, 30, 15, 0.45)');
    c.restore();
    madeira(k.borda, 32, '#7a4a2b');
    madeira(k.borda, 24, '#b9794a');
    madeira(k.borda, 5, '#d79a66');
    caminho(c, k.borda);
    c.save();
    c.clip();
    for (let x = 0; x * 46 < f.width + f.height; x++) {
      c.fillStyle = x % 2 ? '#63b552' : '#6fc25c';
      c.save();
      c.transform(1, 0, -0.35, 1, 0, 0);
      c.fillRect(x * 46, 0, 46, f.height);
      c.restore();
    }
    for (const [x, y, rx, ry] of k.areia || []) {
      c.fillStyle = '#c9a463';
      c.beginPath(); c.ellipse(x * E, y * E, rx * E + 5, ry * E + 5, 0, 0, 6.29); c.fill();
      c.fillStyle = '#f0d596';
      c.beginPath(); c.ellipse(x * E, y * E + 3, rx * E, ry * E, 0, 0, 6.29); c.fill();
      c.fillStyle = 'rgba(150, 110, 50, 0.4)';
      for (let q = 0; q < 26; q++) c.fillRect((x + Math.cos(q * 2.4) * rx * (q / 30)) * E, (y + Math.sin(q * 2.4) * ry * (q / 30)) * E, 3, 3);
    }
    for (const [x, y, rx, ry] of k.agua || []) {
      c.fillStyle = '#3f8a3c';
      c.beginPath(); c.ellipse(x * E, y * E, rx * E + 6, ry * E + 6, 0, 0, 6.29); c.fill();
      const g = c.createRadialGradient(x * E, y * E, 4, x * E, y * E, rx * E);
      g.addColorStop(0, '#2f7fd0');
      g.addColorStop(1, '#5cb8ee');
      c.fillStyle = g;
      c.beginPath(); c.ellipse(x * E, y * E, rx * E, ry * E, 0, 0, 6.29); c.fill();
    }
    for (const [x, y, w, h] of k.setas || []) {
      c.fillStyle = 'rgba(30, 60, 110, 0.55)';
      c.beginPath(); c.roundRect(x * E, y * E, w * E, h * E, 14); c.fill();
    }
    // sombra da madeira na grama
    c.lineWidth = 16;
    c.strokeStyle = 'rgba(20, 60, 25, 0.28)';
    c.translate(0, 8);
    caminho(c, k.borda);
    c.stroke();
    c.restore();
    for (const p of k.blocos || []) {
      c.save();
      c.translate(0, 9);
      caminho(c, p);
      c.fillStyle = 'rgba(15, 45, 20, 0.4)';
      c.fill();
      c.restore();
      caminho(c, p);
      c.fillStyle = '#b9794a';
      c.fill();
      c.lineJoin = 'round';
      c.lineWidth = 5;
      c.strokeStyle = '#8a5633';
      c.stroke();
    }
    const [sx, sy] = k.saida;
    c.fillStyle = 'rgba(255, 255, 255, 0.35)';
    c.beginPath(); c.roundRect((sx - 9) * E, (sy - 9) * E, 18 * E, 18 * E, 12); c.fill();
    const [bx, by] = k.buraco;
    c.fillStyle = 'rgba(255, 255, 255, 0.5)';
    c.beginPath(); c.arc(bx * E, by * E, GOLFE.buraco * E + 3, 0, 6.29); c.fill();
    c.fillStyle = '#16301a';
    c.beginPath(); c.arc(bx * E, by * E, GOLFE.buraco * E, 0, 6.29); c.fill();
    return (this.fundos[n] = f);
  }

  // Onde está a bola i agora, seguindo a tacada.
  bola(i, agora) {
    const b = this.e.bolas[i];
    const r = this.rolando[i];
    if (!r) return b && { x: b.x, y: b.y, fim: b.fim };
    const k = Math.max(0, ((agora - r.t) / 1000) * 30);
    const n = r.cam.length / 2 - 1;
    for (; r.k < r.bate.length && k >= r.bate[r.k]; r.k++) if (this.casa.aberto()) bip(this.casa.som(), 330, 0.035, { ate: 220, tipo: 'triangle', vol: i === this.lado ? 0.1 : 0.04 });
    if (k >= n) {
      const [x, y] = r.cam.slice(-2);
      this.rolando[i] = null;
      if (r.entrou || r.agua) this.chegou(i, x, y, r);
      if (b) Object.assign(b, r.agua ? {} : { x, y }, r.entrou && { fim: true });
      this.mostrar();
      return b && { x: b.x, y: b.y, fim: r.entrou };
    }
    const z = Math.floor(k) * 2;
    const f = k % 1;
    const c = r.cam;
    return { x: c[z] + (c[z + 2] - c[z]) * f, y: c[z + 1] + (c[z + 3] - c[z + 1]) * f, rola: true };
  }

  chegou(i, x, y, r) {
    const eu = i === this.lado;
    this.ondas.push({ x, y, t: 0, cor: r.agua ? '#dff4ff' : CORES_ARENA[i], texto: r.agua ? 'Água! +1' : r.n === 1 ? 'De primeira!' : ['', '', 'Boa!', 'Entrou!'][r.n] || 'Entrou!' });
    if (!this.casa.aberto()) return;
    if (r.agua) bip(this.casa.som(), 500, 0.3, { ate: 140, tipo: 'sine', vol: eu ? 0.12 : 0.05 });
    else [523, 784].forEach((f, k) => bip(this.casa.som(), f, 0.14, { tipo: 'triangle', vol: eu ? 0.13 : 0.05, atraso: k * 0.09 }));
    if (eu && r.entrou && r.n === 1) this.casa.festejar();
  }

  quadro(agora) {
    if (!this.casa.aberto()) return;
    const { e } = this;
    const mexe = e.fase === 'jogando';
    if (!mexe && !this.suja && agora - (this.pintou || 0) < 90) return;
    const dt = Math.min(0.1, (agora - (this.pintou || agora)) / 1000);
    this.pintou = agora;
    this.suja = false;
    const hora = this.casa.agora();
    this.k = Math.max(1, (W * E) / (this.tela.clientWidth || W * E) / 1.7); // letras legíveis no celular
    const c = this.c;
    const k = CAMPOS[e.buraco];
    c.drawImage(this.fundo(e.buraco), 0, 0);
    this.vivos(c, k, hora);
    this.q('.gf-tempo').textContent = mexe && !e.entre ? minutos(Math.ceil((e.ate - hora) / 1000)) : '';
    if (mexe) {
      const ordem = e.bolas.map((_, i) => i).filter((i) => e.bolas[i] && i !== this.lado);
      if (this.lado >= 0 && e.bolas[this.lado]) ordem.push(this.lado);
      for (const i of ordem) {
        const b = this.bola(i, hora);
        if (b && !b.fim) this.pintarBola(c, b.x, b.y, i, agora);
      }
      if (this.minha) this.pintarMira(c, this.minha, agora);
    }
    this.bandeira(c, k, agora);
    this.ondas = this.ondas.filter((o) => (o.t += dt) < 1.3);
    for (const o of this.ondas) {
      c.globalAlpha = Math.max(0, 1 - o.t / 1.3);
      c.strokeStyle = o.cor;
      c.lineWidth = 6;
      for (const q of semPressa() ? [0] : [0, 0.18]) {
        c.beginPath(); c.arc(o.x * E, o.y * E, 16 + Math.max(0, o.t - q) * 80, 0, 6.29); c.stroke();
      }
      c.font = `750 ${34 * this.k}px Gabarito, system-ui, sans-serif`;
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = 8;
      c.strokeStyle = 'rgba(15, 35, 20, 0.85)';
      const [x, y] = [Math.max(100, Math.min(W * E - 100, o.x * E)), Math.max(50, o.y * E - 40 - o.t * 26)];
      c.strokeText(o.texto, x, y);
      c.fillStyle = '#fff';
      c.fillText(o.texto, x, y);
      c.globalAlpha = 1;
    }
  }

  // O que se mexe: brilho da água, setas da esteira, moinhos e portões.
  vivos(c, k, hora) {
    c.lineCap = 'round';
    for (const [x, y, rx, ry] of k.agua || []) {
      c.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      c.lineWidth = 3;
      for (let q = 0; q < 4; q++) {
        const [a, b] = [x + Math.sin(q * 2.1) * rx * 0.5 + Math.sin(hora / 900 + q) * 3, y + Math.cos(q * 1.7) * ry * 0.55];
        c.beginPath(); c.moveTo((a - 5) * E, b * E); c.quadraticCurveTo(a * E, (b - 2.5) * E, (a + 5) * E, b * E); c.stroke();
      }
    }
    for (const [x, y, w, h, ax, ay] of k.setas || []) {
      c.save();
      c.beginPath(); c.roundRect(x * E, y * E, w * E, h * E, 14); c.clip();
      c.strokeStyle = 'rgba(170, 220, 255, 0.85)';
      c.lineWidth = 7;
      c.lineJoin = 'round';
      const [longo, ang] = [Math.abs(ax) > Math.abs(ay) ? w : h, Math.atan2(ay, ax)];
      c.translate((x + w / 2) * E, (y + h / 2) * E);
      c.rotate(ang);
      const anda = ((hora / 1000) * 34) % 22;
      for (let q = -longo / 2 - 22; q < longo / 2 + 22; q += 22) {
        c.beginPath(); c.moveTo((q + anda - 4) * E, -8 * E); c.lineTo((q + anda + 3) * E, 0); c.lineTo((q + anda - 4) * E, 8 * E); c.stroke();
      }
      c.restore();
    }
    for (const p of k.portas || []) {
      const [x, y, w, h] = portao(p, hora);
      c.fillStyle = 'rgba(15, 45, 20, 0.4)';
      c.beginPath(); c.roundRect(x * E, y * E + 9, w * E, h * E, 8); c.fill();
      c.fillStyle = '#d8453b';
      c.beginPath(); c.roundRect(x * E, y * E, w * E, h * E, 8); c.fill();
      c.save();
      c.clip();
      c.strokeStyle = '#fff4e2';
      c.lineWidth = 9;
      for (let q = -h; q < w + h; q += 9) {
        c.beginPath(); c.moveTo((x + q) * E, (y + h) * E); c.lineTo((x + q + h) * E, y * E); c.stroke();
      }
      c.restore();
    }
    for (const m of k.moinhos || []) {
      const [x, y, r] = m;
      c.fillStyle = 'rgba(15, 45, 20, 0.22)';
      c.beginPath(); c.arc(x * E, y * E, r * E, 0, 6.29); c.fill();
      for (const [sombra, cor, larg] of [[9, 'rgba(15, 45, 20, 0.4)', 14], [0, '#8f3430', 15], [0, '#fff4e2', 8]]) {
        c.strokeStyle = cor;
        c.lineWidth = larg;
        for (const [a, b, d, f] of pas(m, hora)) {
          c.beginPath(); c.moveTo(a * E, b * E + sombra); c.lineTo(d * E, f * E + sombra); c.stroke();
        }
      }
      c.fillStyle = '#8f3430';
      c.beginPath(); c.arc(x * E, y * E, 13, 0, 6.29); c.fill();
      c.fillStyle = '#ffcf5c';
      c.beginPath(); c.arc(x * E, y * E, 6, 0, 6.29); c.fill();
    }
  }

  pintarBola(c, x, y, i, agora) {
    const [px, py, r] = [x * E, y * E, GOLFE.bola * E];
    const cor = CORES_ARENA[i];
    c.fillStyle = 'rgba(15, 45, 20, 0.4)';
    c.beginPath(); c.ellipse(px + 2, py + 6, r, r * 0.85, 0, 0, 6.29); c.fill();
    if (this.minha && i === this.lado) {
      c.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      c.lineWidth = 4;
      c.beginPath(); c.arc(px, py, r + 7 + Math.sin(agora / 200) * 3, 0, 6.29); c.stroke();
    }
    c.fillStyle = mistura(cor, '#101820', 0.4);
    c.beginPath(); c.arc(px, py, r + 1.5, 0, 6.29); c.fill();
    c.fillStyle = cor;
    c.beginPath(); c.arc(px, py, r - 1, 0, 6.29); c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.75)';
    c.beginPath(); c.arc(px - 4, py - 5, 3.600, 0, 6.29); c.fill();
    if (i === this.lado || !this.e.bolas[i]?.n) return; // na saída estão todas no mesmo lugar
    c.font = `700 ${19 * this.k}px Gabarito, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.lineWidth = 5;
    c.strokeStyle = 'rgba(15, 35, 20, 0.75)';
    const nome = this.e.j[i]?.nome || '';
    c.strokeText(nome, px, py - 22);
    c.fillStyle = '#fff';
    c.fillText(nome, px, py - 22);
  }

  pintarMira(c, b, agora) {
    const t = this.tiro();
    if (!t) return;
    const [px, py] = [b.x * E, b.y * E];
    const cor = t.forca < 0.45 ? '#8ff0a4' : t.forca < 0.78 ? '#ffd76a' : '#ff7a66';
    const n = 4 + Math.round(t.forca * 9);
    for (let k = 1; k <= n; k++) {
      const d = 20 + k * 19 + ((agora / 22) % 19);
      c.globalAlpha = 1 - k / (n + 2);
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(px + Math.cos(t.ang) * d, py + Math.sin(t.ang) * d, 5.500 - k * 0.22, 0, 6.29); c.fill();
    }
    c.globalAlpha = 1;
    // o taco atrás da bola, tão longe quanto a força
    const atras = 22 + t.forca * 66;
    c.save();
    c.translate(px, py);
    c.rotate(t.ang + Math.PI);
    c.strokeStyle = cor;
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.globalAlpha = 0.8;
    c.beginPath(); c.moveTo(20, 0); c.lineTo(atras, 0); c.stroke();
    c.globalAlpha = 1;
    c.fillStyle = '#e9edf2';
    c.strokeStyle = 'rgba(20, 30, 40, 0.7)';
    c.lineWidth = 3;
    c.beginPath(); c.roundRect(atras, -16, 11, 32, 5); c.fill(); c.stroke();
    c.restore();
  }

  bandeira(c, k, agora) {
    const [x, y] = [k.buraco[0] * E, k.buraco[1] * E];
    c.strokeStyle = '#f7f3ea';
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 74); c.stroke();
    const v = Math.sin(agora / 260) * 5;
    c.fillStyle = '#e5484d';
    c.beginPath();
    c.moveTo(x + 2, y - 74);
    c.quadraticCurveTo(x + 18, y - 72 + v, x + 38, y - 62 + v * 0.6);
    c.quadraticCurveTo(x + 18, y - 54 + v, x + 2, y - 48);
    c.fill();
  }
}
