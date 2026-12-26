// Que navegador é este e se ele serve para as chamadas. A sala é feita e testada no Chrome e no Brave;
// nos outros aparece um aviso (dá para fechar) com o que muda e como abrir no recomendado.

import { icon } from './icons.js';

const ua = navigator.userAgent;
const brands = navigator.userAgentData?.brands || [];
const temMarca = (nome) => brands.some((b) => b.brand === nome);

const ANDROID = /Android/i.test(ua);
// O iPad se apresenta como Mac; o que entrega é a tela de toque.
const IOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const VERSAO_MINIMA = 111; // abaixo disso faltam recursos que a sala usa
const LEMBRAR_MS = 14 * 86_400_000;

// Abrir um link dentro de outro app usa um navegador capado, que quase nunca libera o microfone.
const DENTRO_DE = [
  [/Instagram/, 'Instagram'],
  [/FBAN|FBAV|FB_IAB/, 'Facebook'],
  [/WhatsApp\//, 'WhatsApp'],
  [/TikTok|musical_ly|BytedanceWebview/i, 'TikTok'],
  [/Discord/i, 'Discord'],
  [/Telegram/i, 'Telegram'],
  [/Twitter/, 'X'],
  [/Snapchat/, 'Snapchat'],
  [/LinkedInApp/, 'LinkedIn'],
  [/; wv\)/, ''],
];

function nome() {
  if (navigator.brave) return 'Brave';
  if (temMarca('Microsoft Edge') || /Edg(e|A|iOS)?\//.test(ua)) return 'Edge';
  if (temMarca('Opera') || temMarca('Opera GX') || /OPR\/|OPiOS\/|OPT\//.test(ua)) return 'Opera';
  if (/SamsungBrowser\//.test(ua)) return 'Samsung Internet';
  if (temMarca('Vivaldi') || /Vivaldi/.test(ua)) return 'Vivaldi';
  if (temMarca('Yandex') || /YaBrowser\//.test(ua)) return 'Yandex';
  if (temMarca('DuckDuckGo') || /DuckDuckGo|Ddg\//.test(ua)) return 'DuckDuckGo';
  if (/MiuiBrowser\//.test(ua)) return 'Mi Browser';
  if (/UCBrowser\//.test(ua)) return 'UC Browser';
  if (/HuaweiBrowser\//.test(ua)) return 'Huawei Browser';
  if (/Firefox\/|FxiOS\//.test(ua)) return 'Firefox';
  if (temMarca('Google Chrome') || /CriOS\//.test(ua)) return 'Chrome';
  if (brands.length) return 'Chromium';
  if (/Chrome\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'este navegador';
}

function dentroDe() {
  for (const [re, app] of DENTRO_DE) if (re.test(ua)) return app || 'outro aplicativo';
  return null;
}

const NO_LUGAR = {
  Edge: 'As chamadas funcionam aqui, mas a sala é testada no Chrome e no Brave. Se a voz falhar, abra por um deles.',
  Opera: 'A economia de bateria e o limite de memória do Opera podem cortar a chamada quando a aba fica de lado. No Chrome ou no Brave isso não acontece.',
  Firefox: 'A voz funciona, mas o Firefox não manda o som da tela que você compartilha. No Chrome ou no Brave vai tudo.',
  Safari: 'A voz funciona, mas compartilhar a tela pode sair sem som. No Chrome ou no Brave vai tudo.',
};

function avaliar() {
  const n = nome();
  const versao = Number(brands.find((b) => b.brand === 'Chromium')?.version || /Chrome\/(\d+)/.exec(ua)?.[1]) || 0;
  const chamadas = 'RTCPeerConnection' in window && !!navigator.mediaDevices?.getUserMedia;
  const base = { nome: n, versao, chamadas, nivel: 'bom', titulo: '', texto: '', links: [] };
  const recomendar = IOS ? ['copiar'] : ANDROID ? ['abrir', 'brave', 'copiar'] : ['chrome', 'brave', 'copiar'];

  const app = dentroDe();
  if (app) {
    const texto = IOS
      ? 'Toque nos três pontinhos e escolha "Abrir no Safari", ou copie o link e cole lá.'
      : 'Abra este mesmo link no Chrome ou no Brave para falar com o pessoal.';
    return { ...base, nivel: 'ruim', titulo: `Você abriu a sala por dentro do ${app}, onde a chamada não funciona`, texto, links: recomendar };
  }
  if (!chamadas) {
    if (!window.isSecureContext) {
      return { ...base, nivel: 'ruim', titulo: 'Este endereço não é seguro (sem https)', texto: 'O navegador só libera microfone e câmera em páginas https. Abra a sala pelo endereço oficial.' };
    }
    return { ...base, nivel: 'ruim', titulo: 'Este navegador não faz chamadas', texto: 'Dá para usar o chat e ver vídeos. Para falar, abra a sala no Chrome ou no Brave.', links: recomendar };
  }
  if (IOS) {
    return {
      ...base,
      nivel: 'aviso',
      titulo: 'No iPhone e no iPad a sala funciona com limites',
      texto: 'Todos os navegadores daqui usam o motor do Safari: a chamada pode pausar com a tela bloqueada e não dá para compartilhar a tela. Completa, só no computador ou no Android, com Chrome ou Brave.',
      links: ['copiar'],
    };
  }
  if (n === 'Chrome' || n === 'Brave' || n === 'Chromium') {
    if (!versao || versao >= VERSAO_MINIMA) return base;
    return {
      ...base,
      nivel: 'aviso',
      titulo: `Seu ${n} está desatualizado (versão ${versao})`,
      texto: ANDROID ? 'Atualize pela Play Store para a chamada não falhar.' : `Abra o menu do ${n}, vá em Ajuda e depois Sobre. Ele se atualiza sozinho; aí é só reiniciar.`,
    };
  }
  return {
    ...base,
    nivel: 'aviso',
    titulo: `Você está no ${n}. Prefira o Chrome ou o Brave`,
    texto: NO_LUGAR[n] || 'A sala não é testada neste navegador, e a voz ou a câmera podem falhar.',
    links: recomendar,
  };
}

export const navegador = avaliar();

// Aberta como app instalado, numa janela sem a barra de endereço. Em tela cheia o navegador deixa de dizer isso, então fica guardado.
let ehApp = false;
export const instalado = () => (ehApp ||= matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);

// O caminho até a permissão do site. oque: 'o microfone' ou 'a câmera'.
export function ondePermitir(oque) {
  // O app instalado usa as permissões do site, mas não tem o ícone ao lado do endereço para mudar.
  if (instalado()) return `Abra ${location.host} numa aba do ${navegador.nome}, clique no ícone à esquerda do endereço, permita ${oque} e volte para o app.`;
  return `Clique no ícone à esquerda do endereço e permita ${oque}.`;
}

// Às vezes quem nega é o Windows, o Mac ou o Android, e aí a permissão do site não adianta.
export const peloSistema = (err) => /system/i.test(err?.message || '');

// oque: 'Microfone' ou 'Câmera', como aparece nas configurações do sistema.
export function ondePermitirNoSistema(oque) {
  if (ANDROID) return `Nas configurações do celular, entre em Apps, escolha o navegador e permita ${oque} em Permissões.`;
  if (/Windows/.test(ua)) return `No Windows, abra Configurações, Privacidade e segurança, ${oque}, e ligue o acesso para aplicativos da área de trabalho.`;
  if (/Mac OS X/.test(ua)) return `No Mac, abra Ajustes do Sistema, Privacidade e Segurança, ${oque}, e ligue o navegador.`;
  return `Permita ${oque} para o navegador nas configurações do sistema.`;
}

const LINKS = {
  chrome: () => `<a class="btn small" href="https://www.google.com/chrome/" target="_blank" rel="noopener noreferrer">Baixar o Chrome</a>`,
  brave: () => `<a class="btn small secondary" href="https://brave.com/download/" target="_blank" rel="noopener noreferrer">Baixar o Brave</a>`,
  // No Android um link "intent" abre direto no Chrome; sem o Chrome instalado, leva para a loja.
  abrir: (link) => {
    const u = new URL(link);
    const intent = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;end`;
    return `<a class="btn small" href="${intent.replace(/"/g, '%22')}">Abrir no Chrome</a>`;
  },
  copiar: () => `<button class="btn small secondary" type="button" data-copiar>Copiar o link</button>`,
};

// O aviso, pronto para pôr na página. null quando não há o que avisar ou a pessoa já fechou.
// link: endereço a abrir no outro navegador (um convite, um passe de visita ou a própria sala).
export function avisoDoNavegador({ store, link, copiar }) {
  const { nivel, titulo, texto, links } = navegador;
  if (nivel === 'bom') return null;
  const grave = nivel === 'ruim';
  const chave = `navAviso:${navegador.nome}`;
  if (!grave && Date.now() - store.get(chave, 0) < LEMBRAR_MS) return null;
  const el = document.createElement('div');
  el.className = `nav-aviso${grave ? ' grave' : ''}`;
  el.setAttribute('role', 'note');
  el.innerHTML = `${icon('info')}<p><strong></strong><span></span></p>${grave ? '<span></span>' : `<button class="icon-btn sm" type="button" data-fechar aria-label="Fechar aviso" title="Fechar">${icon('x')}</button>`}${links.length ? `<div class="nav-links">${links.map((l) => LINKS[l](link())).join('')}</div>` : ''}`;
  el.querySelector('strong').textContent = `${titulo}.`;
  el.querySelector('p span').textContent = texto;
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-copiar]')) copiar(link());
    if (!e.target.closest('[data-fechar]')) return;
    store.set(chave, Date.now());
    for (const outro of document.querySelectorAll('.nav-aviso:not(.grave)')) outro.remove();
  });
  return el;
}
