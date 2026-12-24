// Cozinha: X-tudo. Os pedidos chegam, cada pessoa cuida de alguns ingredientes e a chapa é de todos.
// O lanche se monta de baixo para cima, na ordem do pedido.
import { bip, el, juntar, limpo, numero, semPressa } from './comum.js';
import { CHAPA, INGREDIENTES } from './regras.js';

// Cada camada do lanche, vista de lado: 100 de largura, a altura que ocupa e o desenho (de cima para baixo).
const CAMADAS = {
  base: [15, '<path d="M8 1h84v6q0 8-9 8H17q-9 0-9-8z" fill="#d98f3f"/><path d="M8 1h84v3H8z" fill="#f0bd76"/>'],
  topo: [30, '<path d="M8 30V24Q8 2 50 2t42 22v6z" fill="#dd9442"/><path d="M14 20Q18 6 50 6t36 13" fill="none" stroke="#f3c485" stroke-width="3" stroke-linecap="round"/><g fill="#fff0cf"><ellipse cx="32" cy="12" rx="3" ry="1.7"/><ellipse cx="48" cy="9" rx="3" ry="1.7"/><ellipse cx="65" cy="12" rx="3" ry="1.7"/><ellipse cx="40" cy="18" rx="3" ry="1.7"/><ellipse cx="57" cy="18" rx="3" ry="1.7"/><ellipse cx="75" cy="19" rx="3" ry="1.7"/></g>'],
  carne: [14, '<rect x="7" y="1" width="86" height="12" rx="6" fill="#6b3a22"/><path d="M14 4h30M52 5h34M20 9h22M56 9h24" stroke="#8a5233" stroke-width="2" stroke-linecap="round"/>'],
  queijo: [8, '<path d="M4 1h92l-5 4H70l-9 9-9-9H9z" fill="#ffc93d"/><path d="M4 1h92l-2 2H6z" fill="#ffe08a"/>'],
  alface: [10, '<path d="M3 4q4-4 9 0t9 0 9 0 9 0 9 0 9 0 9 0 9 0 9 0 9 0 4 0v3q-4 5-9 1t-9 1-9-1-9 1-9-1-9 1-9-1-9 1-9-1-9 1-4-2z" fill="#62b548"/><path d="M5 4q6-3 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0" fill="none" stroke="#9bdc7c" stroke-width="2"/>'],
  tomate: [9, '<rect x="9" y="1" width="39" height="7" rx="3.5" fill="#e2453b"/><rect x="52" y="1" width="39" height="7" rx="3.5" fill="#e2453b"/><path d="M15 3h27M58 3h27" stroke="#ff8d7d" stroke-width="1.6" stroke-linecap="round"/>'],
  ovo: [11, '<path d="M5 8q3-6 16-5 8-4 18-2h24q12-2 17 2 12 0 15 5-4 4-22 2-12 3-26 0-16 3-28 0Q8 11 5 8z" fill="#fffaf0"/><ellipse cx="50" cy="4.5" rx="14" ry="4.5" fill="#ffb52e"/>'],
  bacon: [9, '<path d="M5 5q8-7 15 0t15 0 15 0 15 0 15 0 15 0" fill="none" stroke="#b83a35" stroke-width="6" stroke-linecap="round"/><path d="M5 5q8-7 15 0t15 0 15 0 15 0 15 0 15 0" fill="none" stroke="#ffc2ae" stroke-width="1.8" stroke-linecap="round"/>'],
  cebola: [8, '<g fill="none" stroke-width="3"><path d="M8 4h26M37 4h26M66 4h26" stroke="#c987d6" stroke-linecap="round" stroke-width="6"/><path d="M10 4h22M39 4h22M68 4h22" stroke="#f6e3fa" stroke-linecap="round"/></g>'],
  palha: [10, '<path d="M6 9 24 1M14 9 22 2M22 9 42 2M34 9l4-7M40 9 62 1M52 9l6-8M58 9 80 2M70 9l6-8M76 9l16-7M88 9l2-6M8 5h22M36 6h24M62 5h28" stroke="#f0c04a" stroke-width="2.4" stroke-linecap="round"/>'],
  molho: [7, '<path d="M7 2q0-1 6-1h74q6 0 6 2t-5 3q-3 0-4 3t-5 0-8-3-10 3-9-3-9 4-8-4-9 2-8-3-6 1-5-4z" fill="#e8843c"/>'],
  picles: [8, '<g fill="#7f9f35"><rect x="7" y="1" width="26" height="6" rx="3"/><rect x="37" y="1" width="26" height="6" rx="3"/><rect x="67" y="1" width="26" height="6" rx="3"/></g><path d="M12 3h16M42 3h16M72 3h16" stroke="#c6dc7a" stroke-width="1.6" stroke-linecap="round"/>'],
};
const LADOS = {
  fritas: '<path d="M13 20 11 3M20 20V1M27 20 29 3M33 20 37 6M7 20 5 8" stroke="#f3c44c" stroke-width="5" stroke-linecap="round"/><path d="M3 17h36l-4 28H7z" fill="#d8392f"/><path d="M9 17h24l-3 9H12z" fill="#fff3dc"/>',
  guarana: '<path d="M8 8h26v32q0 6-6 6H14q-6 0-6-6z" fill="#1f8a4c"/><path d="M10 4h22l2 5H8z" fill="#cfd6dc"/><circle cx="21" cy="26" r="8" fill="#e2453b"/><circle cx="21" cy="26" r="3.4" fill="#1b1b1f"/><path d="M13 13v26" stroke="#5fc487" stroke-width="2.4" stroke-linecap="round"/>',
  suco: '<path d="M8 12h26l-3 30q0 4-4 4H15q-4 0-4-4z" fill="#ffb02e"/><path d="M8 12h26l-.6 6H8.6z" fill="#ffe1a3"/><path d="m22 14 6-13 6 2" fill="none" stroke="#e2453b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
};

const camada = (t, i, total) => CAMADAS[t === 'pao' ? (i === 0 && total !== 1 ? 'base' : 'topo') : t];
const vasilha = (t) => `<svg class="xt-lado" viewBox="0 0 42 48" fill="none" aria-hidden="true">${LADOS[t]}</svg>`;

// O lanche inteiro: o que já está no lugar aparece cheio; o que falta, apagado (o próximo pisca).
function lanche(pilha, feitos, folga = 0) {
  const alturas = pilha.map((t, i) => camada(t, i, pilha.length)[0]);
  const alto = alturas.reduce((a, b) => a + b, 0) + folga * pilha.length;
  let y = alto;
  const partes = pilha.map((t, i) => {
    y -= alturas[i] + (i ? folga : 0);
    return `<g data-k="${i}" class="${i < feitos ? '' : i === feitos ? 'vez' : 'falta'}" transform="translate(0 ${y.toFixed(1)})"><g>${camada(t, i, pilha.length)[1]}</g></g>`;
  });
  return `<svg class="xt-lanche" viewBox="0 -2 100 ${alto + 4}" aria-hidden="true">${partes.join('')}</svg>`;
}
const figura = (t) => (INGREDIENTES[t].lado ? vasilha(t) : `<svg class="xt-fig" viewBox="0 -2 100 ${camada(t, 1, 2)[0] + 4}" aria-hidden="true">${camada(t, 1, 2)[1]}</svg>`);
const MOTIVOS = { ninguem: 'Nenhum pedido espera isso agora. Os clientes não gostaram.', cheia: 'A chapa está cheia.', espera: 'Pronto, mas nenhum lanche chegou nessa camada ainda.' };
const TECLAS = 'qwer';
const DA_MAO = '1234567890-='; // na ordem do teclado; daí em diante, só no toque

export class XTudo {
  constructor(casa) {
    this.casa = casa;
    this.e = { fase: 'mesa', j: {}, pedidos: [], chapa: [null, null, null, null], dono: {}, vidas: 3, grana: 0, servidos: 0, combo: 0, recordes: [], fim: null };
    this.peca = el('<div class="xt-peca"></div>');
    this.painel = el(`<div class="xt">
      <div class="xt-placar"><span class="xt-vidas"></span><b class="xt-grana"></b><span class="xt-combo"></span><span class="xt-equipe"></span></div>
      <div class="xt-pedidos"></div>
      <div class="xt-chapa">${[...TECLAS].map((k, i) => `<button type="button" data-chapa="${i}"><span></span><i></i><kbd>${k.toUpperCase()}</kbd></button>`).join('')}</div>
      <div class="xt-mao"></div>
      <p class="xt-recado" role="status"></p>
      <div class="xt-capa"></div>
    </div>`);
    this.q = (s) => this.painel.querySelector(s);
    this.painel.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-chapa], [data-t]');
      this.noClique = false;
      if (!b || e.button) return;
      // Quando a cozinha não cabe na tela, o dedo também rola: aí só vale o toque completo.
      const caixa = this.painel.parentElement;
      if (e.pointerType === 'touch' && caixa && caixa.scrollHeight > caixa.clientHeight + 6) return void (this.noClique = true);
      e.preventDefault(); // responde ao toque, sem esperar soltar
      this.usar(b);
    });
    this.painel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.a) casa.jogar(b.dataset.a);
      else if (b && (!e.detail || this.noClique)) this.usar(b); // Enter ou espaço com o botão em foco
    });
    this.mostrar();
  }

  get jogando() {
    return this.e.fase === 'jogando';
  }

  get dentro() {
    return this.jogando && !!this.e.j[this.casa.eu()?.id];
  }

  get meus() {
    const eu = this.casa.eu()?.id;
    return Object.keys(this.e.dono).filter((t) => this.e.dono[t] === eu);
  }

  usar(b) {
    if (!this.dentro) return;
    if (b.dataset.chapa) this.casa.jogar('chapa', { i: Number(b.dataset.chapa) });
    else if (b.dataset.t) this.casa.jogar('por', { t: b.dataset.t });
    if (!semPressa()) b.animate([{ transform: 'scale(0.93)' }, { transform: 'none' }], 130);
  }

  resumo() {
    const { grana, recordes, pedidos } = this.e;
    if (this.jogando) return `R$ ${numero(grana)}, ${pedidos.length} ${pedidos.length === 1 ? 'pedido' : 'pedidos'}`;
    return recordes[0] ? `recorde: R$ ${numero(recordes[0].pontos)}` : '';
  }

  receber(msg) {
    const som = this.casa.som();
    const toca = this.casa.aberto() && this.dentro;
    if (msg.ev === 'pos' && toca) bip(som, 330, 0.07, { ate: 440, tipo: 'triangle', vol: 0.12 });
    else if (msg.ev === 'chegou' && toca) [1175, 1568].forEach((f, i) => bip(som, f, 0.18, { tipo: 'sine', vol: 0.07, atraso: i * 0.09 }));
    else if (msg.ev === 'foi') {
      if (toca) bip(som, 300, 0.4, { ate: 110, tipo: 'sawtooth', vol: 0.06 });
      this.avisar('Um cliente cansou de esperar.', true);
    } else if (msg.ev === 'errou') {
      if (toca) bip(som, 180, 0.12, { ate: 140, vol: 0.06 });
      this.avisar(MOTIVOS[msg.motivo] || '', true);
    } else if (msg.ev === 'pronto') {
      if (toca) [784, 988, 1319].forEach((f, i) => bip(som, f, 0.14, { tipo: 'triangle', vol: 0.1, atraso: i * 0.06 }));
      this.voa(msg);
      const nomes = (msg.novos || []).map((t) => INGREDIENTES[t].nome);
      if (nomes.length) this.avisar(`Entrou no cardápio: ${nomes.join(', ')}!`);
    }
    if (msg.estado) {
      const antes = this.e;
      this.e = msg.estado;
      if (this.recebeu && antes.fase === 'jogando' && this.e.fase === 'fim' && this.e.fim?.recorde) this.casa.festejar();
      if (this.recebeu && antes.fase !== 'jogando' && this.jogando && !this.dentro && !this.casa.aberto()) this.casa.aviso(`${Object.values(this.e.j)[0]?.nome || 'Alguém'} abriu a lanchonete.`, 'Ajudar');
      if (this.jogando && antes.fase !== 'jogando') this.avisar('');
      this.recebeu = true;
      this.mostrar();
    }
  }

  // O lanche pronto sai voando do cartão, com o quanto rendeu.
  voa({ id, ganho, combo }) {
    const c = this.q(`[data-pedido="${id}"]`);
    if (!c || !this.casa.aberto() || semPressa()) return;
    const [a, b] = [c.getBoundingClientRect(), this.painel.getBoundingClientRect()];
    const v = el(`<div class="xt-voa">+${ganho}${combo > 1 ? ` <small>${combo} seguidos</small>` : ''}</div>`);
    Object.assign(v.style, { left: `${a.left - b.left + a.width / 2}px`, top: `${a.top - b.top + a.height / 2}px` });
    this.painel.append(v);
    v.animate([{ transform: 'translate(-50%, -20%) scale(0.6)', opacity: 0 }, { transform: 'translate(-50%, -60%) scale(1.15)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%, -190%) scale(1)', opacity: 0 }], { duration: 1100, easing: 'ease-out' }).onfinish = () => v.remove();
  }

  avisar(texto, ruim = false) {
    const r = this.q('.xt-recado');
    r.textContent = texto;
    r.classList.toggle('ruim', ruim);
    clearTimeout(this.some);
    if (texto) this.some = setTimeout(() => (r.textContent = ''), 3200);
  }

  mostrar() {
    const { vidas, grana, combo, j, pedidos, chapa, dono } = this.e;
    this.painel.classList.toggle('parado', !this.jogando);
    this.painel.classList.toggle('de-fora', this.jogando && !this.dentro);
    this.q('.xt-vidas').innerHTML = [0, 1, 2].map((i) => `<i class="${i < vidas ? '' : 'foi'}">♥</i>`).join('');
    this.q('.xt-vidas').title = 'Clientes que ainda dá para perder';
    this.q('.xt-grana').textContent = `R$ ${numero(grana)}`;
    this.q('.xt-combo').textContent = combo > 1 ? `${combo} seguidos` : '';
    this.q('.xt-equipe').innerHTML = Object.entries(j).map(([id, x]) => `<i style="--c:${limpo(x.cor)}">${limpo(id === this.casa.eu()?.id ? 'Você' : x.nome)}</i>`).join('');

    const caixa = this.q('.xt-pedidos');
    for (const c of [...caixa.children]) if (!pedidos.some((p) => String(p.id) === c.dataset.pedido)) c.remove();
    for (const p of pedidos) {
      let c = this.q(`[data-pedido="${p.id}"]`);
      if (!c) {
        c = el(`<article class="xt-pedido" data-pedido="${p.id}" style="--c:${limpo(p.cor)}"><span class="xt-cara" aria-hidden="true"><svg viewBox="0 0 40 24"><circle cx="13" cy="10" r="2.6"/><circle cx="27" cy="10" r="2.6"/><path class="xt-boca" d="M13 17q7 6 14 0"/></svg></span><div class="xt-prato"></div><p></p><div class="xt-tempo"><i></i></div></article>`);
        caixa.append(c);
      }
      const chave = `${p.feitos}/${p.ladoOk}`;
      if (c.dataset.chave !== chave) {
        c.dataset.chave = chave;
        const novo = c.querySelector('.xt-prato');
        novo.innerHTML = lanche(p.pilha, p.feitos, 3) + (p.lado ? `<span class="xt-acomp${p.ladoOk ? '' : ' falta'}">${vasilha(p.lado)}</span>` : '');
        const t = p.pilha[p.feitos];
        c.querySelector('p').textContent = t ? INGREDIENTES[t].nome : INGREDIENTES[p.lado]?.nome || '';
        if (p.feitos && !semPressa()) novo.querySelector(`[data-k="${p.feitos - 1}"] > g`)?.animate([{ transform: 'translateY(-26px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.3,0,.6,1.4)' });
      }
    }

    this.painel.querySelectorAll('[data-chapa]').forEach((b, i) => {
      const x = chapa[i];
      const chave = x ? `${x.t}${x.desde}` : '';
      if (b.dataset.chave === chave) return;
      b.dataset.chave = chave;
      b.firstElementChild.innerHTML = x ? figura(x.t) : '';
      b.setAttribute('aria-label', x ? INGREDIENTES[x.t].nome : 'Lugar vazio na chapa');
      b.dataset.ponto = '';
    });

    const meus = this.meus;
    const outros = Object.keys(dono).filter((t) => !meus.includes(t));
    const botao = (t, i) => `<button type="button" data-t="${t}">${DA_MAO[i] ? `<kbd>${DA_MAO[i]}</kbd>` : ''}${figura(t)}<span>${INGREDIENTES[t].nome}</span>${INGREDIENTES[t].chapa ? '<em>vai na chapa</em>' : ''}</button>`;
    const dosOutros = outros.length ? `<p class="xt-outros">Peça para ${Object.entries(j).filter(([id]) => outros.some((t) => dono[t] === id)).map(([id, x]) => `<span style="--c:${limpo(x.cor)}"><b>${limpo(x.nome)}</b> ${outros.filter((t) => dono[t] === id).map((t) => INGREDIENTES[t].nome.toLowerCase()).join(', ')}</span>`).join('')}</p>` : '';
    const mao = `<div>${meus.map(botao).join('')}</div>${dosOutros}`;
    this.q('.xt-mao').classList.toggle('muitos', meus.length > 9);
    if (this.maoAtual !== mao) this.q('.xt-mao').innerHTML = this.maoAtual = mao;
    this.capa();
    this.mostrarPeca();
    this.casa.mudou();
  }

  capa() {
    const { fase, fim, recordes, j } = this.e;
    const capa = this.q('.xt-capa');
    capa.hidden = this.dentro;
    if (this.dentro) return;
    const lista = recordes.length
      ? `<div class="xt-recordes"><p class="section-title">Melhores noites</p><ol>${recordes.slice(0, 3).map((r) => `<li><span>${limpo(r.nome)}</span><b>R$ ${numero(r.pontos)}</b></li>`).join('')}</ol></div>`
      : '';
    const meio =
      fase === 'jogando'
        ? `<p><b>${limpo(juntar(Object.values(j).map((x) => x.nome)))}</b> na cozinha.</p>`
        : fase === 'fim'
          ? `<h3>${fim.recorde ? 'Recorde da casa!' : 'A lanchonete fechou.'}</h3><p>${fim.servidos} ${fim.servidos === 1 ? 'lanche' : 'lanches'}, <b>R$ ${numero(fim.grana)}</b></p>${fim.equipe.length > 1 ? `<p class="xt-equipe">${fim.equipe.map((x) => `<i style="--c:${limpo(x.cor)}">${limpo(x.nome)}: ${x.n}</i>`).join('')}</p>` : ''}`
          : '<p>Monte cada lanche na ordem do pedido, de baixo para cima. Carne, ovo e bacon passam pela chapa, e queimam. Com mais gente, os ingredientes se dividem: um precisa pedir para o outro.</p>';
    const cheia = Object.keys(j).length >= 4;
    capa.innerHTML = `<div class="xt-vitrine">${lanche(['pao', 'alface', 'carne', 'queijo', 'tomate', 'ovo', 'bacon', 'pao'], 8)}</div><div class="xt-texto">${meio}${lista}<button class="btn" type="button" data-a="entrar" ${fase === 'jogando' && cheia ? 'disabled' : ''}>${fase === 'jogando' ? (cheia ? 'A cozinha está cheia' : 'Entrar na cozinha') : fase === 'fim' ? 'Abrir de novo' : 'Abrir a lanchonete'}</button></div>`;
  }

  // Em cima da mesa: o lanche mais apressado, ou um x-tudo de enfeite.
  mostrarPeca() {
    const p = [...this.e.pedidos].sort((a, b) => a.ate - b.ate)[0];
    const chave = p ? `${p.id}/${p.feitos}/${p.ladoOk}` : 'enfeite';
    if (this.peca.dataset.chave === chave) return;
    this.peca.dataset.chave = chave;
    this.peca.innerHTML = p ? lanche(p.pilha, p.feitos, 1) : lanche(['pao', 'alface', 'carne', 'queijo', 'tomate', 'bacon', 'pao'], 7);
  }

  quadro() {
    if (!this.jogando || !this.casa.aberto()) return;
    const agora = this.casa.agora();
    for (const p of this.e.pedidos) {
      const c = this.q(`[data-pedido="${p.id}"]`);
      if (!c) continue;
      const k = Math.max(0, Math.min(1, (p.ate - agora) / (p.ate - p.chegou)));
      c.querySelector('.xt-tempo i').style.transform = `scaleX(${k})`;
      const humor = k > 0.5 ? 'bem' : k > 0.25 ? 'serio' : 'bravo';
      if (c.dataset.humor !== humor) {
        c.dataset.humor = humor;
        c.querySelector('.xt-boca').setAttribute('d', { bem: 'M13 17q7 6 14 0', serio: 'M13 18h14', bravo: 'M13 20q7-6 14 0' }[humor]);
      }
    }
    this.painel.querySelectorAll('[data-chapa]').forEach((b, i) => {
      const x = this.e.chapa[i];
      if (!x) return;
      const t = agora - x.desde;
      const ponto = t < CHAPA.pronto ? 'cru' : t < CHAPA.queima ? 'pronto' : 'queimou';
      b.style.setProperty('--p', ponto === 'cru' ? t / CHAPA.pronto : ponto === 'pronto' ? 1 - (t - CHAPA.pronto) / (CHAPA.queima - CHAPA.pronto) : 0);
      if (b.dataset.ponto === ponto) return;
      b.dataset.ponto = ponto;
      if (ponto === 'pronto' && this.dentro) bip(this.casa.som(), 988, 0.1, { tipo: 'sine', vol: 0.06 });
    });
  }

  tecla(e, desceu) {
    if (!this.dentro) return false;
    const k = e.key.toLowerCase();
    const i = TECLAS.indexOf(k);
    const b = i >= 0 ? this.q(`[data-chapa="${i}"]`) : DA_MAO.includes(k) ? this.q(`.xt-mao [data-t="${this.meus[DA_MAO.indexOf(k)]}"]`) : null;
    if (!b) return false;
    if (desceu && !e.repeat) this.usar(b);
    return true;
  }

  aoFechar() {
    if (!this.dentro || Object.keys(this.e.j).length < 2) return;
    this.casa.jogar('sair');
    this.casa.aviso('Você saiu da cozinha: os seus ingredientes ficaram com os outros.', 'Voltar');
  }

  aoSair() {
    if (this.dentro) this.casa.jogar('sair');
  }
}
