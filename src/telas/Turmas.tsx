import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { horariosDaGrade } from '../agenda';
import { criarTurma, db, lerGrade, removerPlanejamento, removerTurma } from '../dados/db';
import { useAgenda } from '../dados/useAgenda';
import type { Planejamento, Turma } from '../modelo/tipos';
import { CORES, dataBr } from '../util';
import { Importar } from './Importar';

const DIA = ['', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** abrirImportacao: já abre o fluxo de importação ao montar (vindo do botão da tela Início). */
export function Turmas({ abrirImportacao = false, irParaHorario }: { abrirImportacao?: boolean; irParaHorario: () => void }) {
  const agenda = useAgenda();
  const grade = useLiveQuery(lerGrade, []);
  const contagem = useLiveQuery(async () => {
    const r: Record<string, number> = {};
    for (const p of await db.planejamentos.toArray()) r[p.id] = await db.aulas.where('planejamentoId').equals(p.id).count();
    return r;
  }, []);
  const [importando, setImportando] = useState<{ plano?: Planejamento; atualizar?: boolean } | null>(abrirImportacao ? {} : null);
  const [editando, setEditando] = useState<string | null>(null);
  const [novaTurma, setNovaTurma] = useState(false);

  if (!agenda || !grade) return null;
  const { turmas, planejamentos } = agenda;

  if (importando)
    return (
      <main className="tela">
        <Importar planoExistente={importando.plano} atualizarDoLink={importando.atualizar} turmas={turmas} onFim={() => setImportando(null)} />
      </main>
    );

  const horarios = horariosDaGrade(grade);
  const resumoHorario = (turmaId: string) => {
    const porDia = new Map<number, string[]>();
    for (const h of horarios.filter((x) => x.turmaId === turmaId)) porDia.set(h.diaSemana, [...(porDia.get(h.diaSemana) ?? []), h.inicio]);
    return [...porDia].sort((a, b) => a[0] - b[0]).map(([d, hs]) => `${DIA[d]} ${hs.sort().join(', ')}`).join(' · ');
  };

  return (
    <main className="tela pilha">
      <h1>Turmas</h1>

      {turmas.length === 0 && planejamentos.length === 0 && (
        <p className="suave">Comece importando a planilha do seu planejamento. Depois, monte o seu horário na aba Horário.</p>
      )}

      {turmas.map((t) => {
        const ag = agenda.porTurma.get(t.id);
        const plano = planejamentos.find((p) => p.id === t.planejamentoId);
        const horario = resumoHorario(t.id);
        return (
          <section key={t.id} className="cartao" style={{ borderLeftColor: t.cor }}>
            {editando === t.id ? (
              <EditarTurma turma={t} onFim={() => setEditando(null)} />
            ) : (
              <div className="pilha-curta">
                <h3>{t.nome}</h3>
                <label className="campo">
                  <span>Planejamento</span>
                  <select value={t.planejamentoId ?? ''} onChange={(e) => db.turmas.update(t.id, { planejamentoId: e.target.value || undefined })}>
                    <option value="">— escolha —</option>
                    {planejamentos.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.disciplina ? ` · ${p.disciplina}` : ''}</option>)}
                  </select>
                </label>
                <p className="pequeno">
                  {horario ? `Horário: ${horario}` : <span className="suave">Sem horário: usa as datas da planilha.</span>}
                </p>
                {!plano && <p className="pequeno aviso">Escolha o planejamento que esta turma segue.</p>}
                {plano && ag && ag.sobram > 0 && (
                  <p className="pequeno aviso">
                    {ag.sobram} aula{ag.sobram > 1 ? 's' : ''} do planejamento não cabe{ag.sobram > 1 ? 'm' : ''} nos horários desta turma até{' '}
                    {dataBr(plano.fim ?? ag.ocorrencias.at(-1)?.data, false)}.
                  </p>
                )}
                <div className="acoes">
                  <button onClick={() => setEditando(t.id)}>Editar</button>
                  {!horario && <button onClick={irParaHorario}>Pôr no horário</button>}
                  <button className="perigo" onClick={() => confirm(`Remover a turma "${t.nome}"? O planejamento continua.`) && removerTurma(t.id)}>
                    Remover
                  </button>
                </div>
              </div>
            )}
          </section>
        );
      })}

      {novaTurma ? (
        <section className="cartao"><NovaTurma planejamentos={planejamentos} onFim={() => setNovaTurma(false)} /></section>
      ) : (
        planejamentos.length > 0 && <button onClick={() => setNovaTurma(true)}>+ Nova turma</button>
      )}

      <h2 className="secao">Planejamentos</h2>
      {planejamentos.map((p) => {
        const usam = turmas.filter((t) => t.planejamentoId === p.id).map((t) => t.nome);
        return (
          <section key={p.id} className="cartao">
            {editando === p.id ? (
              <EditarPlanejamento plano={p} onFim={() => setEditando(null)} />
            ) : (
              <>
                <h3>{p.nome}</h3>
                {p.disciplina && <p className="suave">{p.disciplina}</p>}
                <p className="pequeno">
                  {contagem?.[p.id] ?? '…'} aulas{p.inicio && p.fim ? ` · ano letivo de ${dataBr(p.inicio, false)} a ${dataBr(p.fim, false)}` : ''}
                </p>
                <p className="pequeno">{usam.length ? `Turmas: ${usam.join(', ')}` : <span className="aviso">Nenhuma turma segue este planejamento.</span>}</p>
                <p className="pequeno suave">
                  {p.origemLink ? 'Google Planilhas' : 'Arquivo'}: {p.origemArquivo} · atualizado em {dataBr(p.importadoEm.slice(0, 10))}
                </p>
                <div className="acoes">
                  <button onClick={() => setEditando(p.id)}>Editar</button>
                  {p.origemLink && <button onClick={() => setImportando({ plano: p, atualizar: true })}>Atualizar</button>}
                  <button onClick={() => setImportando({ plano: p })}>Reimportar</button>
                  <button
                    className="perigo"
                    onClick={() => confirm(`Remover o planejamento "${p.nome}" e as aulas dele? As turmas continuam, sem planejamento.`) && removerPlanejamento(p.id)}
                  >
                    Remover
                  </button>
                </div>
              </>
            )}
          </section>
        );
      })}
      <button className="primario" onClick={() => setImportando({})}>+ Importar planejamento</button>
    </main>
  );
}

function Cores({ cor, setCor }: { cor: string; setCor: (c: string) => void }) {
  return (
    <div className="cores">
      {CORES.map((c) => (
        <button key={c} type="button" aria-label={`Cor ${c}`} className={c === cor ? 'ativo' : ''} style={{ background: c }} onClick={() => setCor(c)} />
      ))}
    </div>
  );
}

function EditarTurma({ turma, onFim }: { turma: Turma; onFim: () => void }) {
  const [nome, setNome] = useState(turma.nome);
  const [cor, setCor] = useState(turma.cor);
  return (
    <form
      className="pilha"
      onSubmit={async (e) => {
        e.preventDefault();
        await db.turmas.update(turma.id, { nome: nome.trim() || turma.nome, cor });
        onFim();
      }}
    >
      <label className="campo"><span>Nome da turma</span><input value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <Cores cor={cor} setCor={setCor} />
      <div className="acoes">
        <button className="primario">Salvar</button>
        <button type="button" onClick={onFim}>Cancelar</button>
      </div>
    </form>
  );
}

function NovaTurma({ planejamentos, onFim }: { planejamentos: Planejamento[]; onFim: () => void }) {
  const [nome, setNome] = useState('');
  const [plano, setPlano] = useState('');
  return (
    <form
      className="pilha"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!nome.trim()) return;
        await criarTurma(nome, plano || undefined);
        onFim();
      }}
    >
      <label className="campo"><span>Nome da turma</span><input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: 2B" /></label>
      <label className="campo">
        <span>Planejamento</span>
        <select value={plano} onChange={(e) => setPlano(e.target.value)}>
          <option value="">Adivinhar pelo nome</option>
          {planejamentos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      </label>
      <div className="acoes">
        <button className="primario" disabled={!nome.trim()}>Criar turma</button>
        <button type="button" onClick={onFim}>Cancelar</button>
      </div>
    </form>
  );
}

function EditarPlanejamento({ plano, onFim }: { plano: Planejamento; onFim: () => void }) {
  const [nome, setNome] = useState(plano.nome);
  const [disciplina, setDisciplina] = useState(plano.disciplina);
  return (
    <form
      className="pilha"
      onSubmit={async (e) => {
        e.preventDefault();
        await db.planejamentos.update(plano.id, { nome: nome.trim() || plano.nome, disciplina: disciplina.trim() });
        onFim();
      }}
    >
      <label className="campo"><span>Nome do planejamento</span><input value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <label className="campo"><span>Disciplina</span><input value={disciplina} onChange={(e) => setDisciplina(e.target.value)} /></label>
      <div className="acoes">
        <button className="primario">Salvar</button>
        <button type="button" onClick={onFim}>Cancelar</button>
      </div>
    </form>
  );
}
