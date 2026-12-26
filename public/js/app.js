import { Ambiente } from './ambiente.js';
import { azulejo } from './azulejo.js';
import { CLIMAS, climaDaHora, pintarCasa } from './climas.js';
import { makeDraggable } from './drag.js';
import { explain } from './explain.js';
import { Fachada } from './fachada.js';
import { GuardaRoupa } from './guarda-roupa.js';
import { icon } from './icons.js';
import { Jogos } from './jogos/casa.js';
import { juntar, limpo } from './jogos/comum.js';
import { COMODOS, ENTRADA, JEITOS, JOGOS, cabem, comodoDe, indiceDe } from './jogos/regras.js';
import { MusicPlayer, playlistVideos } from './music.js';
import { SEM_MIC, motivoDoBloqueio, permissaoDoMicrofone, pintarAvisoDoMicrofone } from './microfone.js';
import { avisoDoNavegador, instalado, navegador } from './navegador.js';
import { RtcApi, SfuConnection } from './rtc.js';
import { EMOTES, Sala } from './sala.js';
import { compactWav } from './wav.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(`sala:${key}`);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(`sala:${key}`, JSON.stringify(value));
    } catch {
      // navegador sem armazenamento: só não lembra a preferência
    }
  },
};

const QUALITY = {
  '720p30': { width: 1280, height: 720, frameRate: 30, maxBitrate: 1_500_000, hint: 'detail' },
  '1080p30': { width: 1920, height: 1080, frameRate: 30, maxBitrate: 3_000_000, hint: 'detail' },
  '1080p60': { width: 1920, height: 1080, frameRate: 60, maxBitrate: 5_000_000, hint: 'motion' },
};
const SURFACE_NAMES = { monitor: 'Tela', window: 'Janela', browser: 'Aba' };
const QUOTA_MSG = 'O limite gratuito de vídeo deste mês acabou. A voz continua funcionando.';
const REBUILD_DELAYS = [0, 2000, 5000, 10000, 20000, 30000];
const SOUND_MAX_SECONDS = 180;
const SOUND_MAX_BYTES = 10 * 1024 * 1024; // o mesmo limite do servidor
const canShareScreen = !!navigator.mediaDevices?.getDisplayMedia;

const settings = {
  micId: store.get('micId', ''),
  camId: store.get('camId', ''),
  outId: store.get('outId', ''),
  noise: store.get('noise', true),
  quality: store.get('quality', '1080p30'),
  // Live de alguém da sala abre sozinha (dá para desligar em Configurações para gastar menos dados).
  autoWatch: store.get('autoWatch', true),
  clima: store.get('clima', 'auto'), // as cores para mim; numa sala de voz vale o clima que escolheram lá
  distancia: store.get('distancia', false), // na casa, quem está longe no cômodo chega mais baixo
  casaToda: store.get('casaToda', false), // na casa, ouvir também quem está nos outros cômodos
  dePerto: store.get('dePerto', true), // tela compartilhada na casa: a câmera chega perto do telão
  // o volume da Batucada, só para mim; o "jogosVol" é de quando a barra dela mexia no som de todos os jogos
  batucada: store.get('batucada', { vol: store.get('jogosVol', 60), mudo: false }),
  ambiente: store.get('ambiente', false),
  ambienteVol: store.get('ambienteVol', 45),
};

const state = {
  config: null,
  me: null,
  inRoom: false,
  leaving: false,
  participants: new Map(),
  streams: new Map(),
  account: null, // a conta logada: { id, email, name, admin }
  servers: new Map(),
  server: store.get('server', null), // servidor aberto na lista de canais
  channels: new Map(),
  musics: new Map(), // lugar (id da sala de voz ou, numa casa, "canal/cômodo") -> os vídeos dele
  sounds: [],
  music: null, // os vídeos da sala de voz em que estou
  usage: null,
  voice: null, // sala de voz em que estou
  comodo: null, // e em que cômodo, se ela for uma casa
  view: store.get('view', null), // canal de texto aberto no meio da tela
  micOn: store.get('joinMic', true),
  deafened: false,
  micBeforeDeafen: true,
  watching: new Set(),
  previewing: new Set(),
  pinned: [], // quadros fixados (p:<pessoa> e s:<tela>), na ordem em que aparecem
  tileOrder: null, // a ordem que a pessoa arrastou no palco (null = a de sempre: telas e depois quem chegou antes)
  dm: false, // vendo as conversas privadas (em vez de um servidor)
  videoOnStage: false, // o vídeo do YouTube virou um quadro do palco
  videoNoPainel: false, // na casa, o vídeo passa na tela do cômodo; aqui a pessoa pediu para ver no painel
  dmView: null, // a conversa privada aberta
  tab: 'people',
  unread: 0,
  expanded: null,
  clockOffset: 0,
};

// O que eu estou transmitindo. Cada entrada: { id, kind, label, stream, items: [{ track, trackName, encodings }], mids, senders }
const local = { mic: null, camera: null, screens: new Map(), facing: 'user', multipleCams: false };
// O que eu estou recebendo, por id da transmissão.
const subs = new Map();
const retries = new Map();
const tiles = new Map();
const meters = new Map();
const clockSamples = [];
const usageSeen = new Map();
const recentErrors = new Map();
const rebuildAttempts = { sender: 0, receiver: 0 };

let ws = null;
let api = null;
let sender = null;
let receiver = null;
let music = null;
let joinInfo = null;
let reconnectDelay = 1000;
let reconnectTimer = null;
let heardAt = 0; // última mensagem do servidor
let askedAt = 0; // ping que ainda não teve resposta
let screenCount = 0;
let presenceTimer = null;
let audioCtx = null;
let micStarting = false;
let micSince = 0; // quando a tentativa atual de abrir o microfone começou
let micTry = 0; // cada tentativa tem um número: uma nova vale mais que a antiga, que pode nunca ter resposta
let micRuim = null; // por que ninguém me ouve com o microfone ligado (as chaves de SEM_MIC), ou null
let camStarting = false;
let audioUnlockShown = false;
let quotaWarned = false;
let usagePc = null;
let textChat = null;
let voiceChat = null;
let authReady = Promise.resolve();
let sala = null;
let jogos = null;
let fachada = null;
let entrouPeloFormulario = false;
const ambiente = new Ambiente(() => {
  unlockAudio();
  return audioCtx;
});
ambiente.volume = settings.ambienteVol / 100;

const serverNow = () => Date.now() + state.clockOffset;
const randomId = () => Math.random().toString(36).slice(2, 10);

// ---------- entrada ----------

async function init() {
  for (const el of $$('[data-icon]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
  pintarCasa(climaMeu());
  fachada = new Fachada($('#fachada'));
  setupInstall();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

  $('#join-email').value = store.get('email', '');
  $('#join-mic').checked = state.micOn;
  $('#join-cam').checked = store.get('joinCam', false);
  $('#join-form').addEventListener('submit', onJoinSubmit);
  bindAuthUi();
  bindRoomUi();

  try {
    state.config = await fetch('/api/config').then((r) => r.json());
  } catch {
    state.config = { realtimeReady: false, iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] };
  }
  $('#join-warning').hidden = state.config.realtimeReady;
  // Sem WebRTC ou sem acesso ao microfone (navegador de dentro de outro app, página sem https): só chat e vídeos.
  if (!navegador.chamadas) state.config.realtimeReady = false;
  warmUpCalls();
  setAuthMode(store.get('email', '') ? 'login' : 'register');
  // Quem já está logado só passa pela fachada; o formulário espera a resposta para não piscar.
  setTimeout(() => $('#join').classList.remove('esperando'), 2500);
  refreshPresence();
  presenceTimer = setInterval(refreshPresence, 10000);
  // Link de convite (#convite=CODIGO): guarda o código para entrar no servidor depois do login.
  const invite = /^#convite=([\w-]+)$/.exec(location.hash);
  if (invite) {
    history.replaceState(null, '', location.pathname + location.search);
    store.set('invite', invite[1]);
  }
  showInvite();
  // Links dos e-mails: #confirmar=TOKEN (ativa a conta e já entra) e #senha=TOKEN (escolher senha nova).
  const link = /^#(confirmar|senha)=([\w-]+)$/.exec(location.hash);
  if (link) {
    history.replaceState(null, '', location.pathname + location.search);
    $('#join').classList.remove('esperando');
    return openEmailLink(link[1], link[2]);
  }
  const visit = /^#visita=([\w-]+)$/.exec(location.hash);
  if (visit) visitCode = visit[1];
  $('.join-head').after(...[browserNotice()].filter(Boolean));
  const signup = location.hash === '#conta';
  if (visit || signup) history.replaceState(null, '', location.pathname + location.search);
  // Já entrou neste aparelho antes: vai direto para a sala.
  state.account = await fetch('/api/auth/me').then((r) => r.json()).catch(() => null);
  if (state.account && !(signup && state.account.guest)) return enterWithAccount();
  $('#join').classList.remove('esperando');
  if (signup && state.account) {
    setAuthMode('register');
    $('#join-name').value = state.account.name;
    $('#join-sub').textContent = 'Falta só um e-mail e uma senha. Você continua no mesmo servidor.';
    return $('#join-email').focus();
  }
  if (visit) return openVisit(visit[1]);
  (store.get('email', '') ? $('#join-pass') : $('#join-name')).focus();
}

// ---------- conta ----------

const AUTH_MODES = {
  login: { title: 'Entrar', sub: 'Que bom te ver de novo.', button: 'Entrar', busy: 'Entrando…', ask: 'Ainda não tem conta?', to: 'register', link: 'Criar conta' },
  register: { title: 'Criar conta', sub: 'Leva um minuto. Depois é só confirmar o e-mail.', button: 'Criar conta', busy: 'Criando a conta…', ask: 'Já tem conta?', to: 'login', link: 'Entrar' },
  forgot: { title: 'Esqueci minha senha', sub: 'Mandamos um link para você escolher uma senha nova.', button: 'Mandar o link', busy: 'Mandando…', ask: 'Lembrou?', to: 'login', link: 'Voltar para entrar' },
  reset: { title: 'Senha nova', sub: 'Escolha a senha nova da sua conta.', button: 'Salvar e entrar', busy: 'Salvando…', ask: '', to: 'login', link: 'Voltar para entrar' },
  sent: { title: 'Veja seu e-mail', sub: '', button: '', busy: '', ask: '', to: 'login', link: 'Voltar para entrar' },
  visit: { title: 'Pode entrar', sub: '', button: 'Entrar como visita', busy: 'Abrindo a porta…', ask: 'Já tem conta?', to: 'login', link: 'Entrar com ela' },
};

let authMode = 'login';
let resetToken = null; // do link de "Esqueci minha senha"
let visitCode = null; // do link do passe de visita
let pendingEmail = null; // cadastro esperando a confirmação, para "Mandar o e-mail de novo"

function setAuthMode(mode, sentText) {
  authMode = mode;
  const m = AUTH_MODES[mode];
  $('#join-title').textContent = m.title;
  $('#join-sub').textContent = m.sub;
  $('#join-sub').hidden = !m.sub;
  $('#field-name').hidden = mode !== 'register' && mode !== 'visit';
  $('#field-email').hidden = !['login', 'register', 'forgot'].includes(mode);
  $('#field-pass').hidden = !['login', 'register', 'reset'].includes(mode);
  $('#forgot-link').hidden = mode !== 'login';
  $('#join-prefs').hidden = !['login', 'register', 'visit'].includes(mode);
  $('#join-sent').hidden = mode !== 'sent';
  $('#join-btn').hidden = mode === 'sent';
  $('#join-name').required = !$('#field-name').hidden;
  $('#join-email').required = !$('#field-email').hidden;
  $('#join-pass').required = !$('#field-pass').hidden;
  $('#join-pass-label').textContent = mode === 'reset' ? 'Senha nova' : 'Senha';
  $('#join-pass').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $('#join-pass').minLength = mode === 'login' ? 0 : 6;
  if (sentText) $('#join-sent-text').textContent = sentText;
  $('#resend-btn').hidden = !pendingEmail;
  $('#join-switch-text').textContent = m.ask;
  $('#switch-btn').textContent = m.link;
  $('#switch-btn').dataset.mode = m.to;
  showJoinError('');
  setJoinBusy(false);
  lightMyWindow();
}

// A janela de quem está entrando acende conforme o formulário fica pronto.
function lightMyWindow() {
  const fields = ['#join-name', '#join-email', '#join-pass'].map((s) => $(s)).filter((el) => el.required);
  const done = fields.filter((el) => el.value.trim() && el.checkValidity()).length;
  const typing = fields.some((el) => el.value.trim());
  fachada?.minha(fields.length ? Math.max(done / fields.length, typing ? 0.25 : 0) : 0);
}

// A primeira conexão de chamada liga o WebRTC inteiro do navegador e chega a travar a página por mais de 1 s.
// Feita aqui, com a página parada, ela não pesa no clique de entrar na sala de voz.
function warmUpCalls() {
  if (!state.config.realtimeReady) return;
  const warm = () => new RTCPeerConnection().close();
  if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 1500 });
  else setTimeout(warm, 600);
}

// Aviso de navegador que não é o recomendado, com o link certo para abrir no Chrome ou no Brave.
function browserNotice() {
  return avisoDoNavegador({
    store,
    copiar: (link) => copyLink(link, 'Link da sala'),
    link: () => {
      const invite = store.get('invite', null);
      if (!state.inRoom && visitCode) return passLink(visitCode);
      return invite && !state.inRoom ? `${location.origin}/convite/${invite}` : `${location.origin}/`;
    },
  });
}

// Passe de visita: só um nome e a porta abre.
async function openVisit(code) {
  setJoinBusy(true);
  try {
    const res = await fetch(`/api/visit/${encodeURIComponent(code)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.errorDescription);
    setAuthMode('visit');
    $('#join-sub').textContent = `${data.by} te chamou para ${data.name}. Diga seu nome e entre, sem criar conta. O passe vale ${untilText(data.exp)}.`;
    $('#join-sub').hidden = false;
    $('#join-invite').hidden = true;
  } catch (err) {
    visitCode = null;
    setAuthMode('login');
    showJoinError(err.message || 'Não deu para abrir o passe agora.');
  }
  $('#join-name').focus();
}

// "até 23:40", "até amanhã às 06:00", "até 24/12 às 18:00".
function untilText(ts) {
  const d = new Date(ts);
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((new Date(ts).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  if (days <= 0) return `até ${time}`;
  if (days === 1) return `até amanhã às ${time}`;
  return `até ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${time}`;
}

async function authApi(action, body) {
  let res;
  try {
    res = await fetch(`/api/auth/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('Sem conexão com o servidor.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.errorDescription || `Erro ${res.status}`);
  return data;
}

function bindAuthUi() {
  $('#switch-btn').addEventListener('click', (e) => setAuthMode(e.currentTarget.dataset.mode));
  $('#forgot-link').addEventListener('click', () => setAuthMode('forgot'));
  $('#join-form').addEventListener('input', lightMyWindow);
  $('#pass-toggle').addEventListener('click', () => {
    const show = $('#join-pass').type === 'password';
    $('#join-pass').type = show ? 'text' : 'password';
    $('#pass-toggle').classList.toggle('on', show);
    $('#pass-toggle').setAttribute('aria-label', show ? 'Esconder a senha' : 'Mostrar a senha');
  });
  $('#resend-btn').addEventListener('click', async () => {
    if (!pendingEmail) return;
    $('#resend-btn').disabled = true;
    await authApi('resend', { email: pendingEmail }).catch(() => {});
    $('#join-sent-text').textContent = `Mandamos de novo para ${pendingEmail}. Veja também a caixa de spam.`;
    setTimeout(() => ($('#resend-btn').disabled = false), 30_000);
  });
}

async function onJoinSubmit(event) {
  event.preventDefault();
  if (authMode === 'sent') return;
  state.micOn = $('#join-mic').checked;
  store.set('joinMic', state.micOn);
  store.set('joinCam', $('#join-cam').checked);
  const email = $('#join-email').value.trim();
  const password = $('#join-pass').value;
  const body = {
    login: { email, password },
    register: { email, password, name: $('#join-name').value.trim(), invite: store.get('invite', null) },
    forgot: { email },
    reset: { token: resetToken, password },
    visit: { code: visitCode, name: $('#join-name').value.trim() },
  }[authMode];
  setJoinBusy(true);
  showJoinError('');
  let data;
  try {
    data = await authApi(authMode, body);
  } catch (err) {
    setJoinBusy(false);
    return showJoinError(err.message);
  }
  if (email && authMode !== 'visit') store.set('email', email);
  if (authMode === 'register') {
    pendingEmail = email;
    return setAuthMode('sent', `Falta um passo: abra o link que mandamos para ${email} para criar a conta (veja também o spam; ele vale por 24 horas). Digitou o e-mail errado? É só se cadastrar de novo com o certo.`);
  }
  if (authMode === 'forgot') {
    pendingEmail = null;
    return setAuthMode('sent', `Se existir uma conta com ${email}, chegou um link para trocar a senha. Ele vale por 1 hora (veja também o spam).`);
  }
  // Entrou (com a senha ou com a senha nova): segue para a sala.
  state.account = data;
  resetToken = null;
  $('#join-pass').value = '';
  entrouPeloFormulario = true;
  unlockAudio();
  enterWithAccount();
}

async function openEmailLink(kind, token) {
  if (kind === 'senha') {
    resetToken = token;
    setAuthMode('reset');
    return $('#join-pass').focus();
  }
  setAuthMode('login');
  setJoinBusy(true);
  try {
    state.account = await authApi('verify', { token });
  } catch (err) {
    setJoinBusy(false);
    return showJoinError(err.message);
  }
  store.set('email', state.account.email);
  toast(state.account.host ? 'E-mail confirmado. Você é o host da sala!' : 'E-mail confirmado. Bem-vindo à sala!');
  enterWithAccount();
}

function enterWithAccount() {
  joinInfo = { startCam: store.get('joinCam', false) };
  setJoinBusy(true);
  connect();
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
  leave();
}

// Quem chegou por um link de convite vê para qual servidor foi chamado.
async function showInvite() {
  const code = store.get('invite', null);
  $('#join-invite').hidden = true;
  if (!code) return;
  try {
    const res = await fetch(`/api/invite/${encodeURIComponent(code)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.errorDescription);
    $('#join-invite-text').textContent = `Você foi convidado para ${data.name}. Entre ou crie sua conta para participar.`;
  } catch (err) {
    $('#join-invite-text').textContent = err.message || 'Não deu para abrir o convite agora.';
  }
  $('#join-invite').hidden = false;
}

async function refreshPresence() {
  if (state.inRoom) return;
  try {
    const p = await fetch('/api/presence').then((r) => r.json());
    let text = 'Ninguém em casa agora. Seja a primeira luz.';
    if (p.count) text = `${p.count} ${p.count === 1 ? 'pessoa' : 'pessoas'} online agora`;
    $('#presence').textContent = text;
    fachada?.acender(p.count);
    $('.presence').classList.toggle('empty', !p.count);
  } catch {
    $('#presence').textContent = 'Servidor fora do ar';
  }
}


function setJoinBusy(busy) {
  $('#join-btn').disabled = busy;
  const m = AUTH_MODES[authMode];
  $('#join-btn').textContent = busy ? m.busy || 'Entrando…' : m.button;
}

function showJoinError(text) {
  $('#join-error').textContent = text;
}

// ---------- WebSocket ----------

function connect() {
  clearTimeout(reconnectTimer);
  if (ws) {
    const old = ws;
    ws = null;
    old.close();
  }
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws = socket;
  askedAt = 0;
  socket.addEventListener('open', () => {
    reconnectDelay = 1000;
    send({
      type: 'join',
      micOn: state.micOn,
      deafened: state.deafened,
      casaToda: settings.casaToda,
      resume: state.me,
      version: state.config?.version,
      browser: navegador.nome, // o endereço do navegador é igual no Chrome e no Brave
    });
    for (let i = 0; i < 3; i++) setTimeout(ping, i * 400);
  });
  socket.addEventListener('message', (event) => {
    if (ws !== socket) return;
    heardAt = Date.now();
    askedAt = 0;
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    onMessage(msg);
  });
  socket.addEventListener('close', () => {
    if (ws !== socket || state.leaving) return;
    if (!state.inRoom) {
      setJoinBusy(false);
      if (!$('#join-error').textContent) showJoinError('Não foi possível conectar ao servidor.');
      return;
    }
    $('#banner').hidden = false;
    reconnectTimer = setTimeout(connect, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, 10000);
  });
}

function send(msg) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function onMessage(msg) {
  switch (msg.type) {
    case 'welcome':
      return onWelcome(msg);
    case 'error':
      // Login expirado ou trocado: volta para a tela de entrar.
      if (msg.code === 'auth' && state.inRoom) {
        state.leaving = true;
        return location.reload();
      }
      if (msg.code === 'auth') {
        state.account = null;
        $('#join').classList.remove('esperando');
        setAuthMode('login');
      }
      if (!state.inRoom) {
        setJoinBusy(false);
        showJoinError(msg.message);
      } else toast(msg.message);
      return;
    case 'logout':
      state.leaving = true;
      toast(msg.text, { timeout: 15000 });
      return setTimeout(() => location.reload(), 3000);
    case 'directory':
      return onDirectory(msg);
    case 'account':
      return onAccount(msg.account, msg.by);
    case 'server:joined':
      return onServerJoined(msg);
    case 'dm:opened':
      return onDmOpened(msg.id);
    case 'invite:error':
      store.set('invite', null);
      $('#no-servers-error').textContent = msg.text;
      if (state.servers.size) toast(msg.text);
      return;
    case 'pong':
      return onPong(msg);
    case 'notice':
      return toast(msg.text);
    case 'participant:joined':
      state.participants.set(msg.participant.id, msg.participant);
      return renderAll();
    case 'participant:updated': {
      const p = msg.participant;
      const prev = state.participants.get(p.id);
      // A minha sala de voz quem decide é este app (o aviso do servidor pode chegar atrasado).
      if (p.id === state.me?.id) {
        const emDia = p.voice === state.voice && (p.comodo || null) === state.comodo;
        Object.assign(p, { voice: state.voice, comodo: state.comodo, connecting: voiceConn.sent, mic: micRuim, pos: prev?.pos || (emDia ? p.pos : null) });
      } else if (state.voice && lugarDe(prev) !== lugarDe(p)) {
        if (lugarDe(p) === meuLugar()) sound('join');
        else if (lugarDe(prev) === meuLugar()) sound('leave');
        else if (p.voice === state.voice && prev?.voice !== p.voice) {
          // Chegou na casa, mas em outro cômodo: daqui não daria para ouvir.
          sound('campainha');
          toast(`${p.name} chegou na casa (${comodoDe(p.comodo)?.nome}).`, { action: 'Ir lá', onAction: () => mudarComodo(p.comodo), timeout: 9000 });
        }
      }
      state.participants.set(p.id, p);
      jogos?.gente();
      if (prev && (prev.name !== p.name || prev.comodo !== p.comodo)) applyVolumes();
      if (prev && p.casaToda && !prev.casaToda && p.id !== state.me?.id && p.voice === state.voice && state.comodo) toast(`${p.name} está ouvindo a casa toda.`, { timeout: 4000 });
      reconcile();
      return renderAll();
    }
    case 'space:pos': {
      const p = state.participants.get(msg.id);
      if (!p) return;
      p.pos = msg.pos;
      return sala?.sincronizar();
    }
    case 'emote':
      return sala?.emote(msg.id, msg.e);
    case 'jogo':
      return jogos?.receber(msg);
    case 'casa:chamado':
      if (!state.comodo || msg.comodo === state.comodo) return;
      sound('campainha');
      return toast(`${msg.by} está te chamando: ${comodoDe(msg.comodo)?.nome}.`, { action: 'Ir lá', onAction: () => mudarComodo(msg.comodo), timeout: 12_000 });
    case 'speaking': {
      const p = state.participants.get(msg.id);
      if (p) p.speaking = msg.on;
      return;
    }
    case 'typing':
      return onTyping(msg);
    case 'room:clima':
      return toast(msg.clima ? `${msg.by} mudou o clima para ${CLIMAS[msg.clima]?.nome}.` : `${msg.by} deixou o clima seguir o relógio.`, { timeout: 3500 });
    case 'chat:reactions':
      return onChatReactions(msg);
    case 'pass:created':
      return copyPass(msg.code);
    case 'participant:left': {
      const gone = state.participants.get(msg.id);
      if (state.voice && lugarDe(gone) === meuLugar()) sound('leave');
      state.participants.delete(msg.id);
      jogos?.gente();
      for (const s of [...state.streams.values()]) if (s.ownerId === msg.id) state.streams.delete(s.id);
      reconcile();
      return renderAll();
    }
    case 'voice:ended':
      leaveVoice({ notify: false });
      return toast(msg.text);
    case 'channel:added':
      state.channels.set(msg.channel.id, msg.channel);
      if (msg.by === state.me?.id && msg.channel.kind === 'text') return openChannel(msg.channel.id);
      return renderChannels();
    case 'channel:updated':
      state.channels.set(msg.channel.id, msg.channel);
      if (msg.channel.id === state.voice) conferirModelo();
      return renderAll();
    case 'channel:removed':
      return onChannelRemoved(msg.id);
    case 'channel:order':
      msg.ids.forEach((id, i) => {
        const ch = state.channels.get(id);
        if (ch) ch.position = i;
      });
      return renderChannels();
    case 'voice:moved': {
      const ch = state.channels.get(msg.channelId);
      if (!ch || !state.voice || state.voice === ch.id) return;
      // Quem estava olhando a sala de voz passa a ver a nova; quem estava num chat de texto continua nele.
      joinVoice(ch.id, { show: state.view === state.voice });
      return toast(`${msg.by} te moveu para ${ch.name}.`);
    }
    case 'chat:history':
      return onHistory(msg);
    case 'chat:deleted':
      return onChatDeleted(msg);
    case 'chat:cleared':
      return onChatCleared(msg);
    case 'stream:added':
      return onStreamAdded(msg.stream);
    case 'stream:removed':
      state.streams.delete(msg.id);
      state.watching.delete(msg.id);
      tirarAviso(`live:${msg.id}`);
      reconcile();
      renderAll();
      if (state.comodo) syncMusic(); // o telão ficou livre: o vídeo do cômodo volta para ele
      return;
    case 'chat':
      return onChatMessage(msg.message);
    case 'music':
      return onMusic(msg.channelId, msg.music);
    case 'usage':
      return onUsage(msg.usage);
    case 'republish':
      return onRepublishRequest();
    case 'sound:play': {
      const sound = state.sounds.find((s) => s.id === msg.id);
      return sound && playSound(sound, msg.by);
    }
    case 'sound:stop':
      if (!soundsPlaying.size) return;
      stopSounds();
      return toast(`${msg.by} parou os sons.`, { timeout: 3000 });
    case 'sound:added':
      state.sounds.push(msg.sound);
      return renderSoundpad();
    case 'sound:removed':
      state.sounds = state.sounds.filter((s) => s.id !== msg.id);
      return renderSoundpad();
  }
}

function onWelcome(msg) {
  const previousId = state.me?.id;
  state.me = msg.you;
  $('#banner').hidden = true;
  if (msg.version && state.config?.version && msg.version !== state.config.version && !state.updateOffered) {
    state.updateOffered = true;
    toast('Saiu uma versão nova do app.', { action: 'Atualizar', onAction: () => location.reload(), timeout: 10 * 60_000 });
  }
  state.participants = new Map(msg.state.participants.map((p) => [p.id, p]));
  state.streams = new Map(msg.state.streams.map((s) => [s.id, s]));
  state.account = accountOf({ ...msg.you, id: msg.you.userId });
  state.servers = new Map(msg.state.servers.map((s) => [s.id, s]));
  if (state.account.muted) state.micOn = false;
  // Chegou por um link de convite: entra no servidor agora que já está logado.
  const invite = store.get('invite', null);
  if (invite) send({ type: 'server:join', code: invite });
  state.channels = new Map(msg.state.channels.map((c) => [c.id, c]));
  state.musics = new Map(Object.entries(msg.state.musics));
  state.sounds = msg.state.sounds;
  // As imagens do chat precisam desse cookie; o histórico só é pedido depois dele.
  authReady = refreshAuthCookie();
  chats.clear();
  for (const view of chatViews) view.channelId = null;
  for (const id of state.watching) if (!state.streams.has(id)) state.watching.delete(id);

  if (!state.inRoom) enterRoom();
  else if (state.voice && !state.channels.has(state.voice)) leaveVoice({ notify: false });
  else {
    // Voltou depois de uma queda (ou o servidor reiniciou e esqueceu a gente). O que foi feito enquanto o
    // socket estava fora não chegou lá: acerta a sala de voz e o que está no ar com o que vale aqui.
    const la = state.participants.get(state.me.id);
    conferirModelo();
    if ((la?.voice || null) !== (state.voice || null)) send({ type: 'voice:join', channelId: state.voice || null, comodo: state.comodo, again: true });
    else if (state.comodo && la.comodo !== state.comodo) send({ type: 'casa:comodo', comodo: state.comodo });
    else if (state.comodo) send({ type: 'casa:ver' }); // o jogo andou enquanto eu estava fora
    if (previousId !== state.me.id && local.mic) {
      detachMeter(previousId);
      attachMeter(state.me.id, local.mic.stream);
    }
    for (const s of state.streams.values()) {
      if (s.ownerId === state.me.id && !localEntries().some((e) => e.id === s.id && !e.parked)) send({ type: 'stream:unpublish', id: s.id });
    }
    for (const entry of localEntries()) if (entry.live && !entry.parked && !isAnnounced(entry)) announce(entry);
    if (state.voice && micRuim) send({ type: 'voice:status', connecting: voiceConn.sent, mic: micRuim });
  }
  const me = state.participants.get(state.me.id);
  if (me) Object.assign(me, { voice: state.voice, comodo: state.comodo });
  onUsage(msg.state.usage);
  syncMusic();
  renderSoundpad();
  renderAll();
  reconcile();
}

function onStreamAdded(stream) {
  const isNew = !state.streams.has(stream.id);
  state.streams.set(stream.id, stream);
  if (isNew && stream.kind === 'screen' && stream.ownerId !== state.me.id && inMyVoice(stream.ownerId)) {
    const owner = state.participants.get(stream.ownerId)?.name || 'Alguém';
    if (settings.autoWatch && !state.comodo) {
      state.watching.add(stream.id);
      toast(`${owner} começou uma live (${stream.label}).`);
    } else {
      // Na casa ninguém é puxado para a tela: o botão fica em cima do boneco de quem transmite.
      toast(`${owner} começou uma live (${stream.label}).`, { action: 'Assistir', onAction: () => (state.comodo ? abrirTelao(stream.id) : watch(stream.id)), timeout: 8000, chave: `live:${stream.id}` });
    }
  }
  reconcile();
  renderAll();
}

function ping() {
  const now = Date.now();
  // Trocou de rede ou o computador dormiu: o socket parece aberto, mas ninguém responde. Abre outro.
  if (askedAt && now - askedAt > 25_000 && heardAt < askedAt) {
    if (state.inRoom) $('#banner').hidden = false;
    return connect();
  }
  if (!askedAt) askedAt = now;
  send({ type: 'ping', t0: now });
}

function onPong({ t0, ts }) {
  const rtt = Date.now() - t0;
  clockSamples.push({ rtt, offset: ts - (t0 + rtt / 2) });
  if (clockSamples.length > 8) clockSamples.shift();
  state.clockOffset = clockSamples.reduce((best, s) => (s.rtt < best.rtt ? s : best)).offset;
}

// ---------- sala ----------

// Entrar é passar pela sua janela da fachada: a sala já está pronta atrás dela.
async function goInside() {
  const join = $('#join');
  join.classList.add('saindo');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  if (entrouPeloFormulario) await Promise.race([fachada.entrar(), wait(1300)]);
  join.classList.add('sumindo');
  await wait(380);
  join.hidden = true;
  $('#fachada').replaceChildren(); // a cidade lá fora não precisa continuar animando
}

function enterRoom() {
  state.inRoom = true;
  clearInterval(presenceTimer);
  goInside();
  $('#room').hidden = false;
  criarSala();
  textChat = makeChatView($('#text-chat'));
  voiceChat = makeChatView($('#voice-chat'));
  setTab(state.tab);

  api = new RtcApi(() => `${state.me.id}:${state.me.token}`);
  sender = makeConnection('sender');
  receiver = makeConnection('receiver');

  music = new MusicPlayer($('#yt-player'), { send, now: serverNow, onTick: renderMusicProgress });
  music.setSilenced(state.deafened);
  $('#music-volume').value = music.volume;
  music.init().catch(() => toast('Não foi possível carregar o player do YouTube.'));

  setInterval(ping, 15000);
  setInterval(reportUsage, 15000);
  setInterval(checkHealth, 3000);
  setInterval(updateSpeaking, 100);
  setInterval(tickConnect, 250);
  setInterval(renderClima, 60_000); // o clima automático muda com a hora
  requestAnimationFrame(syncVideoBox);
  const stageObserver = new ResizeObserver(layoutGrid);
  stageObserver.observe($('#grid'));
  stageObserver.observe($('#focus'));
  bindStageDrag();

  // Entra na sala sem estar em nenhuma sala de voz; o microfone liga ao clicar numa.
  if (!state.config.realtimeReady) {
    state.micOn = false;
    sendState();
    if (navegador.chamadas) toast(NO_CALLS, { timeout: 8000 });
  }
}

const NO_CALLS = navegador.chamadas ? 'Voz e vídeo ainda não foram configurados no servidor.' : 'Este navegador não faz chamadas. Abra a sala no Chrome ou no Brave.';

// ---------- salas de voz ----------

// ---------- conectando a voz ----------
// Ao entrar numa sala de voz (ou quando a conexão é refeita), um checklist mostra o que já
// funciona. Ele é calculado do estado real: assinaturas que chegaram, microfone no ar e a
// conexão de envio pronta. Os outros veem três pontinhos até eu poder ouvir e falar.

const CONNECT_SHOW_MS = 300; // pronto antes disso: o painel nem aparece
const CONNECT_GIVEUP_MS = 30_000; // depois disso os outros param de ver "conectando" (os erros já viram aviso)
const voiceConn = { since: 0, label: '', shown: false, dismissed: false, doneTimer: null, sent: false, micError: '' };

function voiceLog(step) {
  if (voiceConn.since) console.info(`[voz] ${step} em ${Math.round(performance.now() - voiceConn.since)} ms`);
}

function startConnect(label) {
  if (!state.config?.realtimeReady || !state.voice) return;
  clearTimeout(voiceConn.doneTimer);
  Object.assign(voiceConn, { since: performance.now(), label, dismissed: false, doneTimer: null });
  if (label !== 'Reconectando…') voiceConn.micError = '';
  tickConnect();
}

// Cada etapa: 'ok', 'wait' (pulsando), 'off' (não se aplica agora) ou 'error'.
function voiceSteps() {
  if (!state.voice || !state.config?.realtimeReady) return null;
  const wanted = wantedStreams();
  const arrived = (list) => (list.every((s) => subs.get(s.id)?.status === 'ok') ? 'ok' : 'wait');
  const hearing = wanted.filter((s) => s.kind === 'mic');
  const seeing = wanted.filter((s) => s.kind !== 'mic');
  const retrying = (list) => (list.some((s) => subs.get(s.id)?.status === 'error') ? 'tentando de novo' : '');
  let talk = 'wait';
  let talkNote = '';
  if (state.account?.muted) [talk, talkNote] = ['off', 'mutado por um admin'];
  else if (voiceConn.micError) [talk, talkNote] = ['error', voiceConn.micError];
  else if (!state.micOn) [talk, talkNote] = ['off', 'microfone desligado'];
  else if (local.mic?.live) talk = 'ok';
  const sending = localEntries().length || micStarting || camStarting;
  const cam = sender?.ready ? 'ok' : sending ? 'wait' : 'off';
  return [
    { id: 'listen', label: 'Ouvir', state: arrived(hearing), note: retrying(hearing) },
    { id: 'watch', label: 'Ver câmeras e telas', state: arrived(seeing), note: retrying(seeing) },
    { id: 'cam', label: 'Ligar a câmera', state: cam, note: cam === 'off' ? 'conecta quando você ligar' : '' },
    { id: 'talk', label: 'Falar', state: talk, note: talkNote },
  ];
}

const DOTS = '<span class="dots" title="Conectando a voz…"><i></i><i></i><i></i></span>';

const STEP_MARK = {
  ok: () => icon('check'),
  wait: () => '<span class="dots"><i></i><i></i><i></i></span>',
  off: () => icon('minus'),
  error: () => icon('x'),
};

function tickConnect() {
  conferirMic();
  const steps = voiceConn.since ? voiceSteps() : null;
  const elapsed = performance.now() - voiceConn.since;
  const waiting = !!steps?.some((st) => st.state === 'wait');
  const failed = !!steps?.some((st) => st.state === 'error');
  // Para os outros: ainda não consigo falar (o microfone está ligado, mas não chegou ao ar).
  const connecting = !!steps && elapsed < CONNECT_GIVEUP_MS && !micRuim && steps.some((st) => st.id === 'talk' && st.state === 'wait');
  setConnecting(connecting);

  const panel = $('#connect-panel');
  if (!steps) {
    voiceConn.since = 0;
    voiceConn.shown = false;
    panel.hidden = true;
    return;
  }
  if (!waiting && !failed) {
    // Tudo pronto: quem viu o painel vê o "pronto" por um instante.
    voiceConn.since = 0;
    if (voiceConn.shown && !panel.hidden) {
      renderConnectPanel('Tudo pronto', steps, false);
      clearTimeout(voiceConn.doneTimer);
      voiceConn.doneTimer = setTimeout(() => {
        if (!voiceConn.since) panel.hidden = true;
      }, 1000);
    } else {
      panel.hidden = true;
    }
    voiceConn.shown = false;
    return;
  }
  if (voiceConn.dismissed || (elapsed < CONNECT_SHOW_MS && !failed)) return;
  voiceConn.shown = true;
  renderConnectPanel(waiting ? voiceConn.label : 'Nem tudo conectou', steps, failed);
}

function renderConnectPanel(title, steps, failed) {
  $('#connect-title').textContent = title;
  $('#connect-steps').replaceChildren(
    ...steps.map((st) => {
      const li = document.createElement('li');
      li.className = st.state;
      li.innerHTML = `<span class="mark">${STEP_MARK[st.state]()}</span><span><span class="label"></span> <span class="note"></span></span>`;
      $('.label', li).textContent = st.label;
      $('.note', li).textContent = st.note ? `(${st.note})` : '';
      return li;
    }),
  );
  $('#connect-retry').hidden = !failed;
  $('#connect-panel').hidden = false;
}

function setConnecting(connecting) {
  if (connecting === voiceConn.sent) return;
  voiceConn.sent = connecting;
  const me = state.participants.get(state.me?.id);
  if (me) me.connecting = connecting;
  if (state.voice) send({ type: 'voice:status', connecting, mic: micRuim });
  renderPeople();
  renderStage();
  renderChannels();
}

function retryConnect() {
  voiceConn.micError = '';
  if (!state.account?.muted) {
    state.micOn = true;
    sendState();
    applyMic();
  }
  startConnect('Conectando a voz…');
}

// ---------- a casa ----------
// Uma sala de voz pode ser um palco (quadros) ou uma casa: vários cômodos, e só quem está no mesmo se ouve.
// O lugar é o id do canal num palco e "canal/cômodo" numa casa.

const ehCasa = (id = state.voice) => state.channels.get(id)?.modelo === 'casa';
const lugarDe = (p) => (p?.voice ? (p.comodo ? `${p.voice}/${p.comodo}` : p.voice) : null);
const meuLugar = () => lugarDe(state);

function inMyVoice(pid) {
  return !!state.voice && lugarDe(state.participants.get(pid)) === meuLugar();
}

// Quem eu ouço: o meu cômodo e, com "Ouvir a casa toda" ligado, os outros também. Câmeras e telas continuam
// sendo só do cômodo.
function ouco(pid) {
  return inMyVoice(pid) || (settings.casaToda && !!state.comodo && state.participants.get(pid)?.voice === state.voice);
}

function setMyVoice(id) {
  const me = state.participants.get(state.me.id);
  if (me) Object.assign(me, { voice: id, comodo: state.comodo });
}

// Passa para outro cômodo. Muda aqui na hora (o som de quem ficou para trás para já) e avisa o servidor.
// jogo: quem veio por causa de um aparece na frente dele, e não na porta.
function mudarComodo(id, { jogo } = {}) {
  if (!state.comodo || !comodoDe(id)) return;
  if (state.view !== state.voice) showView(state.voice);
  if (id === state.comodo) return;
  const sinal = Math.sign(indiceDe(id) - indiceDe(state.comodo));
  const la = [...state.participants.values()].filter((p) => p.voice === state.voice && p.comodo === id && p.pos);
  const ocupados = la.map((p) => p.pos);
  const pos = jogo ? Sala.lugarDoJogo(id, jogo, ocupados) : Sala.lugarNaPorta(sinal, ocupados);
  stopSounds();
  state.comodo = id;
  state.watching.clear();
  state.videoNoPainel = false;
  state.tvDePerto = id === 'cinema'; // lá o filme já começa de perto
  Object.assign(state.participants.get(state.me.id), { comodo: id, pos });
  send({ type: 'casa:comodo', comodo: id, x: pos.x, z: pos.z });
  sound('porta');
  sala?.entrarNoComodo(id, !!jogo);
  jogos?.entrar(id);
  syncMusic();
  reconcile();
  renderAll();
  applyVolumes();
}

// Da aba Jogos: teleporta para o cômodo do jogo e já abre a partida.
let viagem = 0;
function irAoJogo(qual) {
  const { jogo: id, modo } = JEITOS[qual] || { jogo: qual, modo: 1 };
  const c = COMODOS.find((k) => k.jogos.includes(id));
  if (!state.comodo || !c) return;
  const esta = ++viagem;
  const longe = c.id !== state.comodo;
  mudarComodo(c.id, { jogo: id });
  const abrir = () => {
    if (esta !== viagem || state.comodo !== c.id || !naSala() || !jogos) return;
    jogos.abrir(id);
    jogos.atual?.jogo.irPara?.(modo);
  };
  // A câmera passa primeiro, para dar tempo de ver em que cômodo a gente foi parar.
  if (longe) setTimeout(abrir, 750);
  else abrir();
}

// O canal em que estou virou casa ou virou palco (um admin trocou o tipo): acompanha, sem sair da chamada.
function conferirModelo() {
  const casa = ehCasa();
  if (casa === !!state.comodo) return;
  state.comodo = casa ? ENTRADA : null;
  state.watching.clear();
  state.pinned = [];
  const me = state.participants.get(state.me?.id);
  if (me) Object.assign(me, { comodo: state.comodo, pos: null });
  if (casa) sala?.entrarNoComodo(state.comodo);
  jogos?.entrar(state.comodo);
  syncMusic();
  reconcile();
}

function chamarTodos() {
  const longe = sortedParticipants().filter((p) => p.voice === state.voice && p.comodo !== state.comodo);
  if (!longe.length) return toast('Não tem ninguém nos outros cômodos agora.', { timeout: 3500 });
  send({ type: 'casa:chamar' });
  sound('campainha');
  toast(`Campainha! ${longe.length === 1 ? `${longe[0].name} recebeu` : `${longe.length} pessoas receberam`} o seu chamado.`, { timeout: 3500 });
}

function joinVoice(id, { show = true } = {}) {
  if (state.channels.get(id)?.kind !== 'voice') return;
  if (state.voice === id) return showView(id);
  if (state.voice) {
    stopLocalMedia({ keepMic: true });
    stopSounds();
  }
  state.videoNoPainel = false;
  const me = state.participants.get(state.me.id);
  if (me) me.pos = null; // o lugar de entrada quem escolhe é o servidor
  state.voice = id;
  state.comodo = ehCasa(id) ? ENTRADA : null;
  state.watching.clear();
  setMyVoice(id);
  if (state.comodo) sala?.entrarNoComodo(state.comodo);
  jogos?.entrar(state.comodo);
  // Saiu (ou trocou de sala) há menos de VOICE_HOLD_MS: o mesmo microfone volta ao ar na hora.
  const reuse = !!local.mic?.parked && !state.account?.muted;
  const connecting = !!state.config.realtimeReady && state.micOn && !state.account?.muted && !reuse;
  setMicRuim(null, { avisar: false }); // sala nova: o servidor também começa do zero
  if (micStarting) micSince = performance.now();
  send({ type: 'voice:join', channelId: id, connecting });
  voiceConn.sent = connecting;
  unlockAudio();
  sound('join');
  if (!$('.stage-aviso')) {
    const notice = browserNotice();
    if (notice) {
      notice.classList.add('stage-aviso');
      $('#stage').prepend(notice);
    }
  }
  if (state.config.realtimeReady) {
    startConnect('Conectando a voz…');
    if (reuse) unparkMic();
    else releaseParkedMic();
    receiver?.prewarm();
    if (!local.mic && state.micOn && !state.account?.muted) sender?.prewarm();
    if (state.micOn) startMic();
    if (joinInfo.startCam) {
      joinInfo.startCam = false;
      startCamera();
    }
  }
  if (settings.autoWatch && !state.comodo) {
    for (const st of state.streams.values()) if (st.kind === 'screen' && st.ownerId !== state.me.id && inMyVoice(st.ownerId)) state.watching.add(st.id);
  }
  syncMusic();
  bindChat(voiceChat, id);
  reconcile();
  if (show) showView(id);
  else renderAll();
}

function leaveVoice({ notify = true } = {}) {
  if (!state.voice) return;
  stopLocalMedia({ keepMic: true });
  state.voice = null;
  state.comodo = null;
  setMyVoice(null);
  jogos?.entrar(null);
  if (notify) send({ type: 'voice:join', channelId: null });
  sound('leave');
  state.watching.clear();
  state.previewing.clear();
  state.pinned = [];
  state.tileOrder = null;
  state.videoOnStage = false;
  voiceConn.since = 0;
  voiceConn.sent = false;
  setMicRuim(null, { avisar: false });
  $('#connect-panel').hidden = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  toggleSoundpad(false);
  stopSounds(); // os sons eram daquela sala
  syncMusic();
  reconcile();
  renderAll();
}

// keepMic: ao sair ou trocar de sala, o microfone fica "estacionado" por VOICE_HOLD_MS em vez de parar.
function stopLocalMedia({ keepMic = false } = {}) {
  const mic = local.mic;
  if (mic && !(keepMic && parkMic())) {
    local.mic = null;
    unpublishLocal(mic);
    detachMeter(state.me.id);
  }
  stopCamera();
  for (const id of [...local.screens.keys()]) stopScreen(id);
}

// ---------- microfone estacionado ----------
// Sair de uma sala e voltar logo (ou só trocar de sala) não pode custar uma conexão nova:
// refazer a sessão no Cloudflare e esperar quem ouve assinar de novo levava mais de 10 s.
// Por VOICE_HOLD_MS a faixa fica capturada, mas desligada (ninguém ouve) e sem anúncio no
// servidor, e a conexão de envio continua aberta com ela (uma conexão vazia é o que dá o
// erro do BUNDLE). Voltando a tempo, é só religar e anunciar de novo.

const VOICE_HOLD_MS = 10_000;
let micHoldTimer = null;

function parkMic() {
  const mic = local.mic;
  if (!mic?.live || !mic.mids.length) return false;
  mic.parked = true;
  mic.items[0].track.enabled = false;
  clearTimeout(micHoldTimer);
  micHoldTimer = setTimeout(releaseParkedMic, VOICE_HOLD_MS);
  return true;
}

// Ninguém voltou a tempo: desmonta como antes (o navegador apaga o aviso de microfone em uso).
function releaseParkedMic() {
  clearTimeout(micHoldTimer);
  micHoldTimer = null;
  const mic = local.mic;
  if (!mic?.parked) return;
  local.mic = null;
  unpublishLocal(mic);
  detachMeter(state.me.id);
  renderControls();
}

function unparkMic() {
  const mic = local.mic;
  if (!mic?.parked) return false;
  clearTimeout(micHoldTimer);
  micHoldTimer = null;
  mic.parked = false;
  mic.items[0].track.enabled = state.micOn;
  // Se a conexão caiu enquanto ele estava estacionado, quem está refazendo anuncia quando ficar pronto.
  if (mic.live) {
    announce(mic);
    voiceLog('o microfone voltou ao ar sem reconectar');
  }
  return true;
}

function leave() {
  state.leaving = true;
  send({ type: 'leave' });
  for (const entry of localEntries()) entry.stream.getTracks().forEach((t) => t.stop());
  sender?.close();
  receiver?.close();
  setTimeout(() => location.reload(), 150);
}

// ---------- transmitir ----------

function makeConnection(role) {
  const conn = new SfuConnection(api, state.config.iceServers, role === 'sender' ? 'send' : 'receive');
  conn.addEventListener('failed', (event) => {
    if (state.leaving) return;
    if (role === 'sender' && sender !== conn) return;
    if (role === 'receiver' && receiver !== conn) return;
    // Sessão morta no Cloudflare (ex.: 410): não adianta insistir nela, cria outra.
    const attempt = ++rebuildAttempts[role];
    const delay = REBUILD_DELAYS[Math.min(attempt - 1, REBUILD_DELAYS.length - 1)];
    if (role === 'sender') for (const entry of localEntries()) entry.live = false;
    // Avisa na segunda queda seguida e depois só de vez em quando: ele continua tentando sozinho.
    reportError(event.detail, 'connect', role === 'sender' ? 'o que você transmite' : 'o que você recebe', { quiet: attempt < 2 || attempt % 5 === 3 });
    setTimeout(async () => {
      await untilOnline();
      if (role === 'sender') rebuildSender();
      else rebuildReceiver();
    }, delay);
  });
  return conn;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Sem internet não adianta abrir conexão nova: espera ela voltar (e confere de tempos em tempos).
async function untilOnline() {
  while (navigator.onLine === false && !state.leaving) {
    await Promise.race([sleep(5000), new Promise((resolve) => window.addEventListener('online', resolve, { once: true }))]);
  }
}

function rebuildSender() {
  if (state.leaving) return;
  sender = makeConnection('sender');
  if (state.voice && !voiceConn.since) startConnect('Reconectando…');
  // Quem já estava tentando ir ao ar percebe a conexão nova e segue nela.
  for (const entry of localEntries()) if (!entry.publishing) goLive(entry);
}

function rebuildReceiver() {
  if (state.leaving) return;
  for (const sub of subs.values()) detachAudio(sub);
  subs.clear();
  receiver = makeConnection('receiver');
  if (state.voice && !voiceConn.since) startConnect('Reconectando…');
  reconcile();
  renderAll();
}

function localEntries() {
  return [local.mic, local.camera, ...local.screens.values()].filter(Boolean);
}

async function pushEntry(entry) {
  const conn = sender;
  const sent = entry.items.map((item) => item.track);
  const res = await conn.push(entry.items.map(({ track, trackName, encodings }) => ({ track, trackName, encodings })));
  entry.conn = conn;
  entry.sessionId = conn.sessionId;
  entry.mids = res.map((r) => r.mid);
  entry.senders = res.map((r) => r.sender);
  rebuildAttempts.sender = 0;
  // Trocou de microfone (ou de câmera) enquanto conectava: a que foi é a antiga.
  entry.items.forEach((item, i) => {
    if (item.track !== sent[i]) entry.senders[i].replaceTrack(item.track).catch(() => {});
  });
}

// O servidor já sabe desta transmissão, com a sessão certa?
function isAnnounced(entry) {
  const s = state.streams.get(entry.id);
  return !!s && s.ownerId === state.me.id && s.sessionId === entry.sessionId;
}

function announce(entry) {
  entry.live = true;
  entry.announcedAt = Date.now();
  send({
    type: 'stream:publish',
    stream: {
      id: entry.id,
      kind: entry.kind,
      label: entry.label,
      sessionId: entry.sessionId,
      tracks: entry.items.map((item) => ({ trackName: item.trackName, kind: item.track.kind })),
    },
  });
}

// Erros em que insistir não adianta: quem resolve é a pessoa ou quem cuida do servidor.
const PUBLISH_FATAL = new Set(['quota', 'not_configured', 'unauthorized', 'http_401', 'bad_request']);
const PUBLISH_DELAYS = [400, 1200, 3000, 6000, 12_000];

// Põe a transmissão no ar e não desiste enquanto a pessoa quiser ela ligada. Antes, uma falha passageira
// ao conectar desligava o microfone (ou deixava ele "ligado" sem ninguém ouvir).
async function publishLocal(entry) {
  if (entry.publishing) return;
  Object.assign(entry, { publishing: true, live: false, mids: [], senders: [] });
  const wanted = () => !state.leaving && localEntries().includes(entry);
  try {
    for (let attempt = 1; ; attempt++) {
      const conn = sender;
      try {
        await pushEntry(entry);
        if (!wanted()) return void conn.closeTracks(entry.mids).catch(() => {});
        if (!conn.closed) break;
      } catch (err) {
        if (!wanted()) return;
        if (PUBLISH_FATAL.has(err.code)) throw err;
        if (!conn.closed) {
          reportError(err, 'send', entry.label.toLowerCase(), { quiet: attempt < 3 });
          await sleep(PUBLISH_DELAYS[Math.min(attempt - 1, PUBLISH_DELAYS.length - 1)]);
        }
      }
      // A conexão caiu: a próxima já está sendo aberta (com a espera entre tentativas por conta dela).
      while (sender.closed && wanted()) await sleep(100);
      if (!wanted()) return;
    }
  } finally {
    entry.publishing = false;
  }
  entry.live = true;
  if (!entry.parked) announce(entry);
}

// O mesmo, para quem não espera o resultado: se não tiver jeito, tira do ar e explica.
function goLive(entry) {
  return publishLocal(entry).catch((err) => {
    if (!localEntries().includes(entry)) return;
    if (local.mic === entry) {
      dropMic();
      voiceConn.micError = explain(err, 'send').text;
    } else if (local.camera === entry) stopCamera();
    else stopScreen(entry.id);
    reportError(err, 'send', entry.label.toLowerCase());
  });
}

// O microfone não tem como funcionar agora: desliga de verdade, para ninguém achar que está sendo ouvido.
function dropMic() {
  const mic = local.mic;
  local.mic = null;
  if (mic) unpublishLocal(mic);
  detachMeter(state.me.id);
  state.micOn = false;
  sendState();
  renderControls();
}

function unpublishLocal(entry) {
  send({ type: 'stream:unpublish', id: entry.id });
  entry.stream.getTracks().forEach((t) => t.stop());
  if (entry.mids.length) entry.conn.closeTracks(entry.mids).catch(() => {});
}

async function replaceLocalTrack(entry, track) {
  const item = entry.items[0];
  const old = item.track;
  track.enabled = old.enabled;
  item.track = track; // antes de trocar: se a conexão cair no meio, a próxima já leva a faixa nova
  entry.stream = new MediaStream([track]);
  old.stop();
  await entry.senders[0]?.replaceTrack(track).catch((err) => {
    if (err.name !== 'InvalidStateError') throw err; // conexão fechada: está sendo refeita
  });
}

// Com echoCancellation: true, o Google Chrome escolhe por experimentos que só ele recebe (o Brave e o Edge
// não) o cancelamento de eco do próprio Windows ou um que usa todo o som do computador como referência.
// Com isso, enquanto o microfone está aberto, vídeos e músicas tocando no PC ficavam só com a voz (no Meet
// também). "remote-only" (Chrome 141+) cancela só o som que chega pela chamada e roda no WebRTC comum,
// fora desses caminhos. Navegadores mais antigos leem a string como true.
const IS_GOOGLE_CHROME = !!navigator.userAgentData?.brands?.some((b) => b.brand === 'Google Chrome');

function micConstraints() {
  const constraints = {
    deviceId: settings.micId ? { ideal: settings.micId } : undefined,
    echoCancellation: true,
    noiseSuppression: settings.noise,
    autoGainControl: true,
  };
  // Isolamento de voz roda no mesmo processamento do Chrome e venceria o "remote-only".
  if (IS_GOOGLE_CHROME) Object.assign(constraints, { echoCancellation: 'remote-only', voiceIsolation: false });
  return constraints;
}

function cameraConstraints() {
  return {
    deviceId: settings.camId ? { ideal: settings.camId } : undefined,
    facingMode: settings.camId ? undefined : local.facing,
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30, max: 30 },
  };
}

// Pega o microfone. Aparelho ocupado por um instante (fone Bluetooth trocando de modo, outro programa
// soltando ele) ou que sumiu: espera um pouco e tenta o padrão do sistema antes de reclamar.
async function captureMic() {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: micConstraints() });
  } catch (err) {
    if (!['NotReadableError', 'AbortError', 'OverconstrainedError', 'NotFoundError'].includes(err.name)) throw err;
    await sleep(800);
    return navigator.mediaDevices.getUserMedia({ audio: { ...micConstraints(), deviceId: undefined } });
  }
}

async function startMic() {
  if (local.mic || micStarting || !state.config.realtimeReady || !state.voice || state.account?.muted) return;
  const esta = ++micTry;
  micStarting = true;
  micSince = performance.now();
  let entry = null;
  try {
    const stream = await captureMic();
    if (esta !== micTry) return stream.getTracks().forEach((t) => t.stop()); // já abri por outra tentativa
    voiceLog('o navegador liberou o microfone');
    // Saiu da sala de voz enquanto o navegador pedia o microfone (se só trocou de sala, ele serve na nova).
    if (!state.voice || state.account?.muted) return stream.getTracks().forEach((t) => t.stop());
    const track = stream.getAudioTracks()[0];
    track.enabled = state.micOn;
    const id = `mic-${randomId()}`;
    entry = { id, kind: 'mic', label: 'Microfone', stream, items: [{ track, trackName: `${id}:audio` }], mids: [], senders: [] };
    local.mic = entry;
    watchMicTrack(entry);
    attachMeter(state.me.id, stream);
    setMicRuim(null);
  } catch (err) {
    if (esta !== micTry) return;
    state.micOn = false;
    sendState();
    voiceConn.micError = explain(err, 'mic').text;
    const bloqueio = state.voice ? motivoDoBloqueio(err) : null;
    setMicRuim(bloqueio);
    reportError(err, 'mic', '', { quiet: !!bloqueio }); // o quadro do microfone já explica
    return;
  } finally {
    if (esta === micTry) {
      micStarting = false;
      renderControls();
      renderPeople();
    }
  }
  await goLive(entry);
  if (entry.live) voiceLog('o microfone está no ar (já dá para falar)');
}

// ---------- o microfone que não funciona ----------
// Um pedido de permissão sem resposta não dá erro nenhum, e um microfone mudo também não: a pessoa aparecia
// "na call" e falava sozinha. Aqui o app percebe, mostra o que fazer e conta para os outros e para o log.

const MIC_WAIT_MS = 5000; // sem resposta ao pedido de permissão
const MIC_OPEN_MS = 12_000; // com a permissão dada: um fone Bluetooth ou um PC ocupado pode levar alguns segundos
const MIC_SILENCE_MS = 20_000;
// Silêncio digital (-80 dB). Um microfone de verdade tem chiado acima disso mesmo com ninguém falando.
const MIC_SILENCE_PEAK = 1e-4;
const som = { track: null, since: 0, ouviu: false, data: new Float32Array(512) };
let micPermission = null;
let micChecked = 0; // quando perguntei pela última vez se falta permissão

function setMicRuim(motivo, { avisar = true } = {}) {
  const mudou = motivo !== micRuim;
  micRuim = motivo;
  const el = $('#mic-aviso');
  if (motivo && (mudou || el.hidden)) {
    pintarAvisoDoMicrofone(el, motivo, {
      aparelho: local.mic?.items[0].track.label,
      tentar: retryMic,
      escolher: openSettings,
      fechar: () => (el.hidden = true),
    });
  }
  el.hidden = !motivo;
  if (!motivo) el.replaceChildren();
  if (motivo) watchMicPermission();
  if (!mudou) return;
  const me = state.participants.get(state.me?.id);
  if (me) me.mic = motivo;
  if (!avisar) return;
  if (state.voice) send({ type: 'voice:status', connecting: voiceConn.sent, mic: motivo });
  renderControls();
  renderPeople();
  renderStage();
  renderChannels();
}

// Quatro vezes por segundo, enquanto estou numa sala de voz.
function conferirMic() {
  if (!state.voice || !state.config?.realtimeReady) return;
  if (state.account?.muted) return void (micRuim && setMicRuim(null));
  if (!state.micOn) {
    som.since = performance.now(); // mutado não conta como silêncio
    // Bloqueado desliga o microfone sozinho, e aí o aviso fica até resolver. Nos outros casos, quem desligou foi a pessoa.
    if (micRuim && micRuim !== 'bloqueado' && micRuim !== 'sistema') setMicRuim(null);
    return;
  }
  if (micStarting) {
    const now = performance.now();
    if (micRuim !== 'espera' && micRuim !== 'travou' && now - micSince > MIC_WAIT_MS && now - micChecked > 1000) micTooLong();
    return;
  }
  checkSilence();
}

async function micTooLong() {
  micChecked = performance.now();
  const esta = micTry;
  const permission = await permissaoDoMicrofone();
  if (esta !== micTry || !micStarting || !state.voice || !state.micOn) return;
  if (permission?.state !== 'granted') setMicRuim('espera');
  else if (performance.now() - micSince > MIC_OPEN_MS) setMicRuim('travou');
}

// Só reclama de um microfone que nunca fez som desde que abriu: quem se cala no botão do fone não quer aviso.
function checkSilence() {
  const track = local.mic?.items[0].track;
  if (!track) return;
  const now = performance.now();
  if (som.track !== track) {
    Object.assign(som, { track, since: now, ouviu: false });
    if (micRuim === 'mudo') setMicRuim(null); // trocou de aparelho: começa a contar de novo
  }
  if (som.ouviu) return;
  const meter = meters.get(state.me.id);
  if (!meter || audioCtx?.state !== 'running' || local.mic.parked) return void (som.since = now);
  meter.analyser.getFloatTimeDomainData(som.data);
  if (som.data.some((v) => Math.abs(v) > MIC_SILENCE_PEAK)) {
    som.ouviu = true;
    if (micRuim === 'mudo') setMicRuim(null);
  } else if (!micRuim && now - som.since > MIC_SILENCE_MS) {
    setMicRuim('mudo');
  }
}

// A permissão pode mudar pelo botão do aviso ou em outra aba: nos dois casos o microfone liga sozinho.
async function watchMicPermission() {
  if (micPermission) return;
  micPermission = await permissaoDoMicrofone();
  micPermission?.addEventListener('change', () => {
    if (micPermission.state !== 'granted') return;
    if (micRuim === 'bloqueado') return retryMic();
    // O pedido que estava aberto costuma se resolver junto. Se não, abre por uma tentativa nova.
    const esta = micTry;
    if (micRuim === 'espera') setTimeout(() => esta === micTry && micStarting && micRuim === 'espera' && retryMic(), 1500);
  });
}

function retryMic() {
  if (!state.voice || state.account?.muted) return;
  micTry++; // larga a tentativa que está sem resposta
  micStarting = false;
  voiceConn.micError = '';
  state.micOn = !state.deafened;
  sendState();
  applyMic();
}

// Tiraram o fone, o Bluetooth caiu: a faixa acaba e a pessoa ficava falando sozinha. Passa para o que sobrou.
function watchMicTrack(entry) {
  entry.items[0].track.addEventListener('ended', () => {
    if (local.mic === entry) recaptureMic('O microfone foi desconectado.');
  });
}

let micRecapturing = false;

async function recaptureMic(why) {
  const entry = local.mic;
  if (!entry || micRecapturing) return;
  micRecapturing = true;
  try {
    const stream = await captureMic();
    if (local.mic !== entry) return stream.getTracks().forEach((t) => t.stop());
    const track = stream.getAudioTracks()[0];
    await replaceLocalTrack(entry, track);
    watchMicTrack(entry);
    attachMeter(state.me.id, entry.stream);
    toast(`${why} Agora estou usando: ${track.label || 'microfone padrão'}.`, { timeout: 6000 });
  } catch (err) {
    if (local.mic === entry) {
      dropMic();
      reportError(err, 'mic');
    }
  } finally {
    micRecapturing = false;
  }
}

let devicesTimer = null;
let micGroupTried = '';

// Plugou ou tirou um fone. O navegador não troca sozinho: som e voz ficavam presos no aparelho antigo.
async function onDevicesChanged() {
  let list;
  try {
    list = await navigator.mediaDevices.enumerateDevices();
  } catch {
    return;
  }
  applyOutput(list);
  const track = local.mic?.items[0].track;
  if (!track || track.readyState === 'ended') return;
  const inputs = list.filter((d) => d.kind === 'audioinput');
  const wanted = (settings.micId && inputs.find((d) => d.deviceId === settings.micId)) || inputs.find((d) => d.deviceId === 'default');
  const now = track.getSettings().groupId;
  if (!wanted?.groupId || !now || wanted.groupId === now) return void (micGroupTried = '');
  if (micGroupTried === wanted.groupId) return; // já tentei e o navegador continuou no outro
  micGroupTried = wanted.groupId;
  recaptureMic('O microfone do computador mudou.');
}

// A saída escolhida nas Configurações ou, se ela não está conectada agora, a padrão do sistema.
let outputId = null;

function applyOutput(devices = null) {
  const there = !devices || devices.some((d) => d.kind === 'audiooutput' && d.deviceId === settings.outId);
  outputId = there ? settings.outId || '' : '';
  for (const el of $$('#audio-sink audio')) el.setSinkId?.(outputId).catch(() => {});
  audioCtx?.setSinkId?.(outputId).catch(() => {});
}

function toggleMic() {
  if (state.account?.muted) return toast('Um admin te mutou. Só um admin pode desmutar.');
  if (state.deafened) {
    state.deafened = false;
    state.micOn = true;
    applyDeafen();
  } else {
    state.micOn = !state.micOn;
  }
  applyMic();
  sound(state.micOn ? 'on' : 'off');
  sendState();
}

function toggleDeafen() {
  state.deafened = !state.deafened;
  if (state.deafened) {
    state.micBeforeDeafen = state.micOn;
    state.micOn = false;
  } else {
    state.micOn = state.micBeforeDeafen && !state.account?.muted;
  }
  applyDeafen();
  applyMic();
  if (!state.deafened) sound('on');
  sendState();
}

function applyMic() {
  if (state.micOn && !local.mic && state.voice) startMic();
  if (local.mic) local.mic.items[0].track.enabled = state.micOn && !local.mic.parked;
  renderControls();
}

function applyDeafen() {
  for (const el of $$('#audio-sink audio')) el.muted = shouldMute(el);
  music?.setSilenced(state.deafened);
  renderClima(); // o som ambiente cala junto
  renderControls();
}

function sendState() {
  const me = state.participants.get(state.me?.id);
  if (me) Object.assign(me, { micOn: state.micOn, deafened: state.deafened });
  send({ type: 'update', micOn: state.micOn, deafened: state.deafened });
  renderPeople();
  renderStage();
  renderChannels();
}

function toggleCamera() {
  if (local.camera) stopCamera();
  else startCamera();
}

async function startCamera() {
  if (local.camera || camStarting || !state.voice) return;
  if (!state.config.realtimeReady) return toast(NO_CALLS);
  if (state.usage?.blocked) return toast(QUOTA_MSG);
  camStarting = true;
  renderControls();
  const voice = state.voice;
  let entry = null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: cameraConstraints() });
    if (state.voice !== voice) return stream.getTracks().forEach((t) => t.stop());
    const track = stream.getVideoTracks()[0];
    track.addEventListener('ended', () => {
      if (local.camera !== entry || entry.items[0].track !== track) return;
      stopCamera();
      toast('A câmera foi desconectada.');
    });
    const id = `cam-${randomId()}`;
    entry = {
      id,
      kind: 'camera',
      label: 'Câmera',
      stream,
      items: [{ track, trackName: `${id}:video`, encodings: [{ maxBitrate: 900_000, maxFramerate: 30 }] }],
      mids: [],
      senders: [],
    };
    local.camera = entry;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        local.multipleCams = list.filter((d) => d.kind === 'videoinput').length > 1;
        renderStage();
      })
      .catch(() => {});
  } catch (err) {
    reportError(err, 'cam');
    return;
  } finally {
    camStarting = false;
    renderAll();
  }
  await goLive(entry);
}

function stopCamera() {
  const entry = local.camera;
  if (!entry) return;
  local.camera = null;
  unpublishLocal(entry);
  renderAll();
}

async function flipCamera() {
  const entry = local.camera;
  if (!entry) return;
  local.facing = local.facing === 'user' ? 'environment' : 'user';
  settings.camId = '';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: cameraConstraints() });
    await replaceLocalTrack(entry, stream.getVideoTracks()[0]);
  } catch (err) {
    reportError(err, 'cam');
  }
  renderStage();
}

async function startScreen() {
  if (!state.voice) return;
  if (!canShareScreen) return toast('Este navegador não deixa compartilhar a tela. Use o app no computador.');
  if (!state.config.realtimeReady) return toast(NO_CALLS);
  if (state.usage?.blocked) return toast(QUOTA_MSG);
  const q = QUALITY[settings.quality] || QUALITY['1080p30'];
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { width: { ideal: q.width }, height: { ideal: q.height }, frameRate: { ideal: q.frameRate, max: q.frameRate } },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false, restrictOwnAudio: true },
      systemAudio: 'include',
      selfBrowserSurface: 'exclude',
      surfaceSwitching: 'include',
    });
  } catch (err) {
    // NotAllowedError/AbortError aqui é a pessoa cancelando a escolha da tela
    if (err.name !== 'NotAllowedError' && err.name !== 'AbortError') reportError(err, 'screen', 'o compartilhamento de tela');
    return;
  }
  if (!state.voice) return stream.getTracks().forEach((t) => t.stop());
  const video = stream.getVideoTracks()[0];
  if ('contentHint' in video) video.contentHint = q.hint;
  const audio = stream.getAudioTracks()[0];
  const id = `screen-${randomId()}`;
  const label = `${SURFACE_NAMES[video.getSettings().displaySurface] || 'Tela'} ${++screenCount}`;
  const items = [{ track: video, trackName: `${id}:video`, encodings: [{ maxBitrate: q.maxBitrate, maxFramerate: q.frameRate }] }];
  if (audio) items.push({ track: audio, trackName: `${id}:audio` });
  const entry = { id, kind: 'screen', label, stream, items, mids: [], senders: [], starting: true };
  local.screens.set(id, entry);
  video.addEventListener('ended', () => stopScreen(id));
  renderAll();
  await goLive(entry);
  entry.starting = false;
  renderAll();
}

function stopScreen(id) {
  const entry = local.screens.get(id);
  if (!entry) return;
  local.screens.delete(id);
  state.previewing.delete(id);
  unpublishLocal(entry);
  renderAll();
}

// ---------- receber ----------

function watch(id) {
  if (!state.streams.has(id)) return;
  state.watching.add(id);
  reconcile();
  renderAll();
}

function unwatch(id) {
  state.watching.delete(id);
  reconcile();
  renderAll();
}

function wantedStreams() {
  const list = [];
  for (const s of state.streams.values()) {
    if (s.ownerId === state.me?.id || !(s.kind === 'mic' ? ouco(s.ownerId) : inMyVoice(s.ownerId))) continue;
    if (s.kind === 'screen' && !state.watching.has(s.id)) continue;
    list.push(s);
  }
  return list;
}

function reconcile() {
  if (!receiver || !state.config?.realtimeReady) return;
  const wanted = new Map(wantedStreams().map((s) => [s.id, s]));
  for (const [id, sub] of subs) {
    const s = wanted.get(id);
    if (!s || s.sessionId !== sub.stream.sessionId) unsubscribe(id);
  }
  for (const s of wanted.values()) if (!subs.has(s.id)) subscribe(s);
}

async function subscribe(stream) {
  const conn = receiver;
  const sub = { stream, mediaStream: new MediaStream(), mids: [], status: 'loading', audioEls: [], muted: false, since: 0 };
  subs.set(stream.id, sub);
  renderStage();
  try {
    const got = await conn.pull(stream.tracks.map((t) => ({ sessionId: stream.sessionId, trackName: t.trackName })));
    if (subs.get(stream.id) !== sub) {
      conn.closeTracks(got.map((g) => g.mid)).catch(() => {});
      return;
    }
    sub.mids = got.map((g) => g.mid);
    for (const g of got) sub.mediaStream.addTrack(g.track);
    sub.status = 'ok';
    sub.since = Date.now();
    if (voiceConn.since) voiceLog(`${streamLabel(stream)} começou a chegar`);
    retries.delete(stream.id);
    rebuildAttempts.receiver = 0;
    attachAudio(sub);
  } catch (err) {
    // Se a conexão inteira caiu, a recriação já vai pedir tudo de novo.
    if (subs.get(stream.id) !== sub || conn.closed) return;
    sub.status = 'error';
    if (err.code === 'quota') {
      reportError(err, 'watch');
      if (stream.kind === 'screen') state.watching.delete(stream.id);
    } else {
      const attempt = scheduleRetry(stream.id, sub);
      // As primeiras falhas costumam ser a transmissão ainda começando; só avisa se insistir.
      if (attempt >= 4) reportError(err, 'watch', streamLabel(stream));
    }
  }
  renderStage();
  renderPeople();
}

// A primeira falha costuma ser a transmissão ainda começando no Cloudflare: tenta de novo logo
// (antes eram 2 s, 4 s, 6 s… e quem voltava para a sala levava mais de 10 s para ser ouvido).
const RETRY_DELAYS = [300, 700, 1500, 3000];

function scheduleRetry(id, sub) {
  const attempt = (retries.get(id) || 0) + 1;
  retries.set(id, attempt);
  const delay = RETRY_DELAYS[attempt - 1] ?? Math.min(2000 * attempt, 30000);
  setTimeout(() => {
    if (subs.get(id) !== sub) return;
    subs.delete(id);
    reconcile();
  }, delay);
  return attempt;
}

function resubscribe(id) {
  unsubscribe(id);
  reconcile();
}

function streamLabel(stream) {
  const owner = state.participants.get(stream.ownerId)?.name || 'alguém';
  if (stream.kind === 'mic') return `o áudio de ${owner}`;
  if (stream.kind === 'camera') return `a câmera de ${owner}`;
  return `a ${stream.label} de ${owner}`;
}

function unsubscribe(id) {
  const sub = subs.get(id);
  if (!sub) return;
  subs.delete(id);
  detachAudio(sub);
  if (sub.mids.length) receiver?.closeTracks(sub.mids).catch(() => {});
  renderStage();
}

function attachAudio(sub) {
  for (const track of sub.mediaStream.getAudioTracks()) {
    const el = document.createElement('audio');
    el.autoplay = true;
    el.dataset.owner = sub.stream.ownerId;
    el.dataset.kind = sub.stream.kind;
    el.dataset.stream = sub.stream.id;
    el.srcObject = new MediaStream([track]);
    el.volume = sub.stream.kind === 'mic' ? heardVolume(sub.stream.ownerId) : 1;
    el.muted = shouldMute(el);
    if (outputId === null) outputId = settings.outId || '';
    if (outputId && el.setSinkId) el.setSinkId(outputId).catch(() => {});
    $('#audio-sink').append(el);
    el.play().catch(needAudioUnlock);
    sub.audioEls.push(el);
  }
  if (sub.stream.kind === 'mic') attachMeter(sub.stream.ownerId, sub.mediaStream);
}

function detachAudio(sub) {
  for (const el of sub.audioEls) {
    el.srcObject = null;
    el.remove();
  }
  sub.audioEls = [];
  if (sub.stream.kind === 'mic') detachMeter(sub.stream.ownerId);
}

function shouldMute(el) {
  if (state.deafened) return true;
  return el.dataset.kind === 'screen' && !!subs.get(el.dataset.stream)?.muted;
}

function volumeFor(pid) {
  const name = state.participants.get(pid)?.name;
  return store.get(`vol:${name}`, 100) / 100;
}

const OUTRO_COMODO = 0.35; // o som por distância de quem está atrás de uma parede

// O volume que escolhi para a pessoa e, com o som por distância ligado, o quanto ela está perto de mim na sala.
function heardVolume(pid) {
  const chega = !settings.distancia || !naSala() ? 1 : inMyVoice(pid) ? sala.vozDe(pid) : OUTRO_COMODO;
  return volumeFor(pid) * chega;
}

function applyVolumes() {
  for (const el of $$('#audio-sink audio[data-kind="mic"]')) el.volume = heardVolume(el.dataset.owner);
}

function needAudioUnlock() {
  if (audioUnlockShown) return;
  audioUnlockShown = true;
  toast('O navegador bloqueou o som da sala.', {
    action: 'Ativar som',
    timeout: 60000,
    onAction: () => {
      audioUnlockShown = false;
      unlockAudio();
      for (const el of $$('#audio-sink audio')) el.play().catch(() => {});
    },
  });
}

// ---------- quem está falando ----------

function unlockAudio() {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (settings.outId) audioCtx.setSinkId?.(settings.outId).catch(() => {});
    }
    audioCtx.resume();
  } catch {
    // sem Web Audio: só perde o indicador de fala e os sons
  }
}

function attachMeter(pid, stream) {
  detachMeter(pid);
  if (!audioCtx || !stream.getAudioTracks().length) return;
  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  meters.set(pid, { source, analyser, data: new Uint8Array(analyser.fftSize), until: 0 });
}

function detachMeter(pid) {
  const meter = meters.get(pid);
  if (!meter) return;
  meter.source.disconnect();
  meters.delete(pid);
}

function updateSpeaking() {
  const now = performance.now();
  const speaking = new Set();
  for (const [pid, meter] of meters) {
    meter.analyser.getByteTimeDomainData(meter.data);
    let sum = 0;
    for (const v of meter.data) sum += ((v - 128) / 128) ** 2;
    const rms = Math.sqrt(sum / meter.data.length);
    const micOn = pid === state.me?.id ? state.micOn : state.participants.get(pid)?.micOn;
    if (micOn && rms > 0.03) meter.until = now + 350;
    if (meter.until > now) speaking.add(pid);
    meter.level = meter.until > now ? Math.min(1, 0.18 + rms * 5.5) : 0;
  }
  // Quem está em outra sala (ou sem áudio aqui) avisa pelo servidor que está falando.
  for (const p of state.participants.values()) if (p.speaking && p.micOn && p.voice && !meters.has(p.id)) speaking.add(p.id);
  const mine = speaking.has(state.me?.id);
  if (mine !== !!state.participants.get(state.me?.id)?.speaking) {
    const me = state.participants.get(state.me?.id);
    if (me) me.speaking = mine;
    send({ type: 'speaking', on: mine });
  }
  for (const el of $$('[data-speaker]')) el.classList.toggle('speaking', speaking.has(el.dataset.speaker));
}

// De 0 a 1, o quanto a pessoa está falando agora: é o que acende a luz dela na sala.
function voiceLevel(pid, now) {
  const meter = meters.get(pid);
  if (meter) return meter.level || 0;
  const p = state.participants.get(pid);
  if (!p?.speaking || !p.micOn) return 0;
  // Sem o áudio para medir, uma fala de mentira: sílabas e pausas curtas.
  const t = now / 1000 + p.joinedAt % 97;
  return Math.max(0.12, 0.5 + 0.3 * Math.sin(t * 13) * Math.sin(t * 5.3) + 0.25 * Math.sin(t * 2.1));
}

// ---------- monitor: o áudio e o vídeo estão chegando? ----------

// Microfone (mesmo mutado) e câmera mandam pacotes o tempo todo; se pararam,
// a conexão travou. Telas ficam de fora: tela parada pode não mandar nada.
const STALL_MS = 7000;
const received = new Map(); // id da faixa -> { packets, changedAt }
const stalls = new Map(); // id da transmissão -> { count, at }
let receivedPc = null;
let sentAudio = { rtp: null, packets: 0, changedAt: 0 };
let lastRepublish = 0;
let healthRunning = false;

async function checkHealth() {
  if (!state.inRoom || state.leaving || healthRunning) return;
  healthRunning = true;
  try {
    // O navegador fechou a conexão por conta própria (isso não gera aviso nenhum).
    for (const conn of [sender, receiver]) {
      if (!conn.closed && conn.pc?.connectionState === 'closed') conn.fail(Object.assign(new Error('Conexão fechada'), { code: 'connect_failed' }));
    }
    checkLocal();
    checkSound();
    await checkReceiving();
    await checkSending();
  } finally {
    healthRunning = false;
  }
}

// O que o botão mostra ligado tem que estar mesmo no ar e o servidor tem que saber disso.
function checkLocal() {
  if (!state.voice || !state.config.realtimeReady) return;
  if (state.micOn && !local.mic) startMic();
  for (const entry of localEntries()) {
    if (entry.parked || entry.publishing) continue;
    if (!entry.live) goLive(entry);
    else if (!isAnnounced(entry) && Date.now() - entry.announcedAt > 5000) announce(entry);
  }
}

// Teclas de mídia, outro app ou uma ligação pausam os <audio> da sala, e nada fazia eles voltarem.
function checkSound() {
  if (audioCtx && audioCtx.state !== 'running') audioCtx.resume().catch(() => {});
  if (audioUnlockShown) return;
  for (const el of $$('#audio-sink audio')) {
    if (el.paused) el.play().catch((err) => err.name === 'NotAllowedError' && needAudioUnlock());
  }
}

// Trocou de rede (Wi-Fi para 4G, cabo que voltou): não espera os prazos do navegador para reconectar.
let networkTimer = null;

function onNetworkChange() {
  clearTimeout(networkTimer);
  networkTimer = setTimeout(() => {
    if (!state.inRoom || state.leaving || navigator.onLine === false) return;
    if (ws?.readyState !== WebSocket.OPEN) connect();
    else ping();
    for (const conn of [sender, receiver]) {
      if (conn?.used && !conn.closed && ['disconnected', 'failed'].includes(conn.pc?.connectionState)) {
        conn.fail(Object.assign(new Error('A rede mudou'), { code: 'connect_failed' }));
      }
    }
  }, 1500);
}

async function checkReceiving() {
  const conn = receiver;
  const pc = conn?.pc;
  if (!pc || conn.closed) return;
  if (receivedPc !== pc) {
    received.clear();
    receivedPc = pc;
  }
  let stats;
  try {
    stats = await pc.getStats();
  } catch {
    return;
  }
  const packetsByTrack = new Map();
  stats.forEach((r) => {
    if (r.type === 'inbound-rtp') packetsByTrack.set(r.trackIdentifier, r.packetsReceived || 0);
  });
  const now = Date.now();
  const stalled = [];
  let watched = 0;
  for (const sub of subs.values()) {
    if (sub.status !== 'ok' || sub.stream.kind === 'screen' || now - sub.since < STALL_MS) continue;
    if (!state.participants.get(sub.stream.ownerId)?.online) continue;
    watched++;
    for (const track of sub.mediaStream.getTracks()) {
      // Sem estatística é porque nunca chegou um pacote: também é "não está chegando".
      const packets = packetsByTrack.get(track.id) ?? 0;
      const seen = received.get(track.id);
      if (!seen || packets > seen.packets) received.set(track.id, { packets, changedAt: now });
      else if (now - seen.changedAt > STALL_MS) {
        stalled.push(sub);
        break;
      }
    }
  }
  if (!stalled.length || conn.closed) return;
  // Nada de ninguém chegando: o problema é a minha conexão de recepção. Microfone e câmera da mesma pessoa
  // não bastam para concluir isso (pode ser o lado dela), a não ser que refazer só ela não tenha resolvido.
  const all = stalled.length === watched;
  const owners = new Set(stalled.map((sub) => sub.stream.ownerId)).size;
  const recent = (sub) => {
    const s = stalls.get(sub.stream.id);
    return s && now - s.at < 120_000 ? s.count : 0;
  };
  if (all && (owners > 1 || stalled.every((sub) => recent(sub) === 1))) {
    for (const sub of stalled) stalls.set(sub.stream.id, { count: recent(sub) + 1, at: now });
    conn.fail(Object.assign(new Error('Nada está chegando'), { code: 'receive_stalled' }));
    return;
  }
  for (const sub of stalled) {
    const count = recent(sub) + 1;
    // Cada vez que não resolve, espera mais antes de insistir (até 1 minuto).
    if (count > 2 && now - stalls.get(sub.stream.id).at < Math.min(60_000, STALL_MS * 2 ** (count - 1))) continue;
    stalls.set(sub.stream.id, { count, at: now });
    // Repetiu logo depois de refazer: provavelmente é o lado de quem transmite; o servidor avisa a pessoa.
    send({ type: 'health', streamId: sub.stream.id, repeated: count > 1 });
    reportError(Object.assign(new Error('Parou de chegar'), { code: 'stream_stalled' }), 'watch', streamLabel(sub.stream), { quiet: count !== 2 });
    resubscribe(sub.stream.id);
  }
}

async function checkSending() {
  const conn = sender;
  const mic = local.mic;
  const rtp = mic?.live ? mic.senders[0] : null;
  if (!rtp || conn.closed || mic.conn !== conn) return;
  const track = mic.items[0].track;
  // O aparelho sumiu (o aviso "ended" pode ter se perdido): refazer a conexão com ele mudo não resolve nada.
  if (track.readyState === 'ended') return void recaptureMic('O microfone parou.');
  let stats;
  try {
    stats = await rtp.getStats(); // só o microfone: a tela compartilhada com som também manda áudio
  } catch {
    return;
  }
  let packets = 0;
  stats.forEach((r) => {
    if (r.type === 'outbound-rtp') packets += r.packetsSent || 0;
  });
  const now = Date.now();
  if (sentAudio.rtp !== rtp || packets > sentAudio.packets || track.muted) {
    // track.muted: o sistema calou o aparelho (ligação no celular); volta sozinho quando ela acabar.
    sentAudio = { rtp, packets, changedAt: now };
  } else if (now - sentAudio.changedAt > STALL_MS) {
    sentAudio.changedAt = now;
    conn.fail(Object.assign(new Error('Seu áudio parou de sair'), { code: 'send_stalled' }));
  }
}

// O servidor pede quando outras pessoas não estão recebendo o que eu transmito.
function onRepublishRequest() {
  const now = Date.now();
  if (!sender || now - lastRepublish < 30000) return;
  lastRepublish = now;
  sender.fail(Object.assign(new Error('Outras pessoas não estavam recebendo'), { code: 'republish' }));
}

function reportError(err, what, label = '', { quiet = false } = {}) {
  const info = explain(err, what, label);
  const key = `${what}|${info.code}|${label}`;
  const now = Date.now();
  const last = recentErrors.get(key) || 0;
  recentErrors.set(key, now);
  if (now - last < 20000) return;
  send({
    type: 'client-error',
    what,
    code: info.code,
    text: info.text,
    action: info.action,
    detail: String(err?.message || '').slice(0, 300),
  });
  if (!quiet) toast(`${info.text} ${info.action}`, { timeout: 9000 });
}

// ---------- uso do plano grátis ----------

// Soma o que chegou do Cloudflare (é isso que conta no plano grátis) e manda para o servidor.
async function reportUsage() {
  const pc = receiver?.pc;
  if (!pc) return;
  if (usagePc !== pc) {
    usageSeen.clear();
    usagePc = pc;
  }
  let delta = 0;
  try {
    const stats = await pc.getStats();
    stats.forEach((report) => {
      if (report.type !== 'inbound-rtp') return;
      const total = (report.bytesReceived || 0) + (report.headerBytesReceived || 0);
      const previous = usageSeen.get(report.id) || 0;
      if (total > previous) delta += total - previous;
      usageSeen.set(report.id, total);
    });
  } catch {
    return;
  }
  if (delta > 0) send({ type: 'usage', bytes: delta });
}

function onUsage(usage) {
  state.usage = usage;
  if (usage?.blocked) {
    warnQuota();
    if (local.camera) stopCamera();
    for (const id of [...local.screens.keys()]) stopScreen(id);
  } else {
    quotaWarned = false;
  }
  renderUsage();
  renderControls();
}

function warnQuota() {
  if (quotaWarned) return;
  quotaWarned = true;
  toast(QUOTA_MSG, { timeout: 10000 });
}

// ---------- telas e participantes ----------

function sortedParticipants() {
  return [...state.participants.values()].sort((a, b) => {
    if (a.id === state.me?.id) return -1;
    if (b.id === state.me?.id) return 1;
    return a.joinedAt - b.joinedAt;
  });
}

function cameraOf(pid) {
  for (const s of state.streams.values()) if (s.ownerId === pid && s.kind === 'camera') return s;
  return null;
}

function screenCountOf(pid) {
  if (pid === state.me?.id) return local.screens.size;
  let count = 0;
  for (const s of state.streams.values()) if (s.ownerId === pid && s.kind === 'screen') count++;
  return count;
}

function screenList() {
  const list = [];
  for (const e of local.screens.values()) list.push({ id: e.id, ownerId: state.me.id, label: e.label, mine: true, starting: e.starting });
  for (const s of state.streams.values()) {
    if (s.kind === 'screen' && s.ownerId !== state.me?.id && inMyVoice(s.ownerId)) {
      list.push({ id: s.id, ownerId: s.ownerId, label: s.label, mine: false });
    }
  }
  return list;
}

function initials(name = '?') {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts.at(-1)[0] : '')).toUpperCase();
}

// A foto da pessoa, ou as iniciais na cor dela.
function paintAvatar(el, { name, color, avatar }) {
  if (color) el.style.setProperty('--c', color);
  el.classList.toggle('photo', !!avatar);
  el.style.backgroundImage = avatar ? `url("${avatar}")` : '';
  el.textContent = initials(name);
}

// ---------- render ----------

function renderAll() {
  if (!state.inRoom) return;
  renderNoServers();
  renderControls();
  renderPeople();
  renderView();
  renderStage();
  renderChannels();
}

function renderControls() {
  // Fora de uma sala de voz só ficam microfone e fone (valem para quando entrar numa).
  const inVoice = !!state.voice;
  for (const id of ['#btn-cam', '#btn-sounds', '#btn-leave']) $(id).hidden = !inVoice;

  const mic = $('#btn-mic');
  mic.innerHTML = icon(state.micOn ? 'mic' : 'mic-off');
  mic.classList.toggle('off', !state.micOn);
  mic.classList.toggle('locked', !!state.account?.muted);
  mic.title = mic.ariaLabel = state.account?.muted ? 'Um admin te mutou' : state.micOn ? 'Desligar o microfone' : 'Ligar o microfone';

  const deafen = $('#btn-deafen');
  deafen.innerHTML = icon(state.deafened ? 'headphones-off' : 'headphones');
  deafen.classList.toggle('off', state.deafened);
  deafen.title = deafen.ariaLabel = state.deafened ? 'Voltar a ouvir' : 'Parar de ouvir a sala';

  const blocked = !!state.usage?.blocked;
  const cam = $('#btn-cam');
  cam.innerHTML = icon(local.camera ? 'video' : 'video-off');
  cam.classList.toggle('on', !!local.camera);
  cam.disabled = camStarting || (blocked && !local.camera);
  cam.title = cam.ariaLabel = local.camera ? 'Desligar a câmera' : 'Ligar a câmera';

  const screen = $('#btn-screen');
  screen.hidden = !canShareScreen || !inVoice;
  screen.innerHTML = icon('screen-share') + (local.screens.size ? `<span class="ctl-count">${local.screens.size}</span>` : '');
  screen.classList.toggle('on', local.screens.size > 0);
  screen.disabled = blocked;
  screen.title = screen.ariaLabel = local.screens.size ? 'Compartilhar mais uma tela ou janela' : 'Compartilhar tela ou janela';
}

// Ninguém ouve esta pessoa: ela se mutou ou o microfone dela não funciona.
const semMic = (p) => !p.micOn || !!p.mic;

// Quem aparece em Pessoas: os membros do servidor aberto (o host está em todos).
function serverPeople(server = currentServer()) {
  if (!server) return [];
  return sortedParticipants().filter((p) => p.id === state.me?.id || p.host || server.members.includes(p.userId));
}

// Admin mexe em quem não é admin; o host, em todos (menos nele mesmo). O servidor confere de novo.
function canManage(p) {
  const me = state.account;
  if (!me?.admin || !p || p.userId === me.id || p.host) return false;
  return !p.admin || !!me.host;
}

function personActions(p) {
  if (!canManage(p)) return '';
  const server = currentServer();
  const inThisServer = p.voice && state.channels.get(p.voice)?.serverId === server?.id;
  const btn = (act, iconName, text, cls = '') => `<button class="person-act ${cls}" type="button" data-act="${act}">${icon(iconName)}<span>${text}</span></button>`;
  return [
    btn('mute', p.muted ? 'mic' : 'mic-off', p.muted ? 'Desmutar' : 'Mutar'),
    inThisServer && btn('voice-kick', 'leave', 'Tirar da sala de voz'),
    state.account.host && !p.guest && btn('role', 'shield', p.admin ? 'Tirar o cargo de admin' : 'Tornar admin'),
    server?.members.includes(p.userId) && btn('kick', 'user-x', `Expulsar de ${server.name}`, 'danger'),
    btn('ban', 'ban', `Banir de ${server?.name || 'servidor'}`, 'danger'),
  ]
    .filter(Boolean)
    .join('');
}

function renderPeople() {
  if (!state.inRoom) return;
  const people = serverPeople();
  $('#people-count').textContent = people.length;
  const items = people.map((p) => {
    const mine = p.id === state.me.id;
    const hasCam = mine ? !!local.camera : !!cameraOf(p.id);
    const screens = screenCountOf(p.id);
    const li = document.createElement('li');
    li.className = 'person';
    li.dataset.speaker = p.id;
    li.dataset.id = p.id;
    li.classList.toggle('offline', !p.online);
    li.classList.toggle('connecting', !!p.connecting && !!p.voice);
    li.classList.toggle('expanded', state.expanded === p.id && !mine);

    const where = p.voice && state.channels.get(p.voice);
    let status = 'Reconectando…';
    if (p.online && !where) status = 'Fora das salas de voz';
    else if (p.online) {
      const doing = [hasCam && 'câmera ligada', screens && `${screens} ${screens > 1 ? 'telas' : 'tela'} ao vivo`].filter(Boolean).join(' · ');
      status = `Em ${where.name} · ${p.connecting ? 'conectando a voz…' : [SEM_MIC[p.mic], doing].filter(Boolean).join(' · ') || (p.deafened ? 'sem ouvir' : p.micOn ? 'na call' : 'mutado')}`;
    }
    if (where && p.casaToda && p.comodo && !p.deafened) status += ' · ouvindo a casa toda';
    if (p.muted) status += ' · mutado por um admin';
    const icons = where
      ? [p.connecting && DOTS, semMic(p) && icon('mic-off', 'bad'), p.deafened && icon('headphones-off', 'bad'), p.casaToda && p.comodo && !p.deafened && icon('ear'), hasCam && icon('video'), screens && icon('monitor')]
          .filter(Boolean)
          .join('')
      : '';
    const tag = p.host ? '<span class="admin-tag">host</span>' : p.admin ? '<span class="admin-tag">admin</span>' : p.guest ? '<span class="admin-tag visita">visita</span>' : '';

    li.innerHTML = `
      <div class="person-row">
        <div class="avatar sm"></div>
        <div class="person-main"><div class="person-name"></div><div class="person-status"></div></div>
        ${tag}
        <div class="person-icons">${icons}</div>
      </div>`;
    paintAvatar($('.avatar', li), p);
    $('.person-name', li).textContent = mine ? `${p.name} (você)` : p.name;
    $('.person-status', li).textContent = status;
    if (!mine) {
      li.title = canManage(p) ? 'Clique para ver as opções' : 'Clique para ajustar o volume';
      if (state.expanded === p.id) {
        const vol = document.createElement('label');
        vol.className = 'person-vol';
        vol.innerHTML = `${icon('volume')}<input type="range" min="0" max="100" aria-label="Volume (só para você)">`;
        $('input', vol).value = Math.round(volumeFor(p.id) * 100);
        li.append(vol);
        const actions = personActions(p);
        if (actions) {
          const box = document.createElement('div');
          box.className = 'person-actions';
          box.innerHTML = actions;
          li.append(box);
        }
      }
    }
    return li;
  });
  $('#people').replaceChildren(...items);
}

// ---------- menu do botão direito numa pessoa ----------
// Na lista de Pessoas, numa sala de voz da lista de canais ou no quadro dela no palco.

let menuPerson = null;

function openPersonMenu(p, x, y, anchor) {
  closePersonMenu();
  const mine = p.id === state.me?.id;
  const menu = $('#ctx-menu');
  const where = p.voice && state.channels.get(p.voice);
  const tileKey = `p:${p.id}`;
  const parts = [`<div class="ctx-head"><div class="avatar"></div><div><strong></strong><span></span></div></div>`];
  if (!mine && !p.guest && !state.account?.guest) parts.push(`<button class="ctx-item" type="button" data-ctx="dm">${icon('chat')}<span>Mensagem privada</span></button>`);
  if (tiles.has(tileKey) && !naSala()) {
    const pinned = state.pinned.includes(tileKey);
    parts.push(`<button class="ctx-item" type="button" data-ctx="${pinned ? 'unpin' : 'pin'}">${icon(pinned ? 'pin-off' : 'pin')}<span>${pinned ? 'Desafixar do palco' : 'Fixar no palco'}</span></button>`);
  }
  if (state.comodo && p.voice === state.voice && p.comodo !== state.comodo) parts.push(`<button class="ctx-item" type="button" data-ctx="ir">${icon('door')}<span>Ir para onde ${limpo(p.name)} está</span></button>`);
  if (!mine) parts.push(`<label class="ctx-vol" title="Volume (só para você)">${icon('volume')}<input type="range" min="0" max="100" aria-label="Volume (só para você)"></label>`);
  const actions = mine ? '' : personActions(p);
  if (actions) parts.push(`<div class="ctx-sep"></div>${actions}`);
  if (mine) parts.push(`<button class="ctx-item" type="button" data-ctx="roupa">${icon('camiseta')}<span>Guarda-roupa</span></button>`);
  if (mine) parts.push(`<button class="ctx-item" type="button" data-ctx="settings">${icon('settings')}<span>Configurações</span></button>`);
  menu.innerHTML = parts.join('');
  paintAvatar($('.ctx-head .avatar', menu), p);
  $('.ctx-head strong', menu).textContent = mine ? `${p.name} (você)` : p.name;
  $('.ctx-head span', menu).textContent = where ? `Em ${where.name}${p.comodo ? ` · ${comodoDe(p.comodo)?.nome}` : ''}` : p.online ? 'Fora das salas de voz' : 'Reconectando…';
  const vol = $('input', menu);
  if (vol) vol.value = Math.round(volumeFor(p.id) * 100);
  menu.hidden = false;
  // Fica inteiro dentro da tela.
  const box = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, innerWidth - box.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, innerHeight - box.height - 8))}px`;
  menuPerson = { id: p.id, anchor };
  anchor?.classList.add('menu-open');
}

function closePersonMenu() {
  if (!menuPerson) return;
  menuPerson.anchor?.classList.remove('menu-open');
  menuPerson = null;
  $('#ctx-menu').hidden = true;
}

const PERSON_TARGETS = '#people .person[data-id], #channel-list .ch-member[data-member], #stage .tile[data-key^="p:"], #sala .boneco[data-id]';

function personAt(el) {
  return state.participants.get(el.dataset.id || el.dataset.member || el.dataset.key.slice(2));
}

// No mouse, o menu abre no botão direito. No toque, abre num toque rápido: segurar o dedo é para
// arrastar (e o navegador transforma o "segurar" num botão direito, que aqui é ignorado).
function bindPersonMenu() {
  let lastPointer = 'mouse';
  let pressedAt = 0;
  let lastTap = { el: null, at: 0 };
  document.addEventListener(
    'pointerdown',
    (e) => {
      lastPointer = e.pointerType || 'mouse';
      pressedAt = Date.now();
    },
    true,
  );
  const byTouch = (e) => (e.pointerType || lastPointer) !== 'mouse';
  const HOLD_MS = 450; // dedo parado mais que isso foi "segurar", não toque
  document.addEventListener('contextmenu', (e) => {
    if (!state.inRoom) return;
    const el = e.target.closest(PERSON_TARGETS);
    if (!el) return closePersonMenu();
    const p = personAt(el);
    if (!p) return;
    e.preventDefault();
    if (byTouch(e)) return;
    openPersonMenu(p, e.clientX, e.clientY, el);
  });
  // Toque rápido numa pessoa (na lista, numa sala de voz ou no palco) abre o menu. Vem antes dos
  // outros cliques, para não abrir também as opções na lista de Pessoas.
  document.addEventListener(
    'click',
    (e) => {
      if (!state.inRoom || !byTouch(e) || e.target.closest('button, input, label, a, .person-vol, .person-actions')) return;
      const el = e.target.closest(PERSON_TARGETS);
      const p = el && personAt(el);
      if (!p) return;
      // Boneco parado na frente do nome de um jogo: quem tocou ali quer o jogo (a sala abre).
      if (el.matches('.boneco') && document.elementsFromPoint(e.clientX, e.clientY).some((x) => x.closest('.peca-etiqueta'))) return;
      e.preventDefault();
      e.stopPropagation();
      if (Date.now() - pressedAt > HOLD_MS) return;
      // Dois toques seguidos num quadro do palco são tela cheia, não menu.
      const now = Date.now();
      const double = lastTap.el === el && now - lastTap.at < 350;
      lastTap = { el, at: now };
      if (double) return closePersonMenu();
      openPersonMenu(p, e.clientX, e.clientY, el);
    },
    true,
  );
  $('#ctx-menu').addEventListener('click', (e) => {
    const p = state.participants.get(menuPerson?.id);
    const ctx = e.target.closest('[data-ctx]')?.dataset.ctx;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!p || (!ctx && !act)) return;
    closePersonMenu();
    if (ctx === 'dm') openDmWith(p);
    else if (ctx === 'ir') mudarComodo(p.comodo);
    else if (ctx === 'pin' || ctx === 'unpin') tileAction(`p:${p.id}`, ctx, tiles.get(`p:${p.id}`));
    else if (ctx === 'roupa') guardaRoupa.abrir();
    else if (ctx === 'settings') $('#btn-settings').click();
    else if (act) onPersonAction(act, p);
  });
  $('#ctx-menu').addEventListener('input', (e) => {
    const p = state.participants.get(menuPerson?.id);
    if (!p) return;
    store.set(`vol:${p.name}`, Number(e.target.value));
    applyVolumes();
  });
  document.addEventListener('pointerdown', (e) => {
    if (menuPerson && !e.target.closest('#ctx-menu')) closePersonMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePersonMenu();
  });
  window.addEventListener('resize', closePersonMenu);
  window.addEventListener('blur', closePersonMenu);
}

function onPersonAction(act, p) {
  const server = currentServer();
  if (act === 'mute') return send({ type: 'member:mute', userId: p.userId, muted: !p.muted });
  if (act === 'voice-kick') return send({ type: 'voice:kick', pid: p.id });
  if (act === 'role') {
    const ask = p.admin
      ? `Tirar o cargo de admin de ${p.name}?`
      : `Tornar ${p.name} admin? A pessoa vai poder mutar, expulsar e banir quem não é admin, apagar contas, tirar sons da mesa e arrastar canais e pessoas.`;
    if (!confirm(ask)) return;
    return adminApi('PUT', `/users/${p.userId}/admin`, { admin: !p.admin }).catch((err) => toast(err.message));
  }
  if (!server) return;
  if (act === 'kick' && confirm(`Expulsar ${p.name} de ${server.name}? A pessoa pode voltar se tiver o link de convite.`)) {
    send({ type: 'member:kick', userId: p.userId, serverId: server.id });
  }
  if (act === 'ban' && confirm(`Banir ${p.name} de ${server.name}? A pessoa sai e não consegue voltar nem com o convite (só o host desfaz).`)) {
    send({ type: 'member:kick', userId: p.userId, serverId: server.id, ban: true });
  }
}

function onPeopleClick(event) {
  if (event.target.closest('.person-vol')) return;
  const act = event.target.closest('[data-act]');
  if (act) {
    const p = state.participants.get(act.closest('.person')?.dataset.id);
    if (p) onPersonAction(act.dataset.act, p);
    return;
  }
  const li = event.target.closest('.person');
  if (!li || li.dataset.id === state.me.id) return;
  state.expanded = state.expanded === li.dataset.id ? null : li.dataset.id;
  renderPeople();
}

function onPeopleInput(event) {
  const li = event.target.closest('.person');
  if (!li) return;
  const name = state.participants.get(li.dataset.id)?.name;
  store.set(`vol:${name}`, Number(event.target.value));
  applyVolumes();
}

const VIDEO_KEY = 'v:yt'; // o quadro do vídeo do YouTube no palco

// Na casa, o único quadro é a tela de alguém passando no telão do cômodo.
function telaNoTelao() {
  if (!state.comodo) return null;
  return screenList().find((s) => !s.mine && state.watching.has(s.id)) || null;
}

function tileKeys() {
  if (ehCasa()) {
    const tela = telaNoTelao();
    return tela ? [`s:${tela.id}`] : [];
  }
  const keys = [];
  for (const s of screenList()) {
    if (s.mine ? state.previewing.has(s.id) : subs.has(s.id)) keys.push(`s:${s.id}`);
  }
  if (state.voice) for (const p of sortedParticipants()) if (p.voice === state.voice) keys.push(`p:${p.id}`);
  if (state.voice && state.videoOnStage) keys.unshift(VIDEO_KEY);
  return keys;
}

// Põe os quadros no lugar: os fixados em cima (grandes) e o resto na grade, ou numa faixa
// de quadros menores quando há algo fixado.
// Depois que a pessoa arrasta algum quadro, a ordem dela vale; quadros novos entram no fim.
function orderedKeys(keys) {
  if (!state.tileOrder) return keys;
  const known = state.tileOrder.filter((k) => keys.includes(k));
  state.tileOrder = [...known, ...keys.filter((k) => !known.includes(k))];
  return state.tileOrder;
}

function renderStage() {
  if (!state.inRoom) return;
  const keys = orderedKeys(tileKeys());
  // Quadro que sumiu (a pessoa saiu, a tela parou) sai dos fixados sozinho.
  state.pinned = state.pinned.filter((k) => keys.includes(k));
  for (const [key, tile] of tiles) {
    if (keys.includes(key)) continue;
    tile.el.remove();
    tiles.delete(key);
  }
  for (const key of keys) updateTile(key, tiles.get(key) || createTile(key));

  if (ehCasa()) {
    placeTiles($('#telao'), keys);
    $('#telao').hidden = !keys.length;
    $('#stage').classList.remove('has-focus');
    stageArrangement = '';
    renderCena();
    renderLivebar();
    for (const tile of tiles.values()) if (tile.stream && tile.video.paused) tile.video.play().catch(() => {});
    return;
  }
  const pinned = state.pinned;
  if (stageDragging) {
    // Quadro novo no meio do arrasto vai para o fim da grade; o resto fica onde a pessoa arrumou.
    for (const key of keys) if (!tiles.get(key).el.parentElement) $('#grid').append(tiles.get(key).el);
    return layoutGrid();
  }
  const rest = keys.filter((k) => !pinned.includes(k));
  const place = () => {
    placeTiles($('#focus'), pinned);
    placeTiles($('#grid'), rest);
    $('#stage').classList.toggle('has-focus', pinned.length > 0);
    $('#focus').hidden = !pinned.length;
    $('#focus').classList.toggle('single', pinned.length === 1);
    layoutGrid();
  };
  renderCena();
  // Só anima quando a arrumação muda (fixar, desafixar, alguém entrar ou sair), e com o palco à vista.
  const arrangement = `${pinned.join()}|${rest.join()}`;
  if (arrangement !== stageArrangement && stageArrangement && !$('#stage').hidden && !naSala()) animateTiles(place);
  else place();
  stageArrangement = arrangement;
  for (const tile of tiles.values()) if (tile.stream && tile.video.paused) tile.video.play().catch(() => {});
  renderLivebar();
}

let stageArrangement = '';

// A casa em 3D está à vista agora?
function naSala() {
  return !!sala && ehCasa() && !$('#stage').hidden;
}

// O vídeo do YouTube passa na tela do cômodo, a não ser que alguém esteja vendo uma tela compartilhada nela.
const tvNaSala = () => naSala() && !!state.music?.current && !state.videoNoPainel && !telaNoTelao();

function criarSala() {
  sala = new Sala($('#sala'), {
    send,
    agora: serverNow,
    euId: () => state.me?.id,
    servidor: () => state.channels.get(state.voice)?.serverId,
    pessoas: () => (state.comodo ? sortedParticipants().filter((p) => lugarDe(p) === meuLugar()) : []),
    temGente: (comodo) => [...state.participants.values()].some((p) => p.voice === state.voice && p.comodo === comodo),
    mudarComodo,
    nivel: voiceLevel,
    camera(pid) {
      if (pid === state.me?.id) return local.camera ? { stream: local.camera.stream, espelho: local.facing === 'user' && !settings.camId } : null;
      const cam = cameraOf(pid);
      const sub = cam && subs.get(cam.id);
      return sub?.status === 'ok' ? { stream: sub.mediaStream, espelho: false } : null;
    },
    icones: (p) => [p.connecting && p.online && DOTS, semMic(p) && icon('mic-off', 'bad'), p.deafened && icon('headphones-off', 'bad')].filter(Boolean).join(''),
    musica: () => state.music,
    videoNaTv: tvNaSala,
    videoEl: () => (tvNaSala() ? $('#yt-wrap') : null),
    telao: () => tiles.get(`s:${telaNoTelao()?.id}`)?.video || null,
    dePerto: () => settings.dePerto && (!!telaNoTelao() || (tvNaSala() && state.tvDePerto)),
    live: liveDe,
    assistir,
    jogando: () => !!jogos?.aberto,
    bola: () => jogos?.bola || null,
    papel: (pid) => jogos?.papel(pid) ?? null,
    batida: () => jogos?.batida() ?? null,
    brilhoDoJogo: () => jogos?.brilho() || null,
    mover(pos) {
      const me = state.participants.get(state.me?.id);
      if (me) me.pos = pos;
      send({ type: 'space:move', comodo: state.comodo, ...pos });
      closeSalaHint();
    },
    aoMover: () => settings.distancia && applyVolumes(),
  });
  jogos = new Jogos({
    pecas: $$('.sala-peca'),
    painel: $('#jogo'),
    ajuda: $('#jogo-ajuda'),
    botoes: $('#sala-jogar'),
    app: {
      send,
      eu: () => state.participants.get(state.me?.id),
      gente: () => sortedParticipants().filter((p) => lugarDe(p) === meuLugar()),
      agora: serverNow,
      audio: somDosJogos,
      aviso: toast,
      festejar: (que, jogo) => sala.comemorar(que, jogo),
      camera: (pid) => sala.camera(pid),
      ligarCamera: toggleCamera,
      volume(v) {
        if (v) store.set('batucada', (settings.batucada = v));
        return settings.batucada;
      },
      aoMudar: renderCena,
    },
  });
  setTimeout(() => sala.preparar(), 1200); // depois da animação de entrada, para nenhuma das duas engasgar
}

// A saída de som dos jogos: muda quando a pessoa está ensurdecida. A Batucada tem, além disso, o volume dela.
let saidaJogos = null;
function somDosJogos() {
  if (!audioCtx) return null;
  if (saidaJogos?.context !== audioCtx) {
    saidaJogos = audioCtx.createGain();
    saidaJogos.connect(audioCtx.destination);
  }
  saidaJogos.gain.value = state.deafened ? 0 : 0.65;
  return { ctx: audioCtx, saida: saidaJogos };
}

// ---------- telas na casa ----------

// O que o botão em cima do boneco mostra: null para quem não está transmitindo.
function liveDe(pid) {
  const telas = screenList().filter((s) => s.ownerId === pid);
  if (!telas.length) return null;
  if (telas[0].mine) return { minha: true, assistindo: false, html: `<span class="live-dot"></span>${telas[0].starting ? 'Iniciando…' : 'Ao vivo'}` };
  const i = telas.findIndex((s) => state.watching.has(s.id));
  const texto = i < 0 ? 'Assistir' : i < telas.length - 1 ? 'Próxima tela' : 'Parar de ver';
  return { minha: false, assistindo: i >= 0, html: `${icon(i < 0 ? 'tvplay' : 'x')}${texto}` };
}

// Clicou no botão em cima de alguém: a tela da pessoa desce no telão (ou passa para a próxima, ou fecha).
function assistir(pid) {
  const telas = screenList().filter((s) => s.ownerId === pid && !s.mine);
  const i = telas.findIndex((s) => state.watching.has(s.id));
  const proxima = telas[i + 1];
  if (!proxima) return fecharTelao();
  abrirTelao(proxima.id);
}

function abrirTelao(id) {
  tirarAviso(`live:${id}`);
  jogos?.fechar();
  state.watching.clear();
  if (state.view !== state.voice) showView(state.voice);
  watch(id);
  syncMusic();
}

function fecharTelao() {
  state.watching.clear();
  reconcile();
  renderAll();
  syncMusic();
}

// Chegar perto da tela (ou voltar a ver o cômodo inteiro).
function mudarPerto() {
  if (telaNoTelao()) {
    settings.dePerto = !settings.dePerto;
    store.set('dePerto', settings.dePerto);
  } else {
    state.tvDePerto = !(state.tvDePerto && settings.dePerto);
    if (state.tvDePerto) settings.dePerto = true;
  }
  renderStage();
}

// Os botões de chegar perto e de afastar: um em cima do próprio vídeo, outro na barra dos cômodos.
function renderPerto() {
  const tela = !!telaNoTelao();
  const video = tvNaSala();
  const perto = settings.dePerto && (tela || (video && !!state.tvDePerto));
  const nome = perto ? 'Ver o cômodo inteiro' : 'Chegar perto da tela';
  $('#sala').classList.toggle('de-perto', naSala() && perto);
  $('#btn-perto').hidden = !tela && !video;
  $('#btn-perto').innerHTML = icon(perto ? 'zoom-out' : 'zoom-in');
  $('#yt-perto').hidden = !video;
  $('#yt-perto').innerHTML = `${icon(perto ? 'zoom-out' : 'zoom-in')}<span>${perto ? 'Afastar' : 'Aproximar'}</span>`;
  for (const b of [$('#btn-perto'), $('#yt-perto')]) {
    b.title = nome;
    b.setAttribute('aria-label', nome);
  }
}

// A dica de como andar some quando a pessoa anda pela primeira vez.
function closeSalaHint() {
  if ($('#sala-dica').hidden) return;
  $('#sala-dica').hidden = true;
  store.set('dicaSala', true);
}

// ---------- a casa grande ----------
// Na tela cheia do computador, ou com o celular deitado, a casa ocupa a altura toda: o mapa dos cômodos e os
// controles viram colunas nos lados, onde não tem nada, e o painel fica fechado até alguém pedir.

const DEITADA = matchMedia('(max-height: 480px) and (min-width: 560px)');
const EM_PE = matchMedia('(max-width: 820px) and (orientation: portrait)');
const NO_DEDO = matchMedia('(pointer: coarse)');
const emTelaCheia = () => document.fullscreenElement === document.documentElement;
const casaGrande = () => $('#room').classList.contains('grande');

function arrumarCasa(on) {
  const grande = on && !EM_PE.matches && (emTelaCheia() || DEITADA.matches);
  if (grande !== casaGrande()) {
    $('#room').classList.toggle('grande', grande);
    $('#room').classList.toggle('side-hidden', grande || store.get('sideHidden', false));
    $('#room').classList.remove('channels-open');
    sala?.medir();
  }
  const cheia = emTelaCheia();
  const virar = EM_PE.matches && NO_DEDO.matches && !cheia;
  $('#btn-virar').hidden = !virar;
  $('#btn-virar').innerHTML = `${icon('virar')}Virar a tela`;
  const b = $('#btn-cheia');
  b.hidden = !on || virar || !document.fullscreenEnabled;
  b.innerHTML = `${icon(cheia ? 'minimize' : 'maximize')}<span class="hide-sm">${cheia ? 'Sair da tela cheia' : 'Tela cheia'}</span>`;
  b.title = cheia ? 'Sair da tela cheia (Esc)' : 'Tela cheia: a casa fica maior';
  b.setAttribute('aria-label', cheia ? 'Sair da tela cheia' : 'Tela cheia');
}

async function alternarTelaCheia() {
  if (emTelaCheia()) return document.exitFullscreen().catch(() => {});
  const vire = () => toast('Vire o celular de lado: a casa ocupa a tela toda.');
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    // O iPhone só abre vídeo em tela cheia; deitado, a casa já cresce sozinha.
    return NO_DEDO.matches ? vire() : toast('O navegador não deixou abrir a tela cheia.');
  }
  if (!NO_DEDO.matches) return;
  // No celular, deita a tela mesmo com o giro automático desligado. Onde não dá, a pessoa vira o aparelho.
  const travou = await screen.orientation?.lock?.('landscape').then(() => true, () => false);
  if (!travou && EM_PE.matches) vire();
}

// Saiu da casa (foi para um canal, por exemplo): a tela cheia era dela. Espera um pouco porque, quando a
// conexão cai e volta, a casa some só por um instante.
function largarTelaCheia() {
  setTimeout(() => !naSala() && emTelaCheia() && document.exitFullscreen().catch(() => {}), 900);
}

// O que o seu boneco veste. Vários cliques seguidos viram um aviso só para o servidor; o seu boneco troca na hora.
const guardaRoupa = new GuardaRoupa($('#guarda-roupa'), {
  eu: () => state.participants.get(state.me?.id),
  vestir(roupa) {
    const me = state.participants.get(state.me?.id);
    if (!me) return;
    me.roupa = roupa;
    if (naSala()) sala?.sincronizar();
    clearTimeout(guardaRoupa.avisar);
    guardaRoupa.avisar = setTimeout(() => send({ type: 'roupa', roupa }), 250);
  },
});

function renderCena() {
  const on = naSala();
  $('#room').classList.toggle('em-sala', on);
  arrumarCasa(on);
  $('#sala').hidden = !on;
  $('#btn-emotes').hidden = !on;
  if (!on) toggleEmotes(false);
  $('#btn-distancia').innerHTML = `${icon('ear')}<span>Som por distância</span>`;
  $('#btn-distancia').setAttribute('aria-pressed', String(settings.distancia));
  $('#btn-distancia').title = settings.distancia ? 'Ligado: quem está longe chega mais baixo' : 'Desligado: todo mundo do cômodo no mesmo volume';
  $('#btn-casa-toda').innerHTML = `${icon('house')}<span>Ouvir a casa toda</span>`;
  $('#btn-casa-toda').setAttribute('aria-pressed', String(settings.casaToda));
  $('#btn-casa-toda').title = settings.casaToda ? 'Ligado: você ouve todos os cômodos' : 'Desligado: você só ouve o seu cômodo';
  $('#btn-roupa').innerHTML = `${icon('camiseta')}<span>Guarda-roupa</span>`;
  $('#sala').classList.toggle('jogando', !!jogos?.aberto);
  renderPerto();
  const wasOn = sala?.visivel;
  sala?.mostrar(on);
  if (on && !wasOn && !store.get('dicaSala', false)) $('#sala-dica').hidden = false;
  if (on !== wasOn) {
    applyVolumes();
    renderVideoPlace();
    if (!on) largarTelaCheia();
  }
  if (on) {
    sala.sincronizar();
    sala.atualizarTv();
    renderMapa();
  }
  jogos?.cameras();
  renderClima();
  renderJogos();
}

// Troca o miolo só quando mudou, sem tirar o foco do botão em que a pessoa estava.
function repintar(caixa, html, chave) {
  if (caixa.dataset.html === html) return;
  const foco = caixa.contains(document.activeElement) && document.activeElement.dataset[chave];
  caixa.dataset.html = html;
  caixa.innerHTML = html;
  if (foco) $(`[data-${chave}="${foco}"]`, caixa)?.focus();
}

// A aba Jogos: todos os jogos da casa, por cômodo. Só existe para quem está numa casa.
function renderJogos() {
  $('#tab-games').hidden = !state.comodo;
  if (!state.comodo) {
    if (state.tab === 'games') setTab('people');
    return;
  }
  const gente = sortedParticipants().filter((p) => p.voice === state.voice);
  const atual = jogos?.aberto && naSala() ? jogos.atual : null;
  const aberto = atual && (Object.keys(JEITOS).find((k) => JEITOS[k].jogo === atual.id && JEITOS[k].modo === atual.jogo.modo) || atual.id);
  repintar(
    $('#jogos-lista'),
    COMODOS.filter((c) => c.jogos.length).map((c) => {
      const la = gente.filter((p) => p.comodo === c.id).map((p) => (p.id === state.me.id ? 'você' : p.name));
      const todos = c.jogos.flatMap((j) => [[j, JOGOS[j]], ...Object.keys(JEITOS).filter((k) => JEITOS[k].jogo === j).map((k) => [k, JEITOS[k].nome])]);
      const botoes = todos.map(([j, nome]) => `<button type="button" data-vai="${j}" aria-current="${j === aberto}" title="${c.id === state.comodo ? 'Abrir' : `Ir para ${c.nome} e abrir`} ${nome}"><span>${nome}</span><em title="Quantos jogam">${icon('users')}${cabem(j).replace(' a ', '–').replace(' ou mais', '+')}</em></button>`);
      return `<section class="${c.id === state.comodo ? 'aqui' : ''}"><h3>${icon(c.icone)}${c.nome}<small>${limpo(la.join(', '))}</small></h3><div>${botoes.join('')}</div></section>`;
    }).join(''),
    'vai',
  );
}

// A planta da casa: em que cômodo está cada um. Clicar leva para lá.
function renderMapa() {
  const gente = sortedParticipants().filter((p) => p.voice === state.voice);
  const html = COMODOS.map((c) => {
    const la = gente.filter((p) => p.comodo === c.id);
    const live = la.some((p) => screenCountOf(p.id));
    const quem = la.map((p) => (p.id === state.me.id ? 'você' : p.name)).join(', ');
    const pontos = la.slice(0, 3).map((p) => `<i data-speaker="${p.id}" style="--c:${limpo(p.color)}"></i>`).join('');
    return `<button type="button" data-comodo="${c.id}" class="${la.length ? 'acesa' : ''}" aria-current="${c.id === state.comodo}" title="${c.nome}: ${limpo(quem) || 'vazio'}. ${c.jogos.length ? `Tem ${juntar(c.jogos.map((j) => JOGOS[j]))}` : 'Só para filmes'}">${icon(c.icone)}<span>${c.nome}</span><em>${pontos}${la.length > 3 ? `+${la.length - 3}` : ''}</em>${live ? '<b class="live-dot"></b>' : ''}</button>`;
  }).join('');
  const mapa = $('#casa-mapa');
  repintar(mapa, html, 'comodo');
  // Onde o mapa não cabe inteiro, o cômodo atual fica à vista.
  const em = `${state.comodo || ''}${casaGrande() ? ' em coluna' : ''}`;
  if (mapa.dataset.em !== em) {
    mapa.dataset.em = em;
    const b = $('[aria-current="true"]', mapa);
    if (b) mapa.scrollTo(b.offsetLeft - (mapa.clientWidth - b.offsetWidth) / 2, b.offsetTop - (mapa.clientHeight - b.offsetHeight) / 2);
  }
  $$('.sala-porta').forEach((el, i) => {
    const c = COMODOS[indiceDe(state.comodo) + (i ? 1 : -1)];
    if (!c) return;
    const n = gente.filter((p) => p.comodo === c.id).length;
    const porta = `${i ? '' : icon('volta')}<span>${c.nome}</span>${n ? `<b>${n}</b>` : ''}${i ? icon('vai') : ''}`;
    if (el.dataset.html !== porta) {
      el.innerHTML = el.dataset.html = porta;
      sala.medir();
    }
    el.setAttribute('aria-label', `Ir para ${c.nome}`);
  });
}

// ---------- clima ----------
// A luz da sala e as cores do app. Numa sala de voz vale o que escolheram lá; se ninguém escolheu
// (ou fora delas), o da pessoa; e no automático, o da hora do dia.

const climaMeu = () => (CLIMAS[settings.clima] ? settings.clima : climaDaHora());
const climaAtual = () => state.channels.get(state.voice)?.clima || climaMeu();
let climaPintado = null;

function renderClima() {
  if (!state.inRoom) return;
  const id = climaAtual();
  if (id !== climaPintado) {
    climaPintado = id;
    pintarCasa(id);
    $('#btn-clima').innerHTML = icon(CLIMAS[id].icone);
    $('#btn-clima').title = `Clima: ${CLIMAS[id].nome}`;
    $('#btn-clima').setAttribute('aria-label', `Clima: ${CLIMAS[id].nome}. Trocar`);
  }
  sala?.clima(id);
  ambiente.tocar(settings.ambiente && !state.deafened ? CLIMAS[id].som : null);
  if (!$('#clima-menu').hidden) renderClimaMenu();
}

function renderClimaMenu() {
  const voice = state.channels.get(state.voice);
  const chosen = voice ? voice.clima : CLIMAS[settings.clima] ? settings.clima : null;
  $('#clima-para').textContent = voice ? `para todo mundo em ${voice.name}` : 'só para você';
  const option = (id, c, name, note) => {
    const swatch = [c.css['panel-2'], c.css.accent, c.css.luz].map((cor) => `<i style="background:${cor}"></i>`).join('');
    return `<button class="clima-op" type="button" role="radio" data-clima="${id}" aria-checked="${(chosen || '') === id}">
      <span class="clima-amostra" style="background:${c.css.bg};color:${c.css.accent}">${icon(id ? c.icone : 'clock')}<span class="clima-cores">${swatch}</span></span>
      <strong>${name}</strong><small>${note}</small></button>`;
  };
  const clock = CLIMAS[voice ? climaMeu() : climaDaHora()];
  const html = [...Object.entries(CLIMAS).map(([id, c]) => option(id, c, c.nome, c.resumo)), option('', clock, 'Automático', `Agora: ${clock.nome}`)].join('');
  const grid = $('#clima-grade');
  if (grid.dataset.html !== html) {
    grid.dataset.html = html;
    const focused = document.activeElement?.closest?.('.clima-op')?.dataset.clima;
    grid.innerHTML = html;
    if (focused !== undefined) $(`.clima-op[data-clima="${focused}"]`, grid)?.focus();
  }
  $('#amb-on').checked = settings.ambiente;
  $('#amb-vol-linha').hidden = !settings.ambiente;
  $('#amb-vol').value = settings.ambienteVol;
}

function toggleClimaMenu(open = $('#clima-menu').hidden) {
  $('#clima-menu').hidden = !open;
  $('#btn-clima').setAttribute('aria-expanded', String(open));
  if (open) renderClimaMenu();
}

function setMyClima(id) {
  settings.clima = CLIMAS[id] ? id : 'auto';
  store.set('clima', settings.clima);
  renderClima();
}

function pickClima(id) {
  const voice = state.channels.get(state.voice);
  if (!voice) return setMyClima(id);
  // Já muda aqui; o servidor avisa os outros.
  voice.clima = id || null;
  send({ type: 'room:clima', clima: voice.clima });
  renderClima();
}

// ---------- reagir ----------

function toggleEmotes(open = $('#emotes').hidden) {
  $('#emotes').hidden = !open;
  $('#btn-emotes').classList.toggle('on', open);
  $('#btn-emotes').setAttribute('aria-expanded', String(open));
}

function bindSala() {
  $('#emotes').innerHTML =
    EMOTES.map((e, i) => `<button type="button" data-emote="${e}" title="Tecla ${i + 1}">${e}</button>`).join('') +
    `<button type="button" data-emote="pulo" title="Pular (Espaço)" aria-label="Pular">${icon('jump')}</button>`;
  $('#btn-emotes').addEventListener('click', () => toggleEmotes());
  $('#emotes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-emote]');
    if (b) sala?.reagir(b.dataset.emote);
  });
  $('#casa-mapa').addEventListener('click', (e) => {
    const b = e.target.closest('[data-comodo]');
    if (b) mudarComodo(b.dataset.comodo);
  });
  $('#jogos-lista').addEventListener('click', (e) => {
    const b = e.target.closest('[data-vai]');
    if (b) irAoJogo(b.dataset.vai);
  });
  $$('.sala-porta').forEach((el, i) => el.addEventListener('click', () => sala?.sairPelaPorta(i ? 1 : -1)));
  $('#btn-chamar').addEventListener('click', chamarTodos);
  $('#btn-perto').addEventListener('click', mudarPerto);
  $('#yt-perto').addEventListener('click', mudarPerto);
  $('#btn-cheia').addEventListener('click', alternarTelaCheia);
  $('#btn-virar').addEventListener('click', alternarTelaCheia);
  const mudouTela = () => state.inRoom && renderCena();
  document.addEventListener('fullscreenchange', mudouTela);
  for (const tela of [DEITADA, EM_PE]) tela.addEventListener('change', mudouTela);
  $('#sala-dica-x').addEventListener('click', closeSalaHint);
  $('#btn-distancia').addEventListener('click', () => {
    settings.distancia = !settings.distancia;
    store.set('distancia', settings.distancia);
    renderCena();
    applyVolumes();
    if (settings.distancia) sala?.mostrarAlcance();
    toast(settings.distancia ? 'Perto, a voz chega inteira; no outro canto do cômodo, baixinha.' : 'Todo mundo do cômodo no mesmo volume.', { timeout: 4000 });
  });
  $('#btn-roupa').addEventListener('click', () => guardaRoupa.abrir());
  $('#btn-casa-toda').addEventListener('click', () => {
    settings.casaToda = !settings.casaToda;
    store.set('casaToda', settings.casaToda);
    send({ type: 'update', casaToda: settings.casaToda });
    reconcile();
    renderCena();
    applyVolumes();
    toast(settings.casaToda ? 'Agora você ouve todos os cômodos. Quem está neles só ouve você se ligar isso também.' : 'Agora você só ouve o seu cômodo.', { timeout: 5000 });
  });
  const openVideoTab = () => {
    $('#room').classList.remove('side-hidden');
    if (!casaGrande()) store.set('sideHidden', false);
    setTab('music');
    $('#music-url').focus();
  };
  $('#sala-tv').addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.music?.current && state.videoNoPainel) return bringVideoToStage();
    openVideoTab();
  });
  $('#sala-tv').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.click();
  });
  $('#btn-clima').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleClimaMenu();
  });
  $('#clima-grade').addEventListener('click', (e) => {
    const b = e.target.closest('[data-clima]');
    if (b) pickClima(b.dataset.clima);
  });
  $('#amb-on').addEventListener('change', (e) => {
    settings.ambiente = e.target.checked;
    store.set('ambiente', settings.ambiente);
    renderClima();
    renderClimaMenu();
    if (settings.ambiente && !CLIMAS[climaAtual()].som) toast(`O clima ${CLIMAS[climaAtual()].nome} não tem som ambiente. Tente Chuva, Abajur ou Manhã.`);
  });
  $('#amb-vol').addEventListener('input', (e) => {
    settings.ambienteVol = Number(e.target.value);
    store.set('ambienteVol', settings.ambienteVol);
    ambiente.ajustar(settings.ambienteVol / 100);
  });
  document.addEventListener('click', (e) => {
    // composedPath: escolher um clima redesenha o menu, e aí o botão clicado já não está mais dentro dele.
    const inside = e.composedPath().some((el) => el.id === 'clima-menu' || el.id === 'btn-clima');
    if (!$('#clima-menu').hidden && !inside) toggleClimaMenu(false);
    if (!$('#emotes').hidden && !e.target.closest('#emotes, #btn-emotes')) toggleEmotes(false);
  });
}

// Coloca os quadros de keys dentro de box, nessa ordem, mexendo só no que mudou de lugar
// (tirar e pôr de volta um vídeo faz ele piscar).
function placeTiles(box, keys) {
  keys.forEach((key, i) => {
    const el = tiles.get(key).el;
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
  });
}

function createTile(key) {
  const el = document.createElement('div');
  el.className = key === VIDEO_KEY ? 'tile video-tile' : 'tile';
  el.dataset.key = key;
  el.innerHTML = `
    <video autoplay playsinline muted></video>
    <div class="avatar"></div>
    <span class="tile-dots dots" title="Conectando a voz…"><i></i><i></i><i></i></span>
    <div class="tile-status"></div>
    <div class="tile-label"><span class="tile-icons"></span><span class="name"></span></div>
    <div class="tile-actions"></div>`;
  const tile = {
    el,
    video: $('video', el),
    avatar: $('.avatar', el),
    status: $('.tile-status', el),
    name: $('.name', el),
    icons: $('.tile-icons', el),
    actions: $('.tile-actions', el),
    stream: null,
    actionsKey: '',
    iconsKey: '',
  };
  el.addEventListener('dblclick', (e) => {
    if (e.target.closest('button')) return;
    if (key === VIDEO_KEY) toggleVideoFull();
    else toggleFullscreen(tile);
  });
  tile.actions.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) tileAction(key, button.dataset.act, tile);
  });
  tiles.set(key, tile);
  return tile;
}

const ACTIONS = {
  flip: ['flip', 'Virar a câmera'],
  mute: ['volume', 'Silenciar o som da tela'],
  unmute: ['volume-off', 'Ativar o som da tela'],
  pin: ['pin', 'Fixar'],
  unpin: ['pin-off', 'Desafixar'],
  fullscreen: ['maximize', 'Tela cheia'],
  close: ['x', 'Fechar'],
  afastar: ['zoom-out', 'Ver o cômodo inteiro'],
  aproximar: ['zoom-in', 'Chegar perto da tela'],
};

function updateTile(key, tile) {
  const type = key[0];
  const id = key.slice(2);
  let stream = null;
  let name = '';
  let status = '';
  let speaker = '';
  let mirror = false;
  let icons = '';
  let actions = [state.pinned.includes(key) ? 'unpin' : 'pin', 'fullscreen'];

  if (type === 'v') {
    const current = state.music?.current;
    name = current ? `Vídeo · ${current.title}` : 'Vídeo · nada tocando';
    actions = [...actions, 'close'];
  } else if (type === 'p') {
    const p = state.participants.get(id);
    const mine = id === state.me.id;
    name = mine ? `${p.name} (você)` : p.name;
    speaker = id;
    paintAvatar(tile.avatar, p);
    tile.el.style.setProperty('--c', p.color);
    if (mine) {
      stream = local.camera?.stream || null;
      mirror = !!local.camera && local.facing === 'user' && !settings.camId;
      if (local.camera && local.multipleCams) actions = ['flip', ...actions];
    } else {
      const cam = cameraOf(id);
      const sub = cam && subs.get(cam.id);
      stream = sub?.status === 'ok' ? sub.mediaStream : null;
    }
    icons = [semMic(p) && icon('mic-off', 'bad'), p.deafened && icon('headphones-off', 'bad')].filter(Boolean).join('');
    tile.el.classList.toggle('offline', !p.online);
    tile.el.classList.toggle('connecting', !!p.connecting && p.online);
    if (!p.online) status = 'Reconectando…';
  } else {
    const info = screenList().find((s) => s.id === id);
    const owner = state.participants.get(info.ownerId);
    name = `${info.mine ? 'Você' : owner?.name || '?'} · ${info.label}`;
    tile.el.style.setProperty('--c', owner?.color || '');
    actions = [...actions, 'close'];
    if (info.mine) {
      stream = local.screens.get(id)?.stream || null;
    } else {
      const sub = subs.get(id);
      stream = sub?.status === 'ok' ? sub.mediaStream : null;
      if (sub?.status === 'loading') status = 'Abrindo a tela…';
      if (sub?.status === 'error') status = 'Não deu para abrir. Tentando de novo…';
      if (sub?.mediaStream.getAudioTracks().length) actions = [sub.muted ? 'unmute' : 'mute', ...actions];
    }
  }

  if (state.comodo) actions = [settings.dePerto ? 'afastar' : 'aproximar', ...actions.filter((a) => a !== 'pin' && a !== 'unpin')];
  tile.el.classList.toggle('screen', type === 's');
  tile.el.classList.toggle('pinned', state.pinned.includes(key));
  tile.el.classList.toggle('mirror', mirror);
  tile.el.classList.toggle('has-video', !!stream?.getVideoTracks().length);
  tile.el.dataset.speaker = speaker;
  if (tile.stream !== stream) {
    tile.stream = stream;
    tile.video.srcObject = stream;
  }
  tile.name.textContent = name;
  tile.status.textContent = status;
  tile.status.hidden = !status;
  if (tile.iconsKey !== icons) {
    tile.iconsKey = icons;
    tile.icons.innerHTML = icons;
  }
  const actionsKey = actions.join();
  if (tile.actionsKey !== actionsKey) {
    tile.actionsKey = actionsKey;
    tile.actions.innerHTML = actions
      .map((act) => `<button class="tile-btn" type="button" data-act="${act}" title="${ACTIONS[act][1]}" aria-label="${ACTIONS[act][1]}">${icon(ACTIONS[act][0])}</button>`)
      .join('');
  }
}

function tileAction(key, act, tile) {
  const id = key.slice(2);
  if (act === 'pin') {
    if (!state.pinned.includes(key)) state.pinned.push(key);
    renderStage();
  } else if (act === 'unpin') {
    state.pinned = state.pinned.filter((k) => k !== key);
    renderStage();
  } else if (act === 'fullscreen') {
    if (key === VIDEO_KEY) toggleVideoFull();
    else toggleFullscreen(tile);
  } else if (act === 'afastar' || act === 'aproximar') {
    mudarPerto();
  } else if (act === 'flip') {
    flipCamera();
  } else if (act === 'mute' || act === 'unmute') {
    const sub = subs.get(id);
    if (!sub) return;
    sub.muted = act === 'mute';
    for (const el of sub.audioEls) el.muted = shouldMute(el);
    renderStage();
  } else if (act === 'close' && key === VIDEO_KEY) {
    // O vídeo volta para a aba Vídeo.
    state.videoOnStage = false;
    state.pinned = state.pinned.filter((k) => k !== VIDEO_KEY);
    renderStage();
    renderMusic();
  } else if (act === 'close') {
    if (local.screens.has(id)) {
      state.previewing.delete(id);
      renderStage();
    } else if (state.comodo) {
      fecharTelao();
    } else {
      unwatch(id);
    }
  }
}

function toggleFullscreen(tile) {
  if (document.fullscreenElement === tile.el) return document.exitFullscreen().catch(() => {});
  if (tile.el.requestFullscreen) tile.el.requestFullscreen().catch(() => {});
  else tile.video.webkitEnterFullscreen?.();
}

// ---------- arrastar os quadros do palco ----------
// Como os widgets do celular: enquanto o quadro é arrastado, ele já ocupa o lugar onde vai cair e os
// outros abrem espaço (com animação). Soltar na área dos fixados fixa o quadro; tirar de lá desafixa.
// A ordem vale só para quem arrastou.

let stageDragging = false;

function bindStageDrag() {
  makeDraggable($('#stage'), {
    selector: '.tile',
    canDrag: (el, e) => !e.target.closest('button') && !document.fullscreenElement && tiles.size > 1,
    onMove(el, x, y, ghost) {
      if (!stageDragging) {
        stageDragging = true;
        document.body.classList.add('stage-dragging');
      }
      liveMoveTile(el, x, y, ghost);
    },
    onDrop() {
      commitStageOrder();
    },
    onEnd() {
      stageDragging = false;
      document.body.classList.remove('stage-dragging');
      renderStage();
    },
    settle: true,
  });
}

function inside(box, x, y) {
  const r = box.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

// Onde o quadro fica de verdade, sem a animação que está movendo ele agora (as animações do FLIP
// usam origem no canto de cima, então dá para descontar o deslocamento e a escala).
function layoutRect(t) {
  const r = t.getBoundingClientRect();
  const tr = getComputedStyle(t).transform;
  if (!tr || tr === 'none') return r;
  const m = new DOMMatrixReadOnly(tr);
  const width = r.width / (m.a || 1);
  const height = r.height / (m.d || 1);
  const left = r.left - m.e;
  const top = r.top - m.f;
  return { left, top, width, height, right: left + width, bottom: top + height };
}

// Quem decide é o centro do quadro arrastado: passou do meio de um vizinho, já troca de lugar com
// ele (como os widgets do celular). Fica antes de todo quadro que está numa linha de baixo, ou na
// mesma linha mais à direita (numa coluna só, mais abaixo).
function liveMoveTile(el, x, y, ghost) {
  const g = ghost?.getBoundingClientRect();
  const cx = g ? g.left + g.width / 2 : x;
  const cy = g ? g.top + g.height / 2 : y;
  const focus = $('#focus');
  const grid = $('#grid');
  const area = !focus.hidden && inside(focus, cx, cy) ? focus : inside(grid, cx, cy) ? grid : !focus.hidden && inside(focus, x, y) ? focus : inside(grid, x, y) ? grid : null;
  if (!area) return;
  edgeScroll(area, cx);
  const others = [...area.children].filter((t) => t.classList.contains('tile') && t !== el);
  const rects = others.map(layoutRect);
  // Lado a lado (linhas) ou um embaixo do outro (coluna)?
  const sideBySide = rects.some((a, i) => rects.some((b, j) => i !== j && Math.abs(a.top - b.top) < 4));
  // Basta o quadro arrastado cobrir mais da metade do vizinho para trocar com ele: a borda da frente
  // dele passou do meio do vizinho. Vindo de outra área, vale o centro.
  const inArea = el.parentElement === area;
  const half = (sideBySide ? g?.width || 0 : g?.height || 0) / 2;
  const pos = sideBySide ? cx : cy;
  let index = 0;
  rects.forEach((r, i) => {
    let before;
    if (cy > r.bottom) before = true;
    else if (cy < r.top) before = false;
    else {
      const middle = sideBySide ? r.left + r.width / 2 : r.top + r.height / 2;
      const wasBefore = inArea && !!(others[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (!inArea) before = pos > middle;
      else if (wasBefore) before = pos - half >= middle; // continua antes até a borda de trás do arrastado passar o meio dele
      else before = pos + half > middle; // passa a ficar antes quando a borda da frente passa o meio
    }
    if (before) index++;
  });
  const next = others[index] || null;
  if (el.parentElement === area && el.nextElementSibling === next) return;
  animateTiles(() => {
    area.insertBefore(el, next);
    $('#focus').classList.toggle('single', $('#focus').children.length === 1);
    layoutGrid();
  });
}

// A faixa de quadros menores rola sozinha quando o quadro chega perto da borda dela.
function edgeScroll(area, cx) {
  if (area.id !== 'grid' || area.scrollWidth <= area.clientWidth) return;
  const r = area.getBoundingClientRect();
  if (cx < r.left + 48) area.scrollLeft -= 14;
  else if (cx > r.right - 48) area.scrollLeft += 14;
}

// FLIP: guarda onde cada quadro estava (e o tamanho), aplica a mudança e anima cada um do lugar
// antigo para o novo. Quadro que acabou de aparecer entra crescendo.
function animateTiles(change) {
  const before = new Map([...$$('#stage .tile')].map((t) => [t, t.getBoundingClientRect()]));
  change();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const t of $$('#stage .tile')) {
    const a = before.get(t);
    if (!a) {
      t.animate([{ opacity: 0, transform: 'scale(0.92)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
      continue;
    }
    const b = t.getBoundingClientRect();
    if (!b.width || !a.width) continue;
    const dx = a.left - b.left;
    const dy = a.top - b.top;
    const sx = a.width / b.width;
    const sy = a.height / b.height;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) continue;
    t.animate(
      [
        { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      { duration: 260, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
    );
  }
}

function commitStageOrder() {
  const keysIn = (box) => [...box.children].map((t) => t.dataset.key).filter((k) => k && tiles.has(k));
  const pinned = keysIn($('#focus'));
  const rest = keysIn($('#grid'));
  state.pinned = pinned;
  state.tileOrder = [...rest, ...pinned];
}

// Escolhe o número de colunas que deixa os quadros (16:9) maiores no espaço disponível:
// na grade (sem nada fixado) ou na área dos fixados (com mais de um).
function layoutGrid() {
  const grid = $('#grid');
  const focus = $('#focus');
  // Conta o que está na tela (no meio de um arrasto, isso muda antes do estado).
  const pinned = focus.hidden ? 0 : focus.children.length;
  if (pinned) grid.style.removeProperty('--tile-w');
  else fitTiles(grid, grid.children.length);
  if (pinned > 1) fitTiles(focus, pinned);
  else focus.style.removeProperty('--tile-w');
}

function fitTiles(box, n) {
  if (!n) return;
  const gap = 8;
  const width = box.clientWidth;
  const height = box.clientHeight;
  if (!width || !height) return;
  let best = 0;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    let w = (width - gap * (cols - 1)) / cols;
    const h = (w * 9) / 16;
    if (h * rows + gap * (rows - 1) > height) w = (((height - gap * (rows - 1)) / rows) * 16) / 9;
    best = Math.max(best, Math.floor(w));
  }
  box.style.setProperty('--tile-w', `${Math.max(best, 120)}px`);
}

function renderLivebar() {
  const bar = $('#livebar');
  // Na casa, as telas dos outros se abrem pelo boneco; aqui fica só a minha, para eu poder parar.
  const list = screenList().filter((s) => !state.comodo || s.mine);
  bar.hidden = !list.length;
  bar.replaceChildren(
    ...list.map((s) => {
      const owner = state.participants.get(s.ownerId);
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.style.setProperty('--c', owner?.color || '');
      chip.innerHTML = `<span class="live-dot"></span><span class="chip-text"></span>`;
      $('.chip-text', chip).textContent = `${s.mine ? 'Você' : owner?.name || '?'} · ${s.label}`;
      const buttons = [];
      if (s.mine) {
        if (s.starting) buttons.push(['', 'Iniciando…', 'ghost', true]);
        else if (!state.comodo) buttons.push([state.previewing.has(s.id) ? 'hide' : 'preview', state.previewing.has(s.id) ? 'Esconder' : 'Ver', 'ghost']);
        buttons.push(['stop', 'Parar', 'danger']);
      } else {
        buttons.push(state.watching.has(s.id) ? ['unwatch', 'Fechar', 'ghost'] : ['watch', 'Assistir', '']);
      }
      for (const [act, text, variant, disabled] of buttons) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `chip-btn ${variant}`;
        b.textContent = text;
        b.dataset.act = act;
        b.dataset.id = s.id;
        b.disabled = !!disabled;
        chip.append(b);
      }
      return chip;
    }),
  );
}

function onLivebarClick(event) {
  const b = event.target.closest('button[data-act]');
  if (!b) return;
  const { act, id } = b.dataset;
  if (act === 'watch') watch(id);
  if (act === 'unwatch') unwatch(id);
  if (act === 'stop') stopScreen(id);
  if (act === 'preview') state.previewing.add(id);
  if (act === 'hide') state.previewing.delete(id);
  renderStage();
}

// ---------- abas e chat ----------

function setTab(tab) {
  state.tab = tab;
  if (tab === 'chat') {
    state.unread = 0;
    if (state.voice) markRead(state.voice);
  }
  for (const b of $$('.tab')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  for (const panel of $$('[data-panel]')) panel.classList.toggle('inactive', panel.dataset.panel !== tab);
  renderBadge();
  if (tab === 'chat' && voiceChat) voiceChat.box.scrollTop = voiceChat.box.scrollHeight;
}

function renderBadge() {
  const badge = $('#chat-badge');
  badge.hidden = !state.unread;
  badge.textContent = state.unread > 9 ? '9+' : state.unread;
}

// ---------- canais ----------

const chats = new Map(); // id do canal -> { list, loaded, loading, more }
const chatViews = []; // o canal de texto no meio da tela e o chat da sala de voz, ao lado
const readUpTo = new Map();
const INLINE_IMAGE = /^image\/(png|jpeg|gif|webp|avif)$/;

// ---------- servidores ----------

function sortedServers() {
  return [...state.servers.values()].sort((a, b) => a.createdAt - b.createdAt);
}

const inviteLink = (s) => `${location.origin}/convite/${s.invite}`;

// Aceita o código sozinho ou o link inteiro.
const parseInvite = (text) => /convite[=/]([\w-]{4,32})/.exec(text)?.[1] || text.trim();

function joinByInvite(text) {
  const code = parseInvite(String(text || ''));
  if (!code) return;
  $('#no-servers-error').textContent = '';
  send({ type: 'server:join', code });
}

function onServerJoined({ id, name, already }) {
  store.set('invite', null);
  $('#no-servers-code').value = '';
  toast(already ? `Você já está em ${name}.` : `Você entrou em ${name}!`);
  // A lista nova de servidores pode chegar logo depois deste aviso.
  const open = () => {
    if (!state.servers.has(id)) return false;
    state.view = null;
    selectServer(id);
    return true;
  };
  if (!open()) setTimeout(open, 300);
}

function copyInvite(s) {
  if (s?.invite) copyLink(inviteLink(s), `Link de convite de ${s.name}`);
}

async function copyLink(link, what) {
  try {
    await navigator.clipboard.writeText(link);
  } catch {
    // Navegador sem acesso à área de transferência: copia pelo jeito antigo.
    const area = Object.assign(document.createElement('textarea'), { value: link });
    document.body.append(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    if (!copied) {
      try {
        prompt(`${what}:`, link);
      } catch {
        toast(`${what}: ${link}`, { timeout: 20000 });
      }
      return;
    }
  }
  toast(`${what} copiado.`);
}

// ---------- passe de visita ----------
// Um link que abre a porta sem conta até a hora escolhida. Quem entra por ele sai sozinho no fim.

const passLink = (code) => `${location.origin}/visita/${code}`;
let passChoice = 0;

function passOptions() {
  const hours = (h) => Date.now() + h * 3_600_000;
  const morning = new Date();
  if (morning.getHours() >= 4) morning.setDate(morning.getDate() + 1);
  morning.setHours(6, 0, 0, 0);
  return [
    { name: 'Só hoje', until: morning.getTime() },
    { name: '3 horas', until: hours(3) },
    { name: '3 dias', until: hours(72) },
  ];
}

function openPasses() {
  if (!currentServer()?.invite) return;
  passChoice = 0;
  renderPasses();
  $('#pass-dialog').showModal();
}

function renderPasses() {
  const s = currentServer();
  $('#pass-title').textContent = `Passe de visita para ${s?.name || ''}`;
  $('#pass-opcoes').innerHTML = passOptions()
    .map((o, i) => `<button class="pass-op" type="button" role="radio" aria-checked="${i === passChoice}" data-pass-op="${i}"><strong>${o.name}</strong><small>${untilText(o.until)}</small></button>`)
    .join('');
  $('#pass-lista').replaceChildren(
    ...(s?.passes || []).map((x) => {
      const li = document.createElement('li');
      li.className = 'admin-item';
      li.innerHTML = `<div class="admin-row"><div class="admin-main"><div class="admin-name"></div><div class="admin-sub"></div></div>
        <button class="btn secondary small" type="button" data-pass-copy="${x.code}">${icon('link')}Copiar link</button>
        <button class="icon-btn sm" type="button" data-pass-cancel="${x.code}" aria-label="Cancelar o passe" title="Cancelar o passe">${icon('x')}</button></div>`;
      $('.admin-name', li).textContent = `Vale ${untilText(x.exp)}`;
      $('.admin-sub', li).textContent = `Criado por ${x.by} · ${x.guests ? `${x.guests} ${x.guests === 1 ? 'visita entrou' : 'visitas entraram'}` : 'ninguém usou ainda'}`;
      return li;
    }),
  );
}

function copyPass(code) {
  copyLink(passLink(code), 'Link do passe de visita');
  if ($('#pass-dialog').open) renderPasses();
}

function bindPasses() {
  $('#pass-form').addEventListener('submit', (e) => {
    e.preventDefault();
    send({ type: 'pass:create', serverId: currentServer()?.id, until: passOptions()[passChoice].until });
  });
  $('#pass-close').addEventListener('click', () => $('#pass-dialog').close());
  $('#pass-dialog').addEventListener('click', (e) => {
    const op = e.target.closest('[data-pass-op]');
    if (op) {
      passChoice = Number(op.dataset.passOp);
      renderPasses();
      $(`[data-pass-op="${passChoice}"]`).focus();
    }
    const copy = e.target.closest('[data-pass-copy]');
    if (copy) copyPass(copy.dataset.passCopy);
    const cancel = e.target.closest('[data-pass-cancel]');
    if (cancel) send({ type: 'pass:cancel', serverId: currentServer()?.id, code: cancel.dataset.passCancel });
  });
}

// Sem servidor nenhum: a tela de "que pena" cobre a sala até chegar um convite.
function renderNoServers() {
  const none = state.inRoom && !state.servers.size;
  $('#no-servers').hidden = !none;
}

function currentServer() {
  return state.servers.get(state.server) || sortedServers()[0];
}

function selectServer(id) {
  if (!state.servers.has(id)) return;
  state.dm = false;
  state.server = id;
  store.set('server', id);
  toggleServerMenu(false);
  renderAll();
}

function toggleServerMenu(open = $('#server-menu').hidden) {
  $('#server-menu').hidden = !open;
  $('#server-head').setAttribute('aria-expanded', String(open));
  if (open) renderServerMenu();
}

// Os servidores ficam na barra da esquerda; o menu do nome tem só o que se faz com o servidor aberto.
function renderServerMenu() {
  const current = currentServer();
  const items = [];
  const extra = (act, iconName, text) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'server-item muted';
    b.dataset.menu = act;
    b.innerHTML = `${icon(iconName)}<span class="server-item-name"></span>`;
    $('.server-item-name', b).textContent = text;
    items.push(b);
  };
  if (current?.invite) {
    extra('invite', 'link', `Copiar convite de ${current.name}`);
    extra('pass', 'door', 'Passe de visita (sem conta)');
  }
  if (!state.account?.guest) extra('join', 'plus', 'Entrar com um convite');
  if (state.account?.host) extra('servers', 'settings', 'Gerenciar servidores');
  $('#server-menu').replaceChildren(...items);
}

// ---------- barra de servidores ----------
// Como no Discord: as conversas privadas em cima, depois um ícone por servidor, e embaixo
// entrar com um convite (e, para o host, gerenciar os servidores).

const SERVER_ICONS = [
  ['gamepad', 'Jogos'],
  ['meeting', 'Reunião'],
  ['chat', 'Conversa'],
  ['tvplay', 'Vídeos'],
  ['music', 'Música'],
  ['star', 'Estrela'],
  ['heart', 'Coração'],
  ['book', 'Estudos'],
  ['code', 'Código'],
  ['trophy', 'Troféu'],
  ['rocket', 'Foguete'],
  ['coffee', 'Café'],
];

function serverBadge(s) {
  return s.icon ? icon(s.icon) : escapeText(initials(s.name));
}

function escapeText(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function serverUnread(s) {
  return [...state.channels.values()].some((c) => c.serverId === s.id && c.kind === 'text' && isUnread(c));
}

function unreadDms() {
  return [...state.channels.values()].filter((c) => c.kind === 'dm' && isUnread(c)).length;
}

function renderRail() {
  if (!state.inRoom) return;
  const current = !state.dm && currentServer();
  const item = (inner, { active = false, unread = false, title = '' } = {}) => {
    const div = document.createElement('div');
    div.className = 'rail-item';
    div.classList.toggle('active', active);
    div.classList.toggle('unread', unread && !active);
    div.innerHTML = inner;
    if (title) $('button', div).title = title;
    return div;
  };
  const dmCount = unreadDms();
  const items = [
    item(`<button class="rail-btn" type="button" data-rail="dm" aria-label="Mensagens privadas">${icon('chat')}</button>${dmCount ? `<span class="rail-badge">${dmCount > 9 ? '9+' : dmCount}</span>` : ''}`, {
      active: state.dm,
      unread: dmCount > 0,
      title: 'Mensagens privadas',
    }),
  ];
  const sep = document.createElement('div');
  sep.className = 'rail-sep';
  items.push(sep);
  for (const s of sortedServers()) {
    const el = item(`<button class="rail-btn${s.icon ? ' has-icon' : ''}" type="button" data-server="${s.id}"></button>`, {
      active: s.id === current?.id,
      unread: serverUnread(s),
      title: s.name,
    });
    $('button', el).innerHTML = `<span class="rail-face">${serverBadge(s)}</span>`;
    $('button', el).style.backgroundImage = azulejo(s.id, 4, 4, 12);
    $('button', el).setAttribute('aria-label', s.name);
    items.push(el);
  }
  if (!state.account?.guest) items.push(item(`<button class="rail-btn ghost" type="button" data-rail="join" aria-label="Entrar com um convite">${icon('plus')}</button>`, { title: 'Entrar com um convite' }));
  if (state.account?.host) {
    items.push(item(`<button class="rail-btn ghost muted" type="button" data-rail="servers" aria-label="Gerenciar servidores">${icon('settings')}</button>`, { title: 'Gerenciar servidores' }));
  }
  $('#rail').replaceChildren(...items);
}

function bindRail() {
  $('#rail').addEventListener('click', (e) => {
    const server = e.target.closest('[data-server]');
    if (server) {
      selectServer(server.dataset.server);
      return;
    }
    const act = e.target.closest('[data-rail]')?.dataset.rail;
    if (act === 'dm') openDms();
    else if (act === 'servers') openServersPanel();
    else if (act === 'join') {
      const code = prompt('Cole o link ou o código de convite:');
      if (code) joinByInvite(code);
    }
  });
}

// ---------- conversas privadas ----------
// Cada conversa é um canal "dm" que só as duas contas enxergam; as mensagens somem depois de
// alguns dias (o servidor apaga). Abrir uma conversa com alguém: botão direito na pessoa.

function dmOther(ch) {
  const id = ch.members?.find((m) => m !== state.account?.id) || ch.members?.[0];
  const online = sortedParticipants().find((p) => p.userId === id);
  return { userId: id, name: online?.name || ch.names?.[id] || 'Conta apagada', color: online?.color || '', avatar: online?.avatar || ch.avatars?.[id] || null, online: !!online };
}

function sortedDms() {
  return [...state.channels.values()].filter((c) => c.kind === 'dm').sort((a, b) => (b.lastTs || b.createdAt) - (a.lastTs || a.createdAt));
}

let dmPicking = false;

function openDms() {
  state.dm = true;
  if (!state.channels.get(state.dmView)) state.dmView = sortedDms()[0]?.id || null;
  toggleServerMenu(false);
  renderAll();
}

function openDmWith(p) {
  if (!p?.userId || p.userId === state.account?.id) return;
  closePersonMenu();
  send({ type: 'dm:open', userId: p.userId });
}

function onDmOpened(id) {
  const open = () => {
    if (!state.channels.has(id)) return false;
    dmPicking = false;
    $('#room').classList.remove('channels-open');
    showView(id);
    return true;
  };
  if (!open()) setTimeout(open, 300);
}

// Quem dá para chamar no privado: quem está conectado e divide um servidor comigo.
function dmCandidates() {
  const seen = new Set();
  const list = [];
  for (const s of sortedServers()) {
    for (const p of serverPeople(s)) {
      if (p.userId === state.account?.id || seen.has(p.userId)) continue;
      seen.add(p.userId);
      list.push(p);
    }
  }
  return list;
}

function renderDmList() {
  const box = document.createElement('div');
  box.className = 'ch-group';
  box.innerHTML = `<button class="btn secondary small dm-new" type="button" data-dm-new>${icon('plus')}Nova conversa</button>`;
  if (dmPicking) {
    const ul = document.createElement('ul');
    ul.className = 'dm-pick';
    const people = dmCandidates();
    if (!people.length) ul.innerHTML = '<p class="hint">Ninguém conectado agora. Dá para abrir uma conversa pelo botão direito em alguém.</p>';
    for (const p of people) {
      const li = document.createElement('li');
      li.innerHTML = `<button type="button" data-dm-user="${p.userId}"><span class="avatar"></span><span></span></button>`;
      paintAvatar($('.avatar', li), p);
      $('span:last-child', li).textContent = p.name;
      ul.append(li);
    }
    box.append(ul);
  }
  const head = document.createElement('div');
  head.className = 'ch-head';
  head.innerHTML = '<span>Mensagens privadas</span>';
  box.append(head);
  for (const ch of sortedDms()) {
    const other = dmOther(ch);
    const row = document.createElement('div');
    row.className = 'ch-row dm-row';
    row.dataset.id = ch.id;
    row.classList.toggle('active', ch.id === state.dmView);
    row.classList.toggle('unread', isUnread(ch));
    row.innerHTML = `<button class="ch" type="button" data-channel="${ch.id}"><span class="avatar"></span><span class="ch-name"></span></button>`;
    paintAvatar($('.avatar', row), other);
    $('.ch-name', row).textContent = other.name;
    box.append(row);
  }
  if (!sortedDms().length) {
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = 'Nenhuma conversa ainda.';
    box.append(hint);
  }
  $('#channel-list').replaceChildren(box);
  $('#server-name').textContent = 'Mensagens privadas';
  $('#server-head').disabled = true;
}

// Mexeram em servidores ou membros: chega a lista nova do que esta conta enxerga.
function onDirectory(d) {
  state.servers = new Map(d.servers.map((s) => [s.id, s]));
  state.channels = new Map(d.channels.map((c) => [c.id, c]));
  state.musics = new Map(Object.entries(d.musics));
  for (const id of [...chats.keys()]) if (!state.channels.has(id)) chats.delete(id);
  for (const view of chatViews) if (view.channelId && !state.channels.has(view.channelId)) view.channelId = null;
  if (state.voice && !state.channels.has(state.voice)) leaveVoice({ notify: false });
  syncMusic();
  renderAll();
  renderServersPanel();
  if ($('#pass-dialog').open) renderPasses();
}

const accountOf = (a) => ({ id: a.id, email: a.email, name: a.name, admin: a.admin, host: a.host, muted: !!a.muted, avatar: a.avatar || null, guest: !!a.guest, guestUntil: a.guestUntil || null });

// O host deu ou tirou o cargo de admin desta conta, ou um admin mutou ou desmutou.
function onAccount(account, by) {
  const was = state.account;
  state.account = accountOf(account);
  if (was?.admin !== account.admin) toast(account.admin ? 'Você agora é admin da sala.' : 'Você não é mais admin da sala.');
  if (!account.admin && $('#admin-dialog').open) $('#admin-dialog').close();
  if (!!was?.muted !== !!account.muted) {
    if (account.muted) {
      // O servidor já parou de mandar o microfone para os outros; aqui ele desliga de vez.
      state.micOn = false;
      const mic = local.mic;
      clearTimeout(micHoldTimer);
      if (mic) {
        local.mic = null;
        unpublishLocal(mic);
        detachMeter(state.me.id);
      }
      sendState();
      toast(`${by || 'Um admin'} te mutou. Só um admin pode desmutar.`, { timeout: 8000 });
    } else {
      toast(`${by || 'Um admin'} te desmutou. Pode ligar o microfone.`);
    }
  }
  renderAll();
  renderSoundpad();
  if ($('#settings').open) renderSettingsAvatar();
}

// ---------- canais ----------

function sortedChannels(kind, serverId = currentServer()?.id) {
  return [...state.channels.values()]
    .filter((c) => c.kind === kind && c.serverId === serverId)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.createdAt - b.createdAt);
}

function channelLabel(ch) {
  if (ch.kind === 'dm') return `@${dmOther(ch).name}`;
  return ch.kind === 'text' ? `#${ch.name}` : ch.name;
}

// O canal de texto aberto (ou a sala de voz em que estou, se foi ela que a pessoa abriu), no servidor aberto.
function currentView() {
  if (state.dm) return state.channels.get(state.dmView) || null;
  const ch = state.channels.get(state.view);
  if (ch && ch.serverId === currentServer()?.id && (ch.kind === 'text' || ch.id === state.voice)) return ch;
  return sortedChannels('text')[0];
}

function showView(id) {
  const ch = state.channels.get(id);
  if (!ch) return;
  if (ch.kind === 'dm') {
    state.dm = true;
    state.dmView = id;
    return renderAll();
  }
  state.dm = false;
  state.view = id;
  if (ch.serverId !== state.server) {
    state.server = ch.serverId;
    store.set('server', ch.serverId);
  }
  if (ch.kind === 'text') store.set('view', id);
  renderAll();
}

function openChannel(id) {
  $('#room').classList.remove('channels-open');
  if (state.channels.get(id)?.kind === 'voice') joinVoice(id);
  else showView(id);
}

function renderView() {
  const ch = currentView();
  // Conversas privadas sem nenhuma aberta: a tela de "comece uma conversa".
  const emptyDm = state.dm && !ch;
  $('#view-sub').textContent = '';
  $('#dm-empty').hidden = !emptyDm;
  $('#text-chat').hidden = emptyDm;
  if (emptyDm) {
    $('#stage').hidden = true;
    $('#text-view').hidden = false;
    $('#text-title').textContent = 'Mensagens privadas';
    $('#text-icon').innerHTML = icon('chat');
    $('#dm-empty-text').textContent = `Clique com o botão direito em alguém (na lista de Pessoas, numa sala de voz ou no palco) e escolha "Mensagem privada". As mensagens somem depois de ${state.config?.dmTtlDays || 7} dias.`;
  }
  if (!ch || !textChat) return;
  if (ch.kind !== 'dm') state.view = ch.id;
  const voiceView = ch.kind === 'voice';
  const wasHidden = $('#stage').hidden;
  $('#stage').hidden = !voiceView;
  $('#text-view').hidden = voiceView;
  if (voiceView && wasHidden) requestAnimationFrame(layoutGrid);
  if (voiceView) {
    const here = sortedParticipants().filter((p) => p.voice === ch.id).length;
    $('#text-title').textContent = ch.name;
    $('#text-icon').innerHTML = icon(ch.modelo === 'casa' ? 'house' : 'volume');
    $('#view-sub').textContent = `${state.comodo ? `${comodoDe(state.comodo).nome} · ` : ''}${here > 1 ? `${here} pessoas` : 'só você por enquanto'}${state.comodo && here > 1 ? ' na casa' : ''}`;
  } else {
    $('#text-title').textContent = ch.kind === 'dm' ? dmOther(ch).name : ch.name;
    $('#text-icon').innerHTML = icon(ch.kind === 'dm' ? 'at' : 'hash');
    if (textChat.channelId !== ch.id) bindChat(textChat, ch.id);
    if (document.visibilityState === 'visible') markRead(ch.id);
  }
  if (state.voice && voiceChat.channelId !== state.voice) bindChat(voiceChat, state.voice);
  for (const view of chatViews) {
    const bound = state.channels.get(view.channelId);
    view.input.placeholder = bound ? `Conversar em ${channelLabel(bound)}` : '';
  }
  // O chat ao lado é o da sala de voz: só existe dentro de uma.
  $('#tab-chat').hidden = !state.voice;
  if (!state.voice && state.tab === 'chat') setTab('people');
}

// A casa na lista: nove janelinhas, uma por cômodo, com a cor de quem está em cada um.
function casinhaEl(members) {
  const span = document.createElement('span');
  span.className = 'casinha';
  span.classList.toggle('acesa', members.length > 0);
  for (const c of COMODOS) {
    const pane = document.createElement('i');
    const p = members.find((m) => m.comodo === c.id);
    if (p) {
      pane.style.setProperty('--c', p.color);
      pane.dataset.speaker = p.id;
    }
    span.append(pane);
  }
  return span;
}

// A janela da sala na lista: cada vidro tem a cor de alguém que está lá dentro. Vazia, fica apagada.
function windowEl(members) {
  const span = document.createElement('span');
  span.className = 'janela';
  span.classList.toggle('acesa', members.length > 0);
  for (let i = 0; i < 4; i++) {
    const pane = document.createElement('i');
    const p = members.length && members[i % members.length];
    if (p) {
      pane.style.setProperty('--c', p.color);
      pane.dataset.speaker = p.id;
    }
    span.append(pane);
  }
  return span;
}

function renderChannels() {
  // Durante um arrasto a lista fica parada; ela é desenhada de novo ao soltar.
  if (!state.inRoom || channelDrag?.active) return;
  renderRail();
  if (state.dm) {
    renderDmList();
    renderVoiceStatus();
    return;
  }
  $('#server-head').disabled = false;
  $('#channel-list').classList.toggle('can-drag', !!state.account?.admin);
  // Criar, renomear e apagar canais: só admin (o servidor também barra).
  $('#channel-list').classList.toggle('can-edit', !!state.account?.admin);
  const view = currentView();
  const groups = [
    ['voice', 'Salas de voz'],
    ['text', 'Canais de texto'],
  ].map(([kind, title]) => {
    const group = document.createElement('div');
    group.className = 'ch-group';
    const what = kind === 'voice' ? 'de voz' : 'de texto';
    group.innerHTML = `<div class="ch-head"><span></span><button class="icon-btn sm" type="button" data-add="${kind}" aria-label="Criar canal ${what}" title="Criar canal ${what}">${icon('plus')}</button></div>`;
    $('.ch-head span', group).textContent = title;
    for (const ch of sortedChannels(kind)) {
      const row = document.createElement('div');
      row.className = 'ch-row';
      row.dataset.id = ch.id;
      row.dataset.kind = kind;
      row.classList.toggle('active', ch.id === view?.id);
      row.classList.toggle('connected', ch.id === state.voice);
      row.classList.toggle('unread', kind === 'text' && isUnread(ch));
      const playing = [...state.musics].some(([lugar, m]) => m.playing && lugar.split('/')[0] === ch.id) ? icon('tvplay', 'ch-music') : '';
      row.innerHTML = `<button class="ch" type="button" data-channel="${ch.id}">${kind === 'voice' ? '' : icon('hash')}<span class="ch-name"></span>${playing}</button><button class="icon-btn sm ch-edit" type="button" data-edit="${ch.id}" aria-label="Editar canal" title="Editar canal">${icon('settings')}</button>`;
      $('.ch-name', row).textContent = ch.name;
      if (kind !== 'voice') {
        group.append(row);
        continue;
      }
      const casa = ch.modelo === 'casa';
      const members = sortedParticipants().filter((p) => p.voice === ch.id);
      // Na casa, quem está junto aparece junto.
      if (casa) members.sort((a, b) => indiceDe(a.comodo) - indiceDe(b.comodo));
      $('.ch', row).prepend(casa ? casinhaEl(members) : windowEl(members));
      if (casa) $('.ch', row).title = 'Casa: vários cômodos com jogos; só quem está no mesmo cômodo se ouve';
      const card = document.createElement('div');
      card.className = 'quarto';
      card.classList.toggle('acesa', members.length > 0);
      card.append(row);
      group.append(card);
      if (!members.length) continue;
      const ul = document.createElement('ul');
      ul.className = 'ch-members';
      ul.dataset.voice = ch.id;
      for (const p of members) {
        const mine = p.id === state.me.id;
        const li = document.createElement('li');
        li.className = 'ch-member';
        li.dataset.speaker = p.id;
        li.dataset.member = p.id;
        li.classList.toggle('offline', !p.online);
        li.classList.toggle('connecting', !!p.connecting);
        if (p.connecting) li.title = 'Conectando a voz…';
        const icons = [
          p.connecting && DOTS,
          (mine ? local.camera : cameraOf(p.id)) && icon('video'),
          screenCountOf(p.id) && icon('monitor'),
          semMic(p) && icon('mic-off', 'bad'),
          p.deafened && icon('headphones-off', 'bad'),
        ]
          .filter(Boolean)
          .join('');
        const comodo = casa && comodoDe(p.comodo);
        li.innerHTML = `<div class="avatar"></div><span class="ch-member-name"></span>${comodo ? `<span class="ch-comodo" title="${comodo.nome}">${icon(comodo.icone)}</span>` : ''}<span class="ch-member-icons">${icons}</span>`;
        paintAvatar($('.avatar', li), p);
        $('.ch-member-name', li).textContent = p.name;
        ul.append(li);
      }
      card.append(ul);
    }
    // Servidor de antes das casas: um clique para o admin experimentar.
    if (kind === 'voice' && state.account?.admin && !sortedChannels('voice').some((c) => c.modelo === 'casa')) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'criar-casa';
      b.dataset.addCasa = '';
      b.innerHTML = `${icon('house')}<span><strong>Criar uma casa</strong><small>Cômodos, jogos e papo enquanto a galera chega</small></span>`;
      group.append(b);
    }
    return group;
  });
  $('#channel-list').replaceChildren(...groups);
  $('#server-name').textContent = currentServer()?.name || '';
  const wall = $('#server-azulejo');
  if (wall.dataset.id !== currentServer()?.id) {
    wall.dataset.id = currentServer()?.id || '';
    wall.style.backgroundImage = azulejo(currentServer()?.id, 12, 2, 24);
  }
  renderVoiceStatus();
}

function renderVoiceStatus() {
  const voice = state.channels.get(state.voice);
  $('#voice-status').hidden = !voice;
  if (voice) {
    const where = state.dm || voice.serverId !== currentServer()?.id ? ` · ${state.servers.get(voice.serverId)?.name || ''}` : '';
    $('#voice-status-name').textContent = `${voice.name}${state.comodo ? ` · ${comodoDe(state.comodo).nome}` : ''}${where}`;
  }
}

// ---------- arrastar canais e pessoas (só admin) ----------

let channelDrag = null;
let dropTarget = null; // { before } ao arrastar um canal; { pid, channelId } ao arrastar uma pessoa

function clearDropMarks() {
  for (const el of $$('#channel-list .drop-before, #channel-list .drop-after, #channel-list .drop-into')) {
    el.classList.remove('drop-before', 'drop-after', 'drop-into');
  }
}

function bindChannelDrag() {
  channelDrag = makeDraggable($('#channel-list'), {
    selector: '.ch-row, .ch-member',
    canDrag: () => !!state.account?.admin && !state.dm,
    onMove(el, x, y) {
      clearDropMarks();
      dropTarget = el.classList.contains('ch-row') ? channelDropAt(el, y) : memberDropAt(el, x, y);
    },
    onDrop(el) {
      if (dropTarget?.pid) moveMember(dropTarget.pid, dropTarget.channelId);
      else if (dropTarget) moveChannel(el.dataset.id, dropTarget.before);
    },
    onEnd() {
      dropTarget = null;
      renderChannels();
    },
  });
}

// Um canal cai entre os do mesmo tipo: antes do primeiro cuja metade está abaixo do ponteiro.
function channelDropAt(el, y) {
  const rows = $$('.ch-row', el.closest('.ch-group')).filter((r) => r !== el);
  const next = rows.find((r) => {
    const box = r.getBoundingClientRect();
    return y < box.top + box.height / 2;
  });
  if (next) next.classList.add('drop-before');
  else rows.at(-1)?.classList.add('drop-after');
  return { before: next?.dataset.id || null };
}

// Uma pessoa cai na sala de voz embaixo do ponteiro (na linha da sala ou na lista de quem está nela).
function memberDropAt(el, x, y) {
  const spot = document.elementFromPoint(x, y)?.closest('#channel-list .ch-row[data-kind="voice"], #channel-list .ch-members');
  const channelId = spot?.dataset.id || spot?.dataset.voice;
  const pid = el.dataset.member;
  if (!channelId || channelId === state.participants.get(pid)?.voice) return null;
  $(`#channel-list .ch-row[data-id="${channelId}"]`)?.classList.add('drop-into');
  return { pid, channelId };
}

function moveChannel(id, before) {
  const ch = state.channels.get(id);
  if (!ch) return;
  const old = sortedChannels(ch.kind, ch.serverId);
  const list = old.filter((c) => c !== ch);
  const at = before ? list.findIndex((c) => c.id === before) : -1;
  list.splice(at < 0 ? list.length : at, 0, ch);
  if (list.every((c, i) => c === old[i])) return;
  // Já mostra na ordem nova; o servidor confirma para todo mundo.
  list.forEach((c, i) => (c.position = i));
  send({ type: 'channel:move', id, before });
}

function moveMember(pid, channelId) {
  if (pid === state.me.id) return joinVoice(channelId);
  send({ type: 'voice:move', pid, channelId });
}

function onChannelRemoved(id) {
  const ch = state.channels.get(id);
  state.channels.delete(id);
  if (state.dmView === id) state.dmView = null;
  for (const lugar of [...state.musics.keys()]) if (lugar.split('/')[0] === id) state.musics.delete(lugar);
  chats.delete(id);
  for (const view of chatViews) if (view.channelId === id) view.channelId = null;
  if (state.voice === id) {
    leaveVoice({ notify: false });
    toast(`A sala de voz ${ch?.name || ''} foi apagada.`);
  }
  renderAll();
}

// ---------- lidas e não lidas ----------

function readTs(id) {
  if (!readUpTo.has(id)) readUpTo.set(id, store.get(`read:${id}`, 0));
  return readUpTo.get(id);
}

function isUnread(ch) {
  return ch.lastTs > readTs(ch.id);
}

function markRead(id) {
  const ch = state.channels.get(id);
  if (!ch || readTs(id) >= ch.lastTs) return;
  readUpTo.set(id, ch.lastTs);
  store.set(`read:${id}`, ch.lastTs);
  renderChannels();
}

function isChatVisible(id) {
  if (document.visibilityState !== 'visible') return false;
  if (!$('#text-view').hidden && textChat?.channelId === id) return true;
  return id === state.voice && state.tab === 'chat' && !$('#room').classList.contains('side-hidden');
}

// ---------- mensagens ----------

function chatOf(id) {
  let c = chats.get(id);
  if (!c) {
    c = { list: [], loaded: false, loading: false, more: false };
    chats.set(id, c);
  }
  return c;
}

async function loadHistory(id, before = null) {
  const c = chatOf(id);
  if (c.loading) return;
  c.loading = true;
  await authReady;
  send({ type: 'chat:history', channelId: id, before });
}

function onHistory({ channelId, before, messages, more }) {
  const c = chats.get(channelId);
  if (!c) return;
  c.loading = false;
  const known = new Set(c.list.map((m) => m.id));
  c.list = before ? [...messages.filter((m) => !known.has(m.id)), ...c.list] : messages;
  c.more = more;
  c.loaded = true;
  for (const view of chatViews) if (view.channelId === channelId) renderChatView(view, { keepScroll: !!before });
}

function onChatMessage(m) {
  const ch = state.channels.get(m.channelId);
  if (ch) ch.lastTs = m.ts;
  const c = chats.get(m.channelId);
  if (c?.loaded) {
    c.list.push(m);
    for (const view of chatViews) if (view.channelId === m.channelId) appendChat(view, m);
  }
  typing.get(m.channelId)?.delete(m.pid);
  renderTyping();
  if (m.channelId === state.voice) sala?.falarNoBalao(m.pid, m.text || (m.attachments?.length ? '📎' : ''));
  if (m.pid === state.me?.id || isChatVisible(m.channelId)) markRead(m.channelId);
  else if (ch?.kind === 'dm') {
    sound('on');
    toast(`Mensagem privada de ${m.name}${m.text ? `: ${m.text.slice(0, 80)}` : ''}`, { action: 'Abrir', onAction: () => showView(m.channelId) });
  } else if (m.channelId === state.voice) {
    state.unread++;
    renderBadge();
  }
  renderChannels();
}

function onChatDeleted({ channelId, id }) {
  const c = chats.get(channelId);
  if (!c) return;
  c.list = c.list.filter((m) => m.id !== id);
  for (const view of chatViews) if (view.channelId === channelId) renderChatView(view, { keepScroll: true });
}

// ---------- quem está digitando ----------

const typing = new Map(); // id do canal -> Map(id da pessoa -> { name, until })

function onTyping({ channelId, id, name }) {
  if (!typing.has(channelId)) typing.set(channelId, new Map());
  typing.get(channelId).set(id, { name, until: Date.now() + 3500 });
  if (channelId === state.voice) sala?.digitando(id);
  renderTyping();
  setTimeout(renderTyping, 3600);
}

function renderTyping() {
  for (const view of chatViews) {
    const names = [...(typing.get(view.channelId)?.values() || [])].filter((t) => t.until > Date.now()).map((t) => t.name);
    const text = names.length > 2 ? 'Várias pessoas estão digitando' : names.length === 2 ? `${names[0]} e ${names[1]} estão digitando` : names.length ? `${names[0]} está digitando` : '';
    view.typing.classList.toggle('on', !!text);
    if (text) $('span', view.typing).textContent = text;
  }
}

// ---------- reações nas mensagens ----------

const CHAT_REACTIONS = ['❤️', '😂', '👍', '🔥', '😮', '💀'];

function onChatReactions({ channelId, id, reactions }) {
  const m = chats.get(channelId)?.list.find((x) => x.id === id);
  if (!m) return;
  m.reactions = reactions;
  for (const view of chatViews) {
    if (view.channelId !== channelId) continue;
    const old = $(`.msg[data-id="${id}"] .reacoes`, view.box);
    if (!old) continue;
    const stick = view.stick;
    old.replaceWith(reactionsEl(m, old));
    if (stick) view.box.scrollTop = view.box.scrollHeight;
  }
}

function authorName(key) {
  if (key === myAuthor()) return 'você';
  const p = [...state.participants.values()].find((x) => `u:${x.userId}` === key);
  return p?.name || 'alguém que saiu';
}

// before: a linha antiga, para animar só a reação que acabou de chegar.
function reactionsEl(m, before = null) {
  const box = document.createElement('div');
  box.className = 'reacoes';
  for (const [e, who] of Object.entries(m.reactions || {})) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'reacao';
    b.dataset.react = e;
    b.classList.toggle('minha', who.includes(myAuthor()));
    b.innerHTML = `<span>${escapeText(e)}</span> ${who.length}`;
    b.title = who.map(authorName).join(', ');
    b.setAttribute('aria-label', `${e} de ${b.title}`);
    if (before && $(`[data-react="${e}"]`, before)?.dataset.n !== String(who.length)) b.classList.add('nova');
    b.dataset.n = who.length;
    box.append(b);
  }
  return box;
}

// A sala de voz esvaziou e o chat dela foi apagado.
function onChatCleared({ channelId }) {
  const ch = state.channels.get(channelId);
  if (ch) ch.lastTs = 0;
  const c = chats.get(channelId);
  if (c) Object.assign(c, { list: [], loaded: true, loading: false, more: false });
  if (channelId === state.voice) {
    state.unread = 0;
    renderBadge();
  }
  for (const view of chatViews) if (view.channelId === channelId) renderChatView(view);
  renderChannels();
}

function myAuthor() {
  return state.me?.author;
}

function fmtWhen(ts) {
  const d = new Date(ts);
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return time;
  if (days === 1) return `ontem às ${time}`;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${d.toLocaleDateString('pt-BR', sameYear ? { day: '2-digit', month: '2-digit' } : undefined)} ${time}`;
}

function messageEl(m, prev) {
  const el = document.createElement('div');
  el.className = 'msg';
  el.dataset.id = m.id;
  // Mensagens seguidas da mesma pessoa ficam juntas, sem repetir foto e nome.
  el.classList.toggle('cont', !!prev && prev.author === m.author && m.ts - prev.ts < 5 * 60_000);
  el.innerHTML = `<div class="avatar xs"></div><div class="msg-body"><div class="msg-head"><span class="msg-name"></span><span class="msg-time"></span></div><div class="msg-text"></div><div class="atts"></div></div>
    <div class="msg-acts">${CHAT_REACTIONS.map((e) => `<button type="button" data-react="${e}" title="Reagir com ${e}">${e}</button>`).join('')}</div>`;
  paintAvatar($('.avatar', el), m);
  $('.msg-name', el).textContent = m.name;
  $('.msg-time', el).textContent = fmtWhen(m.ts);
  el.title = new Date(m.ts).toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'short' });
  if (m.text) linkify($('.msg-text', el), m.text);
  else $('.msg-text', el).remove();
  const atts = $('.atts', el);
  for (const a of m.attachments || []) atts.append(attachmentEl(a));
  if (!atts.children.length) atts.remove();
  $('.msg-body', el).append(reactionsEl(m));
  if (m.author === myAuthor()) {
    $('.msg-acts', el).insertAdjacentHTML('beforeend', `<button class="icon-btn sm msg-del" type="button" data-delete-msg="${m.id}" aria-label="Apagar mensagem" title="Apagar mensagem">${icon('trash')}</button>`);
  }
  return el;
}

function attachmentEl(a) {
  const url = `/api/attachments/${encodeURIComponent(a.id)}`;
  if (INLINE_IMAGE.test(a.type)) {
    const img = document.createElement('img');
    img.className = 'att-img';
    img.alt = a.name;
    img.loading = 'lazy';
    img.dataset.name = a.name;
    // Com o tamanho conhecido, o espaço já fica reservado e o chat não pula quando a imagem chega.
    if (a.width && a.height) {
      const scale = Math.min(1, 400 / a.width, 320 / a.height);
      img.style.width = `${Math.round(a.width * scale)}px`;
      img.style.aspectRatio = `${a.width} / ${a.height}`;
    }
    img.src = url;
    return img;
  }
  if (/^video\/(mp4|webm)$/.test(a.type)) {
    const video = document.createElement('video');
    video.className = 'att-video';
    video.controls = true;
    video.preload = 'metadata';
    video.src = url;
    return video;
  }
  if (/^audio\/(mpeg|ogg|wav|webm|mp4)$/.test(a.type)) {
    const audio = document.createElement('audio');
    audio.className = 'att-audio';
    audio.controls = true;
    audio.preload = 'metadata';
    audio.src = url;
    return audio;
  }
  const link = document.createElement('a');
  link.className = 'att-file';
  link.href = url;
  link.download = a.name;
  link.innerHTML = `${icon('file')}<span class="att-file-main"><span class="att-file-name"></span><span class="att-file-size"></span></span>${icon('download')}`;
  $('.att-file-name', link).textContent = a.name;
  $('.att-file-size', link).textContent = fmtBytes(a.size);
  return link;
}

// ---------- caixa de mensagens (a mesma para o canal de texto e para o chat da sala de voz) ----------

const DOTS_TYPING = '<b class="dots" aria-hidden="true"><i></i><i></i><i></i></b>';

function makeChatView(root) {
  root.innerHTML = `
    <div class="messages"></div>
    <div class="pending" hidden></div>
    <div class="chat-status" hidden></div>
    <div class="chat-typing">${DOTS_TYPING}<span></span></div>
    <form class="inline-form chat-form">
      <button class="icon-btn attach" type="button" aria-label="Anexar arquivo" title="Anexar arquivo (ou cole uma imagem com Ctrl+V)">${icon('paperclip')}</button>
      <input type="file" multiple hidden>
      <input class="input" maxlength="2000" autocomplete="off" aria-label="Mensagem">
      <button class="btn square" type="submit" aria-label="Enviar">${icon('send')}</button>
    </form>`;
  const view = {
    root,
    channelId: null,
    pending: [],
    sending: false,
    stick: true,
    box: $('.messages', root),
    tray: $('.pending', root),
    status: $('.chat-status', root),
    typing: $('.chat-typing', root),
    lastTyping: 0,
    form: $('form', root),
    input: $('input.input', root),
    picker: $('input[type="file"]', root),
  };
  view.form.addEventListener('submit', (e) => {
    e.preventDefault();
    sendChat(view);
  });
  view.input.addEventListener('input', () => {
    if (!view.input.value.trim() || Date.now() - view.lastTyping < 2000) return;
    view.lastTyping = Date.now();
    send({ type: 'typing', channelId: view.channelId });
  });
  view.input.addEventListener('paste', (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (!files.length) return;
    e.preventDefault();
    addAttachments(view, files);
  });
  $('.attach', root).addEventListener('click', () => view.picker.click());
  view.picker.addEventListener('change', () => {
    addAttachments(view, [...view.picker.files]);
    view.picker.value = '';
  });
  view.tray.addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove-pending]');
    if (!b) return;
    const item = view.pending.find((p) => p.key === b.dataset.removePending);
    if (item?.preview) URL.revokeObjectURL(item.preview);
    view.pending = view.pending.filter((p) => p !== item);
    renderPending(view);
  });
  view.box.addEventListener('scroll', () => {
    const box = view.box;
    view.stick = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    const c = chats.get(view.channelId);
    if (box.scrollTop < 80 && c?.more && !c.loading) loadHistory(view.channelId, c.list[0]?.id);
  });
  // Imagem sem tamanho conhecido terminou de carregar: continua colado no fim.
  view.box.addEventListener('load', () => view.stick && (view.box.scrollTop = view.box.scrollHeight), true);
  view.box.addEventListener('click', (e) => {
    const older = e.target.closest('.load-older');
    const c = chats.get(view.channelId);
    if (older && c?.more) loadHistory(view.channelId, c.list[0]?.id);
    const img = e.target.closest('.att-img');
    if (img) openLightbox(img);
    const react = e.target.closest('[data-react]');
    if (react) return send({ type: 'chat:react', channelId: view.channelId, id: react.closest('.msg').dataset.id, e: react.dataset.react });
    // No celular não tem mouse para passar por cima: um toque na mensagem mostra as reações.
    if (matchMedia('(hover: none)').matches && !e.target.closest('a, button, video, audio, .att-img')) {
      const msg = e.target.closest('.msg');
      for (const el of $$('.msg.aberta', view.box)) if (el !== msg) el.classList.remove('aberta');
      msg?.classList.toggle('aberta');
    }
    const del = e.target.closest('[data-delete-msg]');
    if (del && confirm('Apagar esta mensagem? Não dá para desfazer.')) {
      send({ type: 'chat:delete', channelId: view.channelId, id: del.dataset.deleteMsg });
    }
  });
  chatViews.push(view);
  return view;
}

function bindChat(view, id) {
  view.channelId = id;
  view.lastTyping = 0;
  requestAnimationFrame(renderTyping);
  view.stick = true;
  const c = chatOf(id);
  if (!c.loaded) loadHistory(id);
  renderChatView(view);
}

function renderChatView(view, { keepScroll = false } = {}) {
  const box = view.box;
  const c = chats.get(view.channelId);
  const ch = state.channels.get(view.channelId);
  const items = [];
  if (!c?.loaded) {
    const note = document.createElement('p');
    note.className = 'chat-start';
    note.textContent = 'Carregando…';
    items.push(note);
  } else if (c.more) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn secondary small load-older';
    b.textContent = 'Carregar mensagens antigas';
    items.push(b);
  } else {
    const note = document.createElement('p');
    note.className = 'chat-start';
    if (ch?.kind === 'voice') note.textContent = `Começo do chat de ${channelLabel(ch)}. As mensagens daqui somem quando todo mundo sai da sala.`;
    else if (ch?.kind === 'dm') note.textContent = `Começo da sua conversa privada com ${dmOther(ch).name}. Só vocês dois veem, e as mensagens somem depois de ${state.config?.dmTtlDays || 7} dias.`;
    else note.textContent = ch ? `Começo de ${channelLabel(ch)}. Mande mensagens, imagens (dá para colar com Ctrl+V) e arquivos: tudo fica guardado aqui.` : '';
    items.push(note);
  }
  let prev = null;
  for (const m of c?.list || []) {
    items.push(messageEl(m, prev));
    prev = m;
  }
  const fromBottom = box.scrollHeight - box.scrollTop;
  box.replaceChildren(...items);
  box.scrollTop = keepScroll ? box.scrollHeight - fromBottom : box.scrollHeight;
}

function appendChat(view, m) {
  const list = chats.get(view.channelId).list;
  const box = view.box;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  box.append(messageEl(m, list.at(-2)));
  if (nearBottom || m.pid === state.me?.id) box.scrollTop = box.scrollHeight;
}

// O chat que recebe um Ctrl+V ou um arquivo solto quando nenhuma caixa de texto está selecionada.
function activeChatView() {
  if (!$('#text-view').hidden) return textChat;
  if (state.voice && state.tab === 'chat' && !$('#room').classList.contains('side-hidden')) return voiceChat;
  return null;
}

async function addAttachments(view, files) {
  if (!view.channelId) return;
  const max = state.config.chatFileMaxMB;
  for (const file of files) {
    if (view.pending.length >= 10) {
      toast('Dá para mandar até 10 anexos por mensagem.');
      break;
    }
    if (file.size > max * 1e6) {
      toast(`"${file.name}" passa de ${max} MB, o limite do chat. Mande pela aba Arquivos.`, { timeout: 8000 });
      continue;
    }
    const item = { key: randomId(), file, preview: null, width: 0, height: 0 };
    if (INLINE_IMAGE.test(file.type)) {
      item.preview = URL.createObjectURL(file);
      try {
        const bitmap = await createImageBitmap(file);
        item.width = bitmap.width;
        item.height = bitmap.height;
        bitmap.close();
      } catch {
        // sem o tamanho: a imagem aparece do mesmo jeito, só sem o espaço reservado
      }
    }
    view.pending.push(item);
  }
  renderPending(view);
  view.input.focus();
}

function renderPending(view) {
  view.tray.hidden = !view.pending.length;
  view.tray.replaceChildren(
    ...view.pending.map((item) => {
      const el = document.createElement('div');
      el.className = 'pending-item';
      el.title = item.file.name;
      if (item.preview) {
        const img = document.createElement('img');
        img.alt = '';
        img.src = item.preview;
        el.append(img);
      } else {
        el.innerHTML = `${icon('file')}<span></span>`;
        $('span', el).textContent = item.file.name;
      }
      if (!view.sending) el.insertAdjacentHTML('beforeend', `<button type="button" data-remove-pending="${item.key}" aria-label="Tirar anexo">${icon('x')}</button>`);
      return el;
    }),
  );
}

function setChatStatus(view, text) {
  view.status.hidden = !text;
  view.status.textContent = text;
}

async function sendChat(view) {
  const text = view.input.value.trim();
  if (view.sending || !view.channelId || (!text && !view.pending.length)) return;
  if (ws?.readyState !== WebSocket.OPEN) return toast('Sem conexão com o servidor agora. Tente de novo em instantes.');
  const channelId = view.channelId;
  view.sending = true;
  view.form.querySelectorAll('button, input').forEach((el) => (el.disabled = true));
  renderPending(view);
  const ids = [];
  try {
    for (const [i, item] of view.pending.entries()) {
      setChatStatus(view, view.pending.length > 1 ? `Enviando ${i + 1} de ${view.pending.length}…` : 'Enviando…');
      ids.push((await uploadAttachment(item)).id);
    }
    send({ type: 'chat', channelId, text, attachments: ids });
    for (const item of view.pending) if (item.preview) URL.revokeObjectURL(item.preview);
    view.pending = [];
    view.input.value = '';
  } catch (err) {
    reportError(err, 'file', 'o anexo');
  } finally {
    view.sending = false;
    view.form.querySelectorAll('button, input').forEach((el) => (el.disabled = false));
    setChatStatus(view, '');
    renderPending(view);
    view.input.focus();
  }
}

async function uploadAttachment(item) {
  const headers = {
    Authorization: authHeader(),
    'Content-Type': 'application/octet-stream',
    'X-File-Name': encodeURIComponent(item.file.name || 'imagem.png'),
    'X-File-Type': encodeURIComponent(item.file.type || ''),
  };
  if (item.width) Object.assign(headers, { 'X-Width': String(item.width), 'X-Height': String(item.height) });
  let res;
  try {
    res = await fetch('/api/attachments', { method: 'POST', headers, body: item.file });
  } catch {
    throw Object.assign(new Error('Sem conexão com o servidor da sala'), { code: 'network' });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.errorDescription || `Erro ${res.status}`), { code: data.errorCode || `http_${res.status}` });
  return data;
}

function openLightbox(img) {
  const box = $('#lightbox');
  $('img', box).src = img.src;
  $('img', box).alt = img.alt;
  const link = $('.lightbox-link', box);
  link.href = img.src;
  link.download = img.dataset.name || '';
  box.showModal();
}

// ---------- criar, renomear e apagar canais ----------

let channelEditing = null;

function openChannelDialog({ kind, channel, modelo = 'palco' }) {
  channelEditing = channel ? { id: channel.id } : { kind };
  const voz = (channel?.kind || kind) === 'voice';
  $('#channel-modelo').hidden = !voz;
  $(`#channel-modelo input[value="${channel?.modelo || modelo}"]`).checked = true;
  const what = (channel?.kind || kind) === 'voice' ? 'de voz' : 'de texto';
  $('#channel-title').textContent = channel ? `Editar canal ${what}` : `Criar canal ${what}`;
  $('#channel-name').value = channel?.name || (voz && modelo === 'casa' ? 'Casa' : '');
  $('#channel-name').placeholder = (channel?.kind || kind) === 'voice' ? 'Ex.: Duo, Flex, Resenha' : 'Ex.: comps, prints, memes';
  $('#channel-save').textContent = channel ? 'Salvar' : 'Criar canal';
  $('#channel-delete').hidden = !channel;
  $('#channel-dialog').showModal();
  $('#channel-name').focus();
}

function bindChannels() {
  $('#channel-list').addEventListener('click', (e) => {
    const open = e.target.closest('[data-channel]');
    if (open) return openChannel(open.dataset.channel);
    if (e.target.closest('[data-dm-new]')) {
      dmPicking = !dmPicking;
      return renderChannels();
    }
    const dmUser = e.target.closest('[data-dm-user]');
    if (dmUser) return send({ type: 'dm:open', userId: dmUser.dataset.dmUser });
    const add = e.target.closest('[data-add]');
    if (add) return openChannelDialog({ kind: add.dataset.add });
    if (e.target.closest('[data-add-casa]')) return openChannelDialog({ kind: 'voice', modelo: 'casa' });
    const edit = e.target.closest('[data-edit]');
    if (edit) return openChannelDialog({ channel: state.channels.get(edit.dataset.edit) });
    // Clicar em quem está numa sala de voz abre as opções da pessoa em Pessoas.
    const member = e.target.closest('[data-member]');
    if (member && member.dataset.member !== state.me?.id) {
      $('#room').classList.remove('side-hidden', 'channels-open');
      setTab('people');
      state.expanded = member.dataset.member;
      renderPeople();
      $(`#people .person[data-id="${member.dataset.member}"]`)?.scrollIntoView({ block: 'nearest' });
    }
  });
  bindChannelDrag();
  $('#channel-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#channel-name').value.trim();
    if (!name) return;
    const modelo = $('#channel-modelo input:checked').value;
    if (channelEditing.id) send({ type: 'channel:update', id: channelEditing.id, name, modelo });
    else send({ type: 'channel:create', kind: channelEditing.kind, name, modelo, serverId: currentServer()?.id });
    $('#channel-dialog').close();
  });
  $('#channel-cancel').addEventListener('click', () => $('#channel-dialog').close());
  $('#channel-delete').addEventListener('click', () => {
    const ch = state.channels.get(channelEditing.id);
    if (!ch) return $('#channel-dialog').close();
    const extra = ch.kind === 'text' ? ' e todas as mensagens e imagens dele' : ' e o chat dela';
    if (!confirm(`Apagar ${channelLabel(ch)}${extra}? Não dá para desfazer.`)) return;
    send({ type: 'channel:delete', id: ch.id });
    $('#channel-dialog').close();
  });
  $('#server-head').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleServerMenu();
  });
  $('#server-menu').addEventListener('click', (e) => {
    const item = e.target.closest('[data-server]');
    if (item) return selectServer(item.dataset.server);
    const act = e.target.closest('[data-menu]')?.dataset.menu;
    if (!act) return;
    toggleServerMenu(false);
    if (act === 'invite') copyInvite(currentServer());
    else if (act === 'pass') openPasses();
    else if (act === 'servers') openServersPanel();
    else if (act === 'join') {
      const code = prompt('Cole o link ou o código de convite:');
      if (code) joinByInvite(code);
    }
  });
  $('#no-servers-form').addEventListener('submit', (e) => {
    e.preventDefault();
    joinByInvite($('#no-servers-code').value);
  });
  $('#no-servers-logout').addEventListener('click', logout);
  document.addEventListener('click', (e) => {
    if (!$('#server-menu').hidden && !e.target.closest('#server-menu, #server-head')) toggleServerMenu(false);
  });
  $('#voice-status-leave').addEventListener('click', () => leaveVoice());
  $('#btn-channels').addEventListener('click', () => $('#room').classList.toggle('channels-open'));
  $('#channels-backdrop').addEventListener('click', () => $('#room').classList.remove('channels-open'));
  $('#lightbox').addEventListener('click', (e) => {
    if (!e.target.closest('.lightbox-link')) $('#lightbox').close();
  });
  window.addEventListener('online', onNetworkChange);
  navigator.connection?.addEventListener?.('change', onNetworkChange);
  navigator.mediaDevices?.addEventListener?.('devicechange', () => {
    clearTimeout(devicesTimer);
    devicesTimer = setTimeout(onDevicesChanged, 1200); // um fone avisa várias vezes seguidas
  });
  // Ctrl+V com uma imagem copiada, sem precisar clicar na caixa de mensagem antes.
  document.addEventListener('paste', (e) => {
    if (!state.inRoom || e.target.closest?.('input, textarea, [contenteditable]')) return;
    const view = activeChatView();
    const files = [...(e.clipboardData?.files || [])];
    if (!view || !files.length) return;
    e.preventDefault();
    addAttachments(view, files);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !state.inRoom) return;
    // Voltou para a aba (ou desbloqueou o celular): confere logo se a chamada continua de pé.
    if (ws?.readyState === WebSocket.CLOSED) connect();
    checkHealth();
    for (const view of chatViews) if (view.channelId && isChatVisible(view.channelId)) markRead(view.channelId);
  });
}

// ---------- painel de admin ----------

let adminUsers = [];

async function adminApi(method, path, body) {
  let res;
  try {
    res = await fetch(`/api/admin${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Sem conexão com o servidor.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.errorDescription || `Erro ${res.status}`);
  return data;
}

async function adminAction(task) {
  $('#admin-error').textContent = '';
  try {
    await task();
  } catch (err) {
    $('#admin-error').textContent = err.message;
  }
}

async function openAdmin() {
  if (!state.account?.admin) return;
  $('#admin-dialog').showModal();
  await adminAction(async () => {
    adminUsers = await adminApi('GET', '/users');
  });
  renderAdmin();
}

// ---------- painel de servidores (só o host) ----------

async function serversApi(method, path, body) {
  let res;
  try {
    res = await fetch(`/api/servers${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Sem conexão com o servidor.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.errorDescription || `Erro ${res.status}`);
  return data;
}

async function serversAction(task) {
  $('#servers-error').textContent = '';
  try {
    await task();
  } catch (err) {
    $('#servers-error').textContent = err.message;
  }
}

async function openServersPanel() {
  if (!state.account?.host) return;
  $('#servers-dialog').showModal();
  renderServersPanel();
  await serversAction(async () => {
    adminUsers = await adminApi('GET', '/users');
  });
  renderServersPanel();
}

function renderServersPanel() {
  if (!$('#servers-dialog').open) return;
  const nameOf = (id) => adminUsers.find((u) => u.id === id);
  $('#servers-list').replaceChildren(
    ...sortedServers().map((s) => {
      const li = document.createElement('li');
      li.className = 'admin-item';
      li.dataset.server = s.id;
      const banned = s.banned || [];
      li.innerHTML = `
        <div class="admin-row">
          <div class="admin-main"><div class="admin-name"></div><div class="admin-sub"></div></div>
          <button class="btn secondary small" type="button" data-act="members">Membros</button>
          <button class="icon-btn sm" type="button" data-act="rename" aria-label="Renomear" title="Renomear">${icon('settings')}</button>
          <button class="icon-btn sm" type="button" data-act="delete" aria-label="Apagar servidor" title="Apagar servidor">${icon('trash')}</button>
        </div>
        <div class="invite-row">
          <input class="input invite-input" readonly aria-label="Link de convite">
          <button class="btn small" type="button" data-act="copy">${icon('link')}Copiar</button>
          <button class="btn secondary small" type="button" data-act="new-invite" title="O link antigo para de funcionar">Novo link</button>
        </div>`;
      $('.admin-name', li).textContent = s.name;
      const pick = document.createElement('div');
      pick.className = 'icon-pick';
      pick.innerHTML = [
        `<button type="button" data-icon-pick="" class="${s.icon ? '' : 'on'}" title="Iniciais do nome">${escapeText(initials(s.name))}</button>`,
        ...SERVER_ICONS.map(([id, label]) => `<button type="button" data-icon-pick="${id}" class="${s.icon === id ? 'on' : ''}" title="${label}">${icon(id)}</button>`),
      ].join('');
      $('.admin-row', li).after(pick);
      const count = s.members.length;
      $('.admin-sub', li).textContent = `${count} ${count === 1 ? 'membro' : 'membros'}${banned.length ? ` · ${banned.length} ${banned.length === 1 ? 'banido' : 'banidos'}` : ''}`;
      $('.invite-input', li).value = inviteLink(s);
      if (serversExpanded === s.id) {
        const box = document.createElement('div');
        box.className = 'admin-members';
        const others = adminUsers.filter((u) => !u.host && !banned.includes(u.id));
        if (others.length) {
          const head = document.createElement('p');
          head.className = 'hint';
          head.textContent = 'Ligue para colocar a pessoa no servidor; desligue para tirar.';
          box.append(head);
        }
        for (const u of others) {
          const label = document.createElement('label');
          label.className = 'toggle-row';
          label.innerHTML = '<span class="toggle-text"></span><input type="checkbox" class="switch">';
          $('.toggle-text', label).textContent = `${u.name} · ${u.email}`;
          $('input', label).checked = s.members.includes(u.id);
          $('input', label).dataset.user = u.id;
          box.append(label);
        }
        if (!others.length && !banned.length) box.append('Ninguém além de você tem conta ainda.');
        for (const id of banned) {
          const row = document.createElement('div');
          row.className = 'admin-row banned-row';
          row.innerHTML = `<div class="admin-main"><div class="admin-name"></div><div class="admin-sub">Banido</div></div><button class="btn secondary small" type="button" data-act="unban">Desbanir</button>`;
          row.dataset.user = id;
          const u = nameOf(id);
          $('.admin-name', row).textContent = u ? `${u.name} · ${u.email}` : 'Conta';
          box.append(row);
        }
        li.append(box);
      }
      return li;
    }),
  );
}

let serversExpanded = null; // servidor com a lista de membros aberta no painel do host

function bindServersPanel() {
  $('#servers-close').addEventListener('click', () => $('#servers-dialog').close());
  $('#btn-servers').addEventListener('click', () => {
    $('#settings').close();
    openServersPanel();
  });
  $('#server-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#server-new').value.trim();
    if (!name) return;
    serversAction(async () => {
      const s = await serversApi('POST', '/', { name });
      $('#server-new').value = '';
      serversExpanded = s.id;
      renderServersPanel();
    });
  });
  $('#servers-list').addEventListener('click', (e) => {
    const s = state.servers.get(e.target.closest('[data-server]')?.dataset.server);
    const pick = e.target.closest('[data-icon-pick]');
    if (pick && s) return serversAction(() => serversApi('PUT', `/${s.id}`, { icon: pick.dataset.iconPick || null }));
    const b = e.target.closest('[data-act]');
    if (!b || !s) return;
    const act = b.dataset.act;
    if (act === 'copy') copyInvite(s);
    else if (act === 'new-invite' && confirm(`Criar um link novo para ${s.name}? O link antigo para de funcionar (quem já entrou continua).`)) {
      serversAction(() => serversApi('POST', `/${s.id}/invite`));
    } else if (act === 'rename') {
      const name = prompt('Nome novo do servidor:', s.name)?.trim();
      if (name && name !== s.name) serversAction(() => serversApi('PUT', `/${s.id}`, { name }));
    } else if (act === 'members') {
      serversExpanded = serversExpanded === s.id ? null : s.id;
      renderServersPanel();
    } else if (act === 'unban') {
      serversAction(() => serversApi('DELETE', `/${s.id}/banned/${b.closest('[data-user]').dataset.user}`));
    } else if (act === 'delete' && confirm(`Apagar o servidor ${s.name}, com todos os canais, mensagens e imagens dele? Não dá para desfazer.`)) {
      serversAction(() => serversApi('DELETE', `/${s.id}`));
    }
  });
  $('#servers-list').addEventListener('change', (e) => {
    const box = e.target.closest('input[data-user]');
    const s = state.servers.get(e.target.closest('[data-server]')?.dataset.server);
    if (!box || !s) return;
    const members = new Set(s.members);
    if (box.checked) members.add(box.dataset.user);
    else members.delete(box.dataset.user);
    serversAction(() => serversApi('PUT', `/${s.id}`, { members: [...members] }));
  });
}

function renderAdmin() {
  if (!$('#admin-dialog').open) return;
  $('#admin-users').replaceChildren(
    ...adminUsers.map((u) => {
      const li = document.createElement('li');
      li.className = 'admin-item';
      li.dataset.user = u.id;
      const host = state.account?.host;
      const tag = u.host ? '<span class="admin-tag">host</span>' : u.admin ? '<span class="admin-tag">admin</span>' : '';
      // Só o host dá e tira o cargo; a conta de outro admin, só ele mexe.
      const roleLabel = u.admin ? 'Tirar o cargo de admin' : 'Tornar admin';
      const role = host && !u.host ? `<button class="icon-btn sm role-btn${u.admin ? ' on' : ''}" type="button" data-act="role" aria-label="${roleLabel}" title="${roleLabel}">${icon('shield')}</button>` : '';
      // Trocar a senha de alguém, só o host.
      const pass = host ? '<button class="btn secondary small" type="button" data-act="password">Nova senha</button>' : '';
      const manage =
        !u.host && (!u.admin || host)
          ? `${pass}<button class="icon-btn sm" type="button" data-act="delete-user" aria-label="Apagar conta" title="Apagar conta">${icon('trash')}</button>`
          : '';
      li.innerHTML = `<div class="admin-row"><div class="admin-main"><div class="admin-name"></div><div class="admin-sub"></div></div>${tag}${role}${manage}</div>`;
      $('.admin-name', li).textContent = u.name;
      $('.admin-sub', li).textContent = u.email;
      return li;
    }),
  );
}

function bindAdmin() {
  $('#admin-close').addEventListener('click', () => $('#admin-dialog').close());
  $('#btn-admin').addEventListener('click', () => {
    $('#settings').close();
    openAdmin();
  });
  $('#admin-users').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    const u = adminUsers.find((x) => x.id === e.target.closest('[data-user]')?.dataset.user);
    if (!b || !u) return;
    if (b.dataset.act === 'role') {
      const ask = u.admin
        ? `Tirar o cargo de admin de ${u.name}?`
        : `Tornar ${u.name} admin? A pessoa vai poder mutar, expulsar e banir quem não é admin, apagar contas, tirar sons da mesa e arrastar canais e pessoas.`;
      if (!confirm(ask)) return;
      adminAction(async () => {
        await adminApi('PUT', `/users/${u.id}/admin`, { admin: !u.admin });
        adminUsers = await adminApi('GET', '/users');
        renderAdmin();
      });
    } else if (b.dataset.act === 'password') {
      const password = prompt(`Senha nova para ${u.name} (pelo menos 6 caracteres). Depois passe para a pessoa; ela pode trocar em Configurações.`);
      if (password) {
        adminAction(async () => {
          await adminApi('POST', `/users/${u.id}/password`, { password });
          toast(`Senha de ${u.name} trocada.`);
        });
      }
    } else if (b.dataset.act === 'delete-user' && confirm(`Apagar a conta de ${u.name} (${u.email})? As mensagens dela continuam nos canais.`)) {
      adminAction(async () => {
        await adminApi('DELETE', `/users/${u.id}`);
        adminUsers = await adminApi('GET', '/users');
        renderAdmin();
      });
    }
  });
}

function linkify(el, text) {
  let last = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<]+/g)) {
    el.append(text.slice(last, match.index));
    const a = document.createElement('a');
    a.href = match[0];
    a.textContent = match[0];
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    el.append(a);
    last = match.index + match[0].length;
  }
  el.append(text.slice(last));
}

// ---------- vídeos do YouTube ----------

// lugar: a sala de voz ou, numa casa, o cômodo (cada um tem os seus vídeos).
function onMusic(lugar, m) {
  state.musics.set(lugar, m);
  if (lugar === meuLugar()) syncMusic();
  renderChannels();
}

// Cada sala de voz tem os seus vídeos; o player toca os da sala em que estou (nenhum, fora delas).
function syncMusic() {
  state.music = (state.voice && state.musics.get(meuLugar())) || null;
  music?.setState(state.music);
  renderMusic();
}

function renderMusic() {
  const m = state.music;
  const current = m?.current;
  const inVoice = !!state.voice;
  $('#np-title').textContent = current ? current.title : inVoice ? 'Nada tocando' : 'Fora das salas de voz';
  $('#np-by').textContent = current
    ? `colocado por ${current.by}`
    : inVoice
      ? 'Cole um link do YouTube aqui embaixo para começar.'
      : 'Entre numa sala de voz para ver e colocar vídeos. Cada sala tem os seus.';
  $('#yt-empty').hidden = !!current;
  $('#yt-full').hidden = !current;
  renderVideoPlace();
  renderPerto(); // o filme pode começar (ou acabar) com a pessoa já no cômodo
  sala?.atualizarTv();
  if (!current && isVideoFull()) toggleVideoFull(false);
  if (state.videoOnStage) renderStage();
  $('#music-url').disabled = !inVoice;
  $('#music-form button').disabled = !inVoice;
  for (const button of [$('#music-toggle'), $('#mini-toggle')]) {
    button.innerHTML = icon(m?.playing ? 'pause' : 'play');
    button.disabled = !current;
  }
  $('#music-skip').disabled = !current;
  $('#mini').hidden = !current;
  $('#mini-title').textContent = current?.title || '';
  $('#queue-count').textContent = m?.queue.length ? `(${m.queue.length})` : '';
  $('#queue-empty').hidden = !!m?.queue.length;
  renderVotos(m);
  renderQueue();
  renderMusicProgress();
}

// Na casa, pular é por votação: o botão fica aceso para quem votou e mostra quantos votos já há.
function renderVotos(m) {
  const votos = m?.current && ehCasa() ? m.votos?.length || 0 : 0;
  const votei = votos > 0 && m.votos.includes(state.me?.id);
  const conta = `${votos} de ${m?.precisa}`;
  const titulo = !ehCasa() ? 'Próximo vídeo' : votei ? `Tirar o voto para pular (${conta})` : `Votar para pular${votos ? ` (${conta})` : ''}`;
  for (const button of [$('#music-skip'), $('#mini-skip')]) {
    button.classList.toggle('votei', votei);
    button.title = titulo;
    button.setAttribute('aria-label', titulo);
  }
  $('#music-votos').hidden = !votos;
  $('#music-votos').textContent = votos ? `${conta} votos` : '';
}

let queueDrag = null;
let queueDrop = null; // { before } enquanto um vídeo é arrastado

function renderQueue() {
  if (queueDrag?.active) return; // refazer a lista soltaria o que está na mão; onEnd desenha de novo
  const queue = state.music?.queue || [];
  const focado = document.activeElement?.closest?.('.queue-grip')?.parentElement.dataset.id;
  $('#queue-shuffle').hidden = queue.length < 2;
  $('#queue').replaceChildren(
    ...queue.map((item) => {
      const li = document.createElement('li');
      li.className = 'queue-item';
      li.dataset.id = item.id;
      li.innerHTML = `<button class="queue-grip" type="button" title="Arraste para mudar a ordem (ou use as setas ↑ e ↓)">${icon('grip')}</button><img alt="" loading="lazy" draggable="false"><div class="queue-main"><div class="queue-title"></div><div class="queue-by"></div></div><button class="icon-btn sm" type="button" aria-label="Tirar da fila">${icon('x')}</button>`;
      $('.queue-grip', li).setAttribute('aria-label', `Mudar a ordem de ${item.title}`);
      $('img', li).src = `https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`;
      $('.queue-title', li).textContent = item.title;
      $('.queue-by', li).textContent = `colocado por ${item.by}`;
      $('.icon-btn', li).dataset.remove = item.id;
      return li;
    }),
  );
  if (focado) $(`#queue [data-id="${focado}"] .queue-grip`)?.focus();
}

function clearQueueMarks() {
  for (const el of $$('#queue .drop-before, #queue .drop-after')) el.classList.remove('drop-before', 'drop-after');
}

function bindQueueDrag() {
  queueDrag = makeDraggable($('#queue').closest('.panel'), {
    selector: '.queue-item',
    canDrag: (el, e) => !e.target.closest('[data-remove]') && state.music?.queue.length > 1,
    onMove(el, x, y) {
      clearQueueMarks();
      const rows = $$('#queue .queue-item').filter((r) => r !== el);
      const next = rows.find((r) => {
        const box = r.getBoundingClientRect();
        return y < box.top + box.height / 2;
      });
      if (next) next.classList.add('drop-before');
      else rows.at(-1)?.classList.add('drop-after');
      queueDrop = { before: next?.dataset.id || null };
    },
    onDrop: (el) => queueDrop && moveInQueue(el.dataset.id, queueDrop.before),
    onEnd() {
      queueDrop = null;
      renderQueue();
    },
  });
  // Pelo teclado: com o foco na alça, as setas sobem e descem o vídeo.
  $('#queue').addEventListener('keydown', (e) => {
    const id = e.target.closest('.queue-grip')?.parentElement.dataset.id;
    if (!id || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation(); // senão o boneco da casa anda junto
    const { queue } = state.music;
    const i = queue.findIndex((x) => x.id === id);
    if (e.key === 'ArrowUp' ? i > 0 : i < queue.length - 1) moveInQueue(id, queue[e.key === 'ArrowUp' ? i - 1 : i + 2]?.id || null);
  });
}

function moveInQueue(itemId, before) {
  const queue = state.music?.queue;
  const item = queue?.find((x) => x.id === itemId);
  if (!item) return;
  const list = queue.filter((x) => x !== item);
  const at = before ? list.findIndex((x) => x.id === before) : list.length;
  if (at < 0) return;
  list.splice(at, 0, item);
  if (list.every((x, i) => x === queue[i])) return;
  // Já mostra na ordem nova; o servidor confirma para todo mundo.
  state.music.queue = list;
  renderQueue();
  send({ type: 'music:move', itemId, before });
}

// O vídeo aparece num lugar só: a tela do cômodo, um quadro do palco ou o painel.
function renderVideoPlace() {
  const onTv = tvNaSala();
  const onStage = !onTv && state.videoOnStage && !!state.voice && !naSala();
  $('#yt-slot').classList.toggle('away', onTv || onStage);
  $('#yt-away-text').textContent = onTv ? 'Está passando na tela do cômodo.' : 'O vídeo está no palco.';
  const tv = naSala();
  $('#yt-pin').title = tv ? 'Passar na tela do cômodo' : 'Levar para o palco, junto das telas e das pessoas (lá dá para fixar)';
  $('#yt-pin').setAttribute('aria-label', tv ? 'Passar na tela do cômodo' : 'Levar para o palco');
  $('#yt-pin').hidden = !state.music?.current || !state.voice || onTv || onStage || !!telaNoTelao();
  $('#sala-tv .tv-dica').textContent = state.music?.current ? 'Ver aqui na tela' : 'Escolher o filme';
}

function renderMusicProgress() {
  const current = state.music?.current;
  const time = current && music ? music.currentTime() : 0;
  const duration = current ? (music?.duration() || current.duration || 0) : 0;
  $('#progress-fill').style.width = duration ? `${Math.min(100, (time / duration) * 100)}%` : '0%';
  $('#time-cur').textContent = fmtTime(time);
  $('#time-dur').textContent = fmtTime(duration);
}

function fmtTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${rest}` : `${m}:${rest}`;
}

// ---------- o player flutuante ----------
// O iframe do YouTube recarregaria se mudasse de lugar na página, então ele fica sempre no mesmo
// elemento e, a cada quadro, se posiciona por cima do lugar onde deve aparecer: o quadro dele no
// palco ou a aba Vídeo. Fora dos dois, fica escondido (e tocando). O recorte segue a área que rola.

// Onde o player deve aparecer agora. Arrastando o quadro do vídeo, ele segue o fantasma (a cópia
// que acompanha o cursor). O recorte só existe quando a área rola (a aba Vídeo e a faixa de baixo):
// sem isso, um quadro animando entre a área dos fixados e a faixa sumia no meio do caminho.
function videoSlot() {
  const ghost = $('.drag-ghost.video-tile');
  if (ghost) return { el: ghost, clip: null, stage: true, floating: true };
  if (tvNaSala()) return $('#sala').classList.contains('tela-aberta') ? { el: $('#sala-tv'), clip: null, stage: false, tv: true } : null;
  if (state.videoOnStage && !$('#stage').hidden && !naSala()) {
    const tile = tiles.get(VIDEO_KEY);
    if (tile?.el.isConnected) {
      const box = tile.el.parentElement;
      const scrolls = box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1;
      return { el: tile.el, clip: scrolls ? box : null, stage: true };
    }
  }
  const slot = $('#yt-slot');
  const panel = slot.closest('.panel');
  if (panel.classList.contains('inactive') || slot.classList.contains('away') || $('#room').classList.contains('side-hidden')) return null;
  return { el: slot, clip: panel, stage: false };
}

// A caixa do elemento sem a transformação (posição e tamanho do layout), mais a transformação dele.
// O player copia as duas: anima junto (translate e escala na GPU) sem redimensionar o iframe a cada
// quadro da animação, que era o que fazia o vídeo engasgar e piscar durante o arrasto.
function layoutBox(el) {
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  const width = parseFloat(cs.width) || r.width;
  const height = parseFloat(cs.height) || r.height;
  if (!cs.transform || cs.transform === 'none') return { left: r.left, top: r.top, width, height, transform: 'none', origin: cs.transformOrigin, visual: r };
  const m = new DOMMatrixReadOnly(cs.transform);
  const [ox, oy] = cs.transformOrigin.split(' ').map(parseFloat);
  const left = r.left - m.e - ox * (1 - m.a);
  const top = r.top - m.f - oy * (1 - m.d);
  return { left, top, width, height, transform: cs.transform, origin: cs.transformOrigin, visual: r, sx: m.a, sy: m.d };
}

let videoBox = '';

function syncVideoBox() {
  requestAnimationFrame(syncVideoBox);
  const wrap = $('#yt-wrap');
  if (!wrap) return;
  if (isVideoFull()) {
    if (videoBox) {
      videoBox = '';
      wrap.removeAttribute('style');
      wrap.classList.remove('off', 'floating');
    }
    return;
  }
  const slot = state.inRoom ? videoSlot() : null;
  const b = slot && layoutBox(slot.el);
  const r = b?.visual;
  const c = slot?.clip ? slot.clip.getBoundingClientRect() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const visible = r && r.width > 0 && r.height > 0 && r.right > c.left && r.left < c.right && r.bottom > c.top && r.top < c.bottom;
  if (!visible) {
    if (videoBox !== 'off') {
      videoBox = 'off';
      wrap.classList.add('off');
      wrap.classList.remove('floating');
      wrap.removeAttribute('style');
    }
    return;
  }
  // O recorte é medido na tela e convertido para a escala do próprio player.
  const clip = slot.clip
    ? [(c.top - r.top) / (b.sy || 1), (r.right - c.right) / (b.sx || 1), (r.bottom - c.bottom) / (b.sy || 1), (c.left - r.left) / (b.sx || 1)]
        .map((v) => `${Math.max(0, v)}px`)
        .join(' ')
    : '';
  const box = `${b.left}|${b.top}|${b.width}|${b.height}|${b.transform}|${b.origin}|${clip}|${slot.stage}|${!!slot.tv}|${!!slot.floating}`;
  if (box === videoBox) return;
  videoBox = box;
  wrap.classList.remove('off');
  wrap.classList.toggle('on-stage', slot.stage);
  wrap.classList.toggle('on-tv', !!slot.tv);
  wrap.classList.toggle('floating', !!slot.floating);
  Object.assign(wrap.style, {
    left: `${b.left}px`,
    top: `${b.top}px`,
    width: `${b.width}px`,
    height: `${b.height}px`,
    transform: b.transform === 'none' ? '' : b.transform,
    transformOrigin: b.origin,
    clipPath: clip ? `inset(${clip})` : '',
  });
}

// Leva o vídeo para o palco, junto das telas e das pessoas. Lá ele é um quadro como os outros:
// dá para fixar, arrastar, pôr em tela cheia ou mandar de volta para a aba Vídeo.
function bringVideoToStage() {
  if (!state.voice) return toast('Entre numa sala de voz para levar o vídeo ao palco.');
  if (ehCasa()) state.videoNoPainel = false;
  else state.videoOnStage = true;
  showView(state.voice);
  renderMusic();
}

// Tela cheia do vídeo. No iPhone (sem tela cheia para divs) ocupa a tela por CSS.
function isVideoFull() {
  return document.fullscreenElement === $('#yt-wrap') || $('#yt-wrap').classList.contains('pseudo-full');
}

function toggleVideoFull(on = !isVideoFull()) {
  const wrap = $('#yt-wrap');
  if (on && !state.music?.current) return;
  if (!on) {
    if (document.fullscreenElement === wrap) document.exitFullscreen().catch(() => {});
    wrap.classList.remove('pseudo-full');
  } else if (document.fullscreenEnabled && wrap.requestFullscreen) {
    // Alguns navegadores embutidos nem aceitam nem recusam: depois de 1 s sem tela cheia, vai a de CSS.
    const fallback = () => {
      clearTimeout(timer);
      if (document.fullscreenElement !== wrap) wrap.classList.add('pseudo-full');
      renderVideoFull();
    };
    const timer = setTimeout(fallback, 1000);
    wrap.requestFullscreen().then(() => clearTimeout(timer), fallback);
  } else {
    wrap.classList.add('pseudo-full');
  }
  // O estado final só se sabe depois do fullscreenchange; o botão se ajusta lá também.
  renderVideoFull();
}

function renderVideoFull() {
  if (document.fullscreenElement === $('#yt-wrap')) $('#yt-wrap').classList.remove('pseudo-full');
  const full = isVideoFull();
  const button = $('#yt-full');
  $('#yt-wrap').classList.toggle('full', full);
  button.innerHTML = icon(full ? 'minimize' : 'maximize');
  button.title = full ? 'Sair da tela cheia (Esc)' : 'Tela cheia (ou dois cliques no vídeo)';
  button.setAttribute('aria-label', full ? 'Sair da tela cheia' : 'Tela cheia');
}

// Link com list=: é uma playlist (com ou sem um vídeo dela junto).
function youtubeList(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) return null;
  const list = url.searchParams.get('list');
  if (!list || !/^[\w-]{2,64}$/.test(list)) return null;
  const v = host === 'youtu.be' ? url.pathname.split('/')[1] : url.searchParams.get('v');
  return { list, start: /^[\w-]{11}$/.test(v || '') ? v : null };
}

let addingPlaylist = false;

async function addPlaylist({ list, start }) {
  if (addingPlaylist) return toast('Ainda estou abrindo a outra playlist.');
  addingPlaylist = true;
  const input = $('#music-url');
  const placeholder = input.placeholder;
  input.placeholder = 'Abrindo a playlist…';
  try {
    const ids = await playlistVideos(list).catch(() => []);
    send({ type: 'music:addList', list, start, ids });
  } finally {
    addingPlaylist = false;
    input.placeholder = placeholder;
  }
}

function toggleMusic() {
  if (!state.music?.current) return;
  send({ type: state.music.playing ? 'music:pause' : 'music:play' });
}

function skipMusic() {
  if (state.music?.current) send({ type: 'music:skip', itemId: state.music.current.id });
}

function seekMusic(event) {
  const duration = music?.duration() || state.music?.current?.duration;
  if (!duration) return;
  const rect = event.currentTarget.getBoundingClientRect();
  send({ type: 'music:seek', t: ((event.clientX - rect.left) / rect.width) * duration });
}

// ---------- pedidos ao servidor ----------

function authHeader() {
  return `Bearer ${state.me.id}:${state.me.token}`;
}

// Anexos e sons são links comuns, então a autorização vai num cookie.
function refreshAuthCookie() {
  return fetch('/api/auth-cookie', { method: 'POST', headers: { Authorization: authHeader() } }).catch(() => {});
}

async function filesApi(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('Sem conexão com o servidor da sala'), { code: 'network' });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.errorDescription || `Erro ${res.status}`), { code: data.errorCode || `http_${res.status}` });
  return data;
}

function fmtBytes(bytes) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

// Arrastar arquivos para qualquer lugar da sala: viram anexo do chat que está embaixo
// (ou do chat aberto na tela, se soltar fora dele).
function bindDrop() {
  let dragDepth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const chatUnder = (e) => chatViews.find((view) => view.channelId && view.root.contains(e.target)) || activeChatView();
  document.addEventListener('dragenter', (e) => {
    if (!state.inRoom || !hasFiles(e)) return;
    dragDepth++;
    $('#drop-overlay').hidden = false;
  });
  document.addEventListener('dragleave', () => {
    if (dragDepth && --dragDepth === 0) $('#drop-overlay').hidden = true;
  });
  document.addEventListener('dragover', (e) => {
    if (!state.inRoom || !hasFiles(e)) return;
    e.preventDefault();
    $('#drop-overlay > div').textContent = chatUnder(e)?.channelId ? 'Solte para anexar na mensagem' : 'Abra um chat para anexar arquivos';
  });
  document.addEventListener('drop', (e) => {
    if (!state.inRoom || !hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    $('#drop-overlay').hidden = true;
    const view = chatUnder(e);
    if (view?.channelId) addAttachments(view, [...e.dataTransfer.files]);
    else toast('Abra um chat (de texto ou da sala de voz) para anexar arquivos.');
  });
}

// ---------- mesa de sons ----------

const soundBuffers = new Map(); // url -> Promise<AudioBuffer>
const soundsPlaying = new Set();
let soundVolume = store.get('soundVolume', 70);
let lastSoundAt = 0;
let flashTimer = null;

function loadSound(url) {
  if (!soundBuffers.has(url)) {
    const loading = fetch(url)
      .then((res) => {
        if (!res.ok) throw Object.assign(new Error(`O som não carregou (erro ${res.status})`), { code: `http_${res.status}` });
        return res.arrayBuffer();
      })
      .then((data) => audioCtx.decodeAudioData(data));
    loading.catch(() => soundBuffers.delete(url));
    soundBuffers.set(url, loading);
  }
  return soundBuffers.get(url);
}

// Som comprido toca direto do arquivo, aos poucos: decodificar 3 minutos de uma vez pesa na memória.
const isLongSound = (s) => s.duration > 20;

async function playSound(sound, by) {
  unlockAudio();
  if (!audioCtx) return;
  flashSound(sound, by);
  if (state.deafened || soundVolume === 0) return;
  try {
    if (isLongSound(sound)) return playLongSound(sound);
    const source = audioCtx.createBufferSource();
    source.buffer = await loadSound(sound.url);
    const gain = audioCtx.createGain();
    gain.gain.value = (soundVolume / 100) ** 2;
    source.connect(gain).connect(audioCtx.destination);
    source.onended = trackSound(() => source.stop());
    source.start();
  } catch (err) {
    reportError(err, 'sound', `o som ${sound.name}`);
  }
}

function playLongSound(sound) {
  const audio = new Audio(sound.url);
  audio.volume = (soundVolume / 100) ** 2;
  if (settings.outId && audio.setSinkId) audio.setSinkId(settings.outId).catch(() => {});
  const stop = trackSound(() => {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  });
  audio.onended = stop;
  audio.onerror = () => {
    stop();
    reportError(Object.assign(new Error('O som não carregou'), { code: 'sound_load' }), 'sound', `o som ${sound.name}`);
  };
  audio.play().catch(stop);
}

// Guarda o que está tocando para dar para parar. No máximo 4 sons juntos: o mais antigo para.
// Devolve a função que para este som (pode ser chamada mais de uma vez).
function trackSound(stopNow) {
  if (soundsPlaying.size >= 4) soundsPlaying.values().next().value();
  const stop = () => {
    if (!soundsPlaying.delete(stop)) return;
    stopNow();
    renderSoundStop();
  };
  soundsPlaying.add(stop);
  renderSoundStop();
  return stop;
}

function stopSounds() {
  for (const stop of [...soundsPlaying]) stop();
}

function renderSoundStop() {
  $('#sound-stop').hidden = !soundsPlaying.size;
}

// Para os sons para todo mundo da sala de voz.
function clickStopSounds() {
  stopSounds();
  send({ type: 'sound:stop' });
}

function clickSound(id) {
  const sound = state.sounds.find((s) => s.id === id);
  const now = Date.now();
  if (!sound || !state.voice || now - lastSoundAt < 400) return;
  lastSoundAt = now;
  playSound(sound, null);
  send({ type: 'sound:play', id });
}

function flashSound(sound, by) {
  const flash = $('#sound-flash');
  flash.textContent = `${by || 'Você'} tocou ${sound.emoji} ${sound.name}`;
  flash.hidden = false;
  flash.classList.remove('show');
  void flash.offsetWidth;
  flash.classList.add('show');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => (flash.hidden = true), 2200);
}

function renderSoundpad() {
  if (!state.inRoom) return;
  const myName = state.participants.get(state.me.id)?.name;
  const buttons = state.sounds.map((s) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sound-btn';
    b.dataset.sound = s.id;
    const mine = !s.builtin && (s.ownerId === state.me.id || s.ownerName === myName);
    b.classList.toggle('mine', mine);
    b.classList.toggle('removable', !s.builtin && !!state.account?.admin);
    const length = s.duration > 15 ? ` · ${fmtDuration(s.duration)}` : '';
    b.title = s.builtin ? s.name : `${s.name} (de ${s.ownerName}${length})`;
    b.innerHTML = '<span class="sound-emoji"></span><span class="sound-name"></span>';
    $('.sound-emoji', b).textContent = s.emoji;
    $('.sound-name', b).textContent = s.name;
    return b;
  });
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'sound-btn add';
  add.id = 'sound-add';
  add.innerHTML = `${icon('plus')}<span class="sound-name">Adicionar</span>`;
  $('#soundpad-grid').replaceChildren(...buttons, add);
}

function toggleSoundpad(open = $('#soundpad').hidden) {
  $('#soundpad').hidden = !open;
  $('#btn-sounds').classList.toggle('on', open);
  $('#btn-sounds').setAttribute('aria-expanded', String(open));
  if (!open) return;
  renderSoundpad();
  unlockAudio();
  // Carrega os curtos de antemão para o clique tocar na hora (os longos vão chegando enquanto tocam).
  if (audioCtx) for (const s of state.sounds) if (!isLongSound(s)) loadSound(s.url).catch(() => {});
}

function onSoundRightClick(id) {
  const sound = state.sounds.find((s) => s.id === id);
  if (!sound || sound.builtin) return;
  toast(`Tirar o som ${sound.emoji} ${sound.name} da mesa?`, {
    action: 'Tirar',
    onAction: () => filesApi('DELETE', `/api/sounds/${id}`).catch((err) => reportError(err, 'sound', 'tirar o som')),
  });
}

function openSoundDialog() {
  $('#sound-form').reset();
  $('#sound-error').textContent = '';
  $('#sound-save').disabled = false;
  $('#sound-dialog').showModal();
}

// Confere se o arquivo é um áudio que o navegador entende e se tem até 3 minutos.
async function checkSoundFile(file) {
  if (!file) throw new Error('Escolha um arquivo de áudio.');
  if (file.size > 100 * 1024 * 1024) throw new Error('O arquivo é grande demais. Use um MP3 de até 3 minutos.');
  unlockAudio();
  let buffer;
  try {
    buffer = await audioCtx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('Esse arquivo não parece ser um áudio que o navegador entende. Tente MP3 ou WAV.');
  }
  if (buffer.duration > SOUND_MAX_SECONDS + 0.5) throw new Error(`O som tem ${fmtDuration(buffer.duration)}; o máximo é 3 minutos.`);
  return buffer;
}

function fmtDuration(seconds) {
  const s = Math.round(seconds);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`;
}

function bindSoundpad() {
  $('#btn-sounds').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSoundpad();
  });
  $('#soundpad-close').addEventListener('click', () => toggleSoundpad(false));
  $('#sound-stop').addEventListener('click', clickStopSounds);
  $('#sound-volume').value = soundVolume;
  $('#sound-volume').addEventListener('input', (e) => {
    soundVolume = Number(e.target.value);
    store.set('soundVolume', soundVolume);
  });
  $('#soundpad-grid').addEventListener('click', (e) => {
    const b = e.target.closest('.sound-btn');
    if (!b) return;
    if (b.id === 'sound-add') return openSoundDialog();
    clickSound(b.dataset.sound);
    b.classList.remove('pulse');
    void b.offsetWidth;
    b.classList.add('pulse');
  });
  $('#soundpad-grid').addEventListener('contextmenu', (e) => {
    const b = e.target.closest('.sound-btn.removable');
    if (!b) return;
    e.preventDefault();
    onSoundRightClick(b.dataset.sound);
  });
  document.addEventListener('click', (e) => {
    if ($('#soundpad').hidden || e.target.closest('#soundpad, #btn-sounds, dialog, .toast')) return;
    toggleSoundpad(false);
  });

  $('#sound-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file && !$('#sound-name').value) $('#sound-name').value = file.name.replace(/\.[^.]+$/, '').slice(0, 24);
  });
  $('#sound-cancel').addEventListener('click', () => $('#sound-dialog').close());
  $('#sound-preview').addEventListener('click', async () => {
    $('#sound-error').textContent = '';
    try {
      const buffer = await checkSoundFile($('#sound-file').files[0]);
      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(audioCtx.destination);
      source.start();
    } catch (err) {
      $('#sound-error').textContent = err.message;
    }
  });
  $('#sound-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = $('#sound-file').files[0];
    const name = $('#sound-name').value.trim();
    $('#sound-error').textContent = '';
    if (!name) return ($('#sound-error').textContent = 'Dê um nome para o botão.');
    $('#sound-save').disabled = true;
    try {
      const buffer = await checkSoundFile(file);
      const ext = file.name.split('.').pop().toLowerCase();
      // Arquivo grande (WAV longo, por exemplo) vira um WAV menor antes de subir.
      const body = file.size > SOUND_MAX_BYTES ? await compactWav(buffer) : file;
      const res = await fetch('/api/sounds', {
        method: 'POST',
        headers: {
          Authorization: authHeader(),
          'Content-Type': body.type || `audio/${ext === 'mp3' ? 'mpeg' : ext}`,
          'X-Sound-Name': encodeURIComponent(name),
          'X-Sound-Emoji': encodeURIComponent($('#sound-emoji').value.trim()),
          'X-Sound-Duration': buffer.duration.toFixed(1),
        },
        body,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.errorDescription || `Erro ${res.status} ao enviar o som.`);
      $('#sound-dialog').close();
    } catch (err) {
      $('#sound-error').textContent = err.message;
    } finally {
      $('#sound-save').disabled = false;
    }
  });
}

// ---------- configurações ----------

// ---------- foto de perfil ----------
// O app recorta a imagem no meio, deixa quadrada com 256 px e manda pequena (WebP, ou JPEG no Safari antigo).

function renderSettingsAvatar() {
  const me = state.participants.get(state.me?.id);
  paintAvatar($('#set-avatar'), { name: me?.name || state.account?.name || '?', color: me?.color, avatar: state.account?.avatar });
  $('#set-avatar-remove').hidden = !state.account?.avatar;
}

async function squareImage(file, size = 256) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    const blob = (await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.85))) || (await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.88)));
    // Navegador que "faz" WebP devolvendo PNG: manda JPEG, que é menor.
    if (blob && blob.type === 'image/png') return await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function uploadAvatar(file) {
  if (!file) return;
  const hint = $('#set-avatar-hint');
  hint.textContent = 'Enviando…';
  try {
    const blob = await squareImage(file).catch(() => null);
    if (!blob) throw new Error('Essa imagem não deu para abrir. Tente uma PNG, JPG ou WebP.');
    const res = await fetch('/api/auth/avatar', { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.errorDescription || 'Não deu para trocar a foto agora.');
    state.account = accountOf(data);
    hint.textContent = 'Foto trocada.';
  } catch (err) {
    hint.textContent = err.message;
  }
  renderSettingsAvatar();
}

async function removeAvatar() {
  const res = await fetch('/api/auth/avatar', { method: 'DELETE' }).catch(() => null);
  const data = await res?.json().catch(() => null);
  if (res?.ok && data) state.account = accountOf(data);
  $('#set-avatar-hint').textContent = res?.ok ? 'Foto tirada: voltam as iniciais.' : 'Não deu para tirar a foto agora.';
  renderSettingsAvatar();
}

async function openSettings() {
  $('#set-name').value = state.participants.get(state.me.id)?.name || '';
  $('#set-avatar-hint').textContent = 'Sua foto aparece para todo mundo no lugar das iniciais.';
  renderSettingsAvatar();
  const role = state.account?.host ? ' (host)' : state.account?.admin ? ' (admin)' : '';
  const guest = !!state.account?.guest;
  $('#set-email').textContent = guest ? `De visita ${untilText(state.account.guestUntil)}. Depois disso você sai sozinho; para ficar, crie sua conta.` : `Conta: ${state.account?.email || ''}${role}`;
  $('#btn-virar-conta').hidden = !guest;
  $('#set-clima').replaceChildren(new Option(`Automático (agora: ${CLIMAS[climaDaHora()].nome})`, 'auto'), ...Object.entries(CLIMAS).map(([id, c]) => new Option(c.nome, id)));
  $('#set-clima').value = settings.clima;
  $('#pw-change').hidden = guest;
  $('#pw-change').open = false;
  $('#pw-error').textContent = '';
  $('#btn-admin').hidden = !state.account?.admin;
  $('#btn-servers').hidden = !state.account?.host;
  $('#set-noise').checked = settings.noise;
  $('#set-quality').value = settings.quality;
  $('#set-autowatch').checked = settings.autoWatch;
  $('#set-out-field').hidden = !('setSinkId' in HTMLMediaElement.prototype);
  renderUsage();
  $('#settings').showModal();
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    fillDevices($('#set-mic'), devices, 'audioinput', settings.micId, 'Microfone');
    fillDevices($('#set-out'), devices, 'audiooutput', settings.outId, 'Saída');
    fillDevices($('#set-cam'), devices, 'videoinput', settings.camId, 'Câmera');
  } catch {
    // sem lista de dispositivos: fica no padrão do sistema
  }
}

function fillDevices(select, devices, kind, selected, fallback) {
  const list = devices.filter((d) => d.kind === kind && d.deviceId !== 'default' && d.deviceId !== 'communications');
  const options = [new Option('Padrão do sistema', '')];
  list.forEach((d, i) => options.push(new Option(d.label || `${fallback} ${i + 1}`, d.deviceId)));
  select.replaceChildren(...options);
  select.value = list.some((d) => d.deviceId === selected) ? selected : '';
}

function bindSettings() {
  $('#set-avatar-file').addEventListener('change', (e) => {
    uploadAvatar(e.target.files[0]);
    e.target.value = '';
  });
  $('#set-avatar-remove').addEventListener('click', removeAvatar);
  $('#set-roupa').addEventListener('click', () => {
    $('#settings').close();
    guardaRoupa.abrir();
  });
  $('#set-name').addEventListener('change', (e) => {
    const name = e.target.value.trim().slice(0, 32);
    if (!name) return;
    if (state.account) state.account.name = name;
    send({ type: 'update', name });
  });
  $('#pw-save').addEventListener('click', async () => {
    const error = $('#pw-error');
    error.textContent = '';
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: $('#pw-current').value, password: $('#pw-new').value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.errorDescription || `Erro ${res.status}`);
    } catch (err) {
      error.textContent = err instanceof TypeError ? 'Sem conexão com o servidor.' : err.message;
      return;
    }
    $('#pw-current').value = '';
    $('#pw-new').value = '';
    $('#pw-change').open = false;
    toast('Senha trocada. Nos outros aparelhos, entre de novo com a senha nova.');
  });
  $('#set-mic').addEventListener('change', async (e) => {
    settings.micId = e.target.value;
    store.set('micId', settings.micId);
    const mic = local.mic;
    if (!mic) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: micConstraints() });
      if (local.mic !== mic) return stream.getTracks().forEach((t) => t.stop());
      await replaceLocalTrack(mic, stream.getAudioTracks()[0]);
      watchMicTrack(mic);
      attachMeter(state.me.id, mic.stream);
    } catch (err) {
      reportError(err, 'mic');
    }
  });
  $('#set-out').addEventListener('change', (e) => {
    settings.outId = e.target.value;
    store.set('outId', settings.outId);
    applyOutput();
  });
  $('#set-cam').addEventListener('change', async (e) => {
    settings.camId = e.target.value;
    store.set('camId', settings.camId);
    if (!local.camera) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: cameraConstraints() });
      await replaceLocalTrack(local.camera, stream.getVideoTracks()[0]);
    } catch (err) {
      reportError(err, 'cam');
    }
    renderStage();
  });
  $('#set-noise').addEventListener('change', (e) => {
    settings.noise = e.target.checked;
    store.set('noise', settings.noise);
    // Manda tudo de novo: o que ficar de fora volta ao padrão do navegador (o eco voltaria ao modo do Chrome).
    const { deviceId, ...processing } = micConstraints();
    local.mic?.items[0].track.applyConstraints(processing).catch(() => {});
  });
  $('#set-quality').addEventListener('change', (e) => {
    settings.quality = e.target.value;
    store.set('quality', settings.quality);
  });
  $('#set-clima').addEventListener('change', (e) => setMyClima(e.target.value));
  // A visita gostou da casa: vai para o cadastro (o servidor lembra onde ela estava).
  $('#btn-virar-conta').addEventListener('click', () => {
    store.set('email', '');
    location.href = '/#conta';
    location.reload();
  });
  $('#set-autowatch').addEventListener('change', (e) => {
    settings.autoWatch = e.target.checked;
    store.set('autoWatch', settings.autoWatch);
    if (settings.autoWatch) for (const s of screenList()) if (!s.mine) watch(s.id);
  });
}

function renderUsage() {
  const u = state.usage;
  if (!u) return;
  $('#usage-text').textContent = `${u.usedGB.toLocaleString('pt-BR')} de ${u.limitGB.toLocaleString('pt-BR')} GB`;
  const fill = $('#usage-fill');
  const ratio = Math.min(1, u.usedGB / u.limitGB);
  fill.style.width = `${ratio * 100}%`;
  fill.classList.toggle('warn', ratio > 0.8);
}

// ---------- ligações da interface ----------

function bindRoomUi() {
  $('#btn-mic').addEventListener('click', toggleMic);
  $('#btn-deafen').addEventListener('click', toggleDeafen);
  $('#btn-cam').addEventListener('click', toggleCamera);
  $('#btn-screen').addEventListener('click', startScreen);
  $('#btn-leave').addEventListener('click', () => leaveVoice());
  $('#btn-exit').addEventListener('click', logout);
  $('#btn-settings').addEventListener('click', openSettings);
  $('#btn-side').addEventListener('click', () => {
    const hidden = $('#room').classList.toggle('side-hidden');
    if (!casaGrande()) store.set('sideHidden', hidden); // na casa grande ele sempre começa fechado
    if (!hidden && state.tab === 'chat') {
      state.unread = 0;
      renderBadge();
    }
    requestAnimationFrame(layoutGrid);
  });
  $('#room').classList.toggle('side-hidden', store.get('sideHidden', false));
  for (const tab of $$('.tab')) tab.addEventListener('click', () => setTab(tab.dataset.tab));
  $('#livebar').addEventListener('click', onLivebarClick);
  $('#people').addEventListener('click', onPeopleClick);
  $('#people').addEventListener('input', onPeopleInput);
  bindChannels();
  bindAdmin();
  bindServersPanel();

  $('#music-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#music-url');
    const url = input.value.trim();
    if (!url) return;
    input.value = '';
    const list = youtubeList(url);
    if (list) addPlaylist(list);
    else send({ type: 'music:add', url });
  });
  $('#music-toggle').addEventListener('click', toggleMusic);
  $('#mini-toggle').addEventListener('click', toggleMusic);
  $('#music-skip').addEventListener('click', skipMusic);
  $('#mini-skip').addEventListener('click', skipMusic);
  $('#mini-title').addEventListener('click', () => {
    $('#room').classList.remove('side-hidden');
    setTab('music');
  });
  $('#music-volume').addEventListener('input', (e) => music?.setVolume(Number(e.target.value)));
  $('#connect-close').addEventListener('click', () => {
    voiceConn.dismissed = true;
    $('#connect-panel').hidden = true;
  });
  $('#connect-retry').addEventListener('click', retryConnect);
  $('#yt-full').addEventListener('click', () => toggleVideoFull());
  $('#yt-pin').addEventListener('click', bringVideoToStage);
  $('#yt-back').addEventListener('click', () => {
    if (!tvNaSala()) return tileAction(VIDEO_KEY, 'close');
    state.videoNoPainel = true;
    renderMusic();
  });
  // A roda do mouse em cima do vídeo rola a aba (o player não está dentro dela na página).
  $('#yt-wrap').addEventListener('wheel', (e) => {
    if (!$('#yt-wrap').matches('.on-stage, .on-tv')) $('#yt-slot').closest('.panel').scrollBy(0, e.deltaY);
  }, { passive: true });
  $('#yt-wrap').addEventListener('dblclick', (e) => {
    if (!e.target.closest('button')) toggleVideoFull();
  });
  document.addEventListener('fullscreenchange', renderVideoFull);
  $('#progress').addEventListener('click', seekMusic);
  $('#queue').addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]');
    if (b) send({ type: 'music:remove', itemId: b.dataset.remove });
  });
  $('#queue-shuffle').addEventListener('click', () => send({ type: 'music:shuffle' }));
  bindQueueDrag();
  bindSettings();
  bindDrop();
  bindRail();
  bindPersonMenu();
  bindSoundpad();
  bindSala();
  bindPasses();

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#yt-wrap').classList.contains('pseudo-full')) return toggleVideoFull(false);
    if (e.key === 'Escape' && !$('#clima-menu').hidden) return toggleClimaMenu(false);
    if (e.key === 'Escape' && !$('#emotes').hidden) return toggleEmotes(false);
    if (e.key === 'Escape' && !$('#soundpad').hidden) return toggleSoundpad(false);
    if (e.key === 'Escape' && state.pinned.length && !document.fullscreenElement) {
      state.pinned = [];
      renderStage();
    }
  });
  window.addEventListener('pagehide', () => {
    if (state.inRoom && !state.leaving) send({ type: 'leave' });
  });
}

// ---------- instalar como app ----------

let installPrompt = null;

function setupInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    updateInstallButtons();
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    updateInstallButtons();
    toast('App instalado!');
  });
  for (const b of $$('[data-install]')) b.addEventListener('click', install);
  updateInstallButtons();
}

function updateInstallButtons() {
  for (const b of $$('[data-install]')) b.hidden = instalado();
}

async function install() {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    return updateInstallButtons();
  }
  $('#install-help').showModal();
}

// ---------- utilidades ----------

function sound(kind) {
  if (!audioCtx || state.deafened) return;
  const notes = { join: [523, 784], leave: [784, 523], on: [660], off: [440], porta: [294, 392], campainha: [988, 784, 988, 784] }[kind];
  const t0 = audioCtx.currentTime;
  notes.forEach((freq, i) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const start = t0 + i * 0.09;
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.05, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + 0.18);
  });
}

// chave: para tirar o aviso antes da hora, quando ele deixa de fazer sentido (ver tirarAviso).
function toast(text, { action, onAction, timeout = 5000, chave = '' } = {}) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.chave = chave;
  const span = document.createElement('span');
  span.textContent = text;
  el.append(span);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn small';
    b.textContent = action;
    b.addEventListener('click', () => {
      onAction();
      el.remove();
    });
    el.append(b);
  }
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'icon-btn sm';
  close.ariaLabel = 'Fechar aviso';
  close.innerHTML = icon('x');
  close.addEventListener('click', () => el.remove());
  el.append(close);
  $('#toasts').append(el);
  setTimeout(() => el.remove(), timeout);
}

function tirarAviso(chave) {
  for (const el of $$('#toasts .toast')) if (el.dataset.chave === chave) el.remove();
}

// Por último, depois que todas as variáveis do módulo já existem.
init();
