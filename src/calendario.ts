import type { Aula, Horario, TipoAula, Turma } from './modelo/tipos';

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const DIAS_CURTOS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const DIAS_LONGOS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

const pad = (n: number) => String(n).padStart(2, '0');

export function paraIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "2027-02-03" → Date ao meio-dia local (evita problemas com horário de verão). */
export function deIso(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d, 12);
}

export function hojeIso(): string {
  return paraIso(new Date());
}

export function somarDias(iso: string, n: number): string {
  const d = deIso(iso);
  d.setDate(d.getDate() + n);
  return paraIso(d);
}

/** 1 = segunda … 7 = domingo */
export function diaDaSemana(iso: string): number {
  return ((deIso(iso).getDay() + 6) % 7) + 1;
}

/** "quarta-feira, 03/02" */
export function tituloDia(iso: string): string {
  const d = deIso(iso);
  return `${DIAS_LONGOS[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

/** Semanas (segunda a domingo) que cobrem o mês. mes: 0–11. */
export function gradeDoMes(ano: number, mes: number): string[][] {
  const primeiro = paraIso(new Date(ano, mes, 1, 12));
  let dia = somarDias(primeiro, -(diaDaSemana(primeiro) - 1));
  const semanas: string[][] = [];
  do {
    const semana: string[] = [];
    for (let i = 0; i < 7; i++) {
      semana.push(dia);
      dia = somarDias(dia, 1);
    }
    semanas.push(semana);
  } while (deIso(dia).getMonth() === mes);
  return semanas;
}

export const ROTULO_TIPO: Record<TipoAula, string> = {
  aula: '',
  avaliacao: 'Avaliação',
  reavaliacao: 'Reavaliação',
  correcao: 'Correção',
  revisao: 'Revisão',
};

export const ehProva = (t: TipoAula) => t === 'avaliacao' || t === 'reavaliacao';

export type AulaDoDia = { aula: Aula; turma: Turma; horario?: Horario };

/**
 * Ordena as aulas de um dia: as que têm horário vêm primeiro, pelo horário;
 * as sem horário vêm depois, agrupadas por turma (na ordem das turmas) e na ordem das linhas.
 */
export function ordenarAulasDoDia(aulas: Aula[], turmas: Turma[], horarios: Horario[]): AulaDoDia[] {
  const posicao = new Map(turmas.map((t, i) => [t.id, i]));
  const porId = new Map(turmas.map((t) => [t.id, t]));
  return aulas
    .filter((a) => porId.has(a.turmaId))
    .map((a) => {
      const dia = diaDaSemana(a.data);
      const horario = horarios.find((h) => h.turmaId === a.turmaId && h.diaSemana === dia && h.ordemNoDia === a.ordemNoDia);
      return { aula: a, turma: porId.get(a.turmaId)!, horario };
    })
    .sort((x, y) => {
      if (x.horario && y.horario) return x.horario.inicio.localeCompare(y.horario.inicio);
      if (x.horario || y.horario) return x.horario ? -1 : 1;
      return posicao.get(x.turma.id)! - posicao.get(y.turma.id)! || x.aula.ordemNoDia - y.aula.ordemNoDia;
    });
}
