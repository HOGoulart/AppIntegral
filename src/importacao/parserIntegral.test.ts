import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inferirTipo, lerData, lerTitulo, parsePlanilhaIntegral, serialParaIso, type Celula } from './parserIntegral';
import { lerPlanilha } from './xlsx';

describe('lerData', () => {
  it('lê serial, texto com dia da semana, dd/mm/aaaa e ISO', () => {
    expect(serialParaIso(46421)).toBe('2027-02-03');
    expect(lerData(46421, 2027)).toBe('2027-02-03');
    expect(lerData('03/02 quarta-feira', 2027)).toBe('2027-02-03');
    expect(lerData('03/02/2027', 2000)).toBe('2027-02-03');
    expect(lerData('2027-02-03', 2000)).toBe('2027-02-03');
    expect(lerData('SÁBADO', 2027)).toBeUndefined();
    expect(lerData('31/02', 2027)).toBeUndefined();
  });
});

describe('lerTitulo', () => {
  it('extrai disciplina, professor e turma', () => {
    const t = lerTitulo(
      'PLANEJAMENTO 2027 - DISCIPLINA: FÍSICA 2 E FÍSICA APLICADA - PROFESSOR: MARIA DA SILVA - TURMA: 3ª SÉRIE',
    );
    expect(t.disciplina).toBe('FÍSICA 2 E FÍSICA APLICADA');
    expect(t.professor).toBe('MARIA DA SILVA');
    expect(t.turma).toBe('3ª SÉRIE');
  });
  it('aceita título incompleto', () => {
    expect(lerTitulo('PLANEJAMENTO 2027 - DISCIPLINA FÍSICA - ').disciplina).toBe('FÍSICA');
    expect(lerTitulo('PLANEJAMENTO 2027 - DISCIPLINA: FÍSICA -').disciplina).toBe('FÍSICA');
  });
});

describe('inferirTipo', () => {
  it.each([
    ['1ª Avaliação – Física 2: capítulos 1 e 2', 'avaliacao'],
    ['2ª Avaliação – Física 1', 'avaliacao'],
    ['1ª Reavaliação – Física 2: capítulos 1 e 2', 'reavaliacao'],
    ['Correção da 1ª Reavaliação', 'correcao'],
    ['Correção da 1ª Avaliação e revisão', 'correcao'],
    ['Revisão Enem – Mecânica', 'revisao'],
    ['3. Campo elétrico (Física 2)', 'aula'],
  ])('%s → %s', (tema, tipo) => expect(inferirTipo(tema)).toBe(tipo));

  it('prova escrita nos objetos do conhecimento (modelo do 9º ano)', () => {
    expect(inferirTipo('Tema 1 e 2', '1ª Avaliação')).toBe('avaliacao');
    expect(inferirTipo('Tema 3 e 4', '2ª Reavaliação')).toBe('reavaliacao');
    expect(inferirTipo('Tema 1 e 2', 'Ramos da Física.', 'Corrigir a 1ª avaliação na lousa com os alunos')).toBe('correcao');
    expect(inferirTipo('Tema 5', 'Trabalho: Espectroscópio caseiro', 'Orientar a construção')).toBe('aula');
    expect(inferirTipo('3. Ondas', 'Avaliar o som…'.replace('Avaliar', 'Ondas'), 'Corrigir exercícios')).toBe('aula');
  });
});

describe('parsePlanilhaIntegral (sintético)', () => {
  const linhas: Celula[][] = [
    ['PLANEJAMENTO 2027 - DISCIPLINA: X - PROFESSOR: Y - TURMA: Z'],
    ['Início das aulas:', 'Fim das aulas:'],
    ['01/02/2027', '13/12/2027'],
    ['Aulas', 'Cronograma', 'Competência', 'Habilidade', 'Tema ', 'Objetos de conhecimento', 'Procedimentos', 'Metodologias', 'AJUSTES', 'Tri'],
    [1, '03/02 quarta-feira', 'C 01', 'H', 'Tema A', 'Obj', 'Proc', 'Met', '', '1º'],
    [2, '03/02 quarta-feira', 'C 01', 'H', '1ª Avaliação – X', 'Obj', 'Proc', 'Met', '', '1º'],
    ['', 'SÁBADO', '', '', '', '', '', '', '', '1º'],
    ['', '10/02 quarta-feira', 'Recesso (Carnaval)', '', '', '', '', '', '', '1º'],
    ['', '10/02 quarta-feira', 'Recesso (Carnaval)', '', '', '', '', '', '', '1º'],
    ['', '', '', '', '', '', '', '', '', ''],
  ];
  const r = parsePlanilhaIntegral(linhas, { planejamentoId: 't' });
  it('lê aulas, ordem no dia e feriados sem duplicar', () => {
    expect(r.info.ano).toBe(2027);
    expect(r.info.turma).toBe('Z');
    expect(r.aulas.map((a) => [a.data, a.ordemNoDia, a.tipo, a.trimestre])).toEqual([
      ['2027-02-03', 1, 'aula', 1],
      ['2027-02-03', 2, 'avaliacao', 1],
    ]);
    expect(r.diasSemAula).toEqual([{ planejamentoId: 't', data: '2027-02-10', rotulo: 'Recesso (Carnaval)' }]);
  });
  it('falha com mensagem clara se não houver cabeçalho', () => {
    expect(() => parsePlanilhaIntegral([['a', 'b']], { planejamentoId: 't' })).toThrow(/Cronograma/);
  });
});

const arquivo = (n: string) => new URL(`../../dados/${n}.xlsx`, import.meta.url);
const temDados = ['9ano', '2serie', '3serie'].every((n) => existsSync(arquivo(n)));

describe.skipIf(!temDados)('planilhas reais em dados/', () => {
  const ler = (n: string) => parsePlanilhaIntegral(lerPlanilha(readFileSync(arquivo(n)))[0].linhas, { planejamentoId: n });

  it('3ª série: 81 aulas e 9 dias sem aula', () => {
    const r = ler('3serie');
    expect(r.resumo.totalAulas).toBe(81);
    expect(r.diasSemAula).toHaveLength(9);
    expect(r.resumo.primeiraAula).toBe('2027-02-03');
    expect(r.aulas.every((a) => a.ordemNoDia === 1)).toBe(true);
  });

  it('2ª série: quartas com 2 aulas', () => {
    const r = ler('2serie');
    const dia = r.aulas.filter((a) => a.data === '2027-02-03');
    expect(dia.map((a) => a.ordemNoDia)).toEqual([1, 2]);
  });

  it.each([
    ['9ano', 6, 6, 6],
    ['2serie', 6, 6, 12],
    ['3serie', 6, 6, 12],
  ])('%s: %i avaliações, %i reavaliações e %i correções', (n, av, reav, corr) => {
    const conta = (t: string) => ler(n).aulas.filter((a) => a.tipo === t).length;
    expect([conta('avaliacao'), conta('reavaliacao'), conta('correcao')]).toEqual([av, reav, corr]);
  });

  it.each(['9ano', '2serie', '3serie'])('%s: números de aula sequenciais e sem avisos', (n) => {
    const r = ler(n);
    expect(r.resumo.avisos).toEqual([]);
    expect(r.aulas.map((a) => a.numero)).toEqual(r.aulas.map((_, i) => i + 1));
    expect(r.aulas.every((a) => a.data.startsWith('2027-'))).toBe(true);
  });
});
