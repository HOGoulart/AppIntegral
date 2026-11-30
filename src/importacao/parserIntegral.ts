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

// ---------- cabeçalho ----------

/** Reconhece o campo de um cabeçalho do modelo Integral (ou parecido). */
export function campoDoCabecalho(cab: string): Campo | undefined {
  const n = normalizar(cab);
  if (!n) return undefined;
  if (n.startsWith('aula')) return 'numero';
  if (n.startsWith('cronograma') || n === 'data' || n === 'dia') return 'data';
  if (n.startsWith('competencia')) return 'competencia';
  if (n.startsWith('habilidade')) return 'habilidade';
  if (n.startsWith('tema') || n.startsWith('unidade')) return 'tema';
  if (n.startsWith('objeto')) return 'objetos';
  if (n.startsWith('procedimento')) return 'procedimentos';
  if (n.startsWith('metodologia')) return 'metodologias';
  if (n.startsWith('ajuste')) return 'ajustes';
  if (n === 'tri' || n.startsWith('trimestre')) return 'trimestre';
  return undefined;
}

export function acharCabecalho(linhas: Celula[][], limite = 30): number {
  for (let i = 0; i < Math.min(linhas.length, limite); i++) {
    const ns = (linhas[i] ?? []).map(normalizar);
    if (ns.some((c) => c.startsWith('cronograma')) && ns.some((c) => c.startsWith('tema'))) return i;
  }
  return -1;
}

function mapearColunas(cab: Celula[]): Partial<Record<Campo, number>> {
  const mapa: Partial<Record<Campo, number>> = {};
  cab.forEach((c, i) => {
    const campo = campoDoCabecalho(texto(c));
    if (campo && mapa[campo] === undefined) mapa[campo] = i;
  });
  return mapa;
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

export function inferirTipo(tema: string): TipoAula {
  const n = normalizar(tema);
  if (n.startsWith('correcao')) return 'correcao';
  if (n.startsWith('revisao')) return 'revisao';
  if (/^\d+\s*[ªao°]?\s*reavaliacao/.test(n) || /reavaliacao\s*[–—-]/.test(n) || n.startsWith('reavaliacao'))
    return 'reavaliacao';
  if (/^\d+\s*[ªao°]?\s*avaliacao/.test(n) || n.startsWith('avaliacao')) return 'avaliacao';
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

export function parsePlanilhaIntegral(
  linhas: Celula[][],
  opcoes: { turmaId: string; anoPadrao?: number },
): ResultadoImportacao {
  const iCab = acharCabecalho(linhas);
  if (iCab < 0)
    throw new ErroImportacao(
      'Não encontrei a linha de cabeçalho com "Cronograma" e "Tema". Esta planilha não segue o modelo Integral.',
    );
  const col = mapearColunas(linhas[iCab]);
  if (col.data === undefined || col.tema === undefined)
    throw new ErroImportacao('O cabeçalho precisa ter as colunas "Cronograma" e "Tema".');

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
  const ano = datasAcima.length ? +datasAcima[0].slice(0, 4) : (opcoes.anoPadrao ?? new Date().getFullYear());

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

    if (!tema) {
      if (competencia) {
        if (!diasSemAula.has(data)) diasSemAula.set(data, { turmaId: opcoes.turmaId, data, rotulo: competencia });
      } else {
        ignoradas++;
      }
      continue;
    }

    const ordem = (ordemPorDia.get(data) ?? 0) + 1;
    ordemPorDia.set(data, ordem);
    const ajustes = pega(l, 'ajustes');
    aulas.push({
      id: `${opcoes.turmaId}-${data}-${ordem}`,
      turmaId: opcoes.turmaId,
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
      tipo: inferirTipo(tema),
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
