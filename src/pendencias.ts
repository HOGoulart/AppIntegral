import type { Ocorrencia } from './agenda';
import type { EstadoMarcacao, Marcacao } from './modelo/tipos';

export const ROTULO_MARCACAO: Record<EstadoMarcacao, string> = {
  'nao-realizada': 'Não realizada',
  incompleta: 'Incompleta',
};

export type Pendencia = { ocorrencia: Ocorrencia; marcacao: Marcacao };

export const chaveMarca = (turmaId: string, indice: number) => `${turmaId}|${indice}`;

// Dia de prova não serve de reposição: a pendência passa direto para a aula seguinte.
// Horário livre (planejamento já acabou) serve.
const recebePendencia = (o: Ocorrencia) => o.aula?.tipo !== 'avaliacao' && o.aula?.tipo !== 'reavaliacao';

/**
 * O conteúdo de uma aula marcada passa para a próxima aula da mesma turma. Se essa aula também
 * for marcada, tudo continua acumulando; se não for, a pendência conta como resolvida nela.
 * `ocorrencias`: as aulas de UMA turma, em ordem. Devolve: id da ocorrência → pendências que ela recebe.
 */
export function calcularPendencias(ocorrencias: Ocorrencia[], marcas: Map<string, Marcacao>): Map<string, Pendencia[]> {
  const r = new Map<string, Pendencia[]>();
  let acumulado: Pendencia[] = [];
  for (const o of ocorrencias) {
    const marcacao = marcas.get(chaveMarca(o.turmaId, o.indice));
    if (acumulado.length && recebePendencia(o)) r.set(o.id, acumulado);
    if (marcacao && o.aula) acumulado = [...acumulado, { ocorrencia: o, marcacao }];
    else if (recebePendencia(o)) acumulado = [];
  }
  return r;
}

/** Próxima aula da turma que vai receber o conteúdo desta (para avisar ao marcar). */
export function proximaQueRecebe(o: Ocorrencia, ocorrenciasDaTurma: Ocorrencia[]): Ocorrencia | undefined {
  return ocorrenciasDaTurma.find((x) => x.indice > o.indice && recebePendencia(x));
}
