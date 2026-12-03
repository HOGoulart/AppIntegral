import type { Aula, DiaSemAula, TipoAula } from '../modelo/tipos';

/** Célula como vem do SheetJS com raw: true (datas como número serial do Excel). */
export type Celula = string | number | boolean | Date | null | undefined;

export type Campo =
  | 'numero'
  | 'data'
  | 'competencia'
  | 'habilidade'
  | 'tema'
  | 'objetos'
  | 'procedimentos'
  | 'metodologias'
  | 'ajustes'
  | 'trimestre';

export type InfoTitulo = { titulo: string; disciplina?: string; professor?: string; turma?: string };

export type ResultadoImportacao = {
  aulas: Aula[];
  diasSemAula: DiaSemAula[];
  info: InfoTitulo & { ano: number; inicio?: string; fim?: string };
  resumo: {
    totalAulas: number;
    primeiraAula?: string;
    ultimaAula?: string;
    linhasIgnoradas: number;
    avisos: string[];
  };
};

export class ErroImportacao extends Error {}

// ---------- utilidades de texto ----------

export function normalizar(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function texto(c: Celula): string {
  if (c == null) return '';
  return String(c).replace(/\r\n/g, '\n').trim();
}

// ---------- cabeçalho e mapeamento ----------

/** Qual linha é o cabeçalho e qual coluna (índice) guarda cada campo. */
export type Mapeamento = { linhaCabecalho: number; colunas: Partial<Record<Campo, number>> };

export const CAMPOS: { campo: Campo; rotulo: string; obrigatorio?: boolean }[] = [
  { campo: 'data', rotulo: 'Data da aula', obrigatorio: true },
  { campo: 'tema', rotulo: 'Tema / unidade', obrigatorio: true },
  { campo: 'objetos', rotulo: 'Objetos do conhecimento / conteúdo' },
  { campo: 'metodologias', rotulo: 'Metodologia' },
  { campo: 'procedimentos', rotulo: 'Procedimentos / atividades' },
  { campo: 'competencia', rotulo: 'Competência' },
  { campo: 'habilidade', rotulo: 'Habilidade' },
  { campo: 'numero', rotulo: 'Nº da aula' },
  { campo: 'trimestre', rotulo: 'Trimestre' },
  { campo: 'ajustes', rotulo: 'Ajustes / observações' },
];

/** Reconhece o campo pelo texto do cabeçalho (modelo Integral e nomes parecidos). */
export function campoDoCabecalho(cab: string): Campo | undefined {
  const n = normalizar(cab).replace(/[:.]$/, '');
  if (!n) return undefined;
  if (/^(aulas?|n|no|nº|n°|numero)( da aula)?$/.test(n)) return 'numero';
  if (n.startsWith('cronograma') || /^(data|dia|datas)\b/.test(n)) return 'data';
  if (n.startsWith('competencia')) return 'competencia';
  if (n.startsWith('habilidade')) return 'habilidade';
  if (/^(tema|unidade|assunto|titulo|capitulo)/.test(n)) return 'tema';
  if (/^(objeto|conteudo)/.test(n)) return 'objetos';
  if (/^(procedimento|atividade)/.test(n)) return 'procedimentos';
  if (/^(metodologia|estrategia)/.test(n)) return 'metodologias';
  if (/^(ajuste|observac|obs\b)/.test(n)) return 'ajustes';
  if (n === 'tri' || n.startsWith('trimestre')) return 'trimestre';
  return undefined;
}

/** Linha de cabeçalho do modelo Integral: tem "Cronograma" e "Tema". */
export function acharCabecalho(linhas: Celula[][], limite = 30): number {
  for (let i = 0; i < Math.min(linhas.length, limite); i++) {
    const ns = (linhas[i] ?? []).map(normalizar);
    if (ns.some((c) => c.startsWith('cronograma')) && ns.some((c) => c.startsWith('tema'))) return i;
  }
  return -1;
}

export function mapearColunas(cab: Celula[]): Partial<Record<Campo, number>> {
  const mapa: Partial<Record<Campo, number>> = {};
  (cab ?? []).forEach((c, i) => {
    const campo = campoDoCabecalho(texto(c));
    if (campo && mapa[campo] === undefined) mapa[campo] = i;
  });
  return mapa;
}

/** Mapeamento automático do modelo Integral, ou undefined se a planilha for de outro modelo. */
export function detectarIntegral(linhas: Celula[][]): Mapeamento | undefined {
  const i = acharCabecalho(linhas);
  if (i < 0) return undefined;
  const colunas = mapearColunas(linhas[i]);
  return colunas.data !== undefined && colunas.tema !== undefined ? { linhaCabecalho: i, colunas } : undefined;
}

/**
 * Palpite de cabeçalho para planilhas de outros modelos: a linha (entre as primeiras 20)
 * que mais reconhece campos; no empate, a que tem mais células de texto.
 */
export function sugerirCabecalho(linhas: Celula[][]): number {
  let melhor = 0;
  let nota = -1;
  for (let i = 0; i < Math.min(linhas.length, 20); i++) {
    const l = linhas[i] ?? [];
    const textos = l.filter((c) => typeof c === 'string' && c.trim() && !/^\d/.test(c.trim())).length;
    const n = Object.keys(mapearColunas(l)).length * 100 + textos;
    if (textos >= 2 && n > nota) [melhor, nota] = [i, n];
  }
  return melhor;
}

/** Converte o mapeamento em nomes de cabeçalho (para salvar na turma e reaproveitar na reimportação). */
export function nomesDoMapeamento(linhas: Celula[][], m: Mapeamento): Record<string, string> {
  const cab = linhas[m.linhaCabecalho] ?? [];
  const nomes: Record<string, string> = {};
  for (const [campo, i] of Object.entries(m.colunas)) if (i !== undefined && texto(cab[i])) nomes[campo] = texto(cab[i]);
  return nomes;
}

/** Reencontra um mapeamento salvo (por nome de cabeçalho) numa planilha, mesmo com colunas em outra ordem. */
export function mapeamentoPorNomes(linhas: Celula[][], nomes: Record<string, string>): Mapeamento | undefined {
  const pares = Object.entries(nomes).map(([campo, nome]) => [campo as Campo, normalizar(nome)] as const);
  if (!pares.some(([c]) => c === 'data') || !pares.some(([c]) => c === 'tema')) return undefined;
  for (let i = 0; i < Math.min(linhas.length, 30); i++) {
    const ns = (linhas[i] ?? []).map(normalizar);
    const colunas: Partial<Record<Campo, number>> = {};
    if (pares.every(([campo, nome]) => (colunas[campo] = ns.indexOf(nome)) >= 0)) return { linhaCabecalho: i, colunas };
  }
  return undefined;
}

/** Índice de coluna → letra (0 → A, 26 → AA). */
export function letraColuna(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// ---------- datas ----------

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (a: number, m: number, d: number) => `${a}-${pad(m)}-${pad(d)}`;

function dataValida(a: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Converte o número serial do Excel (sistema 1900) para ISO, sem depender do fuso. */
export function serialParaIso(serial: number): string {
  const ms = Math.round((Math.floor(serial) - 25569) * 86400000);
  const d = new Date(ms);
  return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Lê a data de uma célula: número serial, Date, "03/02/2027", "03/02 quarta-feira", "2027-02-03".
 * Retorna ISO ou undefined.
 */
export function lerData(c: Celula, anoPadrao: number): string | undefined {
  if (c == null || c === '') return undefined;
  if (typeof c === 'number') return c > 20000 && c < 80000 ? serialParaIso(c) : undefined;
  if (c instanceof Date) {
    if (isNaN(c.getTime())) return undefined;
    // SheetJS cria a data no fuso local; arredonda para o dia mais próximo.
    const d = new Date(c.getTime() + 12 * 3600000);
    return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  const s = String(c).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const [a, mes, d] = [+m[1], +m[2], +m[3]];
    return dataValida(a, mes, d) ? iso(a, mes, d) : undefined;
  }
  m = s.match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{2,4}))?(?!\d)/);
  if (m) {
    const d = +m[1];
    const mes = +m[2];
    let a = m[3] ? +m[3] : anoPadrao;
    if (a < 100) a += 2000;
    return dataValida(a, mes, d) ? iso(a, mes, d) : undefined;
  }
  return undefined;
}

// ---------- título ----------

export function lerTitulo(titulo: string): InfoTitulo {
  const info: InfoTitulo = { titulo };
  const chaves = ['DISCIPLINA', 'PROFESSORA?', 'TURMA'] as const;
  const campos = ['disciplina', 'professor', 'turma'] as const;
  chaves.forEach((chave, i) => {
    const re = new RegExp(
      `${chave}\\s*:?\\s*(.*?)\\s*(?:[-–—|]\\s*(?=DISCIPLINA|PROFESSOR|TURMA)|$)`,
      'i',
    );
    const m = titulo.match(re);
    const valor = m?.[1].replace(/[\s\-–—|:]+$/, '').trim();
    if (valor) info[campos[i]] = valor;
  });
  return info;
}

// ---------- tipo da aula ----------

function tipoPeloTexto(n: string): TipoAula | undefined {
  if (n.startsWith('correcao')) return 'correcao';
  if (n.startsWith('revisao')) return 'revisao';
  if (/^\d+\s*[ªao°]?\s*reavaliacao/.test(n) || /reavaliacao\s*[–—-]/.test(n) || n.startsWith('reavaliacao'))
    return 'reavaliacao';
  if (/^\d+\s*[ªao°]?\s*avaliacao/.test(n) || n.startsWith('avaliacao')) return 'avaliacao';
  return undefined;
}

/**
 * Tipo da aula. Olha primeiro o tema; algumas planilhas (ex.: 9º ano) deixam no tema só "Tema 1 e 2"
 * e escrevem "1ª Avaliação" nos objetos do conhecimento, e a correção só aparece na metodologia
 * ("Corrigir a 1ª avaliação…").
 */
export function inferirTipo(tema: string, objetos = '', metodologias = ''): TipoAula {
  const pelaColuna = tipoPeloTexto(normalizar(tema)) ?? tipoPeloTexto(normalizar(objetos));
  if (pelaColuna) return pelaColuna;
  if (/^corrigir (a|as) \d+\s*[ªao°]?\s*(re)?avaliac/.test(normalizar(metodologias))) return 'correcao';
  return 'aula';
}

function lerTrimestre(c: Celula): 1 | 2 | 3 | undefined {
  const m = texto(c).match(/[123]/);
  return m ? (+m[0] as 1 | 2 | 3) : undefined;
}

function lerNumero(c: Celula): number | undefined {
  if (typeof c === 'number' && Number.isFinite(c)) return c;
  const m = texto(c).match(/^\d+$/);
  return m ? +m[0] : undefined;
}

const FIM_DE_SEMANA = /^(sabado|domingo)\b/;

// ---------- parser principal ----------

/** Planilha no modelo Integral (cabeçalho detectado automaticamente). */
export function parsePlanilhaIntegral(
  linhas: Celula[][],
  opcoes: { planejamentoId: string; anoPadrao?: number },
): ResultadoImportacao {
  const mapeamento = detectarIntegral(linhas);
  if (!mapeamento)
    throw new ErroImportacao(
      'Não encontrei a linha de cabeçalho com "Cronograma" e "Tema". Esta planilha não segue o modelo Integral.',
    );
  return parsePlanilha(linhas, { ...opcoes, mapeamento });
}

const SEM_AULA = /^(feriado|recesso|ferias|sem aula|nao (havera|ha) aula|ponto facultativo|conselho de classe)/;

/** Lê as aulas de qualquer planilha, dado o mapeamento de colunas. */
export function parsePlanilha(
  linhas: Celula[][],
  opcoes: { planejamentoId: string; mapeamento: Mapeamento; anoPadrao?: number },
): ResultadoImportacao {
  const iCab = opcoes.mapeamento.linhaCabecalho;
  const col = opcoes.mapeamento.colunas;
  if (col.data === undefined || col.tema === undefined)
    throw new ErroImportacao('Indique as colunas da data e do tema.');

  // Título e datas de início/fim nas linhas acima do cabeçalho.
  const acima = linhas.slice(0, iCab);
  const titulo =
    acima
      .flat()
      .map(texto)
      .find((t) => /planejamento|disciplina|professor|turma/i.test(t)) ?? '';
  const datasAcima: string[] = [];
  for (const l of acima)
    for (const c of l ?? []) {
      if (typeof c === 'string' && !/\d/.test(c)) continue;
      const d = lerData(c, 0);
      if (d && !d.startsWith('0')) datasAcima.push(d);
    }
  // Ano para datas sem ano ("03/02"): o das datas acima do cabeçalho; senão, o primeiro ano completo da coluna de datas.
  const anoDaColuna = () => {
    for (const l of linhas.slice(iCab + 1)) {
      const d = lerData((l ?? [])[col.data!], 0);
      if (d && !d.startsWith('0')) return +d.slice(0, 4);
    }
    return undefined;
  };
  const ano = datasAcima.length
    ? +datasAcima[0].slice(0, 4)
    : (anoDaColuna() ?? opcoes.anoPadrao ?? new Date().getFullYear());

  const aulas: Aula[] = [];
  const diasSemAula = new Map<string, DiaSemAula>();
  const avisos: string[] = [];
  let ignoradas = 0;
  const ordemPorDia = new Map<string, number>();
  const pega = (l: Celula[], campo: Campo) => (col[campo] === undefined ? '' : texto(l[col[campo]!]));

  for (let i = iCab + 1; i < linhas.length; i++) {
    const l = linhas[i] ?? [];
    const nLinha = i + 1;
    if (l.every((c) => texto(c) === '')) continue; // linha vazia: nem conta

    const celData = l[col.data];
    const textoData = normalizar(celData);
    if (FIM_DE_SEMANA.test(textoData)) continue;

    const tema = pega(l, 'tema');
    const competencia = pega(l, 'competencia');
    const data = lerData(celData, ano);

    if (!data) {
      // Linha com conteúdo mas sem data: avisa só se parece uma aula.
      if (tema || lerNumero(l[col.numero ?? -1]) !== undefined) {
        avisos.push(`Linha ${nLinha}: data não reconhecida ("${texto(celData)}").`);
      }
      ignoradas++;
      continue;
    }

    // Outros modelos costumam escrever o feriado na própria coluna do tema.
    if (tema && SEM_AULA.test(normalizar(tema)) && !pega(l, 'objetos')) {
      if (!diasSemAula.has(data)) diasSemAula.set(data, { planejamentoId: opcoes.planejamentoId, data, rotulo: tema });
      continue;
    }

    if (!tema) {
      if (competencia) {
        if (!diasSemAula.has(data)) diasSemAula.set(data, { planejamentoId: opcoes.planejamentoId, data, rotulo: competencia });
      } else {
        ignoradas++;
      }
      continue;
    }

    const ordem = (ordemPorDia.get(data) ?? 0) + 1;
    ordemPorDia.set(data, ordem);
    const ajustes = pega(l, 'ajustes');
    aulas.push({
      id: `${opcoes.planejamentoId}-${aulas.length + 1}`,
      planejamentoId: opcoes.planejamentoId,
      sequencia: aulas.length + 1,
      data,
      ordemNoDia: ordem,
      numero: col.numero === undefined ? undefined : lerNumero(l[col.numero]),
      trimestre: col.trimestre === undefined ? undefined : lerTrimestre(l[col.trimestre]),
      tema,
      objetos: pega(l, 'objetos'),
      procedimentos: pega(l, 'procedimentos'),
      metodologias: pega(l, 'metodologias'),
      competencia,
      habilidade: pega(l, 'habilidade'),
      ...(ajustes ? { ajustes } : {}),
      tipo: inferirTipo(tema, pega(l, 'objetos'), pega(l, 'metodologias')),
    });
  }

  // Avisos de consistência.
  for (const a of aulas) {
    if (diasSemAula.has(a.data)) avisos.push(`${a.data}: há aula e também "${diasSemAula.get(a.data)!.rotulo}".`);
  }
  const ordenadas = [...aulas].sort((a, b) => a.data.localeCompare(b.data));
  if (ordenadas.some((a, i) => a !== aulas[i])) avisos.push('As datas não estão em ordem crescente na planilha.');

  return {
    aulas,
    diasSemAula: [...diasSemAula.values()],
    info: { ...lerTitulo(titulo), ano, inicio: datasAcima[0], fim: datasAcima[1] },
    resumo: {
      totalAulas: aulas.length,
      primeiraAula: ordenadas[0]?.data,
      ultimaAula: ordenadas.at(-1)?.data,
      linhasIgnoradas: ignoradas,
      avisos,
    },
  };
}
