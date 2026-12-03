import { describe, expect, it } from 'vitest';
import { diaDaSemana, gradeDoMes, somarDias, tituloDia } from './calendario';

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
