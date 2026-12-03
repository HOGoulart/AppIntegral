import Dexie, { type EntityTable, type Transaction } from 'dexie';
import type { Aula, DiaSemAula, GradeSemanal, Marcacao, Perfil, Planejamento, Turma } from '../modelo/tipos';
import { inferirTipo } from '../importacao/parserIntegral';
import { CORES, novoId } from '../util';

type Config = { chave: 'perfil'; valor: Perfil } | { chave: 'grade'; valor: GradeSemanal };

/** Banco local do aparelho. Nada sai daqui: cada professor tem os próprios dados. */
class Banco extends Dexie {
  config!: EntityTable<Config, 'chave'>;
  planejamentos!: EntityTable<Planejamento, 'id'>;
  turmas!: EntityTable<Turma, 'id'>;
  aulas!: EntityTable<Aula, 'id'>;
  feriados!: Dexie.Table<DiaSemAula, [string, string]>;
  marcas!: Dexie.Table<Marcacao, [string, number]>;

  constructor(nome = 'professor-integral') {
    super(nome);
    // v1–v2: cada "turma" era uma planilha importada (aulas com data fixa).
    this.version(1).stores({
      config: 'chave',
      turmas: 'id',
      aulas: 'id, turmaId, data',
      diasSemAula: '[turmaId+data], turmaId, data',
      horarios: '[turmaId+diaSemana+ordemNoDia], turmaId',
    });
    this.version(2).stores({ marcacoes: '[turmaId+data+ordemNoDia], turmaId' });
    // v3: planejamento (a planilha) separado da turma; horário semanal no formato da escola.
    this.version(3)
      .stores({
        planejamentos: 'id',
        aulas: 'id, planejamentoId',
        feriados: '[planejamentoId+data], planejamentoId',
        marcas: '[turmaId+indice], turmaId',
      })
      .upgrade(migrarParaV3);
    this.version(4).stores({ diasSemAula: null, horarios: null, marcacoes: null });
    // v5: provas escritas nos objetos do conhecimento (ex.: 9º ano) passam a ser reconhecidas sem reimportar.
    this.version(5).upgrade((tx) =>
      tx.table('aulas').toCollection().modify((a: Aula) => { a.tipo = inferirTipo(a.tema, a.objetos, a.metodologias); }),
    );
  }
}

/** Cada turma antiga vira um planejamento + uma turma ligada a ele (mesmo id), sem perder nada. */
async function migrarParaV3(tx: Transaction): Promise<void> {
  type TurmaV2 = Turma & Omit<Planejamento, 'id' | 'nome'> & { disciplina: string };
  type AulaV2 = Omit<Aula, 'planejamentoId' | 'sequencia'> & { turmaId: string };
  const turmas: TurmaV2[] = await tx.table('turmas').toArray();
  const aulas: AulaV2[] = await tx.table('aulas').toArray();
  const dias: { turmaId: string; data: string; rotulo: string }[] = await tx.table('diasSemAula').toArray();
  const horarios: { turmaId: string; diaSemana: number; inicio: string; fim: string }[] = await tx.table('horarios').toArray();
  const marcacoes: { turmaId: string; data: string; ordemNoDia: number; estado: Marcacao['estado']; nota?: string; marcadoEm: string }[] =
    await tx.table('marcacoes').toArray();

  for (const t of turmas) {
    const { id, nome, cor, disciplina, origemArquivo, origemLink, importadoEm, mapeamentoColunas } = t;
    await tx.table('planejamentos').put({ id, nome, disciplina, origemArquivo, origemLink, importadoEm, mapeamentoColunas });
    await tx.table('turmas').put({ id, nome, cor, planejamentoId: id });
  }

  const sequencia = new Map<string, number>(); // `${turmaId}|${data}|${ordem}` → posição
  const porTurma = new Map<string, AulaV2[]>();
  for (const a of aulas) porTurma.set(a.turmaId, [...(porTurma.get(a.turmaId) ?? []), a]);
  await tx.table('aulas').clear();
  for (const [turmaId, lista] of porTurma) {
    lista.sort((a, b) => a.data.localeCompare(b.data) || a.ordemNoDia - b.ordemNoDia);
    await tx.table('aulas').bulkAdd(
      lista.map(({ turmaId: _t, ...a }, i) => {
        sequencia.set(`${turmaId}|${a.data}|${a.ordemNoDia}`, i + 1);
        return { ...a, planejamentoId: turmaId, sequencia: i + 1 };
      }),
    );
  }

  await tx.table('feriados').bulkPut(dias.map((d) => ({ planejamentoId: d.turmaId, data: d.data, rotulo: d.rotulo })));

  const marcas: Marcacao[] = [];
  for (const m of marcacoes) {
    const indice = sequencia.get(`${m.turmaId}|${m.data}|${m.ordemNoDia}`);
    if (indice) marcas.push({ turmaId: m.turmaId, indice, estado: m.estado, nota: m.nota, marcadoEm: m.marcadoEm });
  }
  await tx.table('marcas').bulkPut(marcas);

  // Grade antiga (por turma) → horário semanal: mesmas turmas nos mesmos dias e horários.
  if (horarios.length) {
    const inicios = [...new Set(horarios.map((h) => h.inicio))].sort();
    const linhas = inicios.map((inicio) => ({ id: novoId(), inicio }));
    const celulas: Record<string, string> = {};
    for (const h of horarios) celulas[`${linhas[inicios.indexOf(h.inicio)].id}|${h.diaSemana}`] = h.turmaId;
    const durs = horarios.map((h) => minutos(h.fim) - minutos(h.inicio)).filter((d) => d > 0);
    const duracao = durs.sort((a, b) => durs.filter((x) => x === b).length - durs.filter((x) => x === a).length)[0] ?? 50;
    await tx.table('config').put({ chave: 'grade', valor: { duracao, linhas, celulas } });
  }
}

const minutos = (h: string) => +h.slice(0, 2) * 60 + +h.slice(3, 5);

export let db = new Banco();
/** Só para testes: abre outro banco (ex.: para testar a migração). */
export function usarBanco(nome: string): Banco {
  db = new Banco(nome);
  return db;
}

export async function lerPerfil(): Promise<Perfil | undefined> {
  const c = await db.config.get('perfil');
  return c?.chave === 'perfil' ? c.valor : undefined;
}

export async function salvarPerfil(perfil: Perfil): Promise<void> {
  await db.config.put({ chave: 'perfil', valor: perfil });
}

export const GRADE_VAZIA: GradeSemanal = { duracao: 50, linhas: [], celulas: {} };

export async function lerGrade(): Promise<GradeSemanal> {
  const c = await db.config.get('grade');
  return c?.chave === 'grade' ? c.valor : GRADE_VAZIA;
}

export async function salvarGradeSemanal(grade: GradeSemanal): Promise<void> {
  await db.config.put({ chave: 'grade', valor: grade });
}

/** Grava (ou substitui, ao atualizar/reimportar) um planejamento com todas as suas aulas. */
export async function salvarPlanejamento(plano: Planejamento, aulas: Aula[], feriados: DiaSemAula[]): Promise<void> {
  await db.transaction('rw', db.planejamentos, db.aulas, db.feriados, async () => {
    await db.aulas.where('planejamentoId').equals(plano.id).delete();
    await db.feriados.where('planejamentoId').equals(plano.id).delete();
    await db.planejamentos.put(plano);
    await db.aulas.bulkAdd(aulas);
    await db.feriados.bulkPut(feriados);
  });
}

/** Remove o planejamento; as turmas que o seguiam ficam sem planejamento (não são apagadas). */
export async function removerPlanejamento(id: string): Promise<void> {
  await db.transaction('rw', [db.planejamentos, db.aulas, db.feriados, db.turmas], async () => {
    await db.aulas.where('planejamentoId').equals(id).delete();
    await db.feriados.where('planejamentoId').equals(id).delete();
    await db.turmas.filter((t) => t.planejamentoId === id).modify((t) => { delete t.planejamentoId; });
    await db.planejamentos.delete(id);
  });
}

/** Remove a turma, as marcações dela e as células dela no horário semanal. */
export async function removerTurma(id: string): Promise<void> {
  await db.transaction('rw', [db.turmas, db.marcas, db.config], async () => {
    await db.marcas.where('turmaId').equals(id).delete();
    await db.turmas.delete(id);
    const grade = await lerGrade();
    const celulas = Object.fromEntries(Object.entries(grade.celulas).filter(([, t]) => t !== id));
    if (Object.keys(celulas).length !== Object.keys(grade.celulas).length) await salvarGradeSemanal({ ...grade, celulas });
  });
}

export async function apagarTudo(): Promise<void> {
  const tabelas = [db.config, db.planejamentos, db.turmas, db.aulas, db.feriados, db.marcas];
  await db.transaction('rw', tabelas, async () => {
    await Promise.all(tabelas.map((t) => t.clear()));
  });
}

const porNome = <T extends { nome: string }>(a: T, b: T) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true, sensitivity: 'base' });

/** Em ordem alfabética, com números em ordem numérica (2A, 2B, 3A, 9A…). */
export function ordenarPorNome<T extends { nome: string }>(lista: T[]): T[] {
  return [...lista].sort(porNome);
}

/** Marca uma aula da turma (pela posição na sequência) como não realizada/incompleta; `undefined` desmarca. */
export async function marcarAula(turmaId: string, indice: number, estado?: Marcacao['estado'], nota?: string): Promise<void> {
  if (!estado) return db.marcas.delete([turmaId, indice]);
  await db.marcas.put({ turmaId, indice, estado, nota: nota?.trim() || undefined, marcadoEm: new Date().toISOString() });
}

/** "2A" → planejamento "2ª série" (mesmo número no começo do nome), quando só um combina. */
export function sugerirPlanejamento(nomeTurma: string, planejamentos: Planejamento[]): string | undefined {
  const n = nomeTurma.match(/\d+/)?.[0];
  if (!n) return undefined;
  const candidatos = planejamentos.filter((p) => p.nome.match(/\d+/)?.[0] === n);
  return candidatos.length === 1 ? candidatos[0].id : undefined;
}

/** Cria uma turma com a próxima cor livre; sem planejamento indicado, tenta adivinhar pelo nome. */
export async function criarTurma(nome: string, planejamentoId?: string): Promise<Turma> {
  const [turmas, planejamentos] = await Promise.all([db.turmas.toArray(), db.planejamentos.toArray()]);
  const cor = CORES.find((c) => !turmas.some((t) => t.cor === c)) ?? CORES[turmas.length % CORES.length];
  const turma: Turma = { id: novoId(), nome: nome.trim(), cor, planejamentoId: planejamentoId ?? sugerirPlanejamento(nome, planejamentos) };
  await db.turmas.add(turma);
  return turma;
}
