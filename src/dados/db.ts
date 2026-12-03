import Dexie, { type EntityTable } from 'dexie';
import type { Aula, DiaSemAula, Horario, Marcacao, Perfil, Turma } from '../modelo/tipos';

type Config = { chave: 'perfil'; valor: Perfil };

/** Banco local do aparelho. Nada sai daqui: cada professor tem os próprios dados. */
class Banco extends Dexie {
  config!: EntityTable<Config, 'chave'>;
  turmas!: EntityTable<Turma, 'id'>;
  aulas!: EntityTable<Aula, 'id'>;
  diasSemAula!: Dexie.Table<DiaSemAula, [string, string]>;
  horarios!: Dexie.Table<Horario, [string, number, number]>;
  marcacoes!: Dexie.Table<Marcacao, [string, string, number]>;

  constructor() {
    super('professor-integral');
    this.version(1).stores({
      config: 'chave',
      turmas: 'id',
      aulas: 'id, turmaId, data',
      diasSemAula: '[turmaId+data], turmaId, data',
      horarios: '[turmaId+diaSemana+ordemNoDia], turmaId',
    });
    this.version(2).stores({
      marcacoes: '[turmaId+data+ordemNoDia], turmaId',
    });
  }
}

export const db = new Banco();

export async function lerPerfil(): Promise<Perfil | undefined> {
  return (await db.config.get('perfil'))?.valor;
}

export async function salvarPerfil(perfil: Perfil): Promise<void> {
  await db.config.put({ chave: 'perfil', valor: perfil });
}

/** Grava (ou substitui, na reimportação) uma turma com todas as suas aulas. */
export async function salvarTurma(turma: Turma, aulas: Aula[], dias: DiaSemAula[]): Promise<void> {
  await db.transaction('rw', db.turmas, db.aulas, db.diasSemAula, async () => {
    await db.aulas.where('turmaId').equals(turma.id).delete();
    await db.diasSemAula.where('turmaId').equals(turma.id).delete();
    await db.turmas.put(turma);
    await db.aulas.bulkAdd(aulas);
    await db.diasSemAula.bulkAdd(dias);
  });
}

export async function removerTurma(id: string): Promise<void> {
  await db.transaction('rw', [db.turmas, db.aulas, db.diasSemAula, db.horarios, db.marcacoes], async () => {
    await db.aulas.where('turmaId').equals(id).delete();
    await db.marcacoes.where('turmaId').equals(id).delete();
    await db.diasSemAula.where('turmaId').equals(id).delete();
    await db.horarios.where('turmaId').equals(id).delete();
    await db.turmas.delete(id);
  });
}

export async function apagarTudo(): Promise<void> {
  const tabelas = [db.config, db.turmas, db.aulas, db.diasSemAula, db.horarios, db.marcacoes];
  await db.transaction('rw', tabelas, async () => {
    await Promise.all(tabelas.map((t) => t.clear()));
  });
}

/** Turmas em ordem alfabética, com números em ordem numérica. */
export function ordenarTurmas(turmas: Turma[]): Turma[] {
  return [...turmas].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true, sensitivity: 'base' }));
}

/** Substitui a grade horária de uma turma (lista vazia apaga). */
export async function salvarGrade(turmaId: string, horarios: Horario[]): Promise<void> {
  await db.transaction('rw', db.horarios, async () => {
    await db.horarios.where('turmaId').equals(turmaId).delete();
    await db.horarios.bulkAdd(horarios);
  });
}

/** Marca uma aula como não realizada/incompleta; `undefined` desmarca. */
export async function marcarAula(aula: Aula, estado?: Marcacao['estado'], nota?: string): Promise<void> {
  const chave: [string, string, number] = [aula.turmaId, aula.data, aula.ordemNoDia];
  if (!estado) return db.marcacoes.delete(chave);
  await db.marcacoes.put({ turmaId: aula.turmaId, data: aula.data, ordemNoDia: aula.ordemNoDia, estado, nota: nota?.trim() || undefined, marcadoEm: new Date().toISOString() });
}
