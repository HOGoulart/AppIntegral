import { describe, expect, it } from 'vitest';
import {
  campoDoCabecalho, detectarIntegral, letraColuna, mapeamentoPorNomes, mapearColunas, nomesDoMapeamento,
  parsePlanilha, sugerirCabecalho, type Celula,
} from './parserIntegral';

// Planilha de outro modelo: título, linha vazia, cabeçalho na linha 3, colunas em outra ordem.
const outroModelo: Celula[][] = [
  ['Plano de aulas 2027 — Química — 1º ano'],
  [],
  ['Data', 'Assunto', 'Conteúdo', 'Estratégias', 'Observações'],
  ['05/03/2027', 'Modelos atômicos', 'Dalton, Thomson, Rutherford', 'Aula expositiva', ''],
  ['05/03/2027', 'Modelos atômicos', 'Bohr', 'Exercícios em dupla', 'trazer tabela'],
  ['21/04/2027', 'Feriado – Tiradentes', '', '', ''],
  ['12/03', 'Tabela periódica', 'Famílias e períodos', 'Jogo de cartas', ''],
  ['', '', '', '', ''],
];

describe('reconhecimento de cabeçalhos', () => {
  it.each([
    ['Cronograma', 'data'], ['Data', 'data'], ['Assunto', 'tema'], ['Tema ', 'tema'], ['Conteúdo', 'objetos'],
    ['Estratégias', 'metodologias'], ['Atividades', 'procedimentos'], ['Observações', 'ajustes'], ['Nº', 'numero'],
    ['Aulas', 'numero'], ['Tri', 'trimestre'], ['Professor', undefined],
  ])('%s → %s', (cab, campo) => expect(campoDoCabecalho(cab)).toBe(campo));

  it('letras das colunas', () => {
    expect([0, 1, 25, 26, 27].map(letraColuna)).toEqual(['A', 'B', 'Z', 'AA', 'AB']);
  });
});

describe('planilha de outro modelo', () => {
  it('não é detectada como modelo Integral', () => expect(detectarIntegral(outroModelo)).toBeUndefined());

  it('sugere o cabeçalho e as colunas', () => {
    const i = sugerirCabecalho(outroModelo);
    expect(i).toBe(2);
    expect(mapearColunas(outroModelo[i])).toEqual({ data: 0, tema: 1, objetos: 2, metodologias: 3, ajustes: 4 });
  });

  const mapeamento = { linhaCabecalho: 2, colunas: mapearColunas(outroModelo[2]) };
  const r = parsePlanilha(outroModelo, { planejamentoId: 'q', mapeamento });

  it('lê aulas, ordem no dia, ano e feriado escrito no tema', () => {
    expect(r.aulas.map((a) => [a.data, a.ordemNoDia, a.tema])).toEqual([
      ['2027-03-05', 1, 'Modelos atômicos'],
      ['2027-03-05', 2, 'Modelos atômicos'],
      ['2027-03-12', 1, 'Tabela periódica'],
    ]);
    expect(r.aulas[1]).toMatchObject({ metodologias: 'Exercícios em dupla', ajustes: 'trazer tabela' });
    expect(r.diasSemAula).toEqual([{ planejamentoId: 'q', data: '2027-04-21', rotulo: 'Feriado – Tiradentes' }]);
  });

  it('o mapeamento salvo por nome funciona com as colunas em outra ordem', () => {
    const nomes = nomesDoMapeamento(outroModelo, mapeamento);
    expect(nomes).toMatchObject({ data: 'Data', tema: 'Assunto' });
    const reordenada = outroModelo.map((l) => [l[1], l[0], l[2], l[3], l[4]]);
    const m = mapeamentoPorNomes(reordenada, nomes)!;
    expect(m.colunas).toMatchObject({ data: 1, tema: 0 });
    expect(parsePlanilha(reordenada, { planejamentoId: 'q', mapeamento: m }).aulas).toHaveLength(3);
  });

  it('mapeamento salvo não serve se a planilha perdeu uma coluna', () => {
    const nomes = nomesDoMapeamento(outroModelo, mapeamento);
    expect(mapeamentoPorNomes(outroModelo.map((l) => l.slice(0, 2)), nomes)).toBeUndefined();
  });

  it('exige data e tema', () => {
    expect(() => parsePlanilha(outroModelo, { planejamentoId: 'q', mapeamento: { linhaCabecalho: 2, colunas: { data: 0 } } })).toThrow(/tema/);
  });
});
