// Conexão com o SFU do Cloudflare Realtime. Cada SfuConnection é um
// RTCPeerConnection com a sua sessão no Realtime. O segredo do app fica no
// servidor: daqui só falamos com /api/rtc, que repassa as chamadas.
//
// Cada conexão tem um papel fixo: "send" (só nós oferecemos) ou "receive"
// (só o Cloudflare oferece). Misturar os dois na mesma conexão foi o que fez
// sessões se perderem no meio da negociação.
//
// Ninguém espera o navegador juntar os endereços de rede antes de mandar a oferta: o servidor do Cloudflare é
// público e descobre o nosso quando a gente bate nele. Essa espera custava 1 s em cada negociação.

const CONNECT_TIMEOUT_MS = 15000;
const FIRST_CONNECT_MS = 7000;
const TRACK_TIMEOUT_MS = 10000;
const API_TIMEOUT_MS = 20000; // o servidor desiste do Cloudflare em 15 s; aqui é para a rede que sumiu no meio
// O Cloudflare encerra sozinho (410) uma sessão que ficou uns 20 s sem nenhuma mídia. Entrar numa sala vazia
// ou demorar para liberar o microfone caía sempre nisso, então uma sessão parada há mais que isto é trocada.
const IDLE_SESSION_MS = 8000;
const TRACKS_PER_CALL = 16; // o servidor recusa mais que isso num pedido
// Tropeços do Cloudflare que passam sozinhos: vale repetir o mesmo pedido.
const TRANSIENT = new Set(['retryable_transient_error', 'temporarily_unavailable_error', 'backend_error', 'internal_error', 'http_500', 'http_502', 'http_503', 'http_504']);
const RETRY_DELAYS = [400, 1200, 2500];
// 425 vem com o código de sessão perdida, mas quer dizer só "cedo demais": a conexão ainda está abrindo.
const isTransient = (err) => err.status === 425 || TRANSIENT.has(err.code);
const isBreaking = (err) => !!err.broken || (err.status !== 425 && SESSION_BREAKING.has(err.code));
// Erros depois dos quais a sessão não serve mais: o Cloudflare manda criar outra.
const SESSION_BREAKING = new Set(['session_error', 'invalid_session_description', 'forbidden']);

function codedError(message, code, extra = {}) {
  return Object.assign(new Error(message), { code, ...extra });
}

export class RtcApi {
  constructor(getAuth) {
    this.getAuth = getAuth;
  }

  async call(method, path, body) {
    let res;
    let data;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), API_TIMEOUT_MS);
    try {
      res = await fetch(`/api/rtc${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.getAuth()}` },
        body: body ? JSON.stringify(body) : undefined,
        signal: abort.signal,
      });
      data = await res.json().catch((err) => {
        if (err.name === 'AbortError') throw err;
        return {};
      });
    } catch {
      throw codedError('Sem conexão com o servidor da sala', 'network');
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok || data.errorCode) {
      throw codedError(data.errorDescription || `Erro ${res.status} no servidor de mídia`, data.errorCode || `http_${res.status}`, {
        status: res.status,
      });
    }
    return data;
  }

  newSession() {
    return this.call('POST', '/sessions');
  }

  addTracks(sessionId, body) {
    return this.call('POST', `/sessions/${sessionId}/tracks`, body);
  }

  renegotiate(sessionId, body) {
    return this.call('PUT', `/sessions/${sessionId}/renegotiate`, body);
  }

  closeTracks(sessionId, body) {
    return this.call('PUT', `/sessions/${sessionId}/close`, body);
  }
}

// Quase sempre conecta em menos de 3 s. Se a primeira tentativa emperra, vale mais abrir outra logo do que
// esperar; se a segunda também demora, é a rede que é lenta, e aí ela ganha o prazo inteiro.
let connectMs = FIRST_CONNECT_MS;

function waitConnected(pc) {
  if (pc.connectionState === 'connected') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      pc.removeEventListener('connectionstatechange', check);
    };
    const check = () => {
      if (pc.connectionState === 'connected') {
        cleanup();
        connectMs = FIRST_CONNECT_MS;
        resolve();
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        cleanup();
        reject(codedError('Falha na conexão de mídia', 'connect_failed'));
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      connectMs = CONNECT_TIMEOUT_MS;
      reject(codedError('Demorou demais para conectar ao servidor de mídia', 'connect_timeout'));
    }, connectMs);
    pc.addEventListener('connectionstatechange', check);
  });
}

// Dispara "failed" (com o erro em event.detail) quando a conexão não serve
// mais; quem usa cria outra e refaz o que estava no ar.
export class SfuConnection extends EventTarget {
  constructor(api, iceServers, role) {
    super();
    this.api = api;
    this.iceServers = iceServers;
    this.role = role;
    this.pc = null;
    this.sessionId = null;
    this.closed = false;
    this.queue = Promise.resolve();
    this.trackWaiters = new Map();
    this.pulls = []; // pedidos de recepção esperando a vez, para irem juntos
    this.openedAt = 0;
    this.used = false; // o Cloudflare já aceitou alguma mídia nesta sessão
    // Quem espera por algo daqui sabe na hora que a conexão acabou, sem aguardar os prazos vencerem.
    this.whenClosed = new Promise((_, reject) => (this.rejectAll = reject));
    this.whenClosed.catch(() => {});
  }

  // O Realtime exige uma negociação por vez em cada sessão.
  enqueue(fn) {
    const run = this.queue.then(async () => {
      if (this.closed) throw codedError('Conexão de mídia encerrada', 'closed');
      try {
        return await fn();
      } catch (err) {
        if (isBreaking(err)) this.fail(err);
        throw err;
      }
    });
    this.queue = run.catch(() => {});
    return Promise.race([run, this.whenClosed]);
  }

  async ensure() {
    if (this.pc && !this.used && Date.now() - this.openedAt > IDLE_SESSION_MS) this.reset();
    if (this.pc) return;
    const pc = new RTCPeerConnection({ iceServers: this.iceServers, bundlePolicy: 'max-bundle' });
    pc.addEventListener('track', (event) => {
      const waiter = this.trackWaiters.get(event.transceiver.mid);
      if (!waiter) return;
      this.trackWaiters.delete(event.transceiver.mid);
      waiter(event.track);
    });
    let disconnectTimer = null;
    pc.addEventListener('connectionstatechange', () => {
      clearTimeout(disconnectTimer);
      if (this.pc !== pc) return; // conexão antiga, já trocada por outra
      if (pc.connectionState === 'failed') this.fail(codedError('A conexão de mídia caiu', 'connect_failed'));
      else if (pc.connectionState === 'disconnected') {
        disconnectTimer = setTimeout(() => {
          if (pc.connectionState === 'disconnected') this.fail(codedError('A conexão de mídia caiu', 'connect_failed'));
        }, 8000);
      }
    });
    this.pc = pc;
    this.used = false;
    try {
      const { sessionId } = await this.api.newSession();
      this.sessionId = sessionId;
      this.openedAt = Date.now();
    } catch (err) {
      // Sem sessão a conexão não serve: a próxima tentativa começa do zero.
      this.pc = null;
      pc.close();
      throw err;
    }
  }

  // Joga fora a sessão e o RTCPeerConnection sem dar a conexão por perdida: a próxima mídia abre outra.
  reset() {
    const pc = this.pc;
    this.pc = null;
    this.sessionId = null;
    this.used = false;
    this.trackWaiters.clear();
    pc?.close();
  }

  // Se a sessão morreu antes de levar qualquer mídia, ninguém perdeu nada: abre outra e tenta de novo na hora.
  async fresh(fn) {
    await this.ensure();
    try {
      return await fn();
    } catch (err) {
      if (!isBreaking(err) || err.broken || this.used || this.closed) throw err;
      this.reset();
      await this.ensure();
      return fn();
    }
  }

  // Repete o mesmo pedido enquanto for só um tropeço do Cloudflare.
  async persist(call) {
    for (let i = 0; ; i++) {
      try {
        return await call();
      } catch (err) {
        if (!isTransient(err) || i >= RETRY_DELAYS.length || this.closed) throw err;
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS[i]));
        if (this.closed) throw err;
      }
    }
  }

  // Cria a sessão no Cloudflare antes da primeira faixa (em paralelo com o pedido do microfone).
  prewarm() {
    return this.enqueue(() => this.ensure()).catch(() => {});
  }

  // Pronta para mandar ou receber mídia agora.
  get ready() {
    return !this.closed && this.pc?.connectionState === 'connected';
  }

  fail(err) {
    if (this.closed) return;
    this.close();
    this.dispatchEvent(new CustomEvent('failed', { detail: err }));
  }

  close() {
    this.closed = true;
    this.trackWaiters.clear();
    this.pc?.close();
    const err = codedError('Conexão de mídia encerrada', 'closed');
    this.rejectAll(err);
    for (const p of this.pulls.splice(0)) p.reject(err);
  }

  // items: [{ track, trackName, encodings? }] -> [{ mid, sender }]
  push(items) {
    return this.enqueue(() => this.fresh(async () => {
      const pc = this.pc;
      const transceivers = items.map((item) =>
        pc.addTransceiver(item.track, item.encodings ? { direction: 'sendonly', sendEncodings: item.encodings } : { direction: 'sendonly' }),
      );
      let res;
      try {
        await pc.setLocalDescription(await pc.createOffer());
        res = await this.persist(() =>
          this.api.addTracks(this.sessionId, {
            sessionDescription: { type: 'offer', sdp: pc.localDescription.sdp },
            tracks: transceivers.map((t, i) => ({ location: 'local', mid: t.mid, trackName: items[i].trackName })),
          }),
        );
      } catch (err) {
        // (DOMException.code é um número antigo e só de leitura, por isso o erro é outro objeto.)
        const error = err instanceof DOMException ? codedError(err.message, 'invalid_session_description') : err;
        // Não dá para desfazer a oferta e reaproveitar esta conexão: depois de rollback + stop(), o Chrome entrega o
        // "mid" seguinte ao transceiver descartado, e o Cloudflare recusa todos os envios dali em diante ("Missing
        // mid in track"), até recarregar a página. Se ela ainda não levava nada, troca em silêncio; senão, recria.
        if (this.used) error.broken = true;
        else if (!isBreaking(error)) this.reset();
        throw error;
      }
      this.used = true;
      try {
        await pc.setRemoteDescription(res.sessionDescription);
      } catch (err) {
        // O Cloudflare já aceitou a oferta; se o navegador não aceita a resposta, a sessão ficou torta.
        throw codedError(err.message, 'invalid_session_description', { broken: true });
      }
      const failed = (res.tracks || []).find((t) => t.errorCode);
      if (failed) {
        await this.closeNow(transceivers.map((t) => t.mid)).catch(() => {});
        throw codedError(failed.errorDescription || failed.errorCode, failed.errorCode);
      }
      try {
        await waitConnected(pc);
      } catch (err) {
        // As faixas já estão nesta sessão: tentar de novo nela só empilharia outras. Recria.
        throw Object.assign(err, { broken: true });
      }
      return transceivers.map((t) => ({ mid: t.mid, sender: t.sender }));
    }));
  }

  // items: [{ sessionId, trackName }] -> [{ mid, trackName, track }]
  // Quem entra numa sala com 6 pessoas pede 6 transmissões de uma vez. Elas esperam a vez juntas e vão num
  // pedido só, em vez de uma negociação completa (duas idas ao Cloudflare) para cada pessoa.
  pull(items) {
    return new Promise((resolve, reject) => {
      this.pulls.push({ items, resolve, reject });
      this.enqueue(() => this.flushPulls()).catch((err) => {
        // Conexão encerrada antes de chegar a vez deste pedido.
        if (this.closed) for (const p of this.pulls.splice(0)) p.reject(err);
      });
    });
  }

  async flushPulls() {
    const group = [];
    let count = 0;
    while (this.pulls.length && (!group.length || count + this.pulls[0].items.length <= TRACKS_PER_CALL)) {
      const next = this.pulls.shift();
      group.push(next);
      count += next.items.length;
    }
    if (!group.length) return;
    try {
      await this.pullGroup(group);
    } catch (err) {
      const fatal = this.closed || isBreaking(err);
      if (fatal || group.length === 1) {
        for (const p of group) p.reject(err);
        throw err;
      }
      // Um pedido ruim (alguém que acabou de trocar de sala) não pode derrubar os outros: um por um.
      for (const p of group) {
        if (this.closed) p.reject(codedError('Conexão de mídia encerrada', 'closed'));
        else {
          try {
            await this.pullGroup([p]);
          } catch (one) {
            p.reject(one);
            if (isBreaking(one)) this.fail(one);
          }
        }
      }
    }
  }

  // Entrega (ou recusa) cada pedido do grupo. Só lança erro quando o pedido inteiro falhou.
  async pullGroup(group) {
    const items = group.flatMap((p) => p.items);
    const got = await this.fresh(() => this.pullNow(items));
    for (const p of group) {
      const mine = p.items.map((item) => got.find((g) => g.trackName === item.trackName));
      const bad = mine.find((g) => !g?.track);
      if (mine.every((g) => g?.track)) {
        p.resolve(mine);
        continue;
      }
      const mids = mine.filter((g) => g?.track).map((g) => g.mid);
      if (mids.length) await this.closeNow(mids).catch(() => {});
      p.reject(bad?.error || codedError('A mídia não chegou', 'track_timeout'));
    }
  }

  // -> [{ mid, trackName, track }] para o que veio e [{ trackName, error }] para o que não veio
  async pullNow(items) {
    const pc = this.pc;
    // O pedido anterior abriu a conexão e ela ainda está se formando: o Cloudflare recusa outro antes da hora.
    if (this.used && pc.connectionState !== 'connected') {
      try {
        await waitConnected(pc);
      } catch (err) {
        throw Object.assign(err, { broken: true });
      }
    }
    let res;
    try {
      res = await this.persist(() =>
        this.api.addTracks(this.sessionId, {
          tracks: items.map((item) => ({ location: 'remote', sessionId: item.sessionId, trackName: item.trackName })),
        }),
      );
    } catch (err) {
      // Sem saber se o Cloudflare aceitou, ele pode estar esperando uma resposta que nunca vai: recria.
      if (err.code === 'network' || err.code === 'upstream') err.broken = true;
      throw err;
    }
    const results = res.tracks || [];
    if (results.some((t) => !t.errorCode)) this.used = true;
    // Os ouvintes precisam existir antes do setRemoteDescription, que é quando o evento "track" chega.
    const arrivals = results
      .filter((t) => !t.errorCode)
      .map((t) =>
        this.waitTrack(t.mid).then(
          (track) => ({ mid: t.mid, trackName: t.trackName, track }),
          (error) => ({ mid: t.mid, trackName: t.trackName, error }),
        ),
      );
    if (res.requiresImmediateRenegotiation) {
      try {
        await pc.setRemoteDescription(res.sessionDescription);
        await pc.setLocalDescription(await pc.createAnswer());
      } catch (err) {
        // Sem a nossa resposta o Cloudflare fica esperando e a sessão trava: melhor recriar.
        throw codedError(err.message, 'invalid_session_description', { broken: true });
      }
      try {
        await this.persist(() => this.api.renegotiate(this.sessionId, { sessionDescription: { type: 'answer', sdp: pc.localDescription.sdp } }));
      } catch (err) {
        // Se a resposta não chegou ao Cloudflare, ele recusa tudo depois ("esperando uma resposta").
        throw Object.assign(err, { broken: true });
      }
      this.watchConnect(pc);
    }
    const got = await Promise.all(arrivals);
    results.forEach((t, i) => {
      if (t.errorCode) got.push({ trackName: t.trackName || items[i]?.trackName, error: codedError(t.errorDescription || t.errorCode, t.errorCode) });
    });
    return got;
  }

  // A faixa "chega" assim que a negociação acaba, mesmo que o caminho da mídia nunca se forme. Sem este vigia,
  // uma conexão que emperra no começo deixava a pessoa sem ouvir ninguém até recarregar a página.
  watchConnect(pc) {
    if (this.watched === pc) return;
    this.watched = pc;
    waitConnected(pc).catch((err) => {
      if (this.pc === pc) this.fail(Object.assign(err, { broken: true }));
    });
  }

  closeTracks(mids) {
    return this.enqueue(() => this.closeNow(mids));
  }

  waitTrack(mid) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.trackWaiters.delete(mid);
        reject(codedError('A mídia não chegou', 'track_timeout'));
      }, TRACK_TIMEOUT_MS);
      this.trackWaiters.set(mid, (track) => {
        clearTimeout(timer);
        resolve(track);
      });
    });
  }

  async closeNow(mids) {
    const pc = this.pc;
    if (!pc || !mids.length || this.closed) return;
    const tracks = mids.map((mid) => ({ mid }));
    if (this.role === 'receive') {
      // Quem recebe só pede para parar o encaminhamento; o Cloudflare continua
      // sendo o único que oferece nesta conexão.
      await this.api.closeTracks(this.sessionId, { tracks, force: true }).catch(() => {});
      return;
    }
    for (const t of pc.getTransceivers()) {
      if (mids.includes(t.mid)) t.stop();
    }
    // Não sobrou nada no ar (saiu da sala de voz, foi mutado…): em vez de negociar uma conexão vazia,
    // que o Chrome deixa sem BUNDLE e depois recusa a próxima oferta ("max-bundle configured but session
    // description has no BUNDLE group"), fecha esta e a próxima transmissão abre uma sessão nova.
    if (pc.getTransceivers().every((t) => t.direction === 'stopped' || t.currentDirection === 'stopped')) {
      await this.api.closeTracks(this.sessionId, { tracks, force: true }).catch(() => {});
      this.reset();
      return;
    }
    try {
      await pc.setLocalDescription(await pc.createOffer());
      const res = await this.api.closeTracks(this.sessionId, {
        tracks,
        sessionDescription: { type: 'offer', sdp: pc.localDescription.sdp },
        force: false,
      });
      await pc.setRemoteDescription(res.sessionDescription);
    } catch (err) {
      if (pc.signalingState === 'have-local-offer') await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
      await this.api.closeTracks(this.sessionId, { tracks, force: true }).catch(() => {});
      if (isBreaking(err)) throw err;
    }
  }
}
