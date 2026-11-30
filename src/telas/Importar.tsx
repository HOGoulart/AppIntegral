import { useState } from 'react';
import { salvarTurma } from '../dados/db';
import {
  detectarIntegral, ErroImportacao, mapeamentoPorNomes, nomesDoMapeamento, parsePlanilha,
  type Mapeamento, type ResultadoImportacao,
} from '../importacao/parserIntegral';
import type { Aba } from '../importacao/xlsx';
import type { Turma } from '../modelo/tipos';
import { CORES, novoId } from '../util';
import { MapearColunas } from './MapearColunas';
import { ResumoImportacao } from './ResumoImportacao';

type Etapa =
  | { tipo: 'arquivo' }
  | { tipo: 'aba'; arquivo: string; abas: Aba[] }
  | { tipo: 'mapear'; arquivo: string; aba: Aba; inicial?: Mapeamento }
  | { tipo: 'confirmar'; arquivo: string; aba: Aba; resultado: ResultadoImportacao; mapeamento: Mapeamento; manual: boolean };

const temConteudo = (a: Aba) => a.linhas.some((l) => l?.some((c) => String(c ?? '').trim()));

/**
 * Fluxo: escolher arquivo → escolher aba (se houver mais de uma) →
 * (modelo Integral: automático | outro modelo: mapear colunas) → nome, disciplina e cor → salvar.
 */
export function Importar({ turmaExistente, coresUsadas, onFim }: { turmaExistente?: Turma; coresUsadas: string[]; onFim: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>({ tipo: 'arquivo' });
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [lendo, setLendo] = useState(false);
  const [id] = useState(() => turmaExistente?.id ?? novoId());
  const [nome, setNome] = useState(turmaExistente?.nome ?? '');
  const [disciplina, setDisciplina] = useState(turmaExistente?.disciplina ?? '');
  const [cor, setCor] = useState(turmaExistente?.cor ?? CORES.find((c) => !coresUsadas.includes(c)) ?? CORES[0]);

  function lerComMapeamento(arquivo: string, aba: Aba, mapeamento: Mapeamento, manual: boolean) {
    try {
      const resultado = parsePlanilha(aba.linhas, { turmaId: id, mapeamento });
      if (!turmaExistente) {
        const nomeAba = /^(planilha|sheet|página)\s*\d*$/i.test(aba.nome) ? '' : aba.nome;
        setNome(resultado.info.turma ?? (nomeAba || arquivo.replace(/\.[^.]+$/, '')));
        setDisciplina(resultado.info.disciplina ?? '');
      }
      setErro('');
      setEtapa({ tipo: 'confirmar', arquivo, aba, resultado, mapeamento, manual });
    } catch (e) {
      setErro(e instanceof ErroImportacao ? e.message : 'Não consegui ler esta aba.');
      setEtapa({ tipo: 'mapear', arquivo, aba, inicial: mapeamento });
    }
  }

  function processarAba(arquivo: string, aba: Aba) {
    setErro('');
    setAviso('');
    // 1º: colunas que o professor já indicou para esta turma; 2º: modelo Integral; 3º: mapear na mão.
    const salvo = turmaExistente?.mapeamentoColunas;
    const doSalvo = salvo ? mapeamentoPorNomes(aba.linhas, salvo) : undefined;
    if (doSalvo) return lerComMapeamento(arquivo, aba, doSalvo, true);
    const integral = detectarIntegral(aba.linhas);
    if (integral) return lerComMapeamento(arquivo, aba, integral, false);
    if (salvo) setAviso('Não encontrei as mesmas colunas da última importação. Confira as colunas abaixo.');
    setEtapa({ tipo: 'mapear', arquivo, aba });
  }

  async function escolherArquivo(f: File) {
    setErro('');
    setLendo(true);
    try {
      const { lerPlanilha } = await import('../importacao/xlsx'); // SheetJS só carrega quando precisa
      const abas = lerPlanilha(new Uint8Array(await f.arrayBuffer())).filter(temConteudo);
      if (abas.length === 0) setErro('Este arquivo não tem nenhuma aba com conteúdo.');
      else if (abas.length === 1) processarAba(f.name, abas[0]);
      else setEtapa({ tipo: 'aba', arquivo: f.name, abas });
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
        // Guarda as colunas escolhidas à mão (pelo nome do cabeçalho) para a próxima reimportação.
        ...(etapa.manual ? { mapeamentoColunas: nomesDoMapeamento(etapa.aba.linhas, etapa.mapeamento) } : {}),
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
          <p>Este arquivo tem mais de uma aba. Qual delas tem o planejamento?</p>
          <div className="lista">
            {etapa.abas.map((a) => (
              <button key={a.nome} className="item" onClick={() => processarAba(etapa.arquivo, a)}>
                {a.nome} {detectarIntegral(a.linhas) && <span className="selo">modelo Integral</span>}
              </button>
            ))}
          </div>
        </>
      )}

      {erro && <p className="erro">{erro}</p>}
      {aviso && <p className="aviso">{aviso}</p>}

      {etapa.tipo === 'mapear' && (
        <MapearColunas
          key={etapa.aba.nome}
          linhas={etapa.aba.linhas}
          inicial={etapa.inicial}
          onConfirmar={(m) => { setAviso(''); lerComMapeamento(etapa.arquivo, etapa.aba, m, true); }}
          onCancelar={onFim}
        />
      )}

      {etapa.tipo === 'confirmar' && (
        <>
          <ResumoImportacao resultado={etapa.resultado} />
          <button
            className="texto alinhar-esquerda"
            onClick={() => setEtapa({ tipo: 'mapear', arquivo: etapa.arquivo, aba: etapa.aba, inicial: etapa.mapeamento })}
          >
            {etapa.manual ? 'Ajustar colunas' : 'As aulas não estão certas? Ajustar colunas'}
          </button>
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
