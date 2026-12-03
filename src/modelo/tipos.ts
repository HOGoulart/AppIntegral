export type Tratamento = 'Prof.' | 'Profa.' | '';

export type Perfil = { nome: string; tratamento: Tratamento };

export type Turma = {
  id: string;
  nome: string;
  disciplina: string;
  cor: string;
  origemArquivo: string;
  /** Link do Google Planilhas, quando importada por link (permite atualizar com um toque). */
  origemLink?: string;
  importadoEm: string;
  mapeamentoColunas?: Record<string, string>;
};

export type TipoAula = 'aula' | 'avaliacao' | 'reavaliacao' | 'correcao' | 'revisao';

export type Aula = {
  id: string;
  turmaId: string;
  data: string; // ISO yyyy-mm-dd
  ordemNoDia: number; // 1, 2… conforme a ordem das linhas
  numero?: number;
  trimestre?: 1 | 2 | 3;
  tema: string;
  objetos: string;
  procedimentos: string;
  metodologias: string;
  competencia: string;
  habilidade: string;
  ajustes?: string;
  tipo: TipoAula;
};

export type DiaSemAula = { turmaId: string; data: string; rotulo: string };

export type Horario = {
  turmaId: string;
  diaSemana: 1 | 2 | 3 | 4 | 5 | 6;
  ordemNoDia: number;
  inicio: string; // "07:30"
  fim: string;
};

/** Marcação feita pelo professor numa aula que não aconteceu ou ficou pela metade. */
export type EstadoMarcacao = 'nao-realizada' | 'incompleta';

/**
 * Identificada por turma + data + ordem no dia (e não pelo id da aula), para continuar valendo
 * depois de atualizar ou reimportar a planilha.
 */
export type Marcacao = {
  turmaId: string;
  data: string;
  ordemNoDia: number;
  estado: EstadoMarcacao;
  nota?: string;
  marcadoEm: string;
};
