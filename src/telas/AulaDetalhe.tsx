import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { diaDaSemana, ROTULO_TIPO, tituloDia } from '../calendario';
import { db, marcarAula } from '../dados/db';
import type { Aula, EstadoMarcacao, Marcacao } from '../modelo/tipos';
import { calcularPendencias, proximaQueRecebe, ROTULO_MARCACAO, type Pendencia } from '../pendencias';
import { dataBr } from '../util';

export function AulaDetalhe({ id, onVoltar, abrirAula }: { id: string; onVoltar: () => void; abrirAula: (id: string) => void }) {
  const dados = useLiveQuery(async () => {
    const aula = await db.aulas.get(id);
    if (!aula) return null;
    const [turma, horario, aulasDaTurma, marcacoes] = await Promise.all([
      db.turmas.get(aula.turmaId),
      db.horarios.get([aula.turmaId, diaDaSemana(aula.data), aula.ordemNoDia]),
      db.aulas.where('turmaId').equals(aula.turmaId).toArray(),
      db.marcacoes.where('turmaId').equals(aula.turmaId).toArray(),
    ]);
    const marcacao = marcacoes.find((m) => m.data === aula.data && m.ordemNoDia === aula.ordemNoDia);
    const pendencias = calcularPendencias(aulasDaTurma, marcacoes).get(aula.id) ?? [];
    return { aula, turma, horario, marcacao, pendencias, proxima: proximaQueRecebe(aula, aulasDaTurma) };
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

          {(dados.aula.tipo !== 'aula' || dados.marcacao) && (
            <div className="selos">
              {dados.aula.tipo !== 'aula' && <span className={`selo selo-${dados.aula.tipo} grande`}>{ROTULO_TIPO[dados.aula.tipo]}</span>}
              {dados.marcacao && <span className="selo selo-marcada grande">{ROTULO_MARCACAO[dados.marcacao.estado]}</span>}
            </div>
          )}

          {dados.pendencias.length > 0 && <Pendencias lista={dados.pendencias} abrirAula={abrirAula} />}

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

          <MarcarAula key={dados.aula.id} aula={dados.aula} marcacao={dados.marcacao} proxima={dados.proxima} />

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

function Pendencias({ lista, abrirAula }: { lista: Pendencia[]; abrirAula: (id: string) => void }) {
  return (
    <section className="cartao pendencias pilha-curta">
      <h3 className="rotulo-secao">
        {lista.length === 1 ? `Pendente da aula de ${dataBr(lista[0].aula.data, false)}` : `${lista.length} aulas pendentes`}
      </h3>
      {lista.map(({ aula, marcacao }) => (
        <button key={aula.id} className="item-pendente" onClick={() => abrirAula(aula.id)}>
          <span className="item-topo">
            <span className="quando">{dataBr(aula.data, false)}</span>
            <span className="selo selo-marcada">{ROTULO_MARCACAO[marcacao.estado]}</span>
          </span>
          <span className="tema">{aula.tema}</span>
          {aula.objetos && <span className="pequeno suave limitar">{aula.objetos}</span>}
          {marcacao.nota && <span className="nota">Faltou: {marcacao.nota}</span>}
        </button>
      ))}
    </section>
  );
}

const OPCOES: { estado: EstadoMarcacao; nome: string }[] = [
  { estado: 'nao-realizada', nome: 'Não realizada' },
  { estado: 'incompleta', nome: 'Incompleta' },
];

function MarcarAula({ aula, marcacao, proxima }: { aula: Aula; marcacao?: Marcacao; proxima?: Aula }) {
  const [nota, setNota] = useState(marcacao?.nota ?? '');
  useEffect(() => setNota(marcacao?.nota ?? ''), [marcacao?.nota]);

  return (
    <section className="cartao pilha-curta">
      <h3 className="rotulo-secao">A aula não aconteceu como planejado?</h3>
      <div className="segmentado">
        {OPCOES.map((o) => {
          const ativo = marcacao?.estado === o.estado;
          return (
            <button key={o.estado} className={ativo ? 'ativo' : ''} aria-pressed={ativo} onClick={() => marcarAula(aula, ativo ? undefined : o.estado, nota)}>
              {o.nome}
            </button>
          );
        })}
      </div>
      {marcacao ? (
        <>
          <label className="campo">
            <span>{marcacao.estado === 'incompleta' ? 'O que faltou? (opcional)' : 'Observação (opcional)'}</span>
            <textarea
              rows={2}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              onBlur={() => nota.trim() !== (marcacao.nota ?? '') && marcarAula(aula, marcacao.estado, nota)}
              placeholder={marcacao.estado === 'incompleta' ? 'Ex.: exercícios 3 a 5 e a simulação' : ''}
            />
          </label>
          <p className="pequeno suave">
            {proxima
              ? `O conteúdo vai aparecer na próxima aula da turma: ${tituloDia(proxima.data).toLowerCase()}${proxima.data === aula.data ? ` (${proxima.ordemNoDia}ª aula)` : ''}.`
              : 'Não há outra aula desta turma no planejamento para receber o conteúdo.'}{' '}
            Toque de novo no botão para desmarcar.
          </p>
        </>
      ) : (
        <p className="pequeno suave">Marque só se precisar: o conteúdo passa para a próxima aula da turma.</p>
      )}
    </section>
  );
}
