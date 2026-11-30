import { useLiveQuery } from 'dexie-react-hooks';
import { diaDaSemana, ROTULO_TIPO, tituloDia } from '../calendario';
import { db } from '../dados/db';

export function AulaDetalhe({ id, onVoltar }: { id: string; onVoltar: () => void }) {
  const dados = useLiveQuery(async () => {
    const aula = await db.aulas.get(id);
    if (!aula) return null;
    const turma = await db.turmas.get(aula.turmaId);
    const horario = await db.horarios.get([aula.turmaId, diaDaSemana(aula.data), aula.ordemNoDia]);
    return { aula, turma, horario };
  }, [id]);

  return (
    <div className="sobreposicao">
      <header className="barra">
        <button className="texto" onClick={onVoltar}>‹ Voltar</button>
      </header>
      {dados === null && <main className="tela"><p className="suave">Aula não encontrada (a turma pode ter sido reimportada).</p></main>}
      {dados && (
        <main className="tela pilha aula">
          <div>
            <p className="turma-linha" style={{ color: dados.turma?.cor }}>
              {dados.turma?.nome}{dados.turma?.disciplina ? ` · ${dados.turma.disciplina}` : ''}
            </p>
            <p className="suave">
              {tituloDia(dados.aula.data)} · {dados.horario ? `${dados.horario.inicio}–${dados.horario.fim}` : `${dados.aula.ordemNoDia}ª aula`}
            </p>
          </div>

          {dados.aula.tipo !== 'aula' && <span className={`selo selo-${dados.aula.tipo} grande`}>{ROTULO_TIPO[dados.aula.tipo]}</span>}

          <section className="destaque">
            <h3 className="rotulo-secao">O que trabalhar</h3>
            <h2 className="tema-aula">{dados.aula.tema}</h2>
            {dados.aula.objetos && <p className="texto-longo">{dados.aula.objetos}</p>}
          </section>

          {(dados.aula.metodologias || dados.aula.procedimentos) && (
            <section className="cartao pilha">
              <h3 className="rotulo-secao">Como trabalhar</h3>
              {dados.aula.metodologias && (
                <div>
                  <h4>Metodologia</h4>
                  <p className="texto-longo">{dados.aula.metodologias}</p>
                </div>
              )}
              {dados.aula.procedimentos && (
                <div>
                  <h4>Procedimentos</h4>
                  <p className="texto-longo">{dados.aula.procedimentos}</p>
                </div>
              )}
            </section>
          )}

          <details className="cartao mais">
            <summary>Mais informações</summary>
            <dl className="resumo">
              {dados.aula.numero !== undefined && (<><dt>Nº da aula</dt><dd>{dados.aula.numero}</dd></>)}
              {dados.aula.trimestre && (<><dt>Trimestre</dt><dd>{dados.aula.trimestre}º</dd></>)}
            </dl>
            {dados.aula.competencia && (<><h4>Competência</h4><p className="texto-longo">{dados.aula.competencia}</p></>)}
            {dados.aula.habilidade && (<><h4>Habilidade</h4><p className="texto-longo">{dados.aula.habilidade}</p></>)}
            {dados.aula.ajustes && (<><h4>Ajustes da coordenação</h4><p className="texto-longo">{dados.aula.ajustes}</p></>)}
          </details>
        </main>
      )}
    </div>
  );
}
