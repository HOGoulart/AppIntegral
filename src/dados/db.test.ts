import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Aula, Planejamento } from '../modelo/tipos';
import { apagarTudo, criarTurma, db, lerGrade, lerPerfil, removerPlanejamento, removerTurma, salvarGradeSemanal, salvarPerfil, salvarPlanejamento, usarBanco } from './db';

const plano: Planejamento = { id: 'p1', nome: '2ª série', disciplina: 'Física', origemArquivo: 'a.xlsx', importadoEm: '' };
const aula = (n: number): Aula => ({
  id: `p1-${n}`, planejamentoId: 'p1', sequencia: n, data: '2027-02-03', ordemNoDia: n, tema: 'T', objetos: '', procedimentos: '',
  metodologias: '', competencia: '', habilidade: '', tipo: 'aula',
});

describe('banco local', () => {
  beforeEach(apagarTudo);

  it('salva e lê o perfil', async () => {
    await salvarPerfil({ nome: 'Ana', tratamento: 'Profa.' });
    expect(await lerPerfil()).toEqual({ nome: 'Ana', tratamento: 'Profa.' });
  });

  it('reimportar substitui as aulas do planejamento', async () => {
    await salvarPlanejamento(plano, [aula(1), aula(2)], [{ planejamentoId: 'p1', data: '2027-02-10', rotulo: 'Recesso' }]);
    await salvarPlanejamento(plano, [aula(1)], []);
    expect(await db.aulas.count()).toBe(1);
    expect(await db.feriados.count()).toBe(0);
  });

  it('nova turma adivinha o planejamento pelo número e pega cor livre', async () => {
    await salvarPlanejamento(plano, [aula(1)], []);
    const a = await criarTurma('2A');
    const b = await criarTurma('9B');
    expect(a.planejamentoId).toBe('p1');
    expect(b.planejamentoId).toBeUndefined();
    expect(a.cor).not.toBe(b.cor);
  });

  it('remover planejamento mantém as turmas, sem planejamento', async () => {
    await salvarPlanejamento(plano, [aula(1)], []);
    const t = await criarTurma('2A');
    await removerPlanejamento('p1');
    expect(await db.aulas.count()).toBe(0);
    expect((await db.turmas.get(t.id))?.planejamentoId).toBeUndefined();
  });

  it('remover turma tira ela do horário', async () => {
    const t = await criarTurma('2A');
    await salvarGradeSemanal({ duracao: 50, linhas: [{ id: 'L', inicio: '07:10' }], celulas: { 'L|3': t.id, 'L|4': 'outra' } });
    await removerTurma(t.id);
    expect((await lerGrade()).celulas).toEqual({ 'L|4': 'outra' });
  });
});

describe('migração do formato antigo (turma = planilha)', () => {
  it('cada turma vira planejamento + turma, sem perder aulas, feriados, horários e marcações', async () => {
    const nome = 'migracao-teste';
    const antigo = new Dexie(nome);
    antigo.version(1).stores({
      config: 'chave', turmas: 'id', aulas: 'id, turmaId, data',
      diasSemAula: '[turmaId+data], turmaId, data', horarios: '[turmaId+diaSemana+ordemNoDia], turmaId',
    });
    antigo.version(2).stores({ marcacoes: '[turmaId+data+ordemNoDia], turmaId' });
    await antigo.open();
    await antigo.table('config').put({ chave: 'perfil', valor: { nome: 'Henrique', tratamento: 'Prof.' } });
    await antigo.table('turmas').put({ id: 't1', nome: '2ª série', disciplina: 'Física', cor: '#16a34a', origemArquivo: 'x.xlsx', importadoEm: '2026-12-01' });
    const velha = (data: string, ordemNoDia: number) => ({ id: `t1-${data}-${ordemNoDia}`, turmaId: 't1', data, ordemNoDia, tema: `${data}/${ordemNoDia}`, tipo: 'aula' });
    await antigo.table('aulas').bulkAdd([velha('2027-02-04', 1), velha('2027-02-03', 2), velha('2027-02-03', 1)]);
    // Prova escrita nos objetos (modelo do 9º ano), importada antes de o app reconhecer.
    await antigo.table('aulas').add({ ...velha('2027-02-10', 1), tema: 'Tema 1 e 2', objetos: '1ª Avaliação', metodologias: '' });
    await antigo.table('diasSemAula').add({ turmaId: 't1', data: '2027-02-10', rotulo: 'Recesso' });
    await antigo.table('horarios').bulkAdd([
      { turmaId: 't1', diaSemana: 3, ordemNoDia: 1, inicio: '07:10', fim: '08:00' },
      { turmaId: 't1', diaSemana: 3, ordemNoDia: 2, inicio: '08:00', fim: '08:50' },
    ]);
    await antigo.table('marcacoes').add({ turmaId: 't1', data: '2027-02-04', ordemNoDia: 1, estado: 'incompleta', nota: 'x', marcadoEm: '' });
    antigo.close();

    const novo = usarBanco(nome);
    expect(await lerPerfil()).toEqual({ nome: 'Henrique', tratamento: 'Prof.' });
    expect(await novo.planejamentos.get('t1')).toMatchObject({ nome: '2ª série', disciplina: 'Física', origemArquivo: 'x.xlsx' });
    expect(await novo.turmas.get('t1')).toEqual({ id: 't1', nome: '2ª série', cor: '#16a34a', planejamentoId: 't1' });
    const aulas = (await novo.aulas.toArray()).sort((a, b) => a.sequencia - b.sequencia);
    expect(aulas.map((a) => [a.sequencia, a.tema, a.tipo])).toEqual([
      [1, '2027-02-03/1', 'aula'], [2, '2027-02-03/2', 'aula'], [3, '2027-02-04/1', 'aula'], [4, 'Tema 1 e 2', 'avaliacao'],
    ]);
    expect(await novo.feriados.toArray()).toEqual([{ planejamentoId: 't1', data: '2027-02-10', rotulo: 'Recesso' }]);
    expect(await novo.marcas.toArray()).toEqual([{ turmaId: 't1', indice: 3, estado: 'incompleta', nota: 'x', marcadoEm: '' }]);
    const grade = await lerGrade();
    expect(grade.duracao).toBe(50);
    expect(grade.linhas.map((l) => l.inicio)).toEqual(['07:10', '08:00']);
    expect(Object.values(grade.celulas)).toEqual(['t1', 't1']);
    expect(novo.tables.map((t) => t.name).sort()).toEqual(['aulas', 'config', 'feriados', 'marcas', 'planejamentos', 'turmas']);
    novo.close();
  });
});
