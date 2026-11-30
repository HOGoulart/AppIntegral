import { describe, expect, it } from 'vitest';
import { linkDeExportacao, nomeDoArquivo } from './link';

const ID = '1Jq_vbqdihbY2GbUAi21VccWwicahncvECdfM680NZ-c';

describe('linkDeExportacao', () => {
  it.each([
    `https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing`,
    `https://docs.google.com/spreadsheets/d/${ID}/edit#gid=1434351018`,
    `https://docs.google.com/spreadsheets/d/${ID}`,
    `https://docs.google.com/spreadsheets/u/0/d/${ID}/edit`,
    `  docs.google.com/spreadsheets/d/${ID}/edit?usp=drivesdk  `,
  ])('%s', (link) => {
    expect(linkDeExportacao(link)).toBe(`https://docs.google.com/spreadsheets/d/${ID}/export?format=xlsx`);
  });

  it('planilha publicada na web', () => {
    expect(linkDeExportacao('https://docs.google.com/spreadsheets/d/e/2PACX-1vABC_def-123/pubhtml')).toBe(
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vABC_def-123/pub?output=xlsx',
    );
  });

  it('recusa links que não são do Google Planilhas', () => {
    expect(linkDeExportacao('https://drive.google.com/file/d/abc/view')).toBeUndefined();
    expect(linkDeExportacao('qualquer coisa')).toBeUndefined();
  });
});

describe('nomeDoArquivo', () => {
  it('prefere o nome com acentos', () => {
    expect(nomeDoArquivo(`attachment; filename="Fsica2.xlsx"; filename*=UTF-8''F%C3%ADsica%202.xlsx`)).toBe('Física 2.xlsx');
  });
  it('usa o nome simples quando não há outro', () => {
    expect(nomeDoArquivo('attachment; filename="plano.xlsx"')).toBe('plano.xlsx');
    expect(nomeDoArquivo(null)).toBeUndefined();
  });
});
