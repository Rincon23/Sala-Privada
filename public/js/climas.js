// Os climas da casa. Cada um muda a luz da sala em 3D e as cores do app inteiro.
// Dentro de uma sala de voz o clima é de todos (quem troca, troca para todo mundo); sem ninguém
// ter escolhido, a casa segue o relógio: manhã, fim de tarde e abajur à noite.
//
// cena: cores em luz linear (podem passar de 1). css: as variáveis de public/app.css.

export const CLIMAS = {
  abajur: {
    nome: 'Abajur',
    resumo: 'Noite, luz baixa',
    icone: 'lamp',
    som: 'grilos',
    css: {
      bg: '#0e1620', 'bg-2': '#131d29', panel: '#192635', 'panel-2': '#213143', 'panel-3': '#2f435a', border: '#26374a',
      text: '#f3ede0', muted: '#a6b3c3', faint: '#7c8b9d', accent: '#ffc04a', 'accent-hover': '#ffd07a', 'on-accent': '#2b1a00',
      danger: '#ff7466', ok: '#6edc9c', luz: '#ffb84a',
    },
    cena: {
      solDir: [-0.55, 0.5, -0.7], sol: [0.11, 0.16, 0.3], ceuAlto: [0.01, 0.02, 0.06], ceuBaixo: [0.05, 0.075, 0.16],
      ambAlto: [0.06, 0.075, 0.12], ambBaixo: [0.045, 0.035, 0.035], abajur: [1, 0.6, 0.26], abajurF: 1, gente: 1, tv: 1, chuva: 0, festa: 0, noite: 1, expo: 1.3,
    },
  },
  cinema: {
    nome: 'Cinema',
    resumo: 'Tudo apagado, só a TV',
    icone: 'film',
    som: null,
    css: {
      bg: '#120b0d', 'bg-2': '#190f12', panel: '#241619', 'panel-2': '#301d21', 'panel-3': '#46292f', border: '#382227',
      text: '#f7ebe6', muted: '#bba09f', faint: '#937876', accent: '#ff6a5c', 'accent-hover': '#ff8a7e', 'on-accent': '#2a0500',
      danger: '#ff8080', ok: '#7fd6a0', luz: '#ff6a5c',
    },
    cena: {
      solDir: [-0.55, 0.5, -0.7], sol: [0.02, 0.025, 0.05], ceuAlto: [0.004, 0.005, 0.014], ceuBaixo: [0.014, 0.014, 0.03],
      ambAlto: [0.022, 0.018, 0.026], ambBaixo: [0.02, 0.012, 0.014], abajur: [1, 0.22, 0.12], abajurF: 0.13, gente: 0.75, tv: 1.7, chuva: 0, festa: 0, noite: 1, expo: 1.35,
    },
  },
  chuva: {
    nome: 'Chuva',
    resumo: 'Cinza lá fora, quente aqui',
    icone: 'rain',
    som: 'chuva',
    css: {
      bg: '#111a1d', 'bg-2': '#162326', panel: '#1d2d31', 'panel-2': '#263a3f', 'panel-3': '#365056', border: '#2b4046',
      text: '#e8f0ef', muted: '#a3b9ba', faint: '#789194', accent: '#83dcd2', 'accent-hover': '#a5e9e1', 'on-accent': '#04231f',
      danger: '#ff7d74', ok: '#7fdba6', luz: '#9fd8dc',
    },
    cena: {
      solDir: [-0.55, 0.5, -0.7], sol: [0, 0, 0], ceuAlto: [0.1, 0.13, 0.17], ceuBaixo: [0.24, 0.29, 0.33],
      ambAlto: [0.15, 0.185, 0.22], ambBaixo: [0.07, 0.07, 0.075], abajur: [1, 0.6, 0.28], abajurF: 0.62, gente: 0.9, tv: 1, chuva: 1, festa: 0, noite: 0.35, expo: 1.2,
    },
  },
  tarde: {
    nome: 'Fim de tarde',
    resumo: 'Sol baixo entrando',
    icone: 'sunset',
    som: 'passaros',
    css: {
      bg: '#21131c', 'bg-2': '#2a1924', panel: '#36212e', 'panel-2': '#452b39', 'panel-3': '#5f3c4c', border: '#4b303e',
      text: '#fff0e2', muted: '#d6b2a6', faint: '#ab8983', accent: '#ff9150', 'accent-hover': '#ffab78', 'on-accent': '#2e1000',
      danger: '#ff7a86', ok: '#8fd9a0', luz: '#ff9150',
    },
    cena: {
      solDir: [-0.5, 0.34, -0.78], sol: [5.4, 2.1, 0.6], ceuAlto: [0.3, 0.16, 0.3], ceuBaixo: [1.7, 0.6, 0.2],
      ambAlto: [0.2, 0.125, 0.15], ambBaixo: [0.13, 0.075, 0.055], abajur: [1, 0.55, 0.22], abajurF: 0.3, gente: 0.7, tv: 0.9, chuva: 0, festa: 0, noite: 0, expo: 1.1,
    },
  },
  manha: {
    nome: 'Manhã',
    resumo: 'Claro, janela aberta',
    icone: 'sun',
    som: 'passaros',
    claro: true,
    css: {
      bg: '#dfe8ee', 'bg-2': '#eef3f7', panel: '#ffffff', 'panel-2': '#e6edf3', 'panel-3': '#d2dde6', border: '#cbd7e1',
      text: '#13273a', muted: '#4b6074', faint: '#64788b', accent: '#1c56cf', 'accent-hover': '#1748b0', 'on-accent': '#ffffff',
      danger: '#c42f2f', ok: '#157a4c', luz: '#ffd27a',
    },
    cena: {
      solDir: [-0.55, 0.6, -0.62], sol: [5.4, 4.7, 3.7], ceuAlto: [0.24, 0.5, 0.95], ceuBaixo: [0.85, 0.95, 1.05],
      ambAlto: [1.0, 1.02, 1.05], ambBaixo: [0.74, 0.64, 0.54], abajur: [1, 0.7, 0.4], abajurF: 0, gente: 0.28, tv: 0.7, chuva: 0, festa: 0, noite: 0, expo: 1.12,
    },
  },
  festa: {
    nome: 'Festa',
    resumo: 'Globo girando',
    icone: 'disco',
    som: null,
    css: {
      bg: '#130a24', 'bg-2': '#1a0f31', panel: '#251544', 'panel-2': '#321e5b', 'panel-3': '#482c80', border: '#38235f',
      text: '#f8f1ff', muted: '#bda9e0', faint: '#9581bb', accent: '#c9f53f', 'accent-hover': '#dafa78', 'on-accent': '#1d2700',
      danger: '#ff6f9f', ok: '#5fe3c0', luz: '#ff5cc0',
    },
    cena: {
      solDir: [-0.55, 0.5, -0.7], sol: [0.05, 0.03, 0.16], ceuAlto: [0.02, 0.008, 0.06], ceuBaixo: [0.1, 0.03, 0.17],
      ambAlto: [0.075, 0.03, 0.14], ambBaixo: [0.05, 0.02, 0.06], abajur: [1, 0.16, 0.6], abajurF: 0.5, gente: 1.5, tv: 1.2, chuva: 0, festa: 1, noite: 1, expo: 1.35,
    },
  },
};

export function climaDaHora(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 6 && h < 16.5) return 'manha';
  if (h >= 16.5 && h < 18.75) return 'tarde';
  return 'abajur';
}

// Passa as cores do clima para o app. As variáveis têm @property no CSS, então a troca é gradual.
export function pintarCasa(id) {
  const c = CLIMAS[id] || CLIMAS.abajur;
  const raiz = document.documentElement;
  for (const [nome, cor] of Object.entries(c.css)) raiz.style.setProperty(`--${nome}`, cor);
  raiz.style.colorScheme = c.claro ? 'light' : 'dark';
  raiz.dataset.clima = id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c.css.bg);
}

// Mistura dois climas da cena (a luz muda aos poucos, não de estalo).
export function misturar(a, b, t) {
  const out = {};
  for (const [k, v] of Object.entries(b)) out[k] = Array.isArray(v) ? v.map((x, i) => a[k][i] + (x - a[k][i]) * t) : a[k] + (v - a[k]) * t;
  return out;
}
