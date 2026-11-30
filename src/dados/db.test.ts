import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Aula, Turma } from '../modelo/tipos';
import { apagarTudo, db, lerPerfil, removerTurma, salvarPerfil, salvarTurma } from './db';

const turma: Turma = { id: 't1', nome: '3ª série', disciplina: 'Física', cor: '#2563eb', origemArquivo: 'a.xlsx', importadoEm: '' };
const aula = (data: string, ordem = 1): Aula => ({
  id: `t1-${data}-${ordem}`, turmaId: 't1', data, ordemNoDia: ordem, tema: 'T', objetos: '', procedimentos: '',
  metodologias: '', competencia: '', habilidade: '', tipo: 'aula',
});

describe('banco local', () => {
  beforeEach(apagarTudo);

  it('salva e lê o perfil', async () => {
    await salvarPerfil({ nome: 'Ana', tratamento: 'Profa.' });
    expect(await lerPerfil()).toEqual({ nome: 'Ana', tratamento: 'Profa.' });
  });

  it('reimportar substitui as aulas da turma', async () => {
    await salvarTurma(turma, [aula('2027-02-03'), aula('2027-02-04')], [{ turmaId: 't1', data: '2027-02-10', rotulo: 'Recesso' }]);
    await salvarTurma(turma, [aula('2027-03-03')], []);
    expect((await db.aulas.toArray()).map((a) => a.data)).toEqual(['2027-03-03']);
    expect(await db.diasSemAula.count()).toBe(0);
  });

  it('remover turma apaga as aulas dela', async () => {
    await salvarTurma(turma, [aula('2027-02-03')], []);
    await removerTurma('t1');
    expect(await db.turmas.count()).toBe(0);
    expect(await db.aulas.count()).toBe(0);
  });
});
