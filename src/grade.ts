import { diaDaSemana } from './calendario';
import type { Aula, Horario } from './modelo/tipos';

export type DiaUtil = 1 | 2 | 3 | 4 | 5 | 6;
export const NOMES_DIAS: Record<DiaUtil, string> = {
  1: 'Segunda-feira', 2: 'Terça-feira', 3: 'Quarta-feira', 4: 'Quinta-feira', 5: 'Sexta-feira', 6: 'Sábado',
};

/** Quantas aulas a turma tem, no máximo, em cada dia da semana (pelo planejamento). */
export function vagasDaGrade(aulas: Aula[]): Map<DiaUtil, number> {
  const vagas = new Map<DiaUtil, number>();
  for (const a of aulas) {
    const d = diaDaSemana(a.data);
    if (d === 7) continue;
    vagas.set(d as DiaUtil, Math.max(vagas.get(d as DiaUtil) ?? 0, a.ordemNoDia));
  }
  return new Map([...vagas].sort((x, y) => x[0] - y[0]));
}

export function paraMinutos(h: string): number {
  const [hh, mm] = h.split(':').map(Number);
  return hh * 60 + mm;
}

export function somarMinutos(h: string, min: number): string {
  const t = (paraMinutos(h) + min + 24 * 60) % (24 * 60);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/** Problemas de uma grade: fim antes do início, aula fora de ordem ou sobreposta à anterior. */
export function validarGrade(horarios: Horario[]): string[] {
  const erros: string[] = [];
  const porDia = new Map<number, Horario[]>();
  for (const h of horarios) porDia.set(h.diaSemana, [...(porDia.get(h.diaSemana) ?? []), h]);
  for (const [dia, lista] of porDia) {
    const nome = NOMES_DIAS[dia as DiaUtil];
    lista.sort((a, b) => a.ordemNoDia - b.ordemNoDia);
    lista.forEach((h, i) => {
      if (paraMinutos(h.fim) <= paraMinutos(h.inicio)) erros.push(`${nome}, ${h.ordemNoDia}ª aula: o fim precisa ser depois do início.`);
      const ant = lista[i - 1];
      if (ant && paraMinutos(h.inicio) < paraMinutos(ant.fim))
        erros.push(`${nome}: a ${h.ordemNoDia}ª aula começa antes de a ${ant.ordemNoDia}ª terminar.`);
    });
  }
  return erros;
}
