import { describe, expect, it } from 'vitest';
import { diaDaSemana, gradeDoMes, ordenarAulasDoDia, somarDias, tituloDia } from './calendario';
import type { Aula, Turma } from './modelo/tipos';

describe('datas', () => {
  it('dia da semana começa na segunda', () => {
    expect(diaDaSemana('2027-02-01')).toBe(1); // segunda
    expect(diaDaSemana('2027-02-07')).toBe(7); // domingo
  });
  it('soma dias atravessando o mês', () => {
    expect(somarDias('2027-02-28', 1)).toBe('2027-03-01');
    expect(somarDias('2027-03-01', -1)).toBe('2027-02-28');
  });
  it('título do dia', () => expect(tituloDia('2027-02-03')).toBe('quarta-feira, 03/02'));
});

describe('gradeDoMes', () => {
  it('fevereiro/2027 começa numa segunda e tem 4 semanas', () => {
    const g = gradeDoMes(2027, 1);
    expect(g).toHaveLength(4);
    expect(g[0][0]).toBe('2027-02-01');
    expect(g[3][6]).toBe('2027-02-28');
  });
  it('março/2027 inclui dias dos meses vizinhos', () => {
    const g = gradeDoMes(2027, 2);
    expect(g[0][0]).toBe('2027-03-01');
    expect(g.at(-1)![6]).toBe('2027-04-04');
  });
  it('dezembro/2026 começa em novembro', () => {
    expect(gradeDoMes(2026, 11)[0][0]).toBe('2026-11-30');
  });
});

describe('ordenarAulasDoDia', () => {
  const t = (id: string): Turma => ({ id, nome: id, disciplina: '', cor: '', origemArquivo: '', importadoEm: '' });
  const a = (turmaId: string, ordem: number): Aula => ({
    id: `${turmaId}${ordem}`, turmaId, data: '2027-02-03', ordemNoDia: ordem, tema: '', objetos: '', procedimentos: '',
    metodologias: '', competencia: '', habilidade: '', tipo: 'aula',
  });
  const turmas = [t('A'), t('B')];

  it('sem grade: agrupa por turma e ordem', () => {
    const r = ordenarAulasDoDia([a('B', 1), a('A', 2), a('A', 1)], turmas, []);
    expect(r.map((i) => i.aula.id)).toEqual(['A1', 'A2', 'B1']);
  });
  it('com grade completa: ordena por horário', () => {
    const h = [
      { turmaId: 'A', diaSemana: 3 as const, ordemNoDia: 1, inicio: '10:00', fim: '10:50' },
      { turmaId: 'B', diaSemana: 3 as const, ordemNoDia: 1, inicio: '07:30', fim: '08:20' },
    ];
    const r = ordenarAulasDoDia([a('A', 1), a('B', 1)], turmas, h);
    expect(r.map((i) => i.aula.id)).toEqual(['B1', 'A1']);
  });
  it('grade parcial: com horário primeiro, depois o resto agrupado', () => {
    const h = [{ turmaId: 'B', diaSemana: 3 as const, ordemNoDia: 1, inicio: '07:30', fim: '08:20' }];
    const r = ordenarAulasDoDia([a('A', 2), a('A', 1), a('B', 1)], turmas, h);
    expect(r.map((i) => i.aula.id)).toEqual(['B1', 'A1', 'A2']);
  });
});
