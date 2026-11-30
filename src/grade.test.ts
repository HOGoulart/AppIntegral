import { describe, expect, it } from 'vitest';
import { somarMinutos, vagasDaGrade, validarGrade } from './grade';
import type { Aula, Horario } from './modelo/tipos';

const aula = (data: string, ordemNoDia: number) => ({ data, ordemNoDia }) as Aula;
const h = (diaSemana: Horario['diaSemana'], ordemNoDia: number, inicio: string, fim: string): Horario => ({
  turmaId: 't', diaSemana, ordemNoDia, inicio, fim,
});

describe('grade', () => {
  it('descobre os dias e quantas aulas por dia', () => {
    // 03/02/2027 é quarta (3), 04/02 é quinta (4)
    const v = vagasDaGrade([aula('2027-02-03', 1), aula('2027-02-03', 2), aula('2027-02-04', 1), aula('2027-02-10', 1)]);
    expect([...v]).toEqual([[3, 2], [4, 1]]);
  });

  it('soma minutos', () => {
    expect(somarMinutos('07:30', 50)).toBe('08:20');
    expect(somarMinutos('23:40', 30)).toBe('00:10');
  });

  it('valida fim antes do início e sobreposição', () => {
    expect(validarGrade([h(3, 1, '07:30', '08:20'), h(3, 2, '08:20', '09:10')])).toEqual([]);
    expect(validarGrade([h(3, 1, '08:20', '07:30')])).toHaveLength(1);
    expect(validarGrade([h(3, 1, '07:30', '08:20'), h(3, 2, '08:00', '08:50')])[0]).toMatch(/começa antes/);
  });
});
