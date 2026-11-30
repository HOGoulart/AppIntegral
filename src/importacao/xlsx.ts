import * as XLSX from 'xlsx';
import type { Celula } from './parserIntegral';

export type Aba = { nome: string; linhas: Celula[][] };

/** Lê um arquivo .xlsx e devolve as abas como matrizes de células (datas como serial). */
export function lerPlanilha(dados: ArrayBuffer | Uint8Array): Aba[] {
  const wb = XLSX.read(dados, { type: 'array' });
  return wb.SheetNames.map((nome) => ({
    nome,
    linhas: XLSX.utils.sheet_to_json<Celula[]>(wb.Sheets[nome], { header: 1, raw: true, defval: '' }),
  }));
}
