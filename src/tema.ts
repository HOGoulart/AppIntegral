/**
 * Temas de cores. Cada tema tem uma versão clara e uma escura; o modo pode seguir o celular
 * (automático) ou ficar fixo. A escolha fica guardada só neste aparelho (localStorage).
 */

export type Modo = 'auto' | 'claro' | 'escuro';
export type Preferencia = { tema: string; modo: Modo };

type Paleta = {
  fundo: string;
  superficie: string;
  texto: string;
  suave: string;
  borda: string;
  primaria: string;
  'primaria-texto': string;
  feriado: string;
};
export type Tema = { id: string; nome: string; descricao: string; claro: Paleta; escuro: Paleta };

// Cores de significado (prova, correção…) iguais em todos os temas, para não confundir.
const STATUS_CLARO = { perigo: '#c62828', aviso: '#9a6700', prova: '#d1453b', correcao: '#7c5cc4', revisao: '#2f855a', pendente: '#b45f06', 'pendente-texto': '#ffffff' };
const STATUS_ESCURO = { perigo: '#ff6b6b', aviso: '#e3b341', prova: '#f0685e', correcao: '#9b7fe0', revisao: '#48a874', pendente: '#f0a040', 'pendente-texto': '#1f1405' };

export const TEMAS: Tema[] = [
  {
    id: 'azul',
    nome: 'Azul',
    descricao: 'O padrão',
    claro: { fundo: '#f6f7f9', superficie: '#ffffff', texto: '#1c2430', suave: '#5d6878', borda: '#dde1e7', primaria: '#1f5fbf', 'primaria-texto': '#ffffff', feriado: '#e6e8ec' },
    escuro: { fundo: '#12161c', superficie: '#1b2129', texto: '#e7ebf0', suave: '#9aa5b4', borda: '#2c3540', primaria: '#5b9bff', 'primaria-texto': '#0b1220', feriado: '#2a313b' },
  },
  {
    id: 'integral',
    nome: 'Integral',
    descricao: 'Preto e amarelo',
    claro: { fundo: '#f6f5f2', superficie: '#ffffff', texto: '#1c1c1c', suave: '#626262', borda: '#e0ded9', primaria: '#1c1c1c', 'primaria-texto': '#f5c400', feriado: '#eceae5' },
    escuro: { fundo: '#121212', superficie: '#1d1d1d', texto: '#f2f2f2', suave: '#a6a6a6', borda: '#333333', primaria: '#f5c400', 'primaria-texto': '#1c1c1c', feriado: '#2b2b2b' },
  },
  {
    id: 'verde',
    nome: 'Verde',
    descricao: 'Calmo e natural',
    claro: { fundo: '#f3f7f4', superficie: '#ffffff', texto: '#1a2a22', suave: '#56695e', borda: '#d6e2da', primaria: '#2e7d4f', 'primaria-texto': '#ffffff', feriado: '#e3ebe5' },
    escuro: { fundo: '#101814', superficie: '#18231d', texto: '#e4efe8', suave: '#93a89b', borda: '#2a3a31', primaria: '#5cc489', 'primaria-texto': '#0b1a12', feriado: '#24312a' },
  },
  {
    id: 'oceano',
    nome: 'Oceano',
    descricao: 'Azul-esverdeado',
    claro: { fundo: '#f2f7f8', superficie: '#ffffff', texto: '#14282c', suave: '#557075', borda: '#d4e3e6', primaria: '#0e7c86', 'primaria-texto': '#ffffff', feriado: '#e1ecee' },
    escuro: { fundo: '#0e1719', superficie: '#152226', texto: '#e2eff1', suave: '#8fa9ad', borda: '#26383c', primaria: '#4cc3cf', 'primaria-texto': '#062024', feriado: '#203034' },
  },
  {
    id: 'lavanda',
    nome: 'Lavanda',
    descricao: 'Roxo suave',
    claro: { fundo: '#f6f4fb', superficie: '#ffffff', texto: '#241f33', suave: '#655d7a', borda: '#e0dbec', primaria: '#6a4fc2', 'primaria-texto': '#ffffff', feriado: '#ebe7f3' },
    escuro: { fundo: '#15121d', superficie: '#1e1a29', texto: '#ece8f5', suave: '#a59cbb', borda: '#322c42', primaria: '#a58cff', 'primaria-texto': '#160f2b', feriado: '#2b2638' },
  },
  {
    id: 'papel',
    nome: 'Papel',
    descricao: 'Tons quentes, bom para ler',
    claro: { fundo: '#f4ecdf', superficie: '#fbf6ee', texto: '#3b2f23', suave: '#7a6a58', borda: '#e2d5c2', primaria: '#a0522d', 'primaria-texto': '#ffffff', feriado: '#e9dfcf' },
    escuro: { fundo: '#1c1814', superficie: '#26201a', texto: '#eee3d3', suave: '#b0a08b', borda: '#3a3128', primaria: '#e09a6a', 'primaria-texto': '#24160c', feriado: '#342c24' },
  },
];

const CHAVE_PREF = 'tema';
const CHAVE_APLICADO = 'tema-aplicado'; // lido pelo script do index.html, para abrir já com as cores certas
const PADRAO: Preferencia = { tema: 'azul', modo: 'auto' };
const escuroDoSistema = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;

export function lerPreferencia(): Preferencia {
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE_PREF) ?? 'null');
    if (p && TEMAS.some((t) => t.id === p.tema) && ['auto', 'claro', 'escuro'].includes(p.modo)) return p;
  } catch {
    /* usa o padrão */
  }
  return PADRAO;
}

export function ehEscuro(modo: Modo): boolean {
  return modo === 'escuro' || (modo === 'auto' && escuroDoSistema());
}

export function paletaDe(id: string, escuro: boolean): Paleta {
  const tema = TEMAS.find((t) => t.id === id) ?? TEMAS[0];
  return escuro ? tema.escuro : tema.claro;
}

export function aplicarTema(pref: Preferencia = lerPreferencia()): void {
  const escuro = ehEscuro(pref.modo);
  const cores = { ...(escuro ? STATUS_ESCURO : STATUS_CLARO), ...paletaDe(pref.tema, escuro) };
  const vars: Record<string, string> = { 'color-scheme': escuro ? 'dark' : 'light' };
  for (const [nome, valor] of Object.entries(cores)) vars[`--${nome}`] = valor;

  const estilo = document.documentElement.style;
  for (const [k, v] of Object.entries(vars)) estilo.setProperty(k, v);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cores.fundo);
  try {
    localStorage.setItem(CHAVE_APLICADO, JSON.stringify(vars));
  } catch {
    /* sem armazenamento: só não lembra na próxima abertura */
  }
}

export function salvarPreferencia(pref: Preferencia): void {
  try {
    localStorage.setItem(CHAVE_PREF, JSON.stringify(pref));
  } catch {
    /* segue aplicando mesmo sem salvar */
  }
  aplicarTema(pref);
}

export function apagarPreferencia(): void {
  try {
    localStorage.removeItem(CHAVE_PREF);
    localStorage.removeItem(CHAVE_APLICADO);
  } catch {
    /* nada a fazer */
  }
  aplicarTema(PADRAO);
}

/** Aplica o tema salvo e acompanha a troca claro/escuro do celular (modo automático). */
export function iniciarTema(): void {
  aplicarTema();
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (lerPreferencia().modo === 'auto') aplicarTema();
  });
}
