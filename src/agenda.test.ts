import { describe, expect, it } from 'vitest';
import { diasSemAulaDaEscola, horariosDaGrade, montarAgendaDaTurma, ordenarDoDia, type Ocorrencia } from './agenda';
import type { Aula, GradeSemanal, Planejamento, Turma } from './modelo/tipos';

// Semana de 01/02/2027: seg 01, ter 02, qua 03, qui 04, sex 05.
const plano: Planejamento = { id: 'P', nome: '2ª série', disciplina: 'Física', origemArquivo: '', importadoEm: '', inicio: '2027-02-01', fim: '2027-02-12' };
const aula = (n: number, data = '2027-02-03', tipo: Aula['tipo'] = 'aula'): Aula => ({
  id: `a${n}`, planejamentoId: 'P', sequencia: n, data, ordemNoDia: 1, tema: `Aula ${n}`, objetos: '', procedimentos: '',
  metodologias: '', competencia: '', habilidade: '', tipo,
});
const aulas = [1, 2, 3, 4, 5, 6, 7].map((n) => aula(n));
const t2A: Turma = { id: '2A', nome: '2A', cor: '', planejamentoId: 'P' };
const t2B: Turma = { id: '2B', nome: '2B', cor: '', planejamentoId: 'P' };

// Horário da foto: quarta 07:10 2B, 08:00 2B, 08:50 2A; quinta 07:10 2B, 08:00 2A, 08:50 2A.
const grade: GradeSemanal = {
  duracao: 50,
  linhas: [{ id: 'L3', inicio: '08:50' }, { id: 'L1', inicio: '07:10' }, { id: 'L2', inicio: '08:00' }, { id: 'L4', inicio: '09:50' }],
  celulas: { 'L1|3': '2B', 'L2|3': '2B', 'L3|3': '2A', 'L1|4': '2B', 'L2|4': '2A', 'L3|4': '2A', 'L4|3': '3A' },
};
const horarios = horariosDaGrade(grade);
const resumo = (os: Ocorrencia[]) => os.map((o) => `${o.data.slice(8)} ${o.inicio} ${o.aula?.tema ?? 'livre'}`);

describe('horariosDaGrade', () => {
  it('fim = início + duração, sem passar do próximo horário', () => {
    const h = horarios.filter((x) => x.turmaId === '2A');
    expect(h).toEqual([
      { turmaId: '2A', diaSemana: 4, inicio: '08:00', fim: '08:50' },
      { turmaId: '2A', diaSemana: 3, inicio: '08:50', fim: '09:40' },
      { turmaId: '2A', diaSemana: 4, inicio: '08:50', fim: '09:40' },
    ]);
  });
});

describe('montarAgendaDaTurma', () => {
  it('distribui as aulas em sequência nos horários da turma (2A: 1 na quarta, 2 na quinta)', () => {
    const ag = montarAgendaDaTurma(t2A, plano, aulas, horarios, new Map());
    expect(resumo(ag.ocorrencias)).toEqual([
      '03 08:50 Aula 1', '04 08:00 Aula 2', '04 08:50 Aula 3', '10 08:50 Aula 4', '11 08:00 Aula 5', '11 08:50 Aula 6',
    ]);
    expect(ag.sobram).toBe(1);
    expect(ag.peloHorario).toBe(true);
  });

  it('mesmo planejamento, outra turma com outro horário (2B: 2 na quarta, 1 na quinta)', () => {
    const ag = montarAgendaDaTurma(t2B, plano, aulas, horarios, new Map());
    expect(resumo(ag.ocorrencias).slice(0, 4)).toEqual(['03 07:10 Aula 1', '03 08:00 Aula 2', '04 07:10 Aula 3', '10 07:10 Aula 4']);
  });

  it('pula feriados sem perder aula do planejamento', () => {
    const ag = montarAgendaDaTurma(t2A, plano, aulas, horarios, new Map([['2027-02-04', 'Feriado']]));
    expect(resumo(ag.ocorrencias)).toEqual(['03 08:50 Aula 1', '10 08:50 Aula 2', '11 08:00 Aula 3', '11 08:50 Aula 4']);
    expect(ag.sobram).toBe(3);
  });

  it('horários depois do fim do planejamento ficam livres', () => {
    const ag = montarAgendaDaTurma(t2A, plano, aulas.slice(0, 2), horarios, new Map());
    expect(resumo(ag.ocorrencias).slice(1, 3)).toEqual(['04 08:00 Aula 2', '04 08:50 livre']);
  });

  it('sem horário: usa as datas da planilha', () => {
    const t: Turma = { id: 'X', nome: 'X', cor: '', planejamentoId: 'P' };
    const ag = montarAgendaDaTurma(t, plano, [aula(2, '2027-02-04'), aula(1, '2027-02-03')], horarios, new Map());
    expect(ag.ocorrencias.map((o) => [o.indice, o.data, o.aula?.tema])).toEqual([[1, '2027-02-03', 'Aula 1'], [2, '2027-02-04', 'Aula 2']]);
    expect(ag.peloHorario).toBe(false);
  });

  it('sem planejamento: nenhuma aula', () => {
    expect(montarAgendaDaTurma({ id: '2A', nome: '2A', cor: '' }, undefined, [], horarios, new Map()).ocorrencias).toEqual([]);
  });
});

describe('diasSemAulaDaEscola', () => {
  it('estende as férias para a semana inteira e preenche o intervalo', () => {
    const r = diasSemAulaDaEscola([
      { planejamentoId: 'P', data: '2027-07-14', rotulo: 'FÉRIAS' },
      { planejamentoId: 'P', data: '2027-07-22', rotulo: 'FÉRIAS' },
      { planejamentoId: 'Q', data: '2027-04-21', rotulo: 'Feriado (Tiradentes)' },
      { planejamentoId: 'Q', data: '2027-07-14', rotulo: 'FÉRIAS' },
    ]);
    const julho = [...r.keys()].filter((d) => d.startsWith('2027-07')).sort();
    expect(julho).toEqual(['2027-07-12', '2027-07-13', '2027-07-14', '2027-07-15', '2027-07-16', '2027-07-19', '2027-07-20', '2027-07-21', '2027-07-22', '2027-07-23']);
    expect(r.get('2027-04-21')).toBe('Feriado (Tiradentes)');
  });
});

describe('ordenarDoDia', () => {
  it('pelo horário; sem horário, depois, na ordem das turmas', () => {
    const o = (turmaId: string, inicio?: string, ordemNoDia = 1) => ({ id: `${turmaId}${inicio}${ordemNoDia}`, turmaId, indice: 1, data: '', ordemNoDia, inicio });
    const r = ordenarDoDia([o('B'), o('A', '09:50'), o('A', undefined, 2), o('C', '07:10'), o('A')], ['A', 'B', 'C']);
    expect(r.map((x) => x.id)).toEqual(['C07:101', 'A09:501', 'Aundefined1', 'Aundefined2', 'Bundefined1']);
  });
});
