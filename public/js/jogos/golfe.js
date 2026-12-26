// Quintal: minigolfe. Todo mundo joga o mesmo buraco ao mesmo tempo: puxa para trás, solta, e a bola vai. O
// servidor manda o caminho inteiro de cada tacada; aqui ela rola em cima dele.
import { mistura } from './arcade.js';
import { bip, el, limpo, minutos, semPressa, troca } from './comum.js';
import { CAMPOS, JEITOS_GOLFE, VOLTA, camposDe } from './golfe-campos.js';
import { E, TEMAS, bandeira, fundo, quedaDe, vivos } from './golfe-pintura.js';
import { GOLFE } from './golfe-regras.js';
import { Mesa } from './mesa.js';
import { CORES_ARENA } from './regras.js';

const { largura: W, altura: H } = GOLFE;
const VITRINE_MS = 3600; // antes de começar, os buracos do mundo escolhido passam na tela
// O som de cada coisa que a bola encontra: [nota, duração, para onde escorrega, tipo, volume].
const SONS = {
  b: [330, 0.035, 220, 'triangle', 0.1],
  m: [260, 0.16, 720, 'sine', 0.16],
  r: [150, 0.09, 70, 'triangle', 0.18],
  v: [300, 0.26, 760, 'sine', 0.09],
  c: [170, 0.07, 80, 'triangle', 0.16],
  t: [880, 0.3, 190, 'sine', 0.11],
};

export class Minigolfe {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', j: Array(6).fill(null), mundo: 'quintal', campos: camposDe('quintal'), buraco: 0, entre: false, ate: 0, bolas: [], cartao: [] };
    this.peca = el('<div class="peca-solta"></div>');
    this.mesa = new Mesa(casa, { nome: 'minigolfe', cores: CORES_ARENA, noMeio: true });
    this.painel = el(`<div class="gf">
      <div class="gf-topo"><strong></strong><span class="gf-par"></span><span class="gf-tempo"></span></div>
      <div class="ar-tela" style="--r:${W / H}"><canvas width="${W * E}" height="${H * E}" aria-label="Minigolfe"></canvas><div class="ar-capa"></div></div>
      <p class="ar-dica"><span class="so-teclado">Clique em qualquer lugar, puxe para trás e solte. Ou mire com as setas e bata com espaço.</span><span class="so-toque">Toque em qualquer lugar, puxe para trás e solte. Quanto mais longe, mais forte.</span></p>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.mundos = el(`<div class="lu-modo gf-mundos" role="group" aria-label="Mundo da partida">${JEITOS_GOLFE.map((m) => `<button type="button" data-mundo="${m.id}"><i></i>${m.nome}</button>`).join('')}</div>`);
    this.mundos.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mundo]');
      if (!b) return;
      if (this.lado < 0) casa.jogar('sentar'); // escolher já é entrar no jogo
      casa.jogar('mundo', { mundo: b.dataset.mundo });
    });
    this.q('.ar-tela').after(this.mundos, this.mesa.gente);
    this.painel.append(this.mesa.botoes);
    this.tela = this.q('canvas');
    this.c = this.tela.getContext('2d');
    this.rolando = []; // a tacada que cada bola está fazendo
    this.ondas = [];
    this.mirar();
    this.mostrar();
  }

  get lado() {
    return this.mesa.lado(this.e);
  }

  // O campo que está na tela: o da vez ou, antes de começar, um de cada vez do mundo escolhido.
  get campo() {
    const { e } = this;
    if (e.fase !== 'mesa') return CAMPOS[e.campos[e.buraco]];
    if (this.vitrine?.mundo !== e.mundo) this.vitrine = { mundo: e.mundo, l: camposDe(e.mundo), t: performance.now() };
    const { l, t } = this.vitrine;
    return CAMPOS[l[Math.floor(Math.max(0, performance.now() - t) / VITRINE_MS) % l.length]];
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
    const c = this.campo;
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
    return e.fase === 'jogando' ? `${JEITOS_GOLFE.find((m) => m.id === e.mundo).nome}, buraco ${e.buraco + 1} de ${e.campos.length}` : this.mesa.resumo(e);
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
    const c = this.campo;
    const campos = e.campos.map((n) => CAMPOS[n]);
    const mundo = JEITOS_GOLFE.find((m) => m.id === e.mundo);
    const jogando = e.fase === 'jogando';
    this.painel.dataset.fase = e.fase;
    this.q('.gf-topo strong').textContent = jogando ? `${e.buraco + 1}. ${c.nome}` : mundo.nome;
    this.q('.gf-par').textContent = jogando ? `par ${c.par}` : mundo.id === VOLTA.id ? mundo.tem : `seis buracos, par ${mundo.campos.reduce((a, k) => a + k.par, 0)}`;
    this.mundos.hidden = jogando;
    for (const b of this.mundos.children) b.setAttribute('aria-pressed', b.dataset.mundo === e.mundo);
    const nota = (n, par) => (n ? `<td class="${n < par ? 'boa' : n > par ? 'ruim' : ''}">${n}</td>` : '<td>·</td>');
    const cartao = () => {
      const l = e.j.map((x, i) => x && { x, i }).filter(Boolean).sort((a, b) => a.x.pontos - b.x.pontos);
      return `<table class="gf-cartao"><tr><th></th>${campos.map((k, n) => `<th>${n + 1}<small>par ${k.par}</small></th>`).join('')}<th>Total</th></tr>${l.map(({ x, i }) => `<tr class="${i === lado ? 'eu' : ''}" style="--c:${CORES_ARENA[i]}"><th><i></i>${limpo(i === lado ? 'Você' : x.nome)}</th>${campos.map((k, n) => nota(e.cartao[i]?.[n], k.par)).join('')}<td><b>${x.pontos}</b></td></tr>`).join('')}</table>`;
    };
    const l = e.j.map((x) => x?.pontos ?? Infinity);
    const ganhou = l[lado] === Math.min(...l) ? lado : l.indexOf(Math.min(...l));
    const empate = l.filter((n) => n === Math.min(...l)).length > 1;
    troca(
      this.q('.ar-capa'),
      e.fase === 'mesa'
        ? `<p>${mundo.id === VOLTA.id ? 'Um buraco sorteado de cada mundo.' : `Aqui tem ${mundo.tem}.`} De 1 a 6 jogadores, todos ao mesmo tempo, até ${GOLFE.limite} tacadas em cada buraco.</p>`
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

  // Só o campo da vez fica pintado: são 36, e cada um pesa uns 3 MB.
  fundo(k) {
    if (this.pintado?.k !== k) this.pintado = { k, folha: fundo(k) };
    return this.pintado.folha;
  }

  // Onde está a bola i agora, seguindo a tacada.
  bola(i, agora) {
    const b = this.e.bolas[i];
    const r = this.rolando[i];
    if (!r) return b && { x: b.x, y: b.y, fim: b.fim };
    const k = Math.max(0, ((agora - r.t) / 1000) * 30);
    const n = r.cam.length / 2 - 1;
    for (; r.k < r.fatos.length && k >= r.fatos[r.k][0]; r.k++) {
      const [nota, dura, ate, tipo, vol] = SONS[r.fatos[r.k][1]];
      if (this.casa.aberto()) bip(this.casa.som(), nota, dura, { ate, tipo, vol: i === this.lado ? vol : vol * 0.4 });
    }
    if (k >= n) {
      const [x, y] = r.cam.slice(-2);
      this.rolando[i] = null;
      if (r.entrou || r.caiu) this.chegou(i, x, y, r);
      if (b) Object.assign(b, r.caiu ? {} : { x, y }, r.entrou && { fim: true });
      this.mostrar();
      return b && { x: b.x, y: b.y, fim: r.entrou };
    }
    const z = Math.floor(k) * 2;
    const f = k % 1;
    const c = r.cam;
    if (r.some?.some(([de, ate]) => k >= de && k < ate)) return null; // está dentro do cano
    const a = r.alto;
    return { x: c[z] + (c[z + 2] - c[z]) * f, y: c[z + 1] + (c[z + 3] - c[z + 1]) * f, z: a ? a[z / 2] + (a[z / 2 + 1] - a[z / 2]) * f : 0 };
  }

  chegou(i, x, y, r) {
    const eu = i === this.lado;
    this.ondas.push({ x, y, t: 0, cor: r.caiu ? TEMAS[this.campo.mundo].mancha : CORES_ARENA[i], texto: r.caiu ? quedaDe(this.campo, r.caiu) : r.n === 1 ? 'De primeira!' : ['', '', 'Boa!', 'Entrou!'][r.n] || 'Entrou!' });
    if (!this.casa.aberto()) return;
    if (r.caiu) bip(this.casa.som(), 500, 0.3, { ate: 140, tipo: 'sine', vol: eu ? 0.12 : 0.05 });
    else [523, 784].forEach((f, k) => bip(this.casa.som(), f, 0.14, { tipo: 'triangle', vol: eu ? 0.13 : 0.05, atraso: k * 0.09 }));
    if (eu && r.entrou && r.n === 1) this.casa.festejar();
  }

  quadro(agora) {
    if (!this.casa.aberto()) return;
    const { e } = this;
    const mexe = e.fase === 'jogando';
    if (!mexe && !this.suja && agora - (this.pintou || 0) < 33) return;
    const dt = Math.min(0.1, (agora - (this.pintou || agora)) / 1000);
    this.pintou = agora;
    this.suja = false;
    const hora = this.casa.agora();
    this.k = Math.max(1, (W * E) / (this.tela.clientWidth || W * E) / 1.7); // letras legíveis no celular
    const c = this.c;
    const k = this.campo;
    c.drawImage(this.fundo(k), 0, 0);
    vivos(c, k, hora);
    this.q('.gf-tempo').textContent = mexe && !e.entre ? minutos(Math.ceil((e.ate - hora) / 1000)) : '';
    if (mexe) {
      const ordem = e.bolas.map((_, i) => i).filter((i) => e.bolas[i] && i !== this.lado);
      if (this.lado >= 0 && e.bolas[this.lado]) ordem.push(this.lado);
      for (const i of ordem) {
        const b = this.bola(i, hora);
        if (b && !b.fim) this.pintarBola(c, b, i, agora);
      }
      if (this.minha) this.pintarMira(c, this.minha, agora);
    }
    bandeira(c, k, agora);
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

  // z: a altura. No ar ela sobe na tela, cresce um pouco e a sombra fica no chão.
  pintarBola(c, { x, y, z = 0 }, i, agora) {
    const [px, py, r] = [x * E, y * E - z * E * 1.5, GOLFE.bola * E * (1 + z * 0.03)];
    const cor = CORES_ARENA[i];
    const tema = TEMAS[this.campo.mundo];
    c.fillStyle = `rgba(${tema.sombra}, ${z ? 0.3 : 0.45})`;
    c.beginPath(); c.ellipse(x * E + 2 + z, y * E + 6, GOLFE.bola * E, GOLFE.bola * E * 0.85, 0, 0, 6.29); c.fill();
    if (this.minha && i === this.lado) {
      c.strokeStyle = tema.risco;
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
    const tema = TEMAS[this.campo.mundo];
    const cor = t.forca < 0.45 ? '#8ff0a4' : t.forca < 0.78 ? '#ffd76a' : '#ff7a66';
    const n = 4 + Math.round(t.forca * 9);
    for (let k = 1; k <= n; k++) {
      const d = 20 + k * 19 + ((agora / 22) % 19);
      c.globalAlpha = 1 - k / (n + 2);
      c.fillStyle = tema.risco;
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
}
