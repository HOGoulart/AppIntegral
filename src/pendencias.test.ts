import { describe, expect, it } from 'vitest';
import type { Aula, Marcacao, TipoAula } from './modelo/tipos';
import { calcularPendencias, proximaQueRecebe } from './pendencias';

const aula = (id: string, data: string, ordemNoDia = 1, tipo: TipoAula = 'aula', turmaId = 'T'): Aula => ({
  id, turmaId, data, ordemNoDia, tipo, tema: id, objetos: '', procedimentos: '', metodologias: '', competencia: '', habilidade: '',
});
const marca = (a: Aula, estado: Marcacao['estado'] = 'nao-realizada'): Marcacao => ({
  turmaId: a.turmaId, data: a.data, ordemNoDia: a.ordemNoDia, estado, marcadoEm: '',
});
const ids = (m: Map<string, { aula: Aula }[]>) => Object.fromEntries([...m].map(([k, v]) => [k, v.map((p) => p.aula.id)]));

describe('calcularPendencias', () => {
  const a1 = aula('a1', '2027-03-03', 1);
  const a2 = aula('a2', '2027-03-03', 2);
  const a3 = aula('a3', '2027-03-04');
  const a4 = aula('a4', '2027-03-10');

  it('sem marcações, nada pendente', () => {
    expect(calcularPendencias([a1, a2, a3], []).size).toBe(0);
  });

  it('aula marcada vai para a próxima da turma (mesmo dia, na ordem)', () => {
    expect(ids(calcularPendencias([a3, a2, a1], [marca(a1)]))).toEqual({ a2: ['a1'] });
  });

  it('acumula quando a aula seguinte também é marcada e resolve na primeira sem marcação', () => {
    expect(ids(calcularPendencias([a1, a2, a3, a4], [marca(a1), marca(a2, 'incompleta')]))).toEqual({ a2: ['a1'], a3: ['a1', 'a2'] });
  });

  it('pula dia de prova', () => {
    const prova = aula('p', '2027-03-04', 1, 'avaliacao');
    expect(ids(calcularPendencias([a1, prova, a4], [marca(a1)]))).toEqual({ a4: ['a1'] });
  });

  it('não mistura turmas', () => {
    const outra = aula('o1', '2027-03-03', 2, 'aula', 'U');
    expect(ids(calcularPendencias([a1, outra, a3], [marca(a1)]))).toEqual({ a3: ['a1'] });
  });

  it('marcação continua valendo com aulas de outro id (reimportação)', () => {
    const reimportada = { ...a1, id: 'novo' };
    expect(ids(calcularPendencias([reimportada, a3], [marca(a1)]))).toEqual({ a3: ['novo'] });
  });
});

describe('proximaQueRecebe', () => {
  it('acha a próxima aula da turma, pulando prova', () => {
    const lista = [aula('a', '2027-03-03'), aula('p', '2027-03-04', 1, 'avaliacao'), aula('b', '2027-03-10')];
    expect(proximaQueRecebe(lista[0], lista)?.id).toBe('b');
    expect(proximaQueRecebe(lista[2], lista)).toBeUndefined();
  });
});
