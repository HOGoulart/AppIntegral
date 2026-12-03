export type Tratamento = 'Prof.' | 'Profa.' | '';

export type Perfil = { nome: string; tratamento: Tratamento };

/** Planilha importada: a sequência de aulas (1, 2, 3…) que uma ou mais turmas seguem. */
export type Planejamento = {
  id: string;
  nome: string;
  disciplina: string;
  origemArquivo: string;
  /** Link do Google Planilhas, quando importado por link (permite atualizar com um toque). */
  origemLink?: string;
  importadoEm: string;
  mapeamentoColunas?: Record<string, string>;
  /** Início e fim das aulas no ano letivo (linhas acima do cabeçalho), quando a planilha traz. */
  inicio?: string;
  fim?: string;
};

/** Turma de alunos (ex.: 2A). Segue um planejamento e tem os horários do horário semanal. */
export type Turma = { id: string; nome: string; cor: string; planejamentoId?: string };

export type TipoAula = 'aula' | 'avaliacao' | 'reavaliacao' | 'correcao' | 'revisao';

/** Uma aula do planejamento (uma linha da planilha). */
export type Aula = {
  id: string;
  planejamentoId: string;
  /** Posição na sequência do planejamento (1, 2, 3…), na ordem das linhas. */
  sequencia: number;
  data: string; // data escrita na planilha (ISO); só usada quando a turma não tem horário
  ordemNoDia: number;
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

/** Feriado, recesso ou férias encontrado na planilha. */
export type DiaSemAula = { planejamentoId: string; data: string; rotulo: string };

/**
 * Horário semanal do professor, no formato da escola: horários nas linhas, dias nas colunas,
 * cada célula com a turma. As linhas têm id para a célula não se perder ao mudar o horário.
 */
export type GradeSemanal = {
  duracao: number; // minutos de cada aula
  linhas: { id: string; inicio: string }[];
  celulas: Record<string, string>; // `${linhaId}|${diaSemana}` → turmaId
};

/** Um horário de aula de uma turma na semana (derivado da grade). */
export type Horario = { turmaId: string; diaSemana: number; inicio: string; fim: string };

/** Marcação feita pelo professor numa aula que não aconteceu ou ficou pela metade. */
export type EstadoMarcacao = 'nao-realizada' | 'incompleta';

/** Identificada por turma + posição da aula na sequência (aula 1, 2, 3… da turma). */
export type Marcacao = {
  turmaId: string;
  indice: number;
  estado: EstadoMarcacao;
  nota?: string;
  marcadoEm: string;
};
