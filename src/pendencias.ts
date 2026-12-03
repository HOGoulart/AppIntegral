import type { Aula, EstadoMarcacao, Marcacao } from './modelo/tipos';

export const ROTULO_MARCACAO: Record<EstadoMarcacao, string> = {
  'nao-realizada': 'Não realizada',
  incompleta: 'Incompleta',
};

export type Pendencia = { aula: Aula; marcacao: Marcacao };

const chave = (turmaId: string, data: string, ordem: number) => `${turmaId}|${data}|${ordem}`;

/** Marcações indexadas pela aula a que pertencem (id da aula → marcação). */
export function marcacoesPorAula(aulas: Aula[], marcacoes: Marcacao[]): Map<string, Marcacao> {
  const porChave = new Map(marcacoes.map((m) => [chave(m.turmaId, m.data, m.ordemNoDia), m]));
  const r = new Map<string, Marcacao>();
  for (const a of aulas) {
    const m = porChave.get(chave(a.turmaId, a.data, a.ordemNoDia));
    if (m) r.set(a.id, m);
  }
  return r;
}

// Dia de prova não serve de reposição: a pendência passa direto para a aula seguinte.
const recebePendencia = (a: Aula) => a.tipo !== 'avaliacao' && a.tipo !== 'reavaliacao';

/**
 * O conteúdo de uma aula marcada passa para a próxima aula da mesma turma. Se essa aula também
 * for marcada, tudo continua acumulando; se não for, a pendência conta como resolvida nela.
 * Devolve: id da aula → pendências que ela recebe (só as aulas que recebem alguma).
 */
export function calcularPendencias(aulas: Aula[], marcacoes: Marcacao[]): Map<string, Pendencia[]> {
  const marcadas = marcacoesPorAula(aulas, marcacoes);
  const porTurma = new Map<string, Aula[]>();
  for (const a of aulas) (porTurma.get(a.turmaId) ?? porTurma.set(a.turmaId, []).get(a.turmaId)!).push(a);

  const r = new Map<string, Pendencia[]>();
  for (const lista of porTurma.values()) {
    lista.sort((a, b) => a.data.localeCompare(b.data) || a.ordemNoDia - b.ordemNoDia);
    let acumulado: Pendencia[] = [];
    for (const aula of lista) {
      const marcacao = marcadas.get(aula.id);
      if (acumulado.length && recebePendencia(aula)) r.set(aula.id, acumulado);
      if (marcacao) acumulado = [...acumulado, { aula, marcacao }];
      else if (recebePendencia(aula)) acumulado = [];
    }
  }
  return r;
}

/** Próxima aula da turma que vai receber o conteúdo desta (para avisar ao marcar). */
export function proximaQueRecebe(aula: Aula, aulasDaTurma: Aula[]): Aula | undefined {
  return aulasDaTurma
    .filter((a) => recebePendencia(a) && (a.data > aula.data || (a.data === aula.data && a.ordemNoDia > aula.ordemNoDia)))
    .sort((a, b) => a.data.localeCompare(b.data) || a.ordemNoDia - b.ordemNoDia)[0];
}
