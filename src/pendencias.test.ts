import { describe, expect, it } from 'vitest';
import type { Ocorrencia } from './agenda';
import type { Marcacao, TipoAula } from './modelo/tipos';
import { calcularPendencias, chaveMarca, proximaQueRecebe } from './pendencias';

const oc = (indice: number, tipo: TipoAula | null = 'aula', turmaId = 'T'): Ocorrencia => ({
  id: `${turmaId}|${indice}`, turmaId, indice, data: `2027-03-${String(indice).padStart(2, '0')}`, ordemNoDia: 1,
  aula: tipo ? ({ id: `a${indice}`, tema: `aula ${indice}`, tipo } as Ocorrencia['aula']) : undefined,
});
const marcas = (...lista: [number, Marcacao['estado']?][]) =>
  new Map(lista.map(([i, estado = 'nao-realizada']) => [chaveMarca('T', i), { turmaId: 'T', indice: i, estado, marcadoEm: '' } as Marcacao]));
const ids = (m: Map<string, { ocorrencia: Ocorrencia }[]>) => Object.fromEntries([...m].map(([k, v]) => [k, v.map((p) => p.ocorrencia.indice)]));

describe('calcularPendencias', () => {
  const quatro = [oc(1), oc(2), oc(3), oc(4)];
  it('sem marcações, nada pendente', () => expect(calcularPendencias(quatro, new Map()).size).toBe(0));
  it('aula marcada vai para a próxima', () => expect(ids(calcularPendencias(quatro, marcas([1])))).toEqual({ 'T|2': [1] }));
  it('acumula e resolve na primeira sem marcação', () =>
    expect(ids(calcularPendencias(quatro, marcas([1], [2, 'incompleta'])))).toEqual({ 'T|2': [1], 'T|3': [1, 2] }));
  it('pula dia de prova', () => expect(ids(calcularPendencias([oc(1), oc(2, 'avaliacao'), oc(3)], marcas([1])))).toEqual({ 'T|3': [1] }));
  it('horário livre recebe a pendência', () => expect(ids(calcularPendencias([oc(1), oc(2, null)], marcas([1])))).toEqual({ 'T|2': [1] }));
});

describe('proximaQueRecebe', () => {
  it('acha a próxima, pulando prova', () => {
    const l = [oc(1), oc(2, 'reavaliacao'), oc(3)];
    expect(proximaQueRecebe(l[0], l)?.indice).toBe(3);
    expect(proximaQueRecebe(l[2], l)).toBeUndefined();
  });
});
