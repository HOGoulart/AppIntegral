import { useState } from 'react';
import { salvarTurma } from '../dados/db';
import { acharCabecalho, ErroImportacao, parsePlanilhaIntegral, type ResultadoImportacao } from '../importacao/parserIntegral';
import type { Aba } from '../importacao/xlsx';
import type { Turma } from '../modelo/tipos';
import { CORES, novoId } from '../util';
import { ResumoImportacao } from './ResumoImportacao';

type Etapa =
  | { tipo: 'arquivo' }
  | { tipo: 'aba'; arquivo: string; abas: Aba[] }
  | { tipo: 'confirmar'; arquivo: string; resultado: ResultadoImportacao };

/** Fluxo: escolher arquivo → escolher aba (se houver mais de uma) → nome, disciplina e cor → salvar. */
export function Importar({ turmaExistente, coresUsadas, onFim }: { turmaExistente?: Turma; coresUsadas: string[]; onFim: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>({ tipo: 'arquivo' });
  const [erro, setErro] = useState('');
  const [lendo, setLendo] = useState(false);
  const [id] = useState(() => turmaExistente?.id ?? novoId());
  const [nome, setNome] = useState(turmaExistente?.nome ?? '');
  const [disciplina, setDisciplina] = useState(turmaExistente?.disciplina ?? '');
  const [cor, setCor] = useState(turmaExistente?.cor ?? CORES.find((c) => !coresUsadas.includes(c)) ?? CORES[0]);

  function processarAba(arquivo: string, aba: Aba) {
    try {
      const resultado = parsePlanilhaIntegral(aba.linhas, { turmaId: id });
      if (!turmaExistente) {
        setNome(resultado.info.turma ?? aba.nome.replace(/^Planilha\s*\d*$/i, '') ?? '');
        setDisciplina(resultado.info.disciplina ?? '');
      }
      setErro('');
      setEtapa({ tipo: 'confirmar', arquivo, resultado });
    } catch (e) {
      setErro(e instanceof ErroImportacao ? e.message : 'Não consegui ler esta aba.');
    }
  }

  async function escolherArquivo(f: File) {
    setErro('');
    setLendo(true);
    try {
      const { lerPlanilha } = await import('../importacao/xlsx'); // SheetJS só carrega quando precisa
      const abas = lerPlanilha(new Uint8Array(await f.arrayBuffer()));
      const validas = abas.filter((a) => acharCabecalho(a.linhas) >= 0);
      if (validas.length === 0) {
        setErro(
          'Não encontrei um planejamento neste arquivo. Ele precisa ter uma linha de cabeçalho com as colunas "Cronograma" e "Tema".',
        );
      } else if (validas.length === 1) {
        processarAba(f.name, validas[0]);
      } else {
        setEtapa({ tipo: 'aba', arquivo: f.name, abas: validas });
      }
    } catch {
      setErro('Não consegui abrir o arquivo. Confira se é uma planilha .xlsx.');
    } finally {
      setLendo(false);
    }
  }

  async function salvar() {
    if (etapa.tipo !== 'confirmar') return;
    const r = etapa.resultado;
    await salvarTurma(
      {
        id,
        nome: nome.trim() || 'Turma',
        disciplina: disciplina.trim(),
        cor,
        origemArquivo: etapa.arquivo,
        importadoEm: new Date().toISOString(),
      },
      r.aulas,
      r.diasSemAula,
    );
    // Pede ao navegador para não apagar os dados quando faltar espaço.
    navigator.storage?.persist?.().catch(() => {});
    onFim();
  }

  return (
    <div className="pilha">
      <div className="linha-titulo">
        <h2>{turmaExistente ? `Reimportar ${turmaExistente.nome}` : 'Importar planejamento'}</h2>
        <button className="texto" onClick={onFim}>Cancelar</button>
      </div>

      {etapa.tipo === 'arquivo' && (
        <>
          <p className="suave">
            No Google Planilhas: <strong>Arquivo → Fazer download → Microsoft Excel (.xlsx)</strong>. Depois escolha o arquivo aqui.
          </p>
          {turmaExistente && <p className="aviso">As aulas atuais desta turma serão substituídas pelas do novo arquivo.</p>}
          <label className="botao-arquivo primario">
            {lendo ? 'Lendo…' : 'Escolher arquivo .xlsx'}
            <input
              type="file"
              accept=".xlsx,.xls,.ods,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={lendo}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) escolherArquivo(f);
              }}
            />
          </label>
        </>
      )}

      {etapa.tipo === 'aba' && (
        <>
          <p>Este arquivo tem mais de uma aba com planejamento. Qual delas?</p>
          <div className="lista">
            {etapa.abas.map((a) => (
              <button key={a.nome} className="item" onClick={() => processarAba(etapa.arquivo, a)}>{a.nome}</button>
            ))}
          </div>
        </>
      )}

      {erro && <p className="erro">{erro}</p>}

      {etapa.tipo === 'confirmar' && (
        <>
          <ResumoImportacao resultado={etapa.resultado} />
          <label className="campo">
            <span>Nome da turma</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: 3ª série A" />
          </label>
          <label className="campo">
            <span>Disciplina</span>
            <input value={disciplina} onChange={(e) => setDisciplina(e.target.value)} placeholder="Ex.: Física" />
          </label>
          <fieldset className="campo">
            <legend>Cor</legend>
            <div className="cores">
              {CORES.map((c) => (
                <button key={c} type="button" aria-label={`Cor ${c}`} className={c === cor ? 'ativo' : ''} style={{ background: c }} onClick={() => setCor(c)} />
              ))}
            </div>
          </fieldset>
          <button className="primario" disabled={!nome.trim() || etapa.resultado.aulas.length === 0} onClick={salvar}>
            {turmaExistente ? 'Substituir planejamento' : 'Salvar turma'}
          </button>
          {etapa.resultado.aulas.length === 0 && <p className="erro">Nenhuma aula encontrada nesta aba.</p>}
        </>
      )}
    </div>
  );
}
