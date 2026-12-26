// O microfone está ligado no app, mas ninguém ouve: o navegador espera a permissão, ela foi negada, o aparelho
// não abre ou só manda silêncio. Sem este aviso a pessoa aparecia "na call" e falava sozinha.

import { icon } from './icons.js';
import { ondePermitir, ondePermitirNoSistema, peloSistema } from './navegador.js';

// O que os outros leem na lista de pessoas.
export const SEM_MIC = {
  espera: 'sem microfone (falta permitir)',
  bloqueado: 'sem microfone (bloqueado)',
  sistema: 'sem microfone (bloqueado)',
  travou: 'sem microfone (não abriu)',
  mudo: 'microfone sem som',
};

// Chrome, Edge e Brave têm um botão próprio, <microphone>, que pede de novo até depois de um "Nunca permitir":
// o getUserMedia, depois de negado, falha na hora sem perguntar nada. (O <usermedia> pediria a câmera junto.)
const BOTAO_NATIVO = 'HTMLMicrophoneElement' in window;

// Por que o navegador não deu o microfone: 'bloqueado', 'sistema' ou null (outro problema: aparelho ocupado…).
export function motivoDoBloqueio(err) {
  if (err?.name !== 'NotAllowedError' && err?.name !== 'SecurityError') return null;
  return peloSistema(err) ? 'sistema' : 'bloqueado';
}

// O PermissionStatus do microfone, ou null onde o navegador não conta.
export async function permissaoDoMicrofone() {
  try {
    return await navigator.permissions.query({ name: 'microphone' });
  } catch {
    return null;
  }
}

function conteudo(motivo, aparelho) {
  if (motivo === 'espera') {
    return {
      titulo: 'Falta permitir o microfone',
      texto: 'Ninguém te ouve ainda: o navegador está esperando a sua resposta. No pedido que ele abriu, escolha "Permitir ao acessar o site".',
      permitir: true,
      depois: 'Não apareceu nenhum pedido? Recarregue a página e entre de novo.',
    };
  }
  if (motivo === 'bloqueado') {
    return {
      titulo: 'O microfone está bloqueado',
      texto: BOTAO_NATIVO ? 'Ninguém te ouve. Clique no botão e escolha a opção de permitir.' : `Ninguém te ouve. ${ondePermitir('o microfone')} Ele liga sozinho.`,
      permitir: true,
      depois: BOTAO_NATIVO ? `Não resolveu? ${ondePermitir('o microfone')} Ele liga sozinho.` : '',
    };
  }
  if (motivo === 'sistema') return { titulo: 'O sistema está bloqueando o microfone', texto: `Ninguém te ouve. ${ondePermitirNoSistema('Microfone')}`, tentar: true };
  if (motivo === 'travou') {
    return {
      titulo: 'O microfone não abriu',
      texto: 'O navegador tem permissão, mas o aparelho não respondeu. Feche outros programas que usam o microfone e tente de novo.',
      tentar: true,
      escolher: true,
      depois: 'Se continuar, feche todas as janelas do navegador e abra de novo.',
    };
  }
  return {
    titulo: 'Seu microfone está sem som',
    texto: `${aparelho ? `Estou usando "${aparelho}", e` : 'Ele está ligado, mas'} não chegou nada até agora. Fale alguma coisa: se este aviso não sumir, escolha outro microfone ou veja se ele está mudo no fone ou no sistema.`,
    escolher: true,
  };
}

function botao(texto, classe, aoClicar) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `btn small ${classe}`.trim();
  b.textContent = texto;
  b.addEventListener('click', aoClicar);
  return b;
}

// Preenche o quadro do aviso. Só chame quando o motivo muda: o navegador ignora cliques no botão dele
// logo depois que ele entra na página.
export function pintarAvisoDoMicrofone(el, motivo, { aparelho, tentar, escolher, fechar }) {
  const c = conteudo(motivo, aparelho);
  const p = (texto, classe = '') => Object.assign(document.createElement('p'), { textContent: texto, className: classe });
  const topo = document.createElement('div');
  topo.className = 'mic-aviso-topo';
  topo.innerHTML = `${icon('mic-off')}<strong></strong><button class="icon-btn sm" type="button" aria-label="Esconder" title="Esconder">${icon('x')}</button>`;
  topo.querySelector('strong').textContent = c.titulo;
  topo.querySelector('button').addEventListener('click', fechar);
  const acoes = document.createElement('div');
  acoes.className = 'mic-aviso-acoes';
  if (c.permitir) acoes.append(BOTAO_NATIVO ? document.createElement('microphone') : botao('Permitir microfone', '', tentar));
  if (c.tentar) acoes.append(botao('Tentar de novo', '', tentar));
  if (c.escolher) acoes.append(botao('Escolher outro microfone', c.tentar ? 'secondary' : '', escolher));
  el.replaceChildren(topo, p(c.texto), acoes, ...(c.depois ? [p(c.depois, 'depois')] : []));
}
