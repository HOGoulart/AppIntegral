import { diaDaSemana, somarDias } from './calendario';
import type { Aula, DiaSemAula, GradeSemanal, Horario, Planejamento, Turma } from './modelo/tipos';

const minutos = (h: string) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
const hora = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Horários de cada turma na semana, a partir da grade. O fim de cada aula é início + duração,
 * sem passar do início do horário seguinte.
 */
export function horariosDaGrade(grade: GradeSemanal): Horario[] {
  const linhas = [...grade.linhas].filter((l) => /^\d\d:\d\d$/.test(l.inicio)).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const r: Horario[] = [];
  linhas.forEach((l, i) => {
    const prox = linhas[i + 1];
    const fim = Math.min(minutos(l.inicio) + grade.duracao, prox ? minutos(prox.inicio) : Infinity);
    for (let dia = 1; dia <= 6; dia++) {
      const turmaId = grade.celulas[`${l.id}|${dia}`];
      if (turmaId) r.push({ turmaId, diaSemana: dia, inicio: l.inicio, fim: hora(fim) });
    }
  });
  return r;
}

/**
 * Dias sem aula da escola: a união dos feriados de todos os planejamentos. As planilhas só listam
 * os dias em que havia aula, então as férias são estendidas para a semana inteira (segunda a sexta)
 * e o intervalo entre duas linhas de férias é preenchido.
 */
export function diasSemAulaDaEscola(feriados: DiaSemAula[]): Map<string, string> {
  const r = new Map<string, string>();
  for (const f of [...feriados].sort((a, b) => a.data.localeCompare(b.data))) if (!r.has(f.data)) r.set(f.data, f.rotulo);
  const ferias = [...r].filter(([, rotulo]) => /f[ée]rias/i.test(rotulo)).map(([d]) => d);
  for (let i = 0; i < ferias.length; i++) {
    let ini = somarDias(ferias[i], 1 - diaDaSemana(ferias[i])); // segunda da semana
    let fim = somarDias(ferias[i], 5 - diaDaSemana(ferias[i])); // sexta da semana
    while (i + 1 < ferias.length && ferias[i + 1] <= somarDias(fim, 10)) {
      i++;
      fim = somarDias(ferias[i], 5 - diaDaSemana(ferias[i]));
    }
    const rotulo = r.get(ferias[i])!;
    for (let d = ini; d <= fim; d = somarDias(d, 1)) if (diaDaSemana(d) <= 5 && !r.has(d)) r.set(d, rotulo);
    ini = fim;
  }
  return r;
}

/** Uma aula da turma no calendário: um horário dela num dia, com o conteúdo da vez no planejamento. */
export type Ocorrencia = {
  id: string; // `${turmaId}|${indice}`
  turmaId: string;
  indice: number; // 1ª, 2ª, 3ª… aula da turma no ano
  data: string;
  ordemNoDia: number; // 1ª, 2ª… aula da turma naquele dia
  inicio?: string;
  fim?: string;
  aula?: Aula; // undefined: o planejamento já acabou (horário livre)
};

export type AgendaTurma = {
  ocorrencias: Ocorrencia[];
  /** Aulas do planejamento que não couberam nos horários da turma até o fim do ano letivo. */
  sobram: number;
  /** true quando a turma tem horário semanal; false quando usa as datas da planilha. */
  peloHorario: boolean;
};

/**
 * Monta as aulas de uma turma no ano.
 * - Com horário: a aula 1 do planejamento vai para o 1º horário da turma a partir do início das aulas,
 *   a aula 2 para o 2º, e assim por diante, pulando os dias sem aula da escola.
 * - Sem horário: usa as datas escritas na planilha.
 */
export function montarAgendaDaTurma(
  turma: Turma,
  plano: Planejamento | undefined,
  aulasDoPlano: Aula[],
  horarios: Horario[],
  diasSemAula: Map<string, string>,
): AgendaTurma {
  const aulas = [...aulasDoPlano].sort((a, b) => a.sequencia - b.sequencia);
  const meus = horarios.filter((h) => h.turmaId === turma.id);
  const oc = (indice: number, data: string, ordemNoDia: number, aula?: Aula, h?: Horario): Ocorrencia => ({
    id: `${turma.id}|${indice}`, turmaId: turma.id, indice, data, ordemNoDia, aula, inicio: h?.inicio, fim: h?.fim,
  });

  if (!plano) return { ocorrencias: [], sobram: 0, peloHorario: meus.length > 0 };

  if (!meus.length)
    return { ocorrencias: aulas.map((a, i) => oc(i + 1, a.data, a.ordemNoDia, a)), sobram: 0, peloHorario: false };

  const datas = aulas.map((a) => a.data).sort();
  const inicio = plano.inicio ?? datas[0];
  const fim = plano.fim ?? datas.at(-1);
  if (!inicio || !fim) return { ocorrencias: [], sobram: aulas.length, peloHorario: true };

  const porDia = new Map<number, Horario[]>();
  for (const h of meus) porDia.set(h.diaSemana, [...(porDia.get(h.diaSemana) ?? []), h]);
  for (const l of porDia.values()) l.sort((a, b) => a.inicio.localeCompare(b.inicio));

  const ocorrencias: Ocorrencia[] = [];
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) {
    if (diasSemAula.has(d)) continue;
    (porDia.get(diaDaSemana(d)) ?? []).forEach((h, i) => {
      const indice = ocorrencias.length + 1;
      ocorrencias.push(oc(indice, d, i + 1, aulas[indice - 1], h));
    });
  }
  return { ocorrencias, sobram: Math.max(0, aulas.length - ocorrencias.length), peloHorario: true };
}

/** Aulas de um dia, pelo horário; as sem horário vêm depois, na ordem das turmas. */
export function ordenarDoDia(lista: Ocorrencia[], ordemTurmas: string[]): Ocorrencia[] {
  const pos = (id: string) => ordemTurmas.indexOf(id);
  return [...lista].sort((a, b) => {
    if (a.inicio && b.inicio) return a.inicio.localeCompare(b.inicio);
    if (a.inicio || b.inicio) return a.inicio ? -1 : 1;
    return pos(a.turmaId) - pos(b.turmaId) || a.ordemNoDia - b.ordemNoDia;
  });
}
