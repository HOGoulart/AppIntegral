import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, ordenarTurmas, removerTurma } from '../dados/db';
import type { Turma } from '../modelo/tipos';
import { CORES, dataBr } from '../util';
import { GradeHoraria } from './GradeHoraria';
import { Importar } from './Importar';

type Resumo = { aulas: number; inicio?: string; fim?: string; feriados: number; horarios: number };

/** abrirImportacao: já abre o fluxo de importação ao montar (vindo do botão da tela Início). */
export function Turmas({ abrirImportacao = false }: { abrirImportacao?: boolean }) {
  const turmas = useLiveQuery(() => db.turmas.toArray().then(ordenarTurmas), []);
  const resumos = useLiveQuery(async () => {
    const r: Record<string, Resumo> = {};
    for (const t of await db.turmas.toArray()) {
      const datas = (await db.aulas.where('turmaId').equals(t.id).toArray()).map((a) => a.data).sort();
      r[t.id] = { aulas: datas.length, inicio: datas[0], fim: datas.at(-1), feriados: await db.diasSemAula.where('turmaId').equals(t.id).count(), horarios: await db.horarios.where('turmaId').equals(t.id).count() };
    }
    return r;
  }, []);
  const [importando, setImportando] = useState<{ turma?: Turma; atualizar?: boolean } | null>(abrirImportacao ? {} : null);
  const [editando, setEditando] = useState<string | null>(null);
  const [grade, setGrade] = useState<Turma | null>(null);

  if (!turmas) return null;

  if (importando)
    return (
      <main className="tela">
        <Importar turmaExistente={importando.turma} atualizarDoLink={importando.atualizar} coresUsadas={turmas.map((t) => t.cor)} onFim={() => setImportando(null)} />
      </main>
    );

  if (grade)
    return (
      <main className="tela">
        <GradeHoraria turma={grade} onFim={() => setGrade(null)} />
      </main>
    );

  return (
    <main className="tela pilha">
      <h1>Turmas</h1>
      {turmas.length === 0 && <p className="suave">Nenhuma turma ainda. Importe a planilha do seu planejamento para começar.</p>}
      <button className="primario" onClick={() => setImportando({})}>+ Importar planejamento</button>

      {turmas.map((t) => {
        const r = resumos?.[t.id];
        return (
          <section key={t.id} className="cartao" style={{ borderLeftColor: t.cor }}>
            {editando === t.id ? (
              <EditarTurma turma={t} onFim={() => setEditando(null)} />
            ) : (
              <>
                <h3>{t.nome}</h3>
                {t.disciplina && <p className="suave">{t.disciplina}</p>}
                {r && (
                  <p className="pequeno">
                    {r.aulas} aulas · {dataBr(r.inicio, false)} a {dataBr(r.fim, false)} · {r.feriados} dias sem aula
                    {r.horarios ? ' · com horários' : ''}
                  </p>
                )}
                <p className="pequeno suave">
                  {t.origemLink ? 'Google Planilhas' : 'Arquivo'}: {t.origemArquivo} · atualizado em {dataBr(t.importadoEm.slice(0, 10))}
                </p>
                <div className="acoes">
                  <button onClick={() => setEditando(t.id)}>Editar</button>
                  <button onClick={() => setGrade(t)}>Horários</button>
                  {t.origemLink && <button onClick={() => setImportando({ turma: t, atualizar: true })}>Atualizar</button>}
                  <button onClick={() => setImportando({ turma: t })}>Reimportar</button>
                  <button
                    className="perigo"
                    onClick={() => confirm(`Remover a turma "${t.nome}" e todas as aulas dela?`) && removerTurma(t.id)}
                  >
                    Remover
                  </button>
                </div>
              </>
            )}
          </section>
        );
      })}
    </main>
  );
}

function EditarTurma({ turma, onFim }: { turma: Turma; onFim: () => void }) {
  const [nome, setNome] = useState(turma.nome);
  const [disciplina, setDisciplina] = useState(turma.disciplina);
  const [cor, setCor] = useState(turma.cor);
  return (
    <form
      className="pilha"
      onSubmit={async (e) => {
        e.preventDefault();
        await db.turmas.update(turma.id, { nome: nome.trim() || turma.nome, disciplina: disciplina.trim(), cor });
        onFim();
      }}
    >
      <label className="campo"><span>Nome</span><input value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <label className="campo"><span>Disciplina</span><input value={disciplina} onChange={(e) => setDisciplina(e.target.value)} /></label>
      <div className="cores">
        {CORES.map((c) => (
          <button key={c} type="button" aria-label={`Cor ${c}`} className={c === cor ? 'ativo' : ''} style={{ background: c }} onClick={() => setCor(c)} />
        ))}
      </div>
      <div className="acoes">
        <button className="primario">Salvar</button>
        <button type="button" onClick={onFim}>Cancelar</button>
      </div>
    </form>
  );
}
