import { useEffect, useRef, useState } from 'react';
import { salvarTurma } from '../dados/db';
import {
  detectarIntegral, ErroImportacao, mapeamentoPorNomes, nomesDoMapeamento, parsePlanilha,
  type Mapeamento, type ResultadoImportacao,
} from '../importacao/parserIntegral';
import { baixarDoLink, ErroLink } from '../importacao/link';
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
export function Importar({
  turmaExistente, coresUsadas, atualizarDoLink = false, onFim,
}: {
  turmaExistente?: Turma;
  coresUsadas: string[];
  /** Busca de novo a planilha pelo link salvo na turma, sem passar pela escolha de arquivo. */
  atualizarDoLink?: boolean;
  onFim: () => void;
}) {
  const [etapa, setEtapa] = useState<Etapa>({ tipo: 'arquivo' });
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [lendo, setLendo] = useState(false);
  const [link, setLink] = useState(turmaExistente?.origemLink ?? '');
  const [linkUsado, setLinkUsado] = useState<string | undefined>();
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

  async function abrirPlanilha(nomeArquivo: string, dados: Uint8Array) {
    const { lerPlanilha } = await import('../importacao/xlsx'); // SheetJS só carrega quando precisa
    const abas = lerPlanilha(dados).filter(temConteudo);
    if (abas.length === 0) setErro('Esta planilha não tem nenhuma aba com conteúdo.');
    else if (abas.length === 1) processarAba(nomeArquivo, abas[0]);
    else setEtapa({ tipo: 'aba', arquivo: nomeArquivo, abas });
  }

  async function escolherArquivo(f: File) {
    setErro('');
    setLendo(true);
    try {
      setLinkUsado(undefined);
      await abrirPlanilha(f.name, new Uint8Array(await f.arrayBuffer()));
    } catch {
      setErro('Não consegui abrir o arquivo. Confira se é uma planilha .xlsx.');
    } finally {
      setLendo(false);
    }
  }

  async function buscarLink(texto: string) {
    setErro('');
    setLendo(true);
    try {
      const { dados, nome: nomeArquivo, link: limpo } = await baixarDoLink(texto);
      setLinkUsado(limpo);
      await abrirPlanilha(nomeArquivo, dados);
    } catch (e) {
      setErro(e instanceof ErroLink ? e.message : 'Não consegui ler a planilha deste link.');
    } finally {
      setLendo(false);
    }
  }

  // "Atualizar": busca pelo link salvo assim que a tela abre (uma vez só).
  const jaBuscou = useRef(false);
  useEffect(() => {
    if (atualizarDoLink && turmaExistente?.origemLink && !jaBuscou.current) {
      jaBuscou.current = true;
      buscarLink(turmaExistente.origemLink);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        // Link do Google Planilhas (permite "Atualizar" depois); importar por arquivo remove o link.
        ...(linkUsado ? { origemLink: linkUsado } : {}),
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
        <h2>{turmaExistente ? `${atualizarDoLink ? 'Atualizar' : 'Reimportar'} ${turmaExistente.nome}` : 'Importar planejamento'}</h2>
        <button className="texto" onClick={onFim}>Cancelar</button>
      </div>

      {etapa.tipo === 'arquivo' && lendo && atualizarDoLink && <p className="suave">Buscando a versão mais recente da planilha…</p>}

      {etapa.tipo === 'arquivo' && !(atualizarDoLink && (lendo || !erro)) && (
        <>
          {turmaExistente && <p className="aviso">As aulas atuais desta turma serão substituídas pelas da planilha.</p>}

          <section className="cartao pilha-curta">
            <h3>Pelo link do Google Planilhas</h3>
            <p className="suave pequeno">
              Na planilha: <strong>Compartilhar → Acesso geral → Qualquer pessoa com o link</strong> (Leitor) →{' '}
              <strong>Copiar link</strong>. Depois cole aqui.
            </p>
            <form
              className="linha-link"
              onSubmit={(e) => {
                e.preventDefault();
                if (link.trim()) buscarLink(link);
              }}
            >
              <input
                type="url"
                inputMode="url"
                placeholder="https://docs.google.com/spreadsheets/…"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                aria-label="Link do Google Planilhas"
                disabled={lendo}
              />
              <button className="primario" disabled={lendo || !link.trim()}>{lendo ? 'Buscando…' : 'Buscar'}</button>
            </form>
          </section>

          <section className="cartao pilha-curta">
            <h3>Ou por arquivo .xlsx</h3>
            <p className="suave pequeno">
              No computador: <strong>Arquivo → Fazer download → Microsoft Excel (.xlsx)</strong>.
            </p>
            <label className="botao-arquivo">
              {lendo ? 'Lendo…' : 'Escolher arquivo'}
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
          </section>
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
