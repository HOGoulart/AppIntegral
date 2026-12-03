import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { diasSemAulaDaEscola, horariosDaGrade, montarAgendaDaTurma, type AgendaTurma, type Ocorrencia } from '../agenda';
import type { Marcacao, Planejamento, Turma } from '../modelo/tipos';
import { calcularPendencias, chaveMarca, type Pendencia } from '../pendencias';
import { db, lerGrade, ordenarPorNome } from './db';

export type Agenda = {
  turmas: Turma[];
  planejamentos: Planejamento[];
  porTurma: Map<string, AgendaTurma>;
  porId: Map<string, Ocorrencia>;
  porDia: Map<string, Ocorrencia[]>;
  diasSemAula: Map<string, string>;
  marcas: Map<string, Marcacao>; // chaveMarca(turmaId, indice) → marcação
  pendencias: Map<string, Pendencia[]>; // id da ocorrência → pendências que ela recebe
};

/** Tudo o que o calendário precisa, recalculado sempre que algo muda no banco. */
export function useAgenda(): Agenda | undefined {
  const dados = useLiveQuery(async () => {
    const [turmas, planejamentos, aulas, feriados, marcas, grade] = await Promise.all([
      db.turmas.toArray(), db.planejamentos.toArray(), db.aulas.toArray(), db.feriados.toArray(), db.marcas.toArray(), lerGrade(),
    ]);
    return { turmas, planejamentos, aulas, feriados, marcas, grade };
  }, []);

  return useMemo(() => {
    if (!dados) return undefined;
    const turmas = ordenarPorNome(dados.turmas);
    const planos = new Map(dados.planejamentos.map((p) => [p.id, p]));
    const horarios = horariosDaGrade(dados.grade);
    const diasSemAula = diasSemAulaDaEscola(dados.feriados);
    const marcas = new Map(dados.marcas.map((m) => [chaveMarca(m.turmaId, m.indice), m]));

    const porTurma = new Map<string, AgendaTurma>();
    const porId = new Map<string, Ocorrencia>();
    const porDia = new Map<string, Ocorrencia[]>();
    const pendencias = new Map<string, Pendencia[]>();
    for (const t of turmas) {
      const plano = t.planejamentoId ? planos.get(t.planejamentoId) : undefined;
      const aulas = plano ? dados.aulas.filter((a) => a.planejamentoId === plano.id) : [];
      const ag = montarAgendaDaTurma(t, plano, aulas, horarios, diasSemAula);
      porTurma.set(t.id, ag);
      for (const o of ag.ocorrencias) {
        porId.set(o.id, o);
        porDia.set(o.data, [...(porDia.get(o.data) ?? []), o]);
      }
      for (const [k, v] of calcularPendencias(ag.ocorrencias, marcas)) pendencias.set(k, v);
    }
    return { turmas, planejamentos: ordenarPorNome(dados.planejamentos), porTurma, porId, porDia, diasSemAula, marcas, pendencias };
  }, [dados]);
}
