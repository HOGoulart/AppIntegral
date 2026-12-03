import { useEffect, useState } from 'react';
import type { Ocorrencia } from '../agenda';
import { ROTULO_TIPO, tituloDia } from '../calendario';
import { marcarAula } from '../dados/db';
import { useAgenda } from '../dados/useAgenda';
import type { EstadoMarcacao, Marcacao } from '../modelo/tipos';
import { chaveMarca, proximaQueRecebe, ROTULO_MARCACAO, type Pendencia } from '../pendencias';
import { dataBr } from '../util';

export function AulaDetalhe({ id, onVoltar, abrirAula }: { id: string; onVoltar: () => void; abrirAula: (id: string) => void }) {
  const agenda = useAgenda();
  if (!agenda) return <div className="sobreposicao" />;

  const o = agenda.porId.get(id);
  const turma = o && agenda.turmas.find((t) => t.id === o.turmaId);
  const plano = turma?.planejamentoId ? agenda.planejamentos.find((p) => p.id === turma.planejamentoId) : undefined;
  const daTurma = o ? agenda.porTurma.get(o.turmaId)?.ocorrencias ?? [] : [];
  const marcacao = o ? agenda.marcas.get(chaveMarca(o.turmaId, o.indice)) : undefined;
  const pendencias = agenda.pendencias.get(id) ?? [];
  const aula = o?.aula;

  return (
    <div className="sobreposicao">
      <header className="barra">
        <button className="texto" onClick={onVoltar}>‹ Voltar</button>
      </header>
      {!o && <main className="tela"><p className="suave">Aula não encontrada (o horário ou o planejamento mudou).</p></main>}
      {o && turma && (
        <main className="tela pilha aula">
          <div>
            <p className="turma-linha" style={{ color: turma.cor }}>
              {turma.nome}{plano?.disciplina ? ` · ${plano.disciplina}` : ''}
            </p>
            <p className="suave">
              {tituloDia(o.data)} · {o.inicio ? `${o.inicio}–${o.fim}` : `${o.ordemNoDia}ª aula`}
              {aula ? ` · aula ${aula.numero ?? aula.sequencia}` : ''}
            </p>
          </div>

          {(aula?.tipo && aula.tipo !== 'aula') || (marcacao && aula) ? (
            <div className="selos">
              {aula && aula.tipo !== 'aula' && <span className={`selo selo-${aula.tipo} grande`}>{ROTULO_TIPO[aula.tipo]}</span>}
              {marcacao && aula && <span className="selo selo-marcada grande">{ROTULO_MARCACAO[marcacao.estado]}</span>}
            </div>
          ) : null}

          {pendencias.length > 0 && <Pendencias lista={pendencias} abrirAula={abrirAula} />}

          {!aula && (
            <section className="cartao">
              <h3>Horário livre</h3>
              <p className="suave">
                Todas as aulas do planejamento já foram distribuídas antes deste horário. Ele pode ser usado para reposição ou revisão.
              </p>
            </section>
          )}

          {aula && (
            <>
              <section className="destaque">
                <h3 className="rotulo-secao">O que trabalhar</h3>
                <h2 className="tema-aula">{aula.tema}</h2>
                {aula.objetos && <p className="texto-longo">{aula.objetos}</p>}
              </section>

              {(aula.metodologias || aula.procedimentos) && (
                <section className="cartao pilha">
                  <h3 className="rotulo-secao">Como trabalhar</h3>
                  {aula.metodologias && (
                    <div>
                      <h4>Metodologia</h4>
                      <p className="texto-longo">{aula.metodologias}</p>
                    </div>
                  )}
                  {aula.procedimentos && (
                    <div>
                      <h4>Procedimentos</h4>
                      <p className="texto-longo">{aula.procedimentos}</p>
                    </div>
                  )}
                </section>
              )}

              <MarcarAula key={o.id} ocorrencia={o} marcacao={marcacao} proxima={proximaQueRecebe(o, daTurma)} />

              <details className="cartao mais">
                <summary>Mais informações</summary>
                <dl className="resumo">
                  {aula.numero !== undefined && (<><dt>Nº da aula</dt><dd>{aula.numero}</dd></>)}
                  {aula.trimestre && (<><dt>Trimestre</dt><dd>{aula.trimestre}º</dd></>)}
                  <dt>Data na planilha</dt><dd>{dataBr(aula.data, false)}</dd>
                </dl>
                {aula.competencia && (<><h4>Competência</h4><p className="texto-longo">{aula.competencia}</p></>)}
                {aula.habilidade && (<><h4>Habilidade</h4><p className="texto-longo">{aula.habilidade}</p></>)}
                {aula.ajustes && (<><h4>Ajustes da coordenação</h4><p className="texto-longo">{aula.ajustes}</p></>)}
              </details>
            </>
          )}
        </main>
      )}
    </div>
  );
}

function Pendencias({ lista, abrirAula }: { lista: Pendencia[]; abrirAula: (id: string) => void }) {
  return (
    <section className="cartao pendencias pilha-curta">
      <h3 className="rotulo-secao">
        {lista.length === 1 ? `Pendente da aula de ${dataBr(lista[0].ocorrencia.data, false)}` : `${lista.length} aulas pendentes`}
      </h3>
      {lista.map(({ ocorrencia, marcacao }) => (
        <button key={ocorrencia.id} className="item-pendente" onClick={() => abrirAula(ocorrencia.id)}>
          <span className="item-topo">
            <span className="quando">{dataBr(ocorrencia.data, false)}</span>
            <span className="selo selo-marcada">{ROTULO_MARCACAO[marcacao.estado]}</span>
          </span>
          <span className="tema">{ocorrencia.aula?.tema}</span>
          {ocorrencia.aula?.objetos && <span className="pequeno suave limitar">{ocorrencia.aula.objetos}</span>}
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

function MarcarAula({ ocorrencia: o, marcacao, proxima }: { ocorrencia: Ocorrencia; marcacao?: Marcacao; proxima?: Ocorrencia }) {
  const [nota, setNota] = useState(marcacao?.nota ?? '');
  useEffect(() => setNota(marcacao?.nota ?? ''), [marcacao?.nota]);
  const marcar = (estado?: EstadoMarcacao) => marcarAula(o.turmaId, o.indice, estado, nota);

  return (
    <section className="cartao pilha-curta">
      <h3 className="rotulo-secao">A aula não aconteceu como planejado?</h3>
      <div className="segmentado">
        {OPCOES.map((op) => {
          const ativo = marcacao?.estado === op.estado;
          return (
            <button key={op.estado} className={ativo ? 'ativo' : ''} aria-pressed={ativo} onClick={() => marcar(ativo ? undefined : op.estado)}>
              {op.nome}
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
              onBlur={() => nota.trim() !== (marcacao.nota ?? '') && marcar(marcacao.estado)}
              placeholder={marcacao.estado === 'incompleta' ? 'Ex.: exercícios 3 a 5 e a simulação' : ''}
            />
          </label>
          <p className="pequeno suave">
            {proxima
              ? `O conteúdo vai aparecer na próxima aula da turma: ${tituloDia(proxima.data).toLowerCase()}${proxima.data === o.data ? ` (${proxima.ordemNoDia}ª aula)` : ''}.`
              : 'Não há outra aula desta turma no ano para receber o conteúdo.'}{' '}
            Toque de novo no botão para desmarcar.
          </p>
        </>
      ) : (
        <p className="pequeno suave">Marque só se precisar: o conteúdo passa para a próxima aula da turma.</p>
      )}
    </section>
  );
}
