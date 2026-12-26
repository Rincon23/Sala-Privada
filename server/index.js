// Servidor da Sala Privada: entrega o site, faz a sinalização por WebSocket
// (quem está na sala, o que está no ar, chat e vídeos) e repassa as
// chamadas para o Cloudflare Realtime. O segredo do app do Realtime nunca sai daqui.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { appendFile, mkdir, readdir, readFile, rm, stat, statfs, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import express from 'express';
import nodemailer from 'nodemailer';
import { WebSocketServer } from 'ws';
import { CHAO, ENTRADA, comodoDe, lugarDeChegada } from '../public/js/jogos/regras.js';
import { embaralhar } from './ajudas.js';
import { roupaCerta } from '../public/js/roupas.js';
import { criarJogos } from './jogos.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8380;
const APP_ID = (process.env.REALTIME_APP_ID || '').trim();
const APP_SECRET = (process.env.REALTIME_APP_SECRET || '').trim();
// Quem criar a conta com este e-mail (e confirmar) é o host.
const ADMIN_EMAIL = cleanEmail(process.env.ADMIN_EMAIL);
// Endereço do site nos links dos e-mails. Vazio = o endereço por onde o pedido chegou.
const PUBLIC_URL = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
const SMTP_HOST = (process.env.SMTP_HOST || '').trim();
const SMTP_PORT = Number(process.env.SMTP_PORT) || 465;
const SMTP_USER = (process.env.SMTP_USER || '').trim();
const SMTP_PASS = process.env.SMTP_PASS || '';
const MAIL_FROM = (process.env.MAIL_FROM || '').trim();
const VERIFY_MS = 24 * 3_600_000; // o link de confirmar o e-mail vale 24 h
const RESET_MS = 3_600_000; // o de trocar a senha, 1 h
const LIMIT_GB = Number(process.env.MONTHLY_LIMIT_GB) || 900;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const USAGE_FILE = path.join(DATA_DIR, 'usage.json');
// A antiga aba Arquivos (envios grandes que sumiam em 24 h) saiu do app; o que sobrou dela é apagado no boot.
const OLD_FILES_DIR = path.join(DATA_DIR, 'files');
const OLD_FILES_INDEX = path.join(DATA_DIR, 'files.json');
const SOUNDS_DIR = path.join(DATA_DIR, 'sounds');
const AVATARS_DIR = path.join(DATA_DIR, 'avatars'); // fotos de perfil, uma por conta
const AVATAR_MAX_BYTES = 512 * 1024;
const SOUNDS_INDEX = path.join(DATA_DIR, 'sounds.json');
const SOUND_MAX_BYTES = 10 * 1024 * 1024;
const SOUND_MAX_SECONDS = 180;
const SOUNDS_MAX = 200;
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SIGNUPS_FILE = path.join(DATA_DIR, 'signups.json'); // cadastros esperando o clique no link
const LOGINS_FILE = path.join(DATA_DIR, 'sessions.json');
const SERVERS_FILE = path.join(DATA_DIR, 'servers.json');
const SESSION_DAYS = 180;
const MAIN_SERVER = 'principal'; // o primeiro servidor, criado sozinho na primeira vez
const CHANNELS_FILE = path.join(DATA_DIR, 'channels.json');
const MESSAGES_DIR = path.join(DATA_DIR, 'messages');
const ATTACH_DIR = path.join(DATA_DIR, 'attachments');
const CHAT_FILE_MAX_MB = Number(process.env.CHAT_FILE_MAX_MB) || 25;
const CHANNELS_MAX = 50;
// Conversas privadas: as mensagens (e anexos) somem depois deste tempo, para não lotar o disco.
const DM_TTL_DAYS = Number(process.env.DM_TTL_DAYS) || 7;
// Ícones que o host escolhe para cada servidor (desenhos em public/js/icons.js).
const SERVER_ICONS = new Set(['gamepad', 'meeting', 'chat', 'tvplay', 'music', 'star', 'heart', 'book', 'code', 'trophy', 'rocket', 'coffee']);
const HISTORY_PAGE = 50;
// Uma sala de voz pode ser um palco (quadros com câmeras e telas) ou uma casa: vários cômodos em 3D, e só
// quem está no mesmo cômodo se ouve. Os cômodos e o tamanho do chão estão em public/js/jogos/regras.js.
const MODELOS = new Set(['palco', 'casa']);
const SEATS_MAX = 16;
// Climas da sala (public/js/climas.js), reações que voam na sala e reações nas mensagens.
const CLIMAS = new Set(['abajur', 'cinema', 'chuva', 'tarde', 'manha', 'festa']);
const EMOTES = new Set(['❤️', '😂', '👏', '🔥', '😮', '💀', 'pulo']);
const CHAT_REACTIONS = new Set(['❤️', '😂', '👍', '🔥', '😮', '💀']);
// Passe de visita: entra só com um nome, sem conta, até a hora que o admin escolheu.
const PASS_MAX_MS = 7 * 86_400_000;
const PASSES_MAX = 5;
const PASS_GUESTS_MAX = 20;
// Anexos que o navegador mostra direto no chat; o resto só baixa (um HTML ou SVG aberto aqui rodaria código no site).
const INLINE_TYPES = new Set([
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif',
  'video/mp4', 'video/webm', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/webm', 'audio/mp4',
]);
// Sons que já vêm na mesa (gerados por scripts/make-sounds.mjs).
const DEFAULT_SOUNDS = [
  ['corneta', 'Corneta', '📯'],
  ['trombone-triste', 'Trombone triste', '🎺'],
  ['ba-dum-tss', 'Ba dum tss', '🥁'],
  ['boing', 'Boing', '🌀'],
  ['errou', 'Errou', '❌'],
  ['acertou', 'Acertou', '✅'],
  ['grilos', 'Grilos', '🦗'],
  ['suspense', 'Suspense', '😱'],
  ['aplausos', 'Aplausos', '👏'],
  ['explosao', 'Explosão', '💥'],
  ['pum', 'Pum', '💨'],
].map(([id, name, emoji]) => ({ id, name, emoji, url: `/sounds/${id}.wav`, builtin: true }));
const GB = 1e9;
const RTC_BASE = `https://rtc.live.cloudflare.com/v1/apps/${encodeURIComponent(APP_ID)}`;
const ICE_SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];
const RECONNECT_GRACE_MS = 15_000;
// Sala de voz vazia por este tempo: o chat e os vídeos dela zeram (dá tempo de sair e voltar).
const EMPTY_ROOM_MS = 10_000;
// Depois de reiniciar, os apps voltam sozinhos para as salas; só então as que ficaram vazias zeram.
const BOOT_WIPE_MS = 60_000;
const QUEUE_MAX = 300; // vídeos na fila de cada sala
const PLAYLIST_MAX = 300; // vídeos lidos de uma playlist
const STREAM_KINDS = new Set(['mic', 'camera', 'screen']);
const COLORS = ['#7c6cff', '#ff6b9a', '#34d399', '#f5a524', '#38bdf8', '#fb7185', '#c084fc', '#2dd4bf', '#f97316'];

const newId = (bytes = 6) => randomBytes(bytes).toString('base64url');

// Muda sempre que os arquivos do site mudam; quem está com a versão antiga aberta é avisado.
async function siteVersion(dir = path.join(ROOT, 'public')) {
  const hash = createHash('sha1');
  const walk = async (current) => {
    for (const entry of (await readdir(current, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else hash.update(entry.name).update(await readFile(full));
    }
  };
  await walk(dir);
  return hash.digest('hex').slice(0, 10);
}

const APP_VERSION = await siteVersion();

// ---------- log que explica o que aconteceu e o que fazer ----------

const logSeen = new Map();

// Repetições do mesmo aviso em menos de 1 minuto viram um contador, para o log não lotar.
function log(level, who, text, action, key) {
  const dedupe = key || `${level}|${who}|${text}`;
  const now = Date.now();
  const seen = logSeen.get(dedupe);
  if (seen && now - seen.at < 60_000) {
    seen.skipped++;
    return;
  }
  const repeats = seen?.skipped ? ` (aconteceu mais ${seen.skipped}x antes deste)` : '';
  logSeen.set(dedupe, { at: now, skipped: 0 });
  const time = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' });
  const line = `${time} [${level}] ${who ? `${who}: ` : ''}${text}${repeats}${action ? `\n    → O que fazer: ${action}` : ''}`;
  if (level === 'ERRO') console.error(line);
  else console.log(line);
}

setInterval(() => {
  const cutoff = Date.now() - 10 * 60_000;
  for (const [key, seen] of logSeen) if (seen.at < cutoff) logSeen.delete(key);
  for (const [ip, f] of failures) if (f.until < Date.now()) failures.delete(ip);
}, 10 * 60_000);

const who = (p) => (p ? `${p.name} (${p.device})` : '');

function shortDevice(ua = '') {
  let browser = 'navegador desconhecido';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/OPR\//.test(ua)) browser = 'Opera';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\//.test(ua)) browser = 'Chrome/Brave';
  else if (/Safari\//.test(ua)) browser = 'Safari';
  let os = '';
  if (/Android/.test(ua)) os = 'Android';
  else if (/iPhone|iPad/.test(ua)) os = 'iPhone/iPad';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X/.test(ua)) os = 'Mac';
  else if (/Linux/.test(ua)) os = 'Linux';
  return os ? `${browser} no ${os}` : browser;
}

function fmtBytes(bytes) {
  if (bytes >= GB) return `${(bytes / GB).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

// Erros do Cloudflare Realtime: [o que aconteceu, o que fazer]. null = não vale logar.
const CF_EXPLAIN = {
  unauthorized: [
    'o Cloudflare recusou as chaves do Realtime',
    'confira REALTIME_APP_ID e REALTIME_APP_SECRET no .env e rode "docker compose up -d --force-recreate"',
  ],
  not_found: ['o app do Realtime não foi encontrado', 'confira o REALTIME_APP_ID no .env'],
  session_error: [
    'a conexão de mídia dessa pessoa expirou no Cloudflare',
    'nada: o app dela abre uma conexão nova sozinho. Se repetir muito com a mesma pessoa, a rede dela pode estar bloqueando chamadas (VPN ou Wi-Fi de empresa)',
  ],
  invalid_session_description: [
    'o Cloudflare recusou a negociação de mídia do navegador',
    'nada: o app recria a conexão sozinho. Se repetir, a pessoa deve recarregar a página ou usar Chrome, Edge ou Brave atualizado',
  ],
  invalid_params: [
    'o Cloudflare recusou o pedido (normalmente a transmissão tinha acabado de ser encerrada)',
    'nada se for raro. Se repetir, guarde este trecho do log para análise',
  ],
  not_found_track_error: [
    'a transmissão pedida não existe mais ou ainda não começou a enviar',
    'nada: o app tenta de novo. Se não resolver, quem transmite deve parar e compartilhar de novo',
  ],
  empty_track_error: ['a transmissão existe, mas não está chegando nada dela', 'quem transmite deve conferir a internet ou compartilhar de novo'],
  close_track_error: null,
  retryable_transient_error: ['instabilidade passageira no Cloudflare', 'nada: o app tenta de novo'],
  temporarily_unavailable_error: ['o Cloudflare está temporariamente indisponível', 'nada: o app tenta de novo. Se durar, veja cloudflarestatus.com'],
  transport_unavailable_error: [
    'o Cloudflare não conseguiu montar o caminho da mídia',
    'nada: o app tenta de novo. Se repetir, a rede da pessoa pode estar bloqueando chamadas',
  ],
  backend_error: ['erro interno do Cloudflare', 'se durar, veja cloudflarestatus.com'],
  internal_error: ['erro interno do Cloudflare', 'se durar, veja cloudflarestatus.com'],
};

// Microfone ligado que ninguém ouve, e que não dá erro no navegador: [o que aconteceu, o que fazer].
// null = o erro já chega por "client-error".
const MIC_RUIM = new Map([
  ['espera', ['está na sala de voz, mas ainda não respondeu ao pedido de microfone do navegador', 'a pessoa deve permitir no pedido do navegador ou clicar no botão do aviso que o app mostra para ela']],
  ['travou', ['tem permissão, mas o microfone não abriu', 'a pessoa deve fechar outros programas que usam o microfone ou todas as janelas do navegador e abrir de novo']],
  ['mudo', ['está com o microfone ligado, mas ele só manda silêncio', 'a pessoa deve escolher outro microfone em Configurações ou ver se ele está mudo no fone ou no sistema']],
  ['bloqueado', null],
  ['sistema', null],
]);

function logRealtimeError(ctx, code, description, status) {
  if (CF_EXPLAIN[code] === null) return;
  const [what, todo] = CF_EXPLAIN[code] || ['o Cloudflare respondeu com um erro inesperado', 'se repetir, guarde este trecho do log para análise'];
  const detail = `${status ? `${status} ` : ''}${code}${description ? `: ${description}` : ''}`;
  log('ERRO', who(ctx.p), `ao ${ctx.action}, ${what} [${detail}]`, todo, `${ctx.p?.id}|cf|${code}`);
}

// ---------- estado da sala (só em memória, exceto o que vai para o disco) ----------

const participants = new Map();
const streams = new Map();
const sessions = new Map(); // sessionId do Realtime -> id do participante dono
const stallReports = new Map(); // id da transmissão -> Map(id de quem reclamou -> quando)
const sounds = new Map();
const users = new Map(); // id -> { id, email, name, passHash, createdAt }
const signups = new Map(); // e-mail -> cadastro que ainda não é conta: { email, name, passHash, createdAt, verify, invite }
const logins = new Map(); // token do cookie de login -> { userId, createdAt }
const servers = new Map(); // id -> { id, name, createdAt, invite, members: [ids das contas], banned: [ids das contas] }
const channels = new Map(); // id -> { id, serverId, kind: 'text' | 'voice', name, createdAt, createdBy }
const messages = new Map(); // id do canal -> mensagens em ordem (ficam salvas em data/messages)
const attachments = new Map(); // id do anexo -> dados, só dos que já estão numa mensagem
const pendingUploads = new Map(); // anexos enviados que ainda não foram para nenhuma mensagem
const musics = new Map(); // id da sala de voz -> vídeos dela (o atual e a fila)
const emptyTimers = new Map(); // id da sala de voz vazia -> quando ela vai zerar
const recentLists = new Map(); // "sala|playlist" -> quando foi adicionada (evita Enter duplo)
let usage = { month: monthKey(), bytes: 0 };
let usageDirty = false;

function publicParticipant(p) {
  return {
    id: p.id,
    name: p.name,
    color: p.color,
    voice: p.voice,
    comodo: p.comodo || null,
    micOn: p.micOn,
    deafened: p.deafened,
    casaToda: !!p.casaToda,
    connecting: !!p.connecting,
    mic: p.mic || null, // por que ninguém ouve esta pessoa, com o microfone ligado
    online: p.online,
    joinedAt: p.joinedAt,
    userId: p.userId,
    admin: !!p.admin,
    host: !!p.host,
    muted: !!users.get(p.userId)?.muted,
    guest: !!users.get(p.userId)?.guest,
    avatar: avatarUrl(users.get(p.userId)),
    roupa: users.get(p.userId)?.roupa || null,
    pos: p.pos || null,
    speaking: !!p.speaking,
  };
}

function snapshot(p) {
  return {
    participants: [...participants.values()].map(publicParticipant),
    streams: [...streams.values()],
    ...directoryFor(p),
    usage: usageInfo(),
    sounds: allSounds(),
  };
}

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function broadcast(msg, exceptId) {
  const data = JSON.stringify(msg);
  for (const p of participants.values()) {
    if (p.id !== exceptId && p.ws?.readyState === 1) p.ws.send(data);
  }
}

// Só para quem enxerga o canal (só os membros do servidor dele).
function broadcastChannel(channelId, msg) {
  const data = JSON.stringify(msg);
  for (const p of participants.values()) {
    if (canSeeChannel(p, channelId) && p.ws?.readyState === 1) p.ws.send(data);
  }
}

// Só para quem está naquela sala de voz.
function broadcastVoice(channelId, msg, exceptId) {
  const data = JSON.stringify(msg);
  for (const p of participants.values()) {
    if (p.voice === channelId && p.id !== exceptId && p.ws?.readyState === 1) p.ws.send(data);
  }
}

// ---------- a casa e os cômodos ----------
// Dentro de uma casa, voz, câmera, tela, sons e vídeos são de cada cômodo. A chave do lugar é o id do canal
// num palco e "canal/cômodo" numa casa.

const ehCasa = (channelId) => channels.get(channelId)?.modelo === 'casa';
const lugarDe = (p) => (p.voice && p.comodo ? `${p.voice}/${p.comodo}` : p.voice);
const canalDe = (lugar) => String(lugar ?? '').split('/')[0];
const genteEm = (lugar) => [...participants.values()].filter((p) => p.voice && lugarDe(p) === lugar);
const nomeDoLugar = (lugar) => {
  const [canal, comodo] = String(lugar).split('/');
  return `${channels.get(canal)?.name || '?'}${comodo ? ` (${comodoDe(comodo)?.nome})` : ''}`;
};

// Só para quem está no mesmo lugar: a mesma sala de voz e, numa casa, o mesmo cômodo.
function broadcastLugar(lugar, msg, exceptId) {
  const data = JSON.stringify(msg);
  for (const p of genteEm(lugar)) if (p.id !== exceptId && p.ws?.readyState === 1) p.ws.send(data);
}

const jogos = criarJogos({
  gente: (canal, comodo) => genteEm(`${canal}/${comodo}`),
  // Quem está com o app antigo aberto não conhece os jogos novos: só recebe depois de atualizar.
  enviar(id, msg) {
    const p = participants.get(id);
    if (p?.appNovo) send(p.ws, msg);
  },
  recordes(canal, jogo) {
    const c = channels.get(canal);
    return c?.recordesDe?.[jogo] || (jogo === 'invasores' && c?.recordes) || [];
  },
  gravarRecordes(canal, jogo, lista) {
    const c = channels.get(canal);
    if (!c) return;
    c.recordesDe = { ...c.recordesDe, [jogo]: lista };
    saveChannels();
  },
});

function cleanName(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 32);
}

const clip = (value, max) => String(value ?? '').slice(0, max);

function colorFor(name) {
  let hash = 0;
  for (const ch of name.toLowerCase()) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

// Quem escreveu, de um jeito que sobrevive a reconexões: a conta.
function authorKey(p) {
  return `u:${p.userId}`;
}

// Mensagens de antes das contas guardam o nome de quem escreveu.
function isAuthor(p, m) {
  return m.author === authorKey(p) || m.author === `n:${p.name.toLowerCase()}`;
}

function describeStream(s) {
  const owner = participants.get(s.ownerId)?.name || 'alguém';
  if (s.kind === 'mic') return `o áudio de ${owner}`;
  if (s.kind === 'camera') return `a câmera de ${owner}`;
  return `"${s.label}" de ${owner}`;
}

const SEND_NAMES = { mic: 'o microfone', cam: 'a câmera', screen: 'uma tela' };

function describeTracks(tracks) {
  const parts = tracks.map((t) => {
    const streamId = String(t.trackName || '').split(':')[0];
    if (t.location === 'remote') {
      const s = streams.get(streamId);
      return s ? `receber ${describeStream(s)}` : 'receber uma transmissão que já acabou';
    }
    return `enviar ${SEND_NAMES[streamId.split('-')[0]] || 'mídia'}`;
  });
  return [...new Set(parts)].join(' e ');
}

// ---------- entrada e saída ----------

function handleJoin(ws, msg) {
  // A conta vem do cookie de login, conferido quando a conexão abriu.
  const user = users.get(ws.userId);
  if (!user) {
    return send(ws, { type: 'error', code: 'auth', message: 'Entre com o seu e-mail e senha. Se a página for antiga, aperte F5.' });
  }
  const name = user.name;

  let p = msg.resume ? participants.get(msg.resume.id) : null;
  const resumed = !!p && p.token === msg.resume.token && p.userId === user.id;
  if (resumed) {
    clearTimeout(p.leaveTimer);
    p.leaveTimer = null;
    if (p.ws && p.ws !== ws) p.ws.close();
  } else {
    p = { id: newId(), token: newId(18), name, color: colorFor(name), voice: null, joinedAt: Date.now() };
    participants.set(p.id, p);
  }
  p.ws = ws;
  p.online = true;
  p.name = name;
  p.userId = user.id;
  p.admin = isAdmin(user);
  p.host = isHost(user);
  // O Brave se apresenta igual ao Chrome; quem sabe a diferença é o app. Só para o log.
  const browser = typeof msg.browser === 'string' && /^[A-Za-z ]{2,20}$/.test(msg.browser) ? msg.browser : 'Chrome';
  p.device = ws.device?.replace('Chrome/Brave', browser);
  p.micOn = !!msg.micOn && !user.muted;
  p.deafened = !!msg.deafened;
  p.casaToda = !!msg.casaToda;
  p.appNovo = msg.version === APP_VERSION;
  ws.pid = p.id;

  const you = { ...publicUser(user), userId: user.id, id: p.id, token: p.token, author: authorKey(p) };
  send(ws, { type: 'welcome', resumed, version: APP_VERSION, you, state: snapshot(p) });
  if (msg.version !== APP_VERSION) {
    log(
      'AVISO',
      who(p),
      msg.version ? 'está com uma versão antiga do app aberta' : 'está com uma versão bem antiga do app aberta (de antes do aviso de atualização)',
      `${p.name} deve apertar F5 na página da sala (ou clicar em "Atualizar" no aviso). Versões antigas têm erros já corrigidos`,
      `${p.id}|version`,
    );
    // Versões antigas não sabem comparar a versão sozinhas; o aviso simples elas entendem.
    if (!msg.version) send(ws, { type: 'notice', text: 'Saiu uma versão nova da Sala Privada com correções. Aperte F5 para atualizar.' });
  }
  if (resumed) {
    broadcast({ type: 'participant:updated', participant: publicParticipant(p) }, p.id);
    log('INFO', who(p), 'reconectou ao servidor');
  } else {
    broadcast({ type: 'participant:joined', participant: publicParticipant(p) }, p.id);
    log('INFO', who(p), `entrou na sala (${participants.size} ${participants.size === 1 ? 'pessoa' : 'pessoas'} agora)`);
  }
}

function onSocketClose(ws) {
  const p = participants.get(ws.pid);
  if (!p || p.ws !== ws) return;
  p.ws = null;
  if (ws.leaving) return removeParticipant(p);
  // Dá um tempo para reconectar (troca de rede, celular dormindo) sem derrubar o que está no ar.
  p.online = false;
  broadcast({ type: 'participant:updated', participant: publicParticipant(p) });
  log('INFO', who(p), `perdeu a conexão com o servidor; esperando ${RECONNECT_GRACE_MS / 1000}s para voltar`);
  p.leaveTimer = setTimeout(() => {
    log('AVISO', who(p), 'não voltou a tempo e foi tirado da sala', 'nada: quando a internet dela voltar, o app entra de novo sozinho');
    removeParticipant(p);
  }, RECONNECT_GRACE_MS);
}

function removeParticipant(p) {
  if (participants.get(p.id) !== p) return;
  clearTimeout(p.leaveTimer);
  participants.delete(p.id);
  dropStreams(p);
  for (const [sid, owner] of sessions) if (owner === p.id) sessions.delete(sid);
  broadcast({ type: 'participant:left', id: p.id });
  log('INFO', who(p), 'saiu da sala');
  if (p.voice) saiuDoLugar(p, lugarDe(p));
}

function dropStreams(p) {
  for (const s of [...streams.values()]) {
    if (s.ownerId !== p.id) continue;
    streams.delete(s.id);
    broadcast({ type: 'stream:removed', id: s.id });
  }
}

function voiceMembers(channelId) {
  return [...participants.values()].filter((p) => p.voice === channelId);
}

// Põe a pessoa num cômodo da casa. onde: o ponto por onde ela entrou (a porta), que o app já calculou.
function porNoComodo(p, comodo, onde) {
  p.comodo = comodo;
  const outros = genteEm(`${p.voice}/${comodo}`).filter((o) => o !== p && o.pos);
  p.pos = onde || lugarDeChegada(outros.map((o) => o.pos));
}

// Quem chega recebe o lugar de cada um (de fora ninguém recebe quem andou para onde) e o jogo do cômodo.
function mostrarComodo(p) {
  if (!p.comodo) return;
  for (const o of genteEm(lugarDe(p))) if (o !== p && o.pos) send(p.ws, { type: 'space:pos', id: o.id, pos: o.pos });
  jogos.entrar(p);
  conferirPulo(lugarDe(p));
}

// A pessoa já saiu (de um cômodo, de uma sala de voz ou do site): arruma o que ficou para trás.
function saiuDoLugar(p, lugar) {
  const [canal, comodo] = lugar.split('/');
  if (comodo) jogos.sair(p, canal, comodo);
  // Cômodo vazio com o vídeo andando: pausa, para a pessoa voltar de onde parou.
  if (comodo && !genteEm(lugar).length && musics.get(lugar)?.playing) setPlaying(lugar, false);
  conferirPulo(lugar);
  roomMaybeEmpty(canal);
}

// Entra numa sala de voz (ou sai, com null). O que a pessoa transmitia na sala anterior acaba.
function moveVoice(p, channelId, comodo) {
  if (p.voice === channelId) return;
  const antes = p.voice && lugarDe(p);
  p.voice = channelId;
  if (!channelId) p.connecting = false;
  p.mic = null;
  p.speaking = false;
  p.comodo = null;
  p.pos = null;
  if (channelId && ehCasa(channelId)) porNoComodo(p, comodoDe(comodo)?.id || ENTRADA);
  dropStreams(p);
  broadcast({ type: 'participant:updated', participant: publicParticipant(p) });
  if (channelId) {
    mostrarComodo(p);
    log('INFO', who(p), `entrou na sala de voz "${channels.get(channelId).name}"`);
    clearTimeout(emptyTimers.get(channelId));
    emptyTimers.delete(channelId);
  }
  if (antes) saiuDoLugar(p, antes);
}

// Sala de voz vazia: o vídeo pausa na hora (para não "andar sozinho") e, se ninguém voltar
// em EMPTY_ROOM_MS, o chat e os vídeos dela zeram. Quem só caiu da conexão ainda conta
// como dentro da sala durante RECONNECT_GRACE_MS.
function roomMaybeEmpty(channelId) {
  if (voiceMembers(channelId).length) return;
  for (const [lugar, m] of musics) if (canalDe(lugar) === channelId && m.playing) setPlaying(lugar, false);
  clearTimeout(emptyTimers.get(channelId));
  emptyTimers.set(channelId, setTimeout(() => wipeRoom(channelId), EMPTY_ROOM_MS));
}

// Zera a sala de voz: apaga as mensagens (e anexos) do chat dela e a fila de vídeos.
// Os canais de texto nunca passam por aqui.
function wipeRoom(channelId) {
  emptyTimers.delete(channelId);
  const c = channels.get(channelId);
  if (c?.kind !== 'voice' || voiceMembers(channelId).length) return;
  // O clima que alguém escolheu vale enquanto tem gente; vazia, a sala volta a seguir o relógio.
  if (c.clima) {
    c.clima = null;
    saveChannels();
    broadcastChannel(channelId, { type: 'channel:updated', channel: publicChannel(c) });
  }
  const list = messages.get(channelId) || [];
  jogos.fechar(channelId);
  const lugares = [...musics.keys()].filter((lugar) => canalDe(lugar) === channelId);
  const videos = lugares.reduce((n, lugar) => n + (musics.get(lugar).current ? 1 : 0) + musics.get(lugar).queue.length, 0);
  if (!list.length && !videos) return;
  messages.set(channelId, []);
  for (const msg of list) for (const a of msg.attachments || []) attachments.delete(a.id);
  broadcastChannel(channelId, { type: 'chat:cleared', channelId });
  for (const lugar of lugares) esquecerVideos(lugar);
  onDisk('a limpeza da sala de voz', async () => {
    await unlink(messagesFile(channelId)).catch(() => {});
    for (const msg of list) for (const a of msg.attachments || []) await unlink(attachPath(a.id)).catch(() => {});
  });
  const what = [list.length ? `${list.length} mensage${list.length === 1 ? 'm' : 'ns'}` : '', videos ? `${videos} vídeo${videos === 1 ? '' : 's'}` : '']
    .filter(Boolean)
    .join(' e ');
  log('INFO', null, `a sala de voz "${c.name}" esvaziou; apaguei ${what}`);
}

// ---------- vídeos do YouTube (cada sala de voz tem os seus; numa casa, cada cômodo) ----------
// As funções recebem o lugar (lugarDe): o id do canal ou "canal/cômodo".

function esquecerVideos(lugar) {
  musics.delete(lugar);
  broadcastMusic(lugar);
  musics.delete(lugar); // musicOf recriou vazia só para avisar
}

function musicOf(lugar) {
  let m = musics.get(lugar);
  if (!m) {
    m = { queue: [], current: null, playing: false, position: 0, since: Date.now(), votos: new Set() }; // votos: quem quer pular o atual (só na casa)
    musics.set(lugar, m);
  }
  return m;
}

function musicPosition(m) {
  return m.playing ? m.position + (Date.now() - m.since) / 1000 : m.position;
}

function musicState(m, lugar) {
  return { queue: m.queue, current: m.current, playing: m.playing, position: musicPosition(m), serverTime: Date.now(), votos: [...m.votos], precisa: precisaParaPular(lugar) };
}

// Vai para todo mundo que enxerga a sala: a lista de canais mostra onde tem vídeo tocando.
function broadcastMusic(lugar) {
  broadcastChannel(canalDe(lugar), { type: 'music', channelId: lugar, music: musicState(musicOf(lugar), lugar) });
}

// Na casa, pular um vídeo é por votação: mais da metade de quem está no cômodo. No palco, um clique basta.
function precisaParaPular(lugar) {
  return Math.floor(genteEm(lugar).length / 2) + 1;
}

// Alguém votou, chegou ou saiu: confere quem ainda está no cômodo e pula se já há votos bastantes.
function conferirPulo(lugar) {
  const m = musics.get(lugar);
  if (!m?.current || !m.votos.size) return;
  const aqui = new Set(genteEm(lugar).map((p) => p.id));
  for (const id of m.votos) if (!aqui.has(id)) m.votos.delete(id);
  if (m.votos.size >= precisaParaPular(lugar)) playItem(lugar, m.queue.shift());
  else broadcastMusic(lugar);
}

function playItem(lugar, item) {
  const m = musicOf(lugar);
  m.current = item || null;
  m.votos.clear();
  m.position = 0;
  m.since = Date.now();
  m.playing = !!item;
  broadcastMusic(lugar);
}

function setPlaying(lugar, playing) {
  const m = musicOf(lugar);
  if (!m.current) return;
  m.position = musicPosition(m);
  m.since = Date.now();
  m.playing = playing;
  broadcastMusic(lugar);
}

function parseYouTubeId(input) {
  const text = input.trim();
  if (/^[\w-]{11}$/.test(text)) return text;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else id = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1];
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

async function videoInfo(videoId) {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (res.status === 401 || res.status === 403) return { error: 'Esse vídeo não pode ser tocado aqui (é privado ou o dono bloqueou).' };
    if (res.status === 400 || res.status === 404) return { error: 'Vídeo não encontrado. Confere o link?' };
    if (!res.ok) return {};
    const data = await res.json();
    return { title: data.title, author: data.author_name };
  } catch {
    return {};
  }
}

const YT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
  Cookie: 'CONSENT=YES+1; SOCS=CAI',
};

// O app tenta ler a playlist pelo player do YouTube (funciona para playlists comuns e Mix).
// Quando não vem nada (ex.: "Envios" de um canal), o servidor lê a página da playlist.
async function scrapePlaylist(listId) {
  try {
    const res = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`, { headers: YT_HEADERS, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return { ids: [] };
    const html = await res.text();
    const ids = [];
    const seen = new Set();
    for (const re of [/"contentId":"([\w-]{11})","contentType":"LOCKUP_CONTENT_TYPE_VIDEO"/g, /"playlistVideoRenderer":\{"videoId":"([\w-]{11})"/g]) {
      for (const match of html.matchAll(re)) {
        if (seen.has(match[1])) continue;
        seen.add(match[1]);
        ids.push(match[1]);
      }
      if (ids.length) break;
    }
    const title = /<meta property="og:title" content="([^"]*)"/.exec(html)?.[1];
    return { ids, title: title ? decodeHtml(title) : '' };
  } catch {
    return { ids: [] };
  }
}

function decodeHtml(text) {
  return text.replace(/&(amp|quot|#39|lt|gt);/g, (m, e) => ({ amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' })[e]);
}

async function playlistTitle(listId) {
  try {
    const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/playlist?list=${listId}`)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (res.ok) return (await res.json()).title || '';
  } catch {
    // sem nome: vale o padrão
  }
  return '';
}

// Busca os títulos dos vídeos de uma playlist aos poucos (4 por vez) e tira da fila os que
// não podem tocar (privados ou removidos). A fila é reenviada no máximo uma vez por segundo.
async function fillTitles(lugar, items) {
  let timer = null;
  const flush = () => {
    timer = null;
    if (channels.has(canalDe(lugar)) && musics.has(lugar)) broadcastMusic(lugar);
  };
  const changed = () => {
    timer ??= setTimeout(flush, 1000);
  };
  let skipped = 0;
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const m = musics.get(lugar);
      if (!m || (m.current !== item && !m.queue.includes(item))) continue; // saiu da fila no meio
      const info = await videoInfo(item.videoId);
      delete item.pending;
      if (info.error) {
        const i = m.queue.indexOf(item);
        if (i >= 0) {
          m.queue.splice(i, 1);
          skipped++;
        }
      } else {
        item.title = info.title || 'Vídeo do YouTube';
        item.author = info.author || '';
      }
      changed();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (timer) {
    clearTimeout(timer);
    flush();
  }
  return skipped;
}

function ytErrorText(code) {
  if (code === 100) return 'o vídeo foi removido ou é privado';
  if (code === 101 || code === 150) return 'o dono não deixa tocar fora do YouTube';
  return 'o YouTube recusou';
}

// ---------- uso do plano grátis ----------

function monthKey() {
  return new Date().toISOString().slice(0, 7);
}

function rollMonth() {
  const month = monthKey();
  if (usage.month !== month) {
    usage = { month, bytes: 0 };
    usageDirty = true;
  }
}

function addUsage(bytes) {
  const before = usageInfo().blocked;
  rollMonth();
  usage.bytes += bytes;
  usageDirty = true;
  if (!before && usageInfo().blocked) {
    log(
      'AVISO',
      null,
      `o uso do mês chegou em ${LIMIT_GB} GB: câmera e telas foram pausadas até o mês virar (a voz continua)`,
      'nada, para não haver cobrança. Para liberar mais, aumente MONTHLY_LIMIT_GB no .env (acima de 1.000 GB o Cloudflare cobra US$ 0,05 por GB)',
    );
    broadcast({ type: 'usage', usage: usageInfo() });
  }
}

function usageInfo() {
  rollMonth();
  const usedGB = usage.bytes / GB;
  return { usedGB: Math.round(usedGB * 100) / 100, limitGB: LIMIT_GB, blocked: usedGB >= LIMIT_GB };
}

async function loadUsage() {
  try {
    const saved = JSON.parse(await readFile(USAGE_FILE, 'utf8'));
    if (saved.month === monthKey() && Number.isFinite(saved.bytes)) usage = saved;
  } catch {
    // primeira vez rodando: começa do zero
  }
}

async function saveUsage() {
  if (!usageDirty) return;
  usageDirty = false;
  try {
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(USAGE_FILE, JSON.stringify(usage));
  } catch (err) {
    log('ERRO', null, `não consegui salvar o uso do mês (${err.message})`, 'confira se o volume /data do container existe e tem espaço');
  }
}

// ---------- nomes de arquivo ----------

function cleanFileName(name) {
  return String(name ?? '')
    .replace(/[\\/\0\r\n]/g, '_')
    .trim()
    .slice(0, 200);
}

// Apaga de vez o que a antiga aba Arquivos deixou no volume.
async function purgeOldFiles() {
  let bytes = 0;
  let count = 0;
  try {
    for (const name of await readdir(OLD_FILES_DIR)) {
      bytes += (await stat(path.join(OLD_FILES_DIR, name)).catch(() => ({ size: 0 }))).size;
      count++;
    }
  } catch {
    return; // nunca houve, ou já foi apagada
  }
  await rm(OLD_FILES_DIR, { recursive: true, force: true }).catch(() => {});
  await rm(OLD_FILES_INDEX, { force: true }).catch(() => {});
  log('INFO', null, `apaguei a antiga pasta de arquivos grandes (${count} arquivo${count === 1 ? '' : 's'}, ${fmtBytes(bytes)} liberados)`);
}

// ---------- mesa de sons ----------

function publicSound(s) {
  return { id: s.id, name: s.name, emoji: s.emoji, duration: s.duration || 0, ownerId: s.ownerId, ownerName: s.ownerName, url: `/api/sounds/${s.id}`, builtin: false };
}

function allSounds() {
  return [...DEFAULT_SOUNDS, ...[...sounds.values()].sort((a, b) => a.createdAt - b.createdAt).map(publicSound)];
}

async function saveSounds() {
  try {
    await writeFile(SOUNDS_INDEX, JSON.stringify([...sounds.values()]));
  } catch (err) {
    log('ERRO', null, `não consegui salvar a lista de sons (${err.message})`, 'confira o espaço em disco do servidor');
  }
}

async function loadSounds() {
  await mkdir(SOUNDS_DIR, { recursive: true });
  try {
    for (const s of JSON.parse(await readFile(SOUNDS_INDEX, 'utf8'))) sounds.set(s.id, s);
  } catch {
    // ainda não há sons adicionados
  }
}

// ---------- contas ----------
// Cada pessoa se cadastra com e-mail e senha, e a conta só passa a existir quando ela abre o link
// que chega no e-mail: até lá o cadastro fica à parte, em data/signups.json, e some em 24 h. Assim
// um e-mail digitado errado nunca vira conta. A senha só fica guardada como hash (scrypt) e as
// contas ficam em data/users.json; quem entra ganha um cookie com um token guardado em
// data/sessions.json. Quem criar a conta com o ADMIN_EMAIL do .env é o host.

const scryptAsync = promisify(scrypt);

function cleanEmail(email) {
  return String(email ?? '').trim().toLowerCase().slice(0, 120);
}

const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
// O host dá e tira o cargo de admin; quem recebe pode todo o resto.
const isHost = (user) => !!user?.verified && !!ADMIN_EMAIL && user.email === ADMIN_EMAIL;
const isAdmin = (user) => isHost(user) || !!user?.admin;
const userByEmail = (email) => [...users.values()].find((u) => u.email === email);

function publicUser(u) {
  const out = { id: u.id, email: u.email, name: u.name, admin: isAdmin(u), host: isHost(u), verified: !!u.verified, muted: !!u.muted, avatar: avatarUrl(u), createdAt: u.createdAt };
  if (u.guest) Object.assign(out, { guest: true, guestUntil: u.guestUntil });
  return out;
}

// A versão no endereço deixa o navegador guardar a foto para sempre e buscar a nova quando ela muda.
function avatarUrl(u) {
  return u?.avatar ? `/api/avatars/${u.id}?v=${u.avatar}` : null;
}

// Só imagens de verdade (pelos primeiros bytes, não pelo que o navegador diz).
function imageType(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('latin1', 0, 4) === 'GIF8') return 'image/gif';
  return null;
}

// A foto mudou: todo mundo que vê a pessoa recebe, e quem conversa com ela no privado também.
function avatarChanged(user) {
  for (const p of participants.values()) {
    if (p.userId !== user.id) continue;
    send(p.ws, { type: 'account', account: publicUser(user) });
    broadcast({ type: 'participant:updated', participant: publicParticipant(p) });
  }
  const partners = [...channels.values()].filter((c) => c.kind === 'dm' && c.members.includes(user.id)).flatMap((c) => c.members);
  if (partners.length) refreshFor([...new Set(partners)]);
}

// Links de uso único (confirmar o e-mail, trocar a senha). Só o hash do token fica guardado na conta.
const tokenHash = (token) => createHash('sha256').update(String(token ?? '')).digest('hex');

// holder é uma conta (trocar a senha) ou um cadastro pendente (confirmar o e-mail).
function issueToken(holder, kind, ms, save = saveUsers) {
  const token = newId(24);
  holder[kind] = { hash: tokenHash(token), exp: Date.now() + ms };
  save();
  return token;
}

function userByToken(kind, token) {
  const hash = tokenHash(token);
  return [...users.values()].find((u) => u[kind]?.hash === hash && u[kind].exp > Date.now()) || null;
}

const siteUrl = (req) => PUBLIC_URL || `${isHttps(req) ? 'https' : 'http'}://${req.get('host')}`;

// Um link novo invalida o anterior do mesmo cadastro.
function sendConfirm(req, signup) {
  const url = `${siteUrl(req)}/#confirmar=${issueToken(signup, 'verify', VERIFY_MS, saveSignups)}`;
  return sendMail(
    signup.email,
    'Confirme seu e-mail na Sala Privada',
    `Oi, ${signup.name}!\n\nPara criar sua conta na Sala Privada, abra o link abaixo:\n\n${url}\n\n` +
      'O link vale por 24 horas. Se não foi você que pediu a conta, é só ignorar este e-mail: nada é criado sem esse clique.',
  );
}

function sendReset(req, user) {
  const url = `${siteUrl(req)}/#senha=${issueToken(user, 'reset', RESET_MS)}`;
  return sendMail(
    user.email,
    'Trocar a senha da Sala Privada',
    `Oi, ${user.name}!\n\nPediram para trocar a senha da sua conta na Sala Privada. Para escolher uma senha nova, abra o link abaixo:\n\n${url}\n\n` +
      'O link vale por 1 hora. Se não foi você, ignore este e-mail: sua senha continua a mesma.',
  );
}

// ---------- e-mails ----------
// Saem pelo SMTP do .env (Gmail: smtp.gmail.com, porta 465 e uma "senha de app"). Sem SMTP_HOST,
// o e-mail só aparece no log, para dar para seguir os links testando no PC.

let mailer = null;
const mailSent = new Map(); // chave -> horários dos últimos envios

// A mesma caixa recebe no máximo 3 por hora, e o servidor manda no máximo 30 por hora e 200 por dia:
// ninguém consegue gastar a cota do Gmail (nem sujar o nome dele) criando contas com o e-mail dos outros.
function allowMail(key, max, ms) {
  const now = Date.now();
  const recent = (mailSent.get(key) || []).filter((at) => at > now - ms);
  const ok = recent.length < max;
  if (ok) recent.push(now);
  mailSent.set(key, recent);
  return ok;
}

async function sendMail(to, subject, text) {
  if (!allowMail(`to:${to}`, 3, 3_600_000)) {
    log('AVISO', null, `${to} já recebeu 3 e-mails nesta hora; este não foi enviado`);
    return false;
  }
  if (!allowMail('hour', 30, 3_600_000) || !allowMail('day', 200, 86_400_000)) {
    log('AVISO', null, `passou do limite de e-mails (30 por hora ou 200 por dia); o e-mail para ${to} não foi enviado`, 'nada se foi um pico de cadastros. Se não, alguém pode estar criando contas com o e-mail dos outros: veja as contas no painel de admin');
    return false;
  }
  if (!SMTP_HOST) {
    log('INFO', null, `e-mail que sairia para ${to} (sem SMTP no .env): ${subject}\n${text}`);
    return true;
  }
  mailer ??= nodemailer.createTransport({ host: SMTP_HOST, port: SMTP_PORT, secure: SMTP_PORT === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } });
  try {
    await mailer.sendMail({ from: MAIL_FROM || `Sala Privada <${SMTP_USER}>`, to, subject, text });
    return true;
  } catch (err) {
    log(
      'ERRO',
      null,
      `não consegui mandar o e-mail para ${to} (${err.message})`,
      'confira SMTP_HOST, SMTP_USER e SMTP_PASS no .env (no Gmail, SMTP_PASS é uma "senha de app") e rode "docker compose up -d --force-recreate"',
    );
    return false;
  }
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(String(password), salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

async function checkPassword(password, stored) {
  const [, salt, hash] = String(stored || '').split('$');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const got = await scryptAsync(String(password ?? ''), Buffer.from(salt, 'base64'), expected.length);
  return timingSafeEqual(got, expected);
}

function saveUsers() {
  return onDisk('as contas', () => writeFile(USERS_FILE, JSON.stringify([...users.values()])));
}

function saveSignups() {
  return onDisk('os cadastros pendentes', () => writeFile(SIGNUPS_FILE, JSON.stringify([...signups.values()])));
}

// Cadastro cujo link venceu some (é só cadastrar de novo).
function sweepSignups() {
  const now = Date.now();
  let gone = 0;
  for (const [email, s] of signups) {
    if (s.verify?.exp > now) continue;
    signups.delete(email);
    gone++;
  }
  if (gone) saveSignups();
}

function signupByToken(token) {
  const hash = tokenHash(token);
  return [...signups.values()].find((s) => s.verify?.hash === hash && s.verify.exp > Date.now()) || null;
}

function saveLogins() {
  return onDisk('os logins', () => writeFile(LOGINS_FILE, JSON.stringify([...logins])));
}

async function loadUsers() {
  try {
    for (const u of JSON.parse(await readFile(USERS_FILE, 'utf8'))) users.set(u.id, u);
  } catch {
    // ainda não há contas
  }
  try {
    for (const s of JSON.parse(await readFile(SIGNUPS_FILE, 'utf8'))) signups.set(s.email, s);
  } catch {
    // ninguém esperando confirmação
  }
  let moved = 0;
  for (const u of [...users.values()]) {
    // Contas de antes da confirmação por e-mail já valem.
    u.verified ??= true;
    if (u.verified) continue;
    // Versão antiga: o cadastro não confirmado era uma conta. Vira cadastro pendente (o link que
    // já foi por e-mail continua valendo) e sai das contas.
    users.delete(u.id);
    moved++;
    if (u.verify?.exp > Date.now() && !signups.has(u.email)) {
      signups.set(u.email, { email: u.email, name: u.name, passHash: u.passHash, createdAt: u.createdAt, verify: u.verify, invite: null });
    }
  }
  sweepSignups();
  await saveUsers();
  if (moved) {
    await saveSignups();
    log('INFO', null, `${moved} conta${moved === 1 ? '' : 's'} nunca confirmada${moved === 1 ? '' : 's'} virou cadastro pendente (só vira conta pelo link do e-mail)`);
  }
  const cutoff = Date.now() - SESSION_DAYS * 86_400_000;
  try {
    for (const [token, s] of JSON.parse(await readFile(LOGINS_FILE, 'utf8'))) {
      if (users.has(s.userId) && s.createdAt > cutoff) logins.set(token, s);
    }
  } catch {
    // ninguém entrou ainda
  }
}

const isHttps = (req) => req.get('x-forwarded-proto') === 'https';

function userFrom(req) {
  const s = logins.get(readCookie(req, 'sala_login'));
  if (!s || s.createdAt < Date.now() - SESSION_DAYS * 86_400_000) return null;
  return users.get(s.userId) || null;
}

function startLogin(req, res, user) {
  const token = newId(24);
  logins.set(token, { userId: user.id, createdAt: Date.now() });
  saveLogins();
  res.cookie('sala_login', token, { httpOnly: true, sameSite: 'lax', secure: isHttps(req), path: '/', maxAge: SESSION_DAYS * 86_400_000 });
}

// Desconecta a conta em todos os aparelhos (menos o que pediu, se for o caso).
function endLogins(userId, keepToken) {
  for (const [token, s] of logins) if (s.userId === userId && token !== keepToken) logins.delete(token);
  saveLogins();
}

function kickUser(userId, text) {
  for (const p of [...participants.values()]) {
    if (p.userId !== userId) continue;
    send(p.ws, { type: 'logout', text });
    removeParticipant(p);
    p.ws?.close();
  }
}

// Erros de senha por IP: depois de 10 em 10 minutos, espera.
const failures = new Map();
const clientIp = (req) => req.get('cf-connecting-ip') || req.socket.remoteAddress || '';

function blocked(req) {
  const f = failures.get(clientIp(req));
  return !!f && f.until > Date.now() && f.count >= 10;
}

function failed(req) {
  const ip = clientIp(req);
  const now = Date.now();
  const f = failures.get(ip);
  if (!f || f.until < now) failures.set(ip, { count: 1, until: now + 10 * 60_000 });
  else if (++f.count === 10) log('AVISO', null, `10 senhas erradas seguidas vindas de ${ip}; esse endereço espera 10 minutos`, 'nada se foi alguém da sala esquecendo a senha (o host pode trocar a senha da pessoa no Painel de admin, ou ela usa "Esqueci minha senha")');
}

// ---------- servidores ----------
// Cada servidor tem os seus membros. Quem não é membro entra pelo link (ou código) de convite do servidor;
// o host enxerga e cuida de todos. Admins expulsam, banem e mutam pessoas nos servidores em que estão.

const newInvite = () => randomBytes(6).toString('base64url').replace(/[-_]/g, 'x');

function publicServer(s, p) {
  const out = { id: s.id, name: s.name, icon: s.icon || null, createdAt: s.createdAt, members: s.members };
  // O convite fica com quem cuida da sala; a lista de banidos, só com o host.
  if (p?.admin || p?.host) {
    out.invite = s.invite;
    out.passes = livePasses(s).map(({ code, exp, by, guests }) => ({ code, exp, by, guests }));
  }
  if (p?.host) out.banned = s.banned;
  return out;
}

// Um ícone que combina com o nome (o host troca depois, se quiser).
const guessIcon = (name) => (/game|jog/i.test(name) ? 'gamepad' : /reuni|meet/i.test(name) ? 'meeting' : null);

function canSee(p, serverId) {
  const s = servers.get(serverId);
  return !!s && (!!p.host || s.members.includes(p.userId));
}

const serverByInvite = (code) => (code ? [...servers.values()].find((s) => s.invite === code) : null) || null;

// ---------- passe de visita ----------
// Quem abre /visita/CODIGO só escolhe um nome e entra, sem e-mail nem senha. A visita é uma conta
// temporária: quando o passe vence ela sai de tudo sozinha. Gostou, vira conta de verdade no mesmo servidor.

const livePasses = (s) => (s.passes || []).filter((x) => x.exp > Date.now());

function passByCode(value) {
  const m = /visita[=/]([\w-]{4,32})/.exec(String(value ?? ''));
  const code = (m ? m[1] : String(value ?? '')).trim().slice(0, 32);
  if (!code) return null;
  for (const s of servers.values()) {
    const pass = livePasses(s).find((x) => x.code === code);
    if (pass) return { server: s, pass };
  }
  return null;
}

// Tira do ar as visitas que já venceram (as mensagens delas ficam, com o nome).
function sweepGuests() {
  const now = Date.now();
  const gone = [...users.values()].filter((u) => u.guest && !(u.guestUntil > now));
  let stale = false;
  for (const s of servers.values()) {
    const live = livePasses(s);
    if (live.length !== (s.passes || []).length) {
      s.passes = live;
      stale = true;
    }
  }
  for (const u of gone) {
    users.delete(u.id);
    endLogins(u.id);
    kickUser(u.id, 'Seu passe de visita acabou. Peça outro ou crie sua conta.');
    for (const s of servers.values()) s.members = s.members.filter((id) => id !== u.id);
  }
  if (gone.length) saveUsers();
  if (gone.length || stale) {
    saveServers();
    refreshDirectories();
  }
  if (gone.length) log('INFO', null, `${gone.length} visita${gone.length === 1 ? '' : 's'} foi embora (o passe venceu)`);
}

// Aceita o código sozinho ou o link inteiro (…/convite/CODIGO ou …#convite=CODIGO).
function cleanInvite(value) {
  const text = String(value ?? '').trim();
  const m = /convite[=/]([\w-]{4,32})/.exec(text);
  return (m ? m[1] : text).slice(0, 32);
}

// Admin mexe em quem não é admin; o host, em todos (menos nele mesmo).
function canManage(actor, user) {
  if (!actor?.admin || !user || user.id === actor.userId || isHost(user)) return false;
  return !isAdmin(user) || !!actor.host;
}

function canSeeChannel(p, channelId) {
  const c = channels.get(channelId);
  if (c?.kind === 'dm') return c.members.includes(p.userId);
  return !!c && canSee(p, c.serverId);
}

// Duas contas podem conversar no privado se estão num mesmo servidor (o host fala com todos).
function canDm(a, b) {
  if (!a || !b || a.id === b.id || a.guest || b.guest) return false;
  if (isHost(a) || isHost(b)) return true;
  return [...servers.values()].some((s) => s.members.includes(a.id) && s.members.includes(b.id));
}

// Os servidores, canais e vídeos que essa pessoa enxerga.
function directoryFor(p) {
  const visible = [...servers.values()].filter((s) => canSee(p, s.id));
  const ids = new Set(visible.map((s) => s.id));
  return {
    servers: visible.map((s) => publicServer(s, p)),
    channels: [...channels.values()].filter((c) => ids.has(c.serverId) || (c.kind === 'dm' && c.members.includes(p.userId))).map(publicChannel),
    musics: Object.fromEntries([...musics].filter(([lugar]) => ids.has(channels.get(canalDe(lugar))?.serverId)).map(([id, m]) => [id, musicState(m, id)])),
  };
}

// Depois de mexer em servidores ou membros: quem perdeu acesso sai da sala de voz, e todos recebem a lista nova.
function refreshDirectories() {
  for (const p of participants.values()) {
    if (p.voice && !canSeeChannel(p, p.voice)) moveVoice(p, null);
    send(p.ws, { type: 'directory', ...directoryFor(p) });
  }
}

function saveServers() {
  return onDisk('a lista de servidores', () => writeFile(SERVERS_FILE, JSON.stringify([...servers.values()])));
}

async function loadServers() {
  try {
    for (const s of JSON.parse(await readFile(SERVERS_FILE, 'utf8'))) servers.set(s.id, s);
  } catch {
    // primeira vez: só o principal, logo abaixo
  }
  if (!servers.size) servers.set(MAIN_SERVER, { id: MAIN_SERVER, name: 'Sala Privada', createdAt: Date.now(), members: [] });
  for (const s of servers.values()) {
    // Antes dos convites o principal era aberto a todos: quem já tinha conta continua dentro.
    if (!Array.isArray(s.members)) s.members = [...users.keys()];
    s.members = s.members.filter((id) => users.has(id));
    s.banned = (s.banned || []).filter((id) => users.has(id));
    s.invite ||= newInvite();
    // Servidores de antes dos ícones ganham um pelo nome (o host troca em Gerenciar servidores).
    if (!('icon' in s)) s.icon = guessIcon(s.name);
  }
  await saveServers();
}

// Os canais de um servidor e de um tipo, na ordem da lista (o admin muda arrastando).
function channelsOf(serverId, kind) {
  return [...channels.values()]
    .filter((c) => c.serverId === serverId && c.kind === kind)
    .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || a.createdAt - b.createdAt);
}

function addChannel(serverId, kind, name, createdBy, modelo) {
  const position = (channelsOf(serverId, kind).at(-1)?.position ?? -1) + 1;
  const c = { id: newId(), serverId, kind, name, position, createdAt: Date.now(), createdBy };
  if (kind === 'voice') c.modelo = MODELOS.has(modelo) ? modelo : 'palco';
  channels.set(c.id, c);
  messages.set(c.id, []);
  return c;
}

// ---------- canais de texto e de voz ----------
// Os canais e as mensagens ficam no disco (data/channels.json e data/messages/<canal>.jsonl,
// uma mensagem por linha). Os anexos ficam em data/attachments e só somem se a mensagem for apagada.

function publicChannel(c) {
  const out = { id: c.id, serverId: c.serverId, kind: c.kind, name: c.name, position: c.position, createdAt: c.createdAt, lastTs: messages.get(c.id)?.at(-1)?.ts || 0 };
  if (c.kind === 'voice') {
    out.clima = CLIMAS.has(c.clima) ? c.clima : null;
    out.modelo = c.modelo === 'casa' ? 'casa' : 'palco';
  }
  if (c.kind === 'dm') {
    out.members = c.members;
    out.names = Object.fromEntries(c.members.map((id) => [id, users.get(id)?.name || 'Conta apagada']));
    out.avatars = Object.fromEntries(c.members.map((id) => [id, avatarUrl(users.get(id))]));
  }
  return out;
}

// Manda a lista nova de canais para os aparelhos dessas contas.
function refreshFor(userIds) {
  for (const p of participants.values()) if (userIds.includes(p.userId)) send(p.ws, { type: 'directory', ...directoryFor(p) });
}

// Apaga as mensagens privadas mais velhas que DM_TTL_DAYS (e a conversa, se ficou vazia e parada).
function sweepDms() {
  const cutoff = Date.now() - DM_TTL_DAYS * 86_400_000;
  let removed = 0;
  for (const c of [...channels.values()]) {
    if (c.kind !== 'dm') continue;
    const list = messages.get(c.id) || [];
    const old = list.filter((m) => m.ts < cutoff);
    if (old.length) {
      messages.set(c.id, list.filter((m) => m.ts >= cutoff));
      for (const m of old) {
        for (const a of m.attachments || []) attachments.delete(a.id);
        broadcastChannel(c.id, { type: 'chat:deleted', channelId: c.id, id: m.id });
      }
      rewriteMessages(c.id);
      onDisk('a limpeza das conversas privadas', async () => {
        for (const m of old) for (const a of m.attachments || []) await unlink(attachPath(a.id)).catch(() => {});
      });
      removed += old.length;
    }
    if (!messages.get(c.id).length && c.createdAt < cutoff) {
      deleteChannel(c);
      refreshFor(c.members);
    }
  }
  if (removed) log('INFO', null, `apaguei ${removed} mensage${removed === 1 ? 'm' : 'ns'} privada${removed === 1 ? '' : 's'} com mais de ${DM_TTL_DAYS} dias`);
}

const messagesFile = (channelId) => path.join(MESSAGES_DIR, `${channelId}.jsonl`);
const attachPath = (id) => path.join(ATTACH_DIR, id);

// Gravações no disco uma de cada vez, para uma não atropelar a outra.
let diskQueue = Promise.resolve();

function onDisk(what, task) {
  diskQueue = diskQueue
    .then(task)
    .catch((err) => log('ERRO', null, `não consegui salvar ${what} (${err.message})`, 'confira o espaço em disco do servidor e se o volume /data existe'));
  return diskQueue;
}

function saveChannels() {
  return onDisk('a lista de canais', () => writeFile(CHANNELS_FILE, JSON.stringify([...channels.values()])));
}

// Reagir mexe numa mensagem já gravada. Várias reações seguidas viram uma gravação só.
const lateRewrites = new Map(); // id do canal -> timer

function rewriteSoon(channelId) {
  if (lateRewrites.has(channelId)) return;
  lateRewrites.set(channelId, setTimeout(() => {
    lateRewrites.delete(channelId);
    if (channels.has(channelId)) rewriteMessages(channelId);
  }, 3000));
}

function flushRewrites() {
  for (const [channelId, timer] of lateRewrites) {
    clearTimeout(timer);
    if (channels.has(channelId)) rewriteMessages(channelId);
  }
  lateRewrites.clear();
}

function rewriteMessages(channelId) {
  const lines = (messages.get(channelId) || []).map((m) => `${JSON.stringify(m)}\n`).join('');
  return onDisk('as mensagens', () => writeFile(messagesFile(channelId), lines));
}

async function loadChannels() {
  await mkdir(MESSAGES_DIR, { recursive: true });
  await mkdir(ATTACH_DIR, { recursive: true });
  try {
    for (const c of JSON.parse(await readFile(CHANNELS_FILE, 'utf8'))) {
      if (!/^[\w-]{1,32}$/.test(c.id) || !['text', 'voice', 'dm'].includes(c.kind)) continue;
      if (c.kind === 'dm') {
        if (Array.isArray(c.members) && c.members.length === 2) channels.set(c.id, c);
        continue;
      }
      // Canais de antes dos servidores ficam no principal; os de um servidor que sumiu, somem.
      if (!c.serverId && servers.has(MAIN_SERVER)) c.serverId = MAIN_SERVER;
      if (!servers.has(c.serverId)) continue;
      channels.set(c.id, c);
    }
  } catch {
    // primeira vez: cria os canais padrão logo abaixo
  }
  // Todo servidor tem pelo menos um canal de texto e uma sala de voz.
  for (const serverId of servers.keys()) {
    for (const [kind, name] of [['text', 'geral'], ['voice', 'Geral']]) {
      if (![...channels.values()].some((c) => c.serverId === serverId && c.kind === kind)) addChannel(serverId, kind, name, null);
    }
  }
  // Canais de antes da ordem por arrasto ficam na ordem em que foram criados.
  for (const serverId of servers.keys()) {
    for (const kind of ['text', 'voice']) channelsOf(serverId, kind).forEach((c, i) => (c.position = i));
  }
  await saveChannels();
  for (const c of channels.values()) {
    const list = [];
    try {
      for (const line of (await readFile(messagesFile(c.id), 'utf8')).split('\n')) {
        if (!line) continue;
        try {
          list.push(JSON.parse(line));
        } catch {
          // linha cortada por um desligamento no meio da gravação
        }
      }
    } catch {
      // canal ainda sem mensagens
    }
    messages.set(c.id, list);
    for (const m of list) for (const a of m.attachments || []) attachments.set(a.id, { ...a, channelId: c.id });
  }
  // Sobras de canais apagados e de envios que não viraram mensagem.
  for (const name of await readdir(MESSAGES_DIR)) {
    if (!channels.has(name.replace(/\.jsonl$/, ''))) await unlink(path.join(MESSAGES_DIR, name)).catch(() => {});
  }
  for (const name of await readdir(ATTACH_DIR)) {
    if (!attachments.has(name)) await unlink(attachPath(name)).catch(() => {});
  }
}

function addMessage(m) {
  messages.get(m.channelId).push(m);
  for (const a of m.attachments) attachments.set(a.id, { ...a, channelId: m.channelId });
  broadcastChannel(m.channelId, { type: 'chat', message: m });
  onDisk('uma mensagem', () => appendFile(messagesFile(m.channelId), `${JSON.stringify(m)}\n`));
}

function deleteMessage(channelId, index) {
  const [m] = messages.get(channelId).splice(index, 1);
  for (const a of m.attachments) attachments.delete(a.id);
  broadcastChannel(channelId, { type: 'chat:deleted', channelId, id: m.id });
  rewriteMessages(channelId);
  onDisk('a remoção dos anexos', async () => {
    for (const a of m.attachments) await unlink(attachPath(a.id)).catch(() => {});
  });
}

function deleteChannel(c) {
  for (const member of voiceMembers(c.id)) moveVoice(member, null);
  const list = messages.get(c.id) || [];
  jogos.fechar(c.id);
  for (const lugar of [...musics.keys()]) if (canalDe(lugar) === c.id) musics.delete(lugar);
  messages.delete(c.id);
  channels.delete(c.id);
  for (const m of list) for (const a of m.attachments || []) attachments.delete(a.id);
  broadcast({ type: 'channel:removed', id: c.id });
  saveChannels();
  onDisk('a remoção do canal', async () => {
    await unlink(messagesFile(c.id)).catch(() => {});
    for (const m of list) for (const a of m.attachments || []) await unlink(attachPath(a.id)).catch(() => {});
  });
  return list.length;
}

// Anexo enviado mas nunca mandado numa mensagem (a pessoa desistiu): some depois de 1 h.
function sweepUploads() {
  const cutoff = Date.now() - 60 * 60_000;
  for (const [id, up] of pendingUploads) {
    if (up.createdAt > cutoff) continue;
    pendingUploads.delete(id);
    onDisk('a limpeza de anexos', () => unlink(attachPath(id)).catch(() => {}));
  }
}

// Só dá para receber o que é transmitido na mesma sala de voz e, numa casa, no mesmo cômodo. Quem liga "Ouvir a
// casa toda" recebe também a voz (e só a voz) dos outros cômodos, e todo mundo vê isso na lista de pessoas.
function sameVoice(p, trackName) {
  const s = streams.get(String(trackName || '').split(':')[0]);
  if (!s) return true; // já acabou: o Cloudflare responde que não existe
  const dono = participants.get(s.ownerId);
  if (!p.voice || !dono) return false;
  return lugarDe(dono) === lugarDe(p) || (s.kind === 'mic' && !!p.casaToda && !!p.comodo && dono.voice === p.voice);
}

// Um palco vira casa (todo mundo aparece na sala) ou uma casa vira palco. O vídeo que tocava vai junto.
function trocarModelo(c, modelo, p) {
  const dentro = voiceMembers(c.id);
  const [de, para] = modelo === 'casa' ? [c.id, `${c.id}/${ENTRADA}`] : [`${c.id}/${ENTRADA}`, c.id];
  const video = musics.get(de);
  c.modelo = modelo;
  jogos.fechar(c.id);
  for (const o of dentro) Object.assign(o, { comodo: null, pos: null });
  if (modelo === 'casa') for (const o of dentro) porNoComodo(o, ENTRADA);
  for (const lugar of [...musics.keys()]) if (canalDe(lugar) === c.id) esquecerVideos(lugar);
  if (video) {
    video.votos.clear();
    musics.set(para, video);
    broadcastMusic(para);
  }
  log('INFO', who(p), `transformou a sala de voz "${c.name}" em ${modelo === 'casa' ? 'casa' : 'palco'}`);
}

// ---------- mensagens do WebSocket ----------

function validStream(s) {
  const ok = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
  if (!s || typeof s !== 'object' || !ok(s.id, 64) || !STREAM_KINDS.has(s.kind) || !ok(s.sessionId, 128)) return null;
  if (!Array.isArray(s.tracks) || !s.tracks.length || s.tracks.length > 4) return null;
  const tracks = s.tracks.map((t) => ({ trackName: t?.trackName, kind: t?.kind }));
  if (!tracks.every((t) => ok(t.trackName, 128) && (t.kind === 'audio' || t.kind === 'video'))) return null;
  return { id: s.id, kind: s.kind, label: String(s.label ?? '').slice(0, 60), sessionId: s.sessionId, tracks };
}

const noChao = (v, max) => Math.round(Math.max(-max, Math.min(max, v)) * 100) / 100;

const handlers = {
  update(p, msg) {
    if (typeof msg.micOn === 'boolean') p.micOn = msg.micOn && !users.get(p.userId)?.muted;
    if (typeof msg.deafened === 'boolean') p.deafened = msg.deafened;
    if (typeof msg.casaToda === 'boolean') p.casaToda = msg.casaToda;
    if (!p.micOn) p.speaking = false;
    // O nome é o da conta: trocar aqui troca para sempre.
    const name = msg.name !== undefined && cleanName(msg.name);
    const user = users.get(p.userId);
    if (name && user && name !== user.name) {
      user.name = name;
      saveUsers();
      for (const other of participants.values()) {
        if (other.userId !== user.id) continue;
        other.name = name;
        if (other !== p) broadcast({ type: 'participant:updated', participant: publicParticipant(other) });
      }
    }
    broadcast({ type: 'participant:updated', participant: publicParticipant(p) });
  },

  // O que o boneco veste, na casa. Fica na conta, como a foto, e todo mundo vê na hora.
  roupa(p, msg) {
    const user = users.get(p.userId);
    const roupa = roupaCerta(msg.roupa);
    if (!user || JSON.stringify(roupa) === JSON.stringify(user.roupa || null)) return;
    if (roupa) user.roupa = roupa;
    else delete user.roupa;
    saveUsers();
    for (const o of participants.values()) if (o.userId === user.id) broadcast({ type: 'participant:updated', participant: publicParticipant(o) });
  },

  'voice:join'(p, msg) {
    const id = msg.channelId ? String(msg.channelId) : null;
    if (id && (channels.get(id)?.kind !== 'voice' || !canSeeChannel(p, id))) {
      return send(p.ws, { type: 'voice:ended', text: 'Essa sala de voz não existe mais.' });
    }
    // Quem entra ainda não está ouvindo nem falando: os outros veem "conectando" até o app avisar.
    p.connecting = !!id && !!msg.connecting;
    // Uma conta, um lugar: entrar pelo celular tira a voz do computador (as duas juntas davam eco, e uma
    // aba que caiu ficava aparecendo como uma segunda pessoa até o servidor perceber).
    if (id) {
      const mine = [...participants.values()].filter((o) => o !== p && o.userId === p.userId && o.voice);
      // Este aparelho só acordou e está voltando sozinho para onde estava: não derruba o que a pessoa está usando agora.
      if (msg.again && mine.some((o) => o.online)) {
        return send(p.ws, { type: 'voice:ended', text: 'Você está na sala de voz por outro aparelho ou outra aba.' });
      }
      for (const o of mine) {
        moveVoice(o, null);
        send(o.ws, { type: 'voice:ended', text: 'Você entrou na sala de voz por outro aparelho ou outra aba.' });
      }
    }
    moveVoice(p, id, msg.comodo);
  },

  // Mudou de cômodo na casa: a partir daqui só ouve (e só é ouvido por) quem está no cômodo novo.
  'casa:comodo'(p, msg) {
    const novo = comodoDe(String(msg.comodo ?? ''));
    if (!p.voice || !p.comodo || !novo || novo.id === p.comodo) return;
    const antes = lugarDe(p);
    const x = Number(msg.x);
    const z = Number(msg.z);
    const onde = Number.isFinite(x) && Number.isFinite(z) ? { x: noChao(x, CHAO.x), z: noChao(z, CHAO.z), seat: -1 } : null;
    porNoComodo(p, novo.id, onde);
    p.speaking = false;
    broadcast({ type: 'participant:updated', participant: publicParticipant(p) });
    mostrarComodo(p);
    saiuDoLugar(p, antes);
  },

  // Voltou de uma queda no mesmo cômodo: recebe de novo o lugar de cada um e o jogo.
  'casa:ver'(p) {
    mostrarComodo(p);
  },

  // A campainha: quem está em outro cômodo não ouve, então recebe um aviso com o convite.
  'casa:chamar'(p) {
    const now = Date.now();
    if (!p.comodo || now - (p.lastRing || 0) < 6000) return;
    p.lastRing = now;
    for (const o of voiceMembers(p.voice)) if (o !== p && o.comodo !== p.comodo) send(o.ws, { type: 'casa:chamado', id: p.id, by: p.name, comodo: p.comodo });
  },

  // Jogada num dos jogos da casa (server/jogos.js).
  jogo(p, msg) {
    jogos.acao(p, msg);
  },

  // Andou (ou sentou) no cômodo. Só vai o destino: cada app anima o caminho até lá.
  'space:move'(p, msg) {
    const x = Number(msg.x);
    const z = Number(msg.z);
    // comodo: um passo que saiu antes da troca de cômodo não pode valer no novo.
    if (!p.comodo || msg.comodo !== p.comodo || !Number.isFinite(x) || !Number.isFinite(z)) return;
    const seat = Number.isInteger(msg.seat) && msg.seat >= 0 && msg.seat < SEATS_MAX ? msg.seat : -1;
    // Dois no mesmo lugar do sofá não dá: fica com quem sentou primeiro.
    if (seat >= 0 && genteEm(lugarDe(p)).some((o) => o !== p && o.pos?.seat === seat)) {
      return send(p.ws, { type: 'space:pos', id: p.id, pos: p.pos });
    }
    p.pos = { x: noChao(x, CHAO.x), z: noChao(z, CHAO.z), seat };
    broadcastLugar(lugarDe(p), { type: 'space:pos', id: p.id, pos: p.pos }, p.id);
  },

  // Uma reação que voa no cômodo (ou um pulo).
  emote(p, msg) {
    const now = Date.now();
    if (!p.voice || !EMOTES.has(msg.e) || now - (p.lastEmote || 0) < 200) return;
    p.lastEmote = now;
    broadcastLugar(lugarDe(p), { type: 'emote', id: p.id, e: msg.e }, p.id);
  },

  // Começou ou parou de falar: quem está fora da sala vê a janela dela acender mais forte.
  speaking(p, msg) {
    const on = !!p.voice && p.micOn && !!msg.on;
    if (on === !!p.speaking) return;
    p.speaking = on;
    if (p.voice) broadcastChannel(p.voice, { type: 'speaking', id: p.id, on });
  },

  typing(p, msg) {
    const id = String(msg.channelId ?? '');
    const now = Date.now();
    if (!canSeeChannel(p, id) || now - (p.lastTyping || 0) < 1000) return;
    p.lastTyping = now;
    const data = { type: 'typing', channelId: id, id: p.id, name: p.name };
    for (const o of participants.values()) if (o !== p && canSeeChannel(o, id)) send(o.ws, data);
  },

  // A luz da sala é de todos: quem está dentro troca, e muda para todo mundo.
  'room:clima'(p, msg) {
    const c = channels.get(p.voice);
    const clima = msg.clima === null ? null : String(msg.clima ?? '');
    if (!c || (clima !== null && !CLIMAS.has(clima)) || (c.clima || null) === clima) return;
    const now = Date.now();
    if (now - (p.lastClima || 0) < 500) return;
    p.lastClima = now;
    c.clima = clima;
    saveChannels();
    broadcastChannel(c.id, { type: 'channel:updated', channel: publicChannel(c) });
    broadcastVoice(c.id, { type: 'room:clima', by: p.name, clima }, p.id);
  },

  // Reagir a uma mensagem (ou tirar a reação).
  'chat:react'(p, msg) {
    const channelId = String(msg.channelId ?? '');
    const m = canSeeChannel(p, channelId) && messages.get(channelId)?.find((x) => x.id === msg.id);
    if (!m || !CHAT_REACTIONS.has(msg.e)) return;
    const all = { ...m.reactions };
    const mine = authorKey(p);
    const list = all[msg.e] || [];
    all[msg.e] = list.includes(mine) ? list.filter((a) => a !== mine) : [...list, mine];
    if (!all[msg.e].length) delete all[msg.e];
    if (Object.keys(all).length) m.reactions = all;
    else delete m.reactions;
    broadcastChannel(channelId, { type: 'chat:reactions', channelId, id: m.id, reactions: all });
    rewriteSoon(channelId);
  },

  // O app avisa quando a voz terminou de conectar (ou voltou a conectar).
  'voice:status'(p, msg) {
    const connecting = !!p.voice && !!msg.connecting;
    const mic = p.voice && MIC_RUIM.has(msg.mic) ? msg.mic : null;
    if (connecting === !!p.connecting && mic === (p.mic || null)) return;
    const antes = p.mic;
    Object.assign(p, { connecting, mic });
    if (mic && mic !== antes) {
      const [what, todo] = MIC_RUIM.get(mic) || [];
      if (what) log('AVISO', who(p), what, todo);
    } else if (antes && !mic && p.micOn) log('INFO', who(p), 'o microfone voltou a funcionar');
    broadcast({ type: 'participant:updated', participant: publicParticipant(p) });
  },

  'channel:create'(p, msg) {
    const kind = msg.kind === 'voice' ? 'voice' : 'text';
    const name = cleanName(msg.name);
    const serverId = String(msg.serverId ?? '');
    if (!name || !canSee(p, serverId)) return;
    if (!p.admin) return send(p.ws, { type: 'notice', text: 'Só um admin cria canais.' });
    if ([...channels.values()].filter((c) => c.kind !== 'dm').length >= CHANNELS_MAX * servers.size) return send(p.ws, { type: 'notice', text: 'Canais demais. Apague algum antes.' });
    const c = addChannel(serverId, kind, name, p.name, msg.modelo);
    saveChannels();
    broadcastChannel(c.id, { type: 'channel:added', channel: publicChannel(c), by: p.id });
    log('INFO', who(p), `criou ${c.modelo === 'casa' ? 'a casa' : `o canal de ${kind === 'voice' ? 'voz' : 'texto'}`} "${name}" em ${servers.get(serverId).name}`);
  },

  'channel:update'(p, msg) {
    const c = channels.get(String(msg.id ?? ''));
    const name = cleanName(msg.name);
    if (!c || c.kind === 'dm' || !name || !canSee(p, c.serverId)) return;
    const modelo = c.kind === 'voice' && MODELOS.has(msg.modelo) && msg.modelo !== (c.modelo || 'palco') ? msg.modelo : null;
    if (name === c.name && !modelo) return;
    if (!p.admin) return send(p.ws, { type: 'notice', text: 'Só um admin edita canais.' });
    if (name !== c.name) log('INFO', who(p), `renomeou o canal "${c.name}" para "${name}"`);
    c.name = name;
    if (modelo) trocarModelo(c, modelo, p);
    saveChannels();
    broadcastChannel(c.id, { type: 'channel:updated', channel: publicChannel(c) });
    // Quem já estava dentro muda junto, sem sair da chamada.
    if (modelo) for (const o of voiceMembers(c.id)) {
      broadcast({ type: 'participant:updated', participant: publicParticipant(o) });
      mostrarComodo(o);
    }
  },

  'channel:delete'(p, msg) {
    const c = channels.get(String(msg.id ?? ''));
    if (!c || !canSee(p, c.serverId)) return;
    if (!p.admin) return send(p.ws, { type: 'notice', text: 'Só um admin apaga canais.' });
    if ([...channels.values()].filter((x) => x.serverId === c.serverId && x.kind === c.kind).length <= 1) {
      return send(p.ws, { type: 'notice', text: `Precisa sobrar pelo menos um canal de ${c.kind === 'voice' ? 'voz' : 'texto'}.` });
    }
    const count = deleteChannel(c);
    log('AVISO', who(p), `apagou o canal "${c.name}"${count ? ` e as ${count} mensagens dele` : ''}`);
  },

  // O admin arrastou um canal: ele fica antes do canal `before` (ou no fim da lista).
  'channel:move'(p, msg) {
    const c = channels.get(String(msg.id ?? ''));
    if (!c || !canSee(p, c.serverId)) return;
    if (!p.admin) return send(p.ws, { type: 'notice', text: 'Só um admin muda a ordem dos canais.' });
    const list = channelsOf(c.serverId, c.kind).filter((x) => x !== c);
    const at = list.findIndex((x) => x.id === msg.before);
    list.splice(at < 0 ? list.length : at, 0, c);
    list.forEach((x, i) => (x.position = i));
    saveChannels();
    broadcastChannel(c.id, { type: 'channel:order', ids: list.map((x) => x.id) });
  },

  // O admin arrastou alguém para outra sala de voz: o app da pessoa troca de sala sozinho.
  'voice:move'(p, msg) {
    if (!p.admin) return send(p.ws, { type: 'notice', text: 'Só um admin move pessoas entre as salas de voz.' });
    const target = participants.get(String(msg.pid ?? ''));
    const id = String(msg.channelId ?? '');
    if (!target?.voice || target.voice === id || channels.get(id)?.kind !== 'voice' || !canSeeChannel(p, id)) return;
    if (!canSeeChannel(target, id)) return send(p.ws, { type: 'notice', text: `${target.name} não é membro desse servidor.` });
    if (!target.online) return send(p.ws, { type: 'notice', text: `${target.name} está sem conexão agora.` });
    send(target.ws, { type: 'voice:moved', channelId: id, by: p.name });
    log('INFO', who(p), `moveu ${target.name} para a sala de voz "${channels.get(id).name}"`);
  },

  // Entrar num servidor com o código (ou link) de convite.
  'server:join'(p, msg) {
    if (users.get(p.userId)?.guest) return send(p.ws, { type: 'invite:error', text: 'Quem está de visita não entra em outros servidores. Crie sua conta primeiro.' });
    const now = Date.now();
    p.inviteTries = (p.inviteTries || []).filter((at) => at > now - 10 * 60_000);
    if (p.inviteTries.length >= 10) return send(p.ws, { type: 'invite:error', text: 'Muitos códigos errados. Espere uns 10 minutos.' });
    const s = serverByInvite(cleanInvite(msg.code));
    if (!s) {
      p.inviteTries.push(now);
      return send(p.ws, { type: 'invite:error', text: 'Esse convite não existe (ou foi trocado). Peça um link novo para o dono do site.' });
    }
    if (s.banned.includes(p.userId)) return send(p.ws, { type: 'invite:error', text: `Você foi banido de ${s.name}.` });
    const already = s.members.includes(p.userId) || !!p.host;
    if (!s.members.includes(p.userId)) {
      s.members.push(p.userId);
      saveServers();
      log('INFO', who(p), `entrou no servidor "${s.name}" pelo convite`);
      // Os outros aparelhos da pessoa e os membros (que veem a lista de membros) recebem a lista nova.
      for (const other of participants.values()) if (canSee(other, s.id)) send(other.ws, { type: 'directory', ...directoryFor(other) });
    }
    send(p.ws, { type: 'server:joined', id: s.id, name: s.name, already });
  },

  // Passe de visita: um link que abre a porta sem conta até a hora escolhida. Só admin cria e cancela.
  'pass:create'(p, msg) {
    const s = servers.get(String(msg.serverId ?? ''));
    const ms = Number(msg.until) - Date.now();
    if (!s || !canSee(p, s.id)) return;
    if (!p.admin) return send(p.ws, { type: 'notice', text: 'Só um admin cria passes de visita.' });
    if (!(ms >= 60_000) || ms > PASS_MAX_MS) return send(p.ws, { type: 'notice', text: 'O passe pode valer de 1 minuto a 7 dias.' });
    s.passes = livePasses(s);
    if (s.passes.length >= PASSES_MAX) return send(p.ws, { type: 'notice', text: `Já são ${PASSES_MAX} passes valendo. Cancele um antes.` });
    const pass = { code: newInvite(), exp: Date.now() + ms, by: p.name, guests: 0 };
    s.passes.push(pass);
    saveServers();
    refreshDirectories();
    send(p.ws, { type: 'pass:created', serverId: s.id, code: pass.code });
    log('INFO', who(p), `criou um passe de visita para "${s.name}"`);
  },

  // Cancelar o passe fecha o link; quem já entrou por ele continua até a hora marcada.
  'pass:cancel'(p, msg) {
    const s = servers.get(String(msg.serverId ?? ''));
    if (!s || !canSee(p, s.id) || !p.admin) return;
    s.passes = livePasses(s).filter((x) => x.code !== msg.code);
    saveServers();
    refreshDirectories();
  },

  // Expulsar (ou banir) alguém do servidor: a pessoa sai dele na hora. Expulsa, pode voltar pelo convite; banida, não.
  'member:kick'(p, msg) {
    const s = servers.get(String(msg.serverId ?? ''));
    const user = users.get(String(msg.userId ?? ''));
    if (!s || !user || !canSee(p, s.id)) return;
    if (!canManage(p, user)) return send(p.ws, { type: 'notice', text: 'Você não pode fazer isso com essa pessoa.' });
    const ban = !!msg.ban;
    if (!s.members.includes(user.id) && !ban) return send(p.ws, { type: 'notice', text: `${user.name} não é membro de ${s.name}.` });
    s.members = s.members.filter((id) => id !== user.id);
    if (ban && !s.banned.includes(user.id)) s.banned.push(user.id);
    saveServers();
    refreshDirectories();
    for (const other of participants.values()) {
      if (other.userId === user.id) send(other.ws, { type: 'notice', text: `${p.name} ${ban ? 'te baniu' : 'te expulsou'} de ${s.name}.` });
    }
    send(p.ws, { type: 'notice', text: `${user.name} ${ban ? 'foi banido' : 'foi expulso'} de ${s.name}.` });
    log('AVISO', who(p), `${ban ? 'baniu' : 'expulsou'} ${user.name} (${user.email}) do servidor "${s.name}"`);
  },

  // Mutar alguém: o microfone dessa conta para de chegar nos outros até um admin desmutar.
  'member:mute'(p, msg) {
    const user = users.get(String(msg.userId ?? ''));
    if (!user) return;
    if (!canManage(p, user)) return send(p.ws, { type: 'notice', text: 'Você não pode fazer isso com essa pessoa.' });
    user.muted = !!msg.muted;
    saveUsers();
    for (const other of [...participants.values()]) {
      if (other.userId !== user.id) continue;
      if (user.muted) {
        other.micOn = false;
        for (const st of [...streams.values()]) {
          if (st.ownerId !== other.id || st.kind !== 'mic') continue;
          streams.delete(st.id);
          broadcast({ type: 'stream:removed', id: st.id });
        }
      }
      send(other.ws, { type: 'account', account: publicUser(user), by: p.name });
      broadcast({ type: 'participant:updated', participant: publicParticipant(other) });
    }
    log('INFO', who(p), `${user.muted ? 'mutou' : 'desmutou'} ${user.name} (${user.email})`);
  },

  // Tirar alguém da sala de voz (sem tirar do servidor).
  'voice:kick'(p, msg) {
    const target = participants.get(String(msg.pid ?? ''));
    if (!target?.voice || !canSeeChannel(p, target.voice)) return;
    if (!canManage(p, users.get(target.userId))) return send(p.ws, { type: 'notice', text: 'Você não pode fazer isso com essa pessoa.' });
    const room = channels.get(target.voice)?.name || 'a sala de voz';
    moveVoice(target, null);
    send(target.ws, { type: 'voice:ended', text: `${p.name} te tirou de ${room}.` });
    log('INFO', who(p), `tirou ${target.name} da sala de voz "${room}"`);
  },

  'stream:publish'(p, msg) {
    const s = validStream(msg.stream);
    if (!s || !p.voice) return;
    if (s.kind === 'mic' && users.get(p.userId)?.muted) return;
    const owner = sessions.get(s.sessionId);
    if (owner && owner !== p.id) return;
    const existing = streams.get(s.id);
    if (existing && existing.ownerId !== p.id) return;
    sessions.set(s.sessionId, p.id);
    const stream = { ...s, ownerId: p.id };
    streams.set(s.id, stream);
    broadcast({ type: 'stream:added', stream });
    if (existing) log('INFO', who(p), `refez a transmissão de ${describeStream(stream)} numa conexão nova`);
    else if (s.kind !== 'mic') log('INFO', who(p), `começou a transmitir ${describeStream(stream)}`);
  },

  'stream:unpublish'(p, msg) {
    const s = streams.get(msg.id);
    if (!s || s.ownerId !== p.id) return;
    streams.delete(s.id);
    broadcast({ type: 'stream:removed', id: s.id });
    if (s.kind !== 'mic') log('INFO', who(p), `parou de transmitir ${describeStream(s)}`);
  },

  // O navegador avisa que parou de chegar algo de alguém.
  health(p, msg) {
    const s = streams.get(msg.streamId);
    if (!s) return;
    const owner = participants.get(s.ownerId);
    const now = Date.now();
    const reports = stallReports.get(s.id) || new Map();
    reports.set(p.id, now);
    for (const [pid, at] of reports) if (now - at > 30_000) reports.delete(pid);
    stallReports.set(s.id, reports);
    log('AVISO', who(p), `parou de receber ${describeStream(s)}; o app refez essa recepção sozinho`, null, `${p.id}|stall|${s.id}`);
    // Repetiu depois de refazer, ou mais de uma pessoa reclamou: o problema é de quem transmite.
    if ((msg.repeated || reports.size >= 2) && owner?.ws && now - (s.lastRepublish || 0) > 45_000) {
      s.lastRepublish = now;
      send(owner.ws, { type: 'republish', streamId: s.id });
      log(
        'AVISO',
        who(owner),
        `${reports.size >= 2 ? `${reports.size} pessoas` : p.name} continuavam sem receber ${describeStream(s)}; pedi para o app de ${owner.name} refazer a transmissão`,
        `nada, é automático. Se repetir, ${owner.name} deve recarregar a página ou trocar de rede (desligar VPN, usar outro Wi-Fi ou 4G)`,
      );
    }
  },

  // Erros que o navegador percebeu, já com a explicação para quem está na sala.
  'client-error'(p, msg) {
    const code = clip(msg.code, 60);
    const detail = clip(msg.detail, 300);
    const text = clip(msg.text, 300);
    const extra = detail && !text.includes(detail) ? ` [${code}: ${detail}]` : ` [${code}]`;
    log('ERRO', who(p), `${text}${extra}`, clip(msg.action, 300), `${p.id}|client|${code}|${clip(msg.what, 20)}`);
  },

  // Quem clicou já tocou na hora; os outros da mesma sala de voz recebem o aviso para tocar também.
  'sound:play'(p, msg) {
    const id = String(msg.id ?? '');
    if (!p.voice || (!DEFAULT_SOUNDS.some((s) => s.id === id) && !sounds.has(id))) return;
    const now = Date.now();
    if (now - (p.lastSound || 0) < 400) return;
    p.lastSound = now;
    broadcastLugar(lugarDe(p), { type: 'sound:play', id, by: p.name }, p.id);
  },

  // Som comprido demais: qualquer um da sala de voz para para todos.
  'sound:stop'(p) {
    if (p.voice) broadcastLugar(lugarDe(p), { type: 'sound:stop', by: p.name }, p.id);
  },

  chat(p, msg) {
    const channel = channels.get(String(msg.channelId ?? ''));
    if (!channel || !canSeeChannel(p, channel.id)) return;
    if (channel.kind === 'dm') {
      const other = users.get(channel.members.find((id) => id !== p.userId));
      if (!other) return send(p.ws, { type: 'notice', text: 'Essa conta não existe mais.' });
    }
    const text = String(msg.text ?? '').trim().slice(0, 2000);
    const author = authorKey(p);
    const list = [];
    for (const id of Array.isArray(msg.attachments) ? msg.attachments.slice(0, 10) : []) {
      const up = pendingUploads.get(String(id));
      if (!up || up.author !== author) continue;
      pendingUploads.delete(up.meta.id);
      list.push(up.meta);
    }
    if (!text && !list.length) return;
    addMessage({ id: newId(), channelId: channel.id, pid: p.id, author, name: p.name, color: p.color, text, attachments: list, ts: Date.now() });
  },

  // Abre (ou cria) a conversa privada com outra conta.
  'dm:open'(p, msg) {
    const me = users.get(p.userId);
    const other = users.get(String(msg.userId ?? ''));
    if (me?.guest || other?.guest) return send(p.ws, { type: 'notice', text: 'Conversa privada é só entre quem tem conta.' });
    if (!canDm(me, other)) return send(p.ws, { type: 'notice', text: 'Só dá para conversar no privado com quem está num servidor com você.' });
    const pair = [me.id, other.id].sort();
    let c = [...channels.values()].find((x) => x.kind === 'dm' && x.members[0] === pair[0] && x.members[1] === pair[1]);
    if (!c) {
      c = { id: newId(), serverId: null, kind: 'dm', name: '', members: pair, position: 0, createdAt: Date.now(), createdBy: p.name };
      channels.set(c.id, c);
      messages.set(c.id, []);
      saveChannels();
      refreshFor(pair);
      log('INFO', who(p), `abriu uma conversa privada com ${other.name}`);
    }
    send(p.ws, { type: 'dm:opened', id: c.id });
  },

  'chat:delete'(p, msg) {
    const channelId = String(msg.channelId ?? '');
    const list = canSeeChannel(p, channelId) && messages.get(channelId);
    const i = list ? list.findIndex((m) => m.id === msg.id) : -1;
    if (i < 0) return;
    if (!isAuthor(p, list[i])) return send(p.ws, { type: 'notice', text: 'Só quem mandou pode apagar a mensagem.' });
    deleteMessage(channelId, i);
  },

  // O histórico vem em páginas, das mais novas para as mais antigas.
  'chat:history'(p, msg) {
    const channelId = String(msg.channelId ?? '');
    const list = canSeeChannel(p, channelId) && messages.get(channelId);
    if (!list) return;
    let end = list.length;
    if (msg.before) {
      const i = list.findIndex((m) => m.id === msg.before);
      if (i >= 0) end = i;
    }
    const start = Math.max(0, end - HISTORY_PAGE);
    send(p.ws, { type: 'chat:history', channelId, before: msg.before || null, messages: list.slice(start, end), more: start > 0 });
  },

  async 'music:add'(p, msg) {
    const lugar = lugarDe(p);
    if (!lugar) return send(p.ws, { type: 'notice', text: 'Entre numa sala de voz para colocar vídeos.' });
    const videoId = parseYouTubeId(String(msg.url ?? ''));
    if (!videoId) return send(p.ws, { type: 'notice', text: 'Esse link não parece ser do YouTube.' });
    if (musicOf(lugar).queue.length >= QUEUE_MAX) return send(p.ws, { type: 'notice', text: 'A fila está cheia.' });
    const info = await videoInfo(videoId);
    if (info.error) return send(p.ws, { type: 'notice', text: info.error });
    if (!channels.has(canalDe(lugar))) return; // a sala foi apagada enquanto o YouTube respondia
    const item = { id: newId(), videoId, title: info.title || 'Vídeo do YouTube', author: info.author || '', by: p.name };
    const m = musicOf(lugar);
    if (m.current) {
      m.queue.push(item);
      broadcastMusic(lugar);
    } else {
      playItem(lugar, item);
    }
  },

  // Link de playlist: o app manda os vídeos que o player do YouTube listou (ou nenhum, e aí o servidor lê a página).
  async 'music:addList'(p, msg) {
    const lugar = lugarDe(p);
    if (!lugar) return send(p.ws, { type: 'notice', text: 'Entre numa sala de voz para colocar vídeos.' });
    const listId = String(msg.list ?? '');
    if (!/^[\w-]{2,64}$/.test(listId)) return send(p.ws, { type: 'notice', text: 'Esse link de playlist não parece certo.' });
    const start = /^[\w-]{11}$/.test(String(msg.start ?? '')) ? msg.start : null;
    const key = `${lugar}|${listId}`;
    const now = Date.now();
    for (const [k, at] of recentLists) if (at < now - 15_000) recentLists.delete(k);
    if (recentLists.has(key)) return send(p.ws, { type: 'notice', text: 'Essa playlist acabou de ser adicionada.' });
    recentLists.set(key, now);
    if (musicOf(lugar).queue.length >= QUEUE_MAX) return send(p.ws, { type: 'notice', text: 'A fila está cheia.' });

    let ids = [...new Set((Array.isArray(msg.ids) ? msg.ids : []).map(String).filter((id) => /^[\w-]{11}$/.test(id)))];
    let scrapedTitle = '';
    if (!ids.length) {
      const scraped = await scrapePlaylist(listId);
      ids = scraped.ids;
      scrapedTitle = scraped.title || '';
    }
    ids = ids.slice(0, PLAYLIST_MAX);
    if (!ids.length) {
      recentLists.delete(key);
      if (start) return handlers['music:add'](p, { url: start });
      return send(p.ws, { type: 'notice', text: 'Não consegui abrir essa playlist. Ela é privada ou não existe?' });
    }
    // Link de um vídeo dentro da playlist: a playlist inteira entra, começando por ele.
    const at = start ? ids.indexOf(start) : -1;
    if (at > 0) ids = [...ids.slice(at), ...ids.slice(0, at)];
    const name = (await playlistTitle(listId)) || scrapedTitle || (listId.startsWith('RD') ? 'Mix do YouTube' : 'do YouTube');
    if (!channels.has(canalDe(lugar))) return; // a sala foi apagada enquanto o YouTube respondia

    const m = musicOf(lugar);
    const room = QUEUE_MAX - m.queue.length;
    const take = ids.slice(0, Math.max(0, room));
    if (!take.length) return send(p.ws, { type: 'notice', text: 'A fila está cheia.' });
    const items = take.map((videoId) => ({ id: newId(), videoId, title: 'Carregando título…', author: '', by: p.name, pending: true }));
    if (m.current) {
      m.queue.push(...items);
      broadcastMusic(lugar);
    } else {
      m.queue.push(...items.slice(1));
      playItem(lugar, items[0]);
    }
    const full = take.length < ids.length ? ` A fila encheu: entraram ${take.length} de ${ids.length}.` : '';
    broadcastLugar(lugar, { type: 'notice', text: `Playlist ${name}: ${take.length} vídeo${take.length === 1 ? '' : 's'} adicionado${take.length === 1 ? '' : 's'} por ${p.name}.${full}` });
    log('INFO', who(p), `adicionou a playlist "${name}" (${take.length} de ${ids.length} vídeos) em "${nomeDoLugar(lugar)}"`);
    const skipped = await fillTitles(lugar, items);
    if (skipped) send(p.ws, { type: 'notice', text: `${skipped} vídeo${skipped === 1 ? '' : 's'} da playlist não pode${skipped === 1 ? '' : 'm'} tocar aqui (privado${skipped === 1 ? '' : 's'} ou removido${skipped === 1 ? '' : 's'}) e saí${skipped === 1 ? 'u' : 'ram'} da fila.` });
  },

  'music:play'(p) {
    if (p.voice) setPlaying(lugarDe(p), true);
  },

  'music:pause'(p) {
    if (p.voice) setPlaying(lugarDe(p), false);
  },

  'music:skip'(p, msg) {
    // itemId evita pular dois vídeos quando duas pessoas clicam juntas
    const lugar = lugarDe(p);
    const m = musics.get(lugar);
    if (!m?.current || msg.itemId !== m.current.id) return;
    if (!p.comodo) return playItem(lugar, m.queue.shift());
    // Na casa é um voto; clicar de novo tira.
    if (m.votos.delete(p.id)) return broadcastMusic(lugar);
    m.votos.add(p.id);
    const falta = precisaParaPular(lugar) - m.votos.size;
    if (m.votos.size === 1 && falta > 0 && m.avisado !== m.current.id) {
      m.avisado = m.current.id;
      broadcastLugar(lugar, { type: 'notice', text: `${p.name} quer pular este vídeo. Falta${falta === 1 ? '' : 'm'} ${falta} voto${falta === 1 ? '' : 's'}.` });
    }
    conferirPulo(lugar);
  },

  // Arrastaram um vídeo da fila: ele fica antes do vídeo `before` (null = no fim).
  'music:move'(p, msg) {
    const lugar = lugarDe(p);
    const m = musics.get(lugar);
    const item = m?.queue.find((x) => x.id === msg.itemId);
    if (!item || msg.before === item.id) return;
    const resto = m.queue.filter((x) => x !== item);
    const at = msg.before ? resto.findIndex((x) => x.id === msg.before) : resto.length;
    // O vídeo de referência já saiu da fila: não mexe em nada, e quem arrastou volta a ver a ordem certa.
    if (at >= 0) {
      resto.splice(at, 0, item);
      m.queue.splice(0, m.queue.length, ...resto);
    }
    broadcastMusic(lugar);
  },

  'music:shuffle'(p) {
    const lugar = lugarDe(p);
    const m = musics.get(lugar);
    if (!m || m.queue.length < 2) return;
    m.queue.splice(0, m.queue.length, ...embaralhar(m.queue));
    broadcastMusic(lugar);
    broadcastLugar(lugar, { type: 'notice', text: `${p.name} embaralhou a fila.` });
  },

  'music:seek'(p, msg) {
    const m = musics.get(lugarDe(p));
    const t = Number(msg.t);
    if (!m?.current || !Number.isFinite(t)) return;
    m.position = Math.max(0, Math.min(t, 86_400));
    m.since = Date.now();
    broadcastMusic(lugarDe(p));
  },

  'music:ended'(p, msg) {
    const m = musics.get(lugarDe(p));
    if (m?.current && msg.itemId === m.current.id) playItem(lugarDe(p), m.queue.shift());
  },

  'music:error'(p, msg) {
    const m = musics.get(lugarDe(p));
    if (!m?.current || msg.itemId !== m.current.id) return;
    broadcastLugar(lugarDe(p), { type: 'notice', text: `Não deu para tocar ${m.current.title}: ${ytErrorText(msg.code)}` });
    log('AVISO', who(p), `o YouTube não tocou "${m.current.title}" (${ytErrorText(msg.code)}); pulei para a próxima`, 'colocar outro link desse vídeo');
    playItem(lugarDe(p), m.queue.shift());
  },

  'music:duration'(p, msg) {
    const m = musics.get(lugarDe(p));
    const duration = Number(msg.duration);
    if (m?.current && msg.itemId === m.current.id && duration > 0) m.current.duration = duration;
  },

  'music:remove'(p, msg) {
    const m = musics.get(lugarDe(p));
    const i = m ? m.queue.findIndex((item) => item.id === msg.itemId) : -1;
    if (i < 0) return;
    m.queue.splice(i, 1);
    broadcastMusic(lugarDe(p));
  },

  usage(p, msg) {
    const bytes = Number(msg.bytes);
    if (Number.isFinite(bytes) && bytes > 0 && bytes < 2e9) addUsage(bytes);
  },

  leave(p, msg, ws) {
    ws.leaving = true;
    removeParticipant(p);
    ws.close();
  },
};

// Limite simples de mensagens por conexão (balde de fichas).
function allowMessage(ws) {
  const now = Date.now();
  ws.tokens = Math.min(60, ws.tokens + ((now - ws.lastRefill) / 1000) * 15);
  ws.lastRefill = now;
  if (ws.tokens < 1) return false;
  ws.tokens -= 1;
  return true;
}

// ---------- HTTP ----------

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

app.get('/api/config', (req, res) => {
  res.json({
    realtimeReady: !!(APP_ID && APP_SECRET),
    iceServers: ICE_SERVERS,
    version: APP_VERSION,
    chatFileMaxMB: CHAT_FILE_MAX_MB,
    dmTtlDays: DM_TTL_DAYS,
  });
});

app.get('/api/presence', (req, res) => {
  const list = [...participants.values()];
  // Sem nomes: o site é aberto, e quem está na sala só aparece para quem é dos mesmos servidores.
  res.json({ count: list.length });
});

// O nome do servidor do convite, para a tela de entrar mostrar para onde a pessoa foi chamada.
app.get('/api/invite/:code', (req, res) => {
  const s = serverByInvite(cleanInvite(req.params.code));
  if (!s) return res.status(404).json({ errorCode: 'not_found', errorDescription: 'Esse convite não existe (ou foi trocado).' });
  res.json({ name: s.name });
});

// O link de convite abre o site, que guarda o código e entra no servidor depois do login.
app.get('/convite/:code', (req, res) => {
  res.redirect(302, `/#convite=${encodeURIComponent(cleanInvite(req.params.code))}`);
});

// O passe de visita: mostra para onde é antes de a pessoa escolher o nome.
app.get('/api/visit/:code', (req, res) => {
  const found = passByCode(req.params.code);
  if (!found) return res.status(404).json({ errorCode: 'not_found', errorDescription: 'Esse passe de visita já venceu ou foi cancelado. Peça outro para quem te chamou.' });
  res.json({ name: found.server.name, exp: found.pass.exp, by: found.pass.by });
});

app.get('/visita/:code', (req, res) => {
  res.redirect(302, `/#visita=${encodeURIComponent(String(req.params.code).slice(0, 32))}`);
});

// A capa do vídeo passa por aqui para o app poder ler as cores dela (o YouTube não deixa outro site
// ler a imagem): é com elas que a TV ilumina a sala. Só para quem está logado, e só capas do YouTube.
app.get('/api/thumb/:id', async (req, res) => {
  if (!userFrom(req)) return res.status(401).end();
  if (!/^[\w-]{11}$/.test(req.params.id)) return res.status(400).end();
  try {
    const r = await fetch(`https://i.ytimg.com/vi/${req.params.id}/mqdefault.jpg`, { signal: AbortSignal.timeout(6000) });
    const body = r.ok && /^image\/jpeg/.test(r.headers.get('content-type') || '') ? Buffer.from(await r.arrayBuffer()) : null;
    if (!body || body.length > 200_000) return res.status(404).end();
    res.set({ 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' }).send(body);
  } catch {
    res.status(502).end();
  }
});

// ---------- entrar, criar conta e painel de admin ----------

const fail = (res, status, errorCode, errorDescription) => res.status(status).json({ errorCode, errorDescription });
const TOO_MANY = 'Muitas tentativas erradas. Espere uns 10 minutos.';

const authRoutes = express.Router();

authRoutes.get('/me', (req, res) => {
  const user = userFrom(req);
  res.json(user && publicUser(user));
});

authRoutes.post('/register', async (req, res) => {
  if (blocked(req)) return fail(res, 429, 'too_many', TOO_MANY);
  const name = cleanName(req.body?.name);
  const email = cleanEmail(req.body?.email);
  const password = String(req.body?.password ?? '');
  if (!name) return fail(res, 400, 'name', 'Escolha um nome ou apelido.');
  if (!validEmail(email)) return fail(res, 400, 'email', 'Esse e-mail não parece certo.');
  if (password.length < 6) return fail(res, 400, 'password', 'A senha precisa ter pelo menos 6 caracteres.');
  if (userByEmail(email)) return fail(res, 409, 'exists', 'Já existe uma conta com esse e-mail. Entre com ela ou use "Esqueci minha senha".');
  const passHash = await hashPassword(password);
  // Ainda não é conta: só vira quando o link do e-mail for aberto. Cadastrar de novo com o mesmo
  // e-mail substitui o pendente (e o link antigo para de valer).
  // Quem está de visita e resolveu criar a conta continua no servidor que está visitando.
  const visitor = userFrom(req);
  const visiting = visitor?.guest ? [...servers.values()].find((s) => s.members.includes(visitor.id)) : null;
  const invite = serverByInvite(cleanInvite(req.body?.invite))?.invite || visiting?.invite || null;
  const signup = { email, name, passHash, createdAt: Date.now(), invite };
  signups.set(email, signup);
  if (!(await sendConfirm(req, signup))) return fail(res, 503, 'mail', 'Não deu para mandar o e-mail de confirmação agora. Tente de novo daqui a pouco.');
  log('INFO', null, `${name} pediu uma conta (${email}); ela só é criada quando o link do e-mail for aberto`);
  res.json({ pending: true, email });
});

// O link do e-mail abre o site com o token; o app manda para cá e já entra.
// Só aqui a conta é criada. Quem veio por um convite já cai no servidor dele, mesmo abrindo o
// link em outro aparelho.
authRoutes.post('/verify', (req, res) => {
  const signup = signupByToken(req.body?.token);
  if (!signup) return fail(res, 400, 'link', 'Esse link de confirmação expirou ou já foi usado. Se a conta ainda não existe, é só se cadastrar de novo.');
  signups.delete(signup.email);
  saveSignups();
  if (userByEmail(signup.email)) return fail(res, 409, 'exists', 'Essa conta já foi criada. Entre com o seu e-mail e senha.');
  const user = { id: newId(), email: signup.email, name: signup.name, passHash: signup.passHash, createdAt: Date.now(), verified: true };
  users.set(user.id, user);
  saveUsers();
  const server = serverByInvite(signup.invite);
  if (server && !server.members.includes(user.id) && !server.banned.includes(user.id)) {
    server.members.push(user.id);
    saveServers();
  }
  startLogin(req, res, user);
  log('INFO', null, `${user.name} confirmou o e-mail e a conta foi criada (${user.email})${isHost(user) ? '; é o host da sala' : ''}${server ? `; entrou em "${server.name}" pelo convite` : ''}`);
  res.json(publicUser(user));
});

authRoutes.post('/login', async (req, res) => {
  if (blocked(req)) return fail(res, 429, 'too_many', TOO_MANY);
  const email = cleanEmail(req.body?.email);
  const user = userByEmail(email);
  if (!user) {
    // Cadastro ainda não confirmado: com a senha certa, manda o link de novo. Com a errada, a
    // resposta é a de sempre, para ninguém descobrir quais e-mails se cadastraram.
    const signup = signups.get(email);
    if (signup && (await checkPassword(req.body?.password, signup.passHash))) {
      const sent = await sendConfirm(req, signup);
      const where = sent ? `Mandamos um link novo para ${email}` : `Procure o link que mandamos para ${email}`;
      return fail(res, 403, 'unverified', `Falta confirmar o e-mail para a conta ser criada. ${where} (veja também o spam).`);
    }
    failed(req);
    return fail(res, 401, 'login', 'E-mail ou senha incorretos.');
  }
  if (!(await checkPassword(req.body?.password, user.passHash))) {
    failed(req);
    return fail(res, 401, 'login', 'E-mail ou senha incorretos.');
  }
  startLogin(req, res, user);
  res.json(publicUser(user));
});

// Entra com um passe de visita: só um nome, sem e-mail nem senha.
authRoutes.post('/visit', (req, res) => {
  if (blocked(req)) return fail(res, 429, 'too_many', TOO_MANY);
  const found = passByCode(req.body?.code);
  if (!found) {
    failed(req);
    return fail(res, 404, 'pass', 'Esse passe de visita já venceu ou foi cancelado. Peça outro para quem te chamou.');
  }
  const name = cleanName(req.body?.name);
  if (!name) return fail(res, 400, 'name', 'Escolha um nome ou apelido.');
  const { server: s, pass } = found;
  if (pass.guests >= PASS_GUESTS_MAX) return fail(res, 409, 'full', `Esse passe já foi usado por ${PASS_GUESTS_MAX} pessoas. Peça outro para quem te chamou.`);
  // Um nome igual ao de alguém da casa confundiria todo mundo.
  const taken = s.members.some((id) => users.get(id)?.name.toLowerCase() === name.toLowerCase()) || [...users.values()].some((u) => isHost(u) && u.name.toLowerCase() === name.toLowerCase());
  if (taken) return fail(res, 409, 'name', 'Já tem alguém com esse nome aqui. Escolha outro.');
  const user = { id: newId(), email: '', name, passHash: null, createdAt: Date.now(), verified: true, guest: true, guestUntil: pass.exp };
  users.set(user.id, user);
  pass.guests++;
  s.members.push(user.id);
  saveUsers();
  saveServers();
  startLogin(req, res, user);
  refreshDirectories();
  log('INFO', null, `${name} entrou em "${s.name}" com um passe de visita`);
  res.json(publicUser(user));
});

// Responde sempre igual (e sem esperar o e-mail sair), para ninguém descobrir quais e-mails têm conta.
authRoutes.post('/forgot', (req, res) => {
  if (blocked(req)) return fail(res, 429, 'too_many', TOO_MANY);
  const email = cleanEmail(req.body?.email);
  if (!validEmail(email)) return fail(res, 400, 'email', 'Esse e-mail não parece certo.');
  const user = userByEmail(email);
  if (user) sendReset(req, user);
  res.json({ ok: true });
});

authRoutes.post('/resend', (req, res) => {
  const signup = signups.get(cleanEmail(req.body?.email));
  if (signup) sendConfirm(req, signup);
  res.json({ ok: true });
});

// Quem abriu o link do e-mail é dono dele: a senha muda e os outros aparelhos saem.
authRoutes.post('/reset', async (req, res) => {
  const user = userByToken('reset', req.body?.token);
  if (!user) return fail(res, 400, 'link', 'Esse link expirou ou já foi usado. Peça outro em "Esqueci minha senha".');
  const password = String(req.body?.password ?? '');
  if (password.length < 6) return fail(res, 400, 'password', 'A senha precisa ter pelo menos 6 caracteres.');
  user.passHash = await hashPassword(password);
  delete user.reset;
  saveUsers();
  endLogins(user.id);
  kickUser(user.id, 'A senha da sua conta foi trocada. Entre de novo com a senha nova.');
  startLogin(req, res, user);
  log('INFO', null, `${user.name} (${user.email}) trocou a senha pelo link do e-mail`);
  res.json(publicUser(user));
});

// Foto de perfil: o app já manda quadrada e pequena (256 px).
authRoutes.post('/avatar', express.raw({ type: () => true, limit: AVATAR_MAX_BYTES }), async (req, res) => {
  const user = userFrom(req);
  if (!user) return fail(res, 401, 'unauthorized', 'Entre na sua conta de novo.');
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const type = imageType(body);
  if (!type) return fail(res, 400, 'image', 'Essa imagem não deu para abrir. Tente uma PNG, JPG ou WebP.');
  await mkdir(AVATARS_DIR, { recursive: true });
  await writeFile(path.join(AVATARS_DIR, user.id), body);
  user.avatar = Date.now();
  user.avatarType = type;
  saveUsers();
  avatarChanged(user);
  log('INFO', null, `${user.name} trocou a foto de perfil`);
  res.json(publicUser(user));
});

authRoutes.delete('/avatar', async (req, res) => {
  const user = userFrom(req);
  if (!user) return fail(res, 401, 'unauthorized', 'Entre na sua conta de novo.');
  await unlink(path.join(AVATARS_DIR, user.id)).catch(() => {});
  delete user.avatar;
  delete user.avatarType;
  saveUsers();
  avatarChanged(user);
  res.json(publicUser(user));
});

authRoutes.post('/logout', (req, res) => {
  logins.delete(readCookie(req, 'sala_login'));
  saveLogins();
  res.clearCookie('sala_login', { path: '/' });
  res.json({ ok: true });
});

authRoutes.post('/password', async (req, res) => {
  const user = userFrom(req);
  if (!user) return fail(res, 401, 'unauthorized', 'Entre na sua conta de novo.');
  if (blocked(req)) return fail(res, 429, 'too_many', TOO_MANY);
  if (!(await checkPassword(req.body?.current, user.passHash))) {
    failed(req);
    return fail(res, 403, 'current', 'A senha atual não confere.');
  }
  const password = String(req.body?.password ?? '');
  if (password.length < 6) return fail(res, 400, 'password', 'A senha nova precisa ter pelo menos 6 caracteres.');
  user.passHash = await hashPassword(password);
  saveUsers();
  // Os outros aparelhos precisam entrar de novo com a senha nova.
  endLogins(user.id, readCookie(req, 'sala_login'));
  res.json({ ok: true });
});

app.use('/api/auth', authRoutes);

// A foto de alguém: só para quem tem conta aqui.
app.get('/api/avatars/:id', (req, res) => {
  if (!userFrom(req)) return res.status(401).end();
  const user = users.get(req.params.id);
  if (!user?.avatar) return res.status(404).end();
  res.sendFile(path.join(AVATARS_DIR, user.id), {
    headers: { 'Content-Type': user.avatarType || 'image/webp', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' },
  }, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});

const adminRoutes = express.Router();

adminRoutes.use((req, res, next) => {
  const user = userFrom(req);
  if (!isAdmin(user)) return fail(res, 403, 'forbidden', 'Só o admin pode fazer isso.');
  req.user = user;
  next();
});

adminRoutes.get('/users', (req, res) => {
  res.json([...users.values()].sort((a, b) => a.createdAt - b.createdAt).map(publicUser));
});

// Os admins que o host escolheu não mexem nas contas uns dos outros (nem na do host).
function protectedAccount(req, user) {
  if (isHost(user)) return 'Só o próprio host mexe na conta dele (em Configurações ou em "Esqueci minha senha").';
  if (isAdmin(user) && !isHost(req.user)) return 'Só o host mexe na conta de outro admin.';
  return null;
}

// Trocar a senha de alguém é só do host: quem esqueceu fala com ele (ou usa "Esqueci minha senha").
adminRoutes.post('/users/:id/password', async (req, res) => {
  if (!isHost(req.user)) return fail(res, 403, 'host', 'Só o host troca a senha de alguém. A pessoa também pode usar "Esqueci minha senha".');
  const user = users.get(req.params.id);
  if (!user) return fail(res, 404, 'not_found', 'Essa conta não existe mais.');
  const locked = protectedAccount(req, user);
  if (locked) return fail(res, 403, 'admin', locked);
  const password = String(req.body?.password ?? '');
  if (password.length < 6) return fail(res, 400, 'password', 'A senha precisa ter pelo menos 6 caracteres.');
  user.passHash = await hashPassword(password);
  saveUsers();
  endLogins(user.id);
  kickUser(user.id, 'O host trocou a sua senha. Entre de novo com a senha nova.');
  log('INFO', null, `o host trocou a senha de ${user.name} (${user.email})`);
  res.json({ ok: true });
});

adminRoutes.delete('/users/:id', (req, res) => {
  const user = users.get(req.params.id);
  if (!user) return res.json({ ok: true });
  const locked = protectedAccount(req, user);
  if (locked) return fail(res, 403, 'admin', locked);
  users.delete(user.id);
  unlink(path.join(AVATARS_DIR, user.id)).catch(() => {});
  saveUsers();
  endLogins(user.id);
  kickUser(user.id, 'Sua conta foi apagada pelo admin.');
  for (const s of servers.values()) {
    s.members = s.members.filter((id) => id !== user.id);
    s.banned = s.banned.filter((id) => id !== user.id);
  }
  saveServers();
  refreshDirectories();
  log('AVISO', null, `o admin apagou a conta de ${user.name} (${user.email})`);
  res.json({ ok: true });
});

// Dar ou tirar o cargo de admin: só o host.
adminRoutes.put('/users/:id/admin', (req, res) => {
  if (!isHost(req.user)) return fail(res, 403, 'forbidden', 'Só o host dá e tira o cargo de admin.');
  const user = users.get(req.params.id);
  if (!user) return fail(res, 404, 'not_found', 'Essa conta não existe mais.');
  if (isHost(user)) return fail(res, 400, 'admin', 'O host é sempre admin.');
  if (user.guest) return fail(res, 400, 'guest', 'Quem está de visita não vira admin. A pessoa precisa criar a conta.');
  user.admin = !!req.body?.admin;
  saveUsers();
  for (const p of participants.values()) {
    if (p.userId !== user.id) continue;
    p.admin = user.admin;
    send(p.ws, { type: 'account', account: publicUser(user) });
    broadcast({ type: 'participant:updated', participant: publicParticipant(p) });
  }
  // Admin vê o link de convite dos servidores em que está; quem perdeu o cargo deixa de ver.
  refreshDirectories();
  log('INFO', null, `o host ${user.admin ? 'deu' : 'tirou'} o cargo de admin ${user.admin ? 'para' : 'de'} ${user.name} (${user.email})`);
  res.json(publicUser(user));
});

app.use('/api/admin', adminRoutes);

// ---------- painel de servidores (só o host) ----------

const hostRoutes = express.Router();

hostRoutes.use((req, res, next) => {
  const user = userFrom(req);
  if (!isHost(user)) return fail(res, 403, 'forbidden', 'Só o host cuida dos servidores.');
  req.user = user;
  next();
});

const hostView = { host: true, admin: true };

// Servidor novo já vem com um canal de texto, uma sala de voz e um link de convite.
hostRoutes.post('/', (req, res) => {
  const name = cleanName(req.body?.name);
  if (!name) return fail(res, 400, 'name', 'Escolha um nome para o servidor.');
  if (servers.size >= 20) return fail(res, 400, 'too_many', 'Já são 20 servidores. Apague algum antes.');
  const s = { id: newId(), name, icon: guessIcon(name), createdAt: Date.now(), members: [], banned: [], invite: newInvite() };
  servers.set(s.id, s);
  addChannel(s.id, 'text', 'geral', req.user.name);
  addChannel(s.id, 'voice', 'Geral', req.user.name);
  addChannel(s.id, 'voice', 'Casa', req.user.name, 'casa');
  saveServers();
  saveChannels();
  refreshDirectories();
  log('INFO', null, `o host criou o servidor "${name}"`);
  res.json(publicServer(s, hostView));
});

hostRoutes.put('/:id', (req, res) => {
  const s = servers.get(req.params.id);
  if (!s) return fail(res, 404, 'not_found', 'Esse servidor não existe mais.');
  const name = req.body?.name !== undefined ? cleanName(req.body.name) : s.name;
  if (!name) return fail(res, 400, 'name', 'Escolha um nome para o servidor.');
  s.name = name;
  if (req.body?.icon !== undefined) s.icon = SERVER_ICONS.has(req.body.icon) ? req.body.icon : null;
  if (Array.isArray(req.body?.members)) {
    s.members = [...new Set(req.body.members.map(String))].filter((id) => users.has(id) && !isHost(users.get(id)));
    // Quem o host coloca de volta deixa de estar banido.
    s.banned = s.banned.filter((id) => !s.members.includes(id));
  }
  saveServers();
  refreshDirectories();
  res.json(publicServer(s, hostView));
});

// Link novo: o antigo para de funcionar (quem já entrou continua dentro).
hostRoutes.post('/:id/invite', (req, res) => {
  const s = servers.get(req.params.id);
  if (!s) return fail(res, 404, 'not_found', 'Esse servidor não existe mais.');
  s.invite = newInvite();
  saveServers();
  refreshDirectories();
  log('INFO', null, `o host trocou o link de convite de "${s.name}"`);
  res.json(publicServer(s, hostView));
});

hostRoutes.delete('/:id/banned/:userId', (req, res) => {
  const s = servers.get(req.params.id);
  if (!s) return fail(res, 404, 'not_found', 'Esse servidor não existe mais.');
  s.banned = s.banned.filter((id) => id !== req.params.userId);
  saveServers();
  refreshDirectories();
  res.json(publicServer(s, hostView));
});

hostRoutes.delete('/:id', (req, res) => {
  const s = servers.get(req.params.id);
  if (!s) return res.json({ ok: true });
  if (servers.size <= 1) return fail(res, 400, 'last', 'Precisa sobrar pelo menos um servidor.');
  let count = 0;
  for (const c of [...channels.values()]) if (c.serverId === s.id) count += deleteChannel(c);
  servers.delete(s.id);
  saveServers();
  refreshDirectories();
  log('AVISO', null, `o host apagou o servidor "${s.name}"${count ? ` e as ${count} mensagens dele` : ''}`);
  res.json({ ok: true });
});

app.use('/api/servers', hostRoutes);

function participantFrom(value) {
  const [pid, token] = String(value || '').split(':');
  const p = participants.get(pid);
  return p && p.token === token ? p : null;
}

function requireParticipant(req, res, next) {
  const p = participantFrom((req.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!p) return res.status(401).json({ errorCode: 'unauthorized', errorDescription: 'Sua sessão expirou. Entre na sala de novo.' });
  req.participant = p;
  next();
}

function requireRealtime(req, res, next) {
  if (APP_ID && APP_SECRET) return next();
  res.status(503).json({ errorCode: 'not_configured', errorDescription: 'O servidor ainda não tem as chaves do Cloudflare Realtime.' });
}

function ownSession(req, res, next) {
  const sid = req.params.sid;
  if (!/^[\w-]{1,128}$/.test(sid)) return badRequest(res);
  const owner = sessions.get(sid);
  if (owner && owner !== req.participant.id) {
    return res.status(403).json({ errorCode: 'forbidden', errorDescription: 'Essa sessão de mídia é de outra pessoa.' });
  }
  sessions.set(sid, req.participant.id);
  next();
}

function badRequest(res) {
  res.status(400).json({ errorCode: 'bad_request', errorDescription: 'Pedido inválido.' });
}

function cleanTracks(list) {
  if (!Array.isArray(list) || !list.length || list.length > 16) return null;
  const out = [];
  for (const t of list) {
    if (!t || typeof t !== 'object') return null;
    const entry = {};
    if (t.location === 'local' || t.location === 'remote') entry.location = t.location;
    for (const key of ['mid', 'trackName', 'sessionId']) {
      if (typeof t[key] === 'string' && t[key].length <= 128) entry[key] = t[key];
    }
    out.push(entry);
  }
  return out;
}

// undefined = não veio; null = veio inválido
function cleanSdp(sd) {
  if (sd === undefined || sd === null) return undefined;
  if ((sd.type !== 'offer' && sd.type !== 'answer') || typeof sd.sdp !== 'string' || sd.sdp.length > 300_000) return null;
  return { type: sd.type, sdp: sd.sdp };
}

async function realtime(method, pathname, body, ctx) {
  let res;
  try {
    res = await fetch(RTC_BASE + pathname, {
      method,
      headers: { Authorization: `Bearer ${APP_SECRET}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    log(
      'ERRO',
      who(ctx.p),
      `ao ${ctx.action}, o servidor não conseguiu falar com o Cloudflare (${err.message})`,
      'confira a internet do servidor (ex.: "ping 1.1.1.1"). Se estiver ok, veja cloudflarestatus.com',
      'cf-network',
    );
    return { status: 502, data: { errorCode: 'upstream', errorDescription: 'O servidor não conseguiu falar com o Cloudflare.' } };
  }
  const data = await res
    .json()
    .catch(() => ({ errorCode: 'bad_response', errorDescription: `Resposta inesperada do Cloudflare (${res.status}).` }));
  if (!res.ok || data.errorCode) logRealtimeError(ctx, data.errorCode || `http_${res.status}`, data.errorDescription, res.status);
  for (const t of data.tracks || []) if (t.errorCode) logRealtimeError(ctx, t.errorCode, t.errorDescription);
  return { status: res.status, data };
}

const rtc = express.Router();
rtc.use(requireParticipant, requireRealtime);

rtc.post('/sessions', async (req, res) => {
  const r = await realtime('POST', '/sessions/new', undefined, { p: req.participant, action: 'abrir uma conexão de mídia' });
  if (r.data?.sessionId) sessions.set(r.data.sessionId, req.participant.id);
  res.status(r.status).json(r.data);
});

rtc.post('/sessions/:sid/tracks', ownSession, async (req, res) => {
  const tracks = cleanTracks(req.body?.tracks);
  const sessionDescription = cleanSdp(req.body?.sessionDescription);
  if (!tracks || sessionDescription === null) return badRequest(res);
  if (tracks.some((t) => t.location === 'remote' && !sameVoice(req.participant, t.trackName))) {
    return res.status(403).json({ errorCode: 'other_voice', errorDescription: 'Essa transmissão é de outra sala de voz.' });
  }
  if (usageInfo().blocked && tracks.some((t) => t.trackName?.endsWith(':video'))) {
    return res.status(429).json({ errorCode: 'quota', errorDescription: 'O limite gratuito de vídeo deste mês acabou.' });
  }
  const ctx = { p: req.participant, action: describeTracks(tracks) };
  const r = await realtime('POST', `/sessions/${req.params.sid}/tracks/new`, { sessionDescription, tracks }, ctx);
  res.status(r.status).json(r.data);
});

rtc.put('/sessions/:sid/renegotiate', ownSession, async (req, res) => {
  const sessionDescription = cleanSdp(req.body?.sessionDescription);
  if (!sessionDescription) return badRequest(res);
  const ctx = { p: req.participant, action: 'confirmar a negociação de mídia' };
  const r = await realtime('PUT', `/sessions/${req.params.sid}/renegotiate`, { sessionDescription }, ctx);
  res.status(r.status).json(r.data);
});

rtc.put('/sessions/:sid/close', ownSession, async (req, res) => {
  const list = Array.isArray(req.body?.tracks) ? req.body.tracks : [];
  const tracks = list.filter((t) => typeof t?.mid === 'string').slice(0, 16).map((t) => ({ mid: t.mid }));
  const sessionDescription = cleanSdp(req.body?.sessionDescription);
  if (!tracks.length || sessionDescription === null) return badRequest(res);
  const ctx = { p: req.participant, action: 'encerrar uma transmissão' };
  const body = { tracks, sessionDescription, force: !!req.body.force };
  const r = await realtime('PUT', `/sessions/${req.params.sid}/tracks/close`, body, ctx);
  res.status(r.status).json(r.data);
});

app.use('/api/rtc', rtc);

// Anexos e sons usam um cookie, porque um link comum não manda cabeçalho de autorização.
app.post('/api/auth-cookie', requireParticipant, (req, res) => {
  const p = req.participant;
  res.cookie('sala_auth', `${p.id}:${p.token}`, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.get('x-forwarded-proto') === 'https',
    path: '/api',
    maxAge: 7 * 24 * 3600_000,
  });
  res.json({ ok: true });
});

function readCookie(req, name) {
  const raw = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(req.headers.cookie || '')?.[1];
  try {
    return raw ? decodeURIComponent(raw) : '';
  } catch {
    return '';
  }
}

function cookieParticipant(req) {
  return participantFrom(readCookie(req, 'sala_auth'));
}

const soundRoutes = express.Router();

// O áudio vem cru no corpo; nome, emoji e duração (medida pelo navegador) vão nos cabeçalhos.
soundRoutes.post('/', requireParticipant, express.raw({ type: () => true, limit: SOUND_MAX_BYTES }), async (req, res) => {
  const p = req.participant;
  const type = String(req.get('content-type') || '').split(';')[0].trim();
  const header = (key) => {
    try {
      return decodeURIComponent(req.get(key) || '');
    } catch {
      return '';
    }
  };
  const name = cleanName(header('x-sound-name')).slice(0, 24);
  const emoji = [...header('x-sound-emoji').trim()].slice(0, 2).join('') || '🔊';
  const duration = Math.round(Number(req.get('x-sound-duration')) * 10) / 10;
  if (!name || !/^(audio|video)\//.test(type) || !Buffer.isBuffer(req.body) || !req.body.length) {
    return res.status(400).json({ errorCode: 'bad_sound', errorDescription: 'Mande um arquivo de áudio e um nome para o som.' });
  }
  if (!(duration > 0) || duration > SOUND_MAX_SECONDS + 0.5) {
    return res.status(400).json({ errorCode: 'too_long', errorDescription: 'O som pode ter no máximo 3 minutos.' });
  }
  if (sounds.size >= SOUNDS_MAX) {
    return res.status(507).json({ errorCode: 'sounds_full', errorDescription: `A mesa já tem ${SOUNDS_MAX} sons. Peça para um admin tirar algum.` });
  }
  if (users.get(p.userId)?.guest) {
    return res.status(403).json({ errorCode: 'guest', errorDescription: 'Quem está de visita toca os sons, mas não adiciona. Crie sua conta para isso.' });
  }
  const s = { id: newId(9), name, emoji, type, duration, ownerId: p.id, ownerName: p.name, createdAt: Date.now() };
  await writeFile(path.join(SOUNDS_DIR, s.id), req.body);
  sounds.set(s.id, s);
  await saveSounds();
  broadcast({ type: 'sound:added', sound: publicSound(s) });
  log('INFO', who(p), `adicionou o som "${name}" (${fmtBytes(req.body.length)})`);
  res.json(publicSound(s));
});

soundRoutes.get('/:id', (req, res) => {
  if (!cookieParticipant(req)) return res.status(401).end();
  const s = sounds.get(req.params.id);
  if (!s) return res.status(404).end();
  res.sendFile(path.join(SOUNDS_DIR, s.id), {
    headers: { 'Content-Type': s.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' },
  });
});

soundRoutes.delete('/:id', requireParticipant, async (req, res) => {
  const p = req.participant;
  const s = sounds.get(req.params.id);
  if (!s) return res.json({ ok: true });
  if (!p.admin) {
    return res.status(403).json({ errorCode: 'forbidden', errorDescription: 'Só um admin pode tirar sons da mesa.' });
  }
  sounds.delete(s.id);
  await unlink(path.join(SOUNDS_DIR, s.id)).catch(() => {});
  await saveSounds();
  broadcast({ type: 'sound:removed', id: s.id });
  log('INFO', who(p), `tirou o som "${s.name}" da mesa`);
  res.json({ ok: true });
});

app.use('/api/sounds', soundRoutes);

// ---------- anexos do chat ----------

const attachmentRoutes = express.Router();

// O arquivo vem cru no corpo (como octet-stream, para nenhum outro leitor mexer); nome, tipo e tamanho da imagem nos cabeçalhos.
attachmentRoutes.post('/', requireParticipant, express.raw({ type: () => true, limit: CHAT_FILE_MAX_MB * 1e6 }), async (req, res) => {
  const p = req.participant;
  const header = (key) => {
    try {
      return decodeURIComponent(req.get(key) || '');
    } catch {
      return '';
    }
  };
  if (!Buffer.isBuffer(req.body) || !req.body.length) return badRequest(res);
  let free = Infinity;
  try {
    const fs = await statfs(ATTACH_DIR);
    free = fs.bavail * fs.bsize;
  } catch {
    // sem informação de disco: segue
  }
  const name = cleanFileName(header('x-file-name')) || 'arquivo';
  if (free - req.body.length < 2 * GB) {
    log('AVISO', who(p), `não deu para guardar o anexo "${name}": só ${fmtBytes(free)} livres no disco`, 'liberar espaço no servidor (apagar canais antigos ou arquivos)');
    return res.status(507).json({ errorCode: 'storage_full', errorDescription: 'Sem espaço no servidor.' });
  }
  const size = (key) => {
    const n = Number(req.get(key));
    return Number.isInteger(n) && n > 0 && n <= 100_000 ? n : undefined;
  };
  const meta = {
    id: newId(12),
    name,
    type: header('x-file-type').toLowerCase().slice(0, 100) || 'application/octet-stream',
    size: req.body.length,
    width: size('x-width'),
    height: size('x-height'),
  };
  await writeFile(attachPath(meta.id), req.body);
  pendingUploads.set(meta.id, { meta, author: authorKey(p), createdAt: Date.now() });
  res.json(meta);
});

attachmentRoutes.get('/:id', (req, res) => {
  const p = cookieParticipant(req);
  if (!p) return res.status(401).type('text/plain; charset=utf-8').send('Entre na sala para ver este anexo.');
  const a = attachments.get(req.params.id);
  if (!a || !canSeeChannel(p, a.channelId)) return res.status(404).type('text/plain; charset=utf-8').send('Esse anexo foi apagado.');
  const inline = INLINE_TYPES.has(a.type);
  res.sendFile(attachPath(a.id), {
    headers: {
      'Content-Type': inline ? a.type : 'application/octet-stream',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(a.name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  });
});

app.use('/api/attachments', attachmentRoutes);

// Os arquivos do app levam a versão no endereço (/v/VERSAO/js/app.js). Sem isso, quem já usava a sala ficava
// com o app.js e o app.css antigos por até 4 h depois de uma atualização, mesmo apertando F5: o Cloudflare
// troca o "no-cache" dos arquivos estáticos por "guarde por 4 h".
const PUBLIC = path.join(ROOT, 'public');
const versioned = async (file) =>
  (await readFile(path.join(PUBLIC, file), 'utf8')).replaceAll('="/app.css"', `="/v/${APP_VERSION}/app.css"`).replaceAll('="/js/', `="/v/${APP_VERSION}/js/`).replaceAll('__VERSAO__', APP_VERSION);
const PAGE = await versioned('index.html');
const WORKER = await versioned('sw.js');
// "private" também impede o Cloudflare de guardar uma cópia e de mexer no cabeçalho.
const FRESH = 'private, no-cache';

app.get(['/', '/index.html'], (req, res) => res.set('Cache-Control', FRESH).type('html').send(PAGE));
app.get('/sw.js', (req, res) => res.set('Cache-Control', FRESH).type('js').send(WORKER));

const files = (cache) => express.static(PUBLIC, { index: false, setHeaders: (res) => res.setHeader('Cache-Control', cache) });
const fresh = files(FRESH);
const forever = files(process.env.NODE_ENV === 'production' ? 'public, max-age=31536000, immutable' : FRESH);
// Pedido de outra versão recebe o arquivo atual, mas sem ninguém guardar ele no endereço errado.
app.use('/v/:version', (req, res, next) => (req.params.version === APP_VERSION ? forever : fresh)(req, res, next));
app.use(fresh);

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ errorCode: 'file_too_large', errorDescription: 'O arquivo passa do tamanho máximo.' });
  }
  log('ERRO', null, `erro inesperado em ${req.method} ${req.path}: ${err.message}`, 'se repetir, guarde este trecho do log para análise');
  if (res.headersSent) return next(err);
  res.status(500).json({ errorCode: 'server_error', errorDescription: 'Erro inesperado no servidor.' });
});

// ---------- inicialização ----------

const server = createServer(app);
// Uploads grandes por conexões lentas não podem cair no tempo limite padrão.
server.requestTimeout = 0;
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.tokens = 60;
  ws.lastRefill = Date.now();
  ws.device = shortDevice(req.headers['user-agent']);
  ws.userId = userFrom(req)?.id;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  ws.on('message', (raw) => {
    if (!allowMessage(ws)) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'ping') return send(ws, { type: 'pong', t0: msg.t0, ts: Date.now() });
    const p = participants.get(ws.pid);
    const handler = Object.hasOwn(handlers, msg.type) ? handlers[msg.type] : null;
    // Dentro de uma função async, um erro em qualquer ponto vira só uma linha no log, nunca a queda do servidor.
    const tratar = async () => {
      if (msg.type === 'join') return handleJoin(ws, msg);
      if (p && p.ws === ws && handler) return handler(p, msg, ws);
    };
    tratar().catch((err) => {
      log('ERRO', p ? who(p) : 'conexão', `falhou ao tratar "${msg.type}": ${err.message}`, 'se repetir, guarde este trecho do log para análise');
    });
  });
  ws.on('close', () => onSocketClose(ws));
  // Mensagem grande demais ou torta: o ws fecha só esta conexão. Sem este ouvinte, o erro derrubaria o servidor inteiro.
  ws.on('error', (err) => log('AVISO', ws.device, `conexão fechada por mensagem inválida: ${err.code || err.message}`));
});

await loadUsage();
await purgeOldFiles();
await loadSounds();
await loadUsers();
await loadServers();
await loadChannels();
sweepDms();
sweepGuests();

setInterval(saveUsage, 30_000);
setInterval(sweepSignups, 10 * 60_000);
setInterval(sweepDms, 60 * 60_000);
setInterval(sweepGuests, 20_000);
setTimeout(() => {
  for (const c of channels.values()) if (c.kind === 'voice' && !emptyTimers.has(c.id)) wipeRoom(c.id);
}, BOOT_WIPE_MS);
setInterval(sweepUploads, 10 * 60_000);
setInterval(() => {
  if (participants.size) broadcast({ type: 'usage', usage: usageInfo() });
}, 30_000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await saveUsage();
    flushRewrites();
    await diskQueue;
    process.exit(0);
  });
}

server.listen(PORT, () => {
  log('INFO', null, `Sala Privada rodando na porta ${PORT}`);
  if (!APP_ID || !APP_SECRET) {
    log('AVISO', null, 'sem as chaves do Cloudflare Realtime: voz, câmera e telas estão desligados', 'preencha REALTIME_APP_ID e REALTIME_APP_SECRET no .env e rode "docker compose up -d --force-recreate"');
  }
  if (!ADMIN_EMAIL) {
    log('AVISO', null, 'não há host: ninguém consegue criar servidores, dar o cargo de admin nem trocar senhas', 'preencha ADMIN_EMAIL no .env, rode "docker compose up -d --force-recreate" e crie a conta com esse e-mail');
  } else if (![...users.values()].some(isHost)) {
    log('INFO', null, `o host (${ADMIN_EMAIL}) ainda não tem conta: é só se cadastrar com esse e-mail e abrir o link que chega`);
  }
  if (!SMTP_HOST) {
    log(
      'AVISO',
      null,
      'sem SMTP: os e-mails de confirmar conta e de trocar senha só aparecem neste log',
      'preencha SMTP_HOST, SMTP_USER e SMTP_PASS no .env (Gmail: smtp.gmail.com e uma senha de app de myaccount.google.com/apppasswords) e rode "docker compose up -d --force-recreate"',
    );
  }
});
