import { useEffect, useRef, useState } from 'react';
import { criarTurma, db, salvarPlanejamento, sugerirPlanejamento } from '../dados/db';
import {
  detectarIntegral, ErroImportacao, mapeamentoPorNomes, nomesDoMapeamento, parsePlanilha,
  type Mapeamento, type ResultadoImportacao,
} from '../importacao/parserIntegral';
import { baixarDoLink, ErroLink } from '../importacao/link';
import type { Aba } from '../importacao/xlsx';
import type { Planejamento, Turma } from '../modelo/tipos';
import { novoId } from '../util';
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
 * (modelo Integral: automático | outro modelo: mapear colunas) → nome, disciplina e turmas → salvar.
 */
export function Importar({
  planoExistente, turmas, atualizarDoLink = false, onFim,
}: {
  planoExistente?: Planejamento;
  turmas: Turma[];
  /** Busca de novo a planilha pelo link salvo no planejamento, sem passar pela escolha de arquivo. */
  atualizarDoLink?: boolean;
  onFim: () => void;
}) {
  const [etapa, setEtapa] = useState<Etapa>({ tipo: 'arquivo' });
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [lendo, setLendo] = useState(false);
  const [link, setLink] = useState(planoExistente?.origemLink ?? '');
  const [linkUsado, setLinkUsado] = useState<string | undefined>();
  const [id] = useState(() => planoExistente?.id ?? novoId());
  const [nome, setNome] = useState(planoExistente?.nome ?? '');
  const [disciplina, setDisciplina] = useState(planoExistente?.disciplina ?? '');
  const [ligar, setLigar] = useState<Set<string>>(new Set());
  const [novas, setNovas] = useState('');

  function lerComMapeamento(arquivo: string, aba: Aba, mapeamento: Mapeamento, manual: boolean) {
    try {
      const resultado = parsePlanilha(aba.linhas, { planejamentoId: id, mapeamento });
      if (!planoExistente) {
        const nomeAba = /^(planilha|sheet|página)\s*\d*$/i.test(aba.nome) ? '' : aba.nome;
        const n = resultado.info.turma ?? (nomeAba || arquivo.replace(/\.[^.]+$/, ''));
        setNome(n);
        setDisciplina(resultado.info.disciplina ?? '');
        // Turmas sem planejamento cujo nome combina (ex.: 2A e 2B → "2ª série") já vêm marcadas.
        const doPlano = { id, nome: n } as Planejamento;
        setLigar(new Set(turmas.filter((t) => !t.planejamentoId && sugerirPlanejamento(t.nome, [doPlano])).map((t) => t.id)));
        if (turmas.length === 0) setNovas(n);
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
    const salvo = planoExistente?.mapeamentoColunas;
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
    if (atualizarDoLink && planoExistente?.origemLink && !jaBuscou.current) {
      jaBuscou.current = true;
      buscarLink(planoExistente.origemLink);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function salvar() {
    if (etapa.tipo !== 'confirmar') return;
    const r = etapa.resultado;
    await salvarPlanejamento(
      {
        id,
        nome: nome.trim() || 'Planejamento',
        disciplina: disciplina.trim(),
        origemArquivo: etapa.arquivo,
        inicio: r.info.inicio,
        fim: r.info.fim,
        // Link do Google Planilhas (permite "Atualizar" depois); importar por arquivo remove o link.
        ...(linkUsado ? { origemLink: linkUsado } : {}),
        importadoEm: new Date().toISOString(),
        // Guarda as colunas escolhidas à mão (pelo nome do cabeçalho) para a próxima reimportação.
        ...(etapa.manual ? { mapeamentoColunas: nomesDoMapeamento(etapa.aba.linhas, etapa.mapeamento) } : {}),
      },
      r.aulas,
      r.diasSemAula,
    );
    for (const turmaId of ligar) await db.turmas.update(turmaId, { planejamentoId: id });
    for (const n of novas.split(',').map((x) => x.trim()).filter(Boolean)) await criarTurma(n, id);
    // Pede ao navegador para não apagar os dados quando faltar espaço.
    navigator.storage?.persist?.().catch(() => {});
    onFim();
  }

  return (
    <div className="pilha">
      <div className="linha-titulo">
        <h2>{planoExistente ? `${atualizarDoLink ? 'Atualizar' : 'Reimportar'} ${planoExistente.nome}` : 'Importar planejamento'}</h2>
        <button className="texto" onClick={onFim}>Cancelar</button>
      </div>

      {etapa.tipo === 'arquivo' && lendo && atualizarDoLink && <p className="suave">Buscando a versão mais recente da planilha…</p>}

      {etapa.tipo === 'arquivo' && !(atualizarDoLink && (lendo || !erro)) && (
        <>
          {planoExistente && <p className="aviso">As aulas atuais deste planejamento serão substituídas pelas da planilha.</p>}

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
            <span>Nome do planejamento</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: 2ª série" />
          </label>
          <label className="campo">
            <span>Disciplina</span>
            <input value={disciplina} onChange={(e) => setDisciplina(e.target.value)} placeholder="Ex.: Física" />
          </label>
          {!planoExistente && (
            <section className="cartao pilha-curta">
              <h3>Turmas que seguem este planejamento</h3>
              {turmas.length > 0 && (
                <div className="chips">
                  {turmas.map((t) => {
                    const sel = ligar.has(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={sel ? 'chip ativo' : 'chip'}
                        aria-pressed={sel}
                        style={sel ? { background: t.cor, borderColor: t.cor } : { borderColor: t.cor }}
                        onClick={() => setLigar((s) => { const n = new Set(s); if (sel) n.delete(t.id); else n.add(t.id); return n; })}
                      >
                        {t.nome}
                      </button>
                    );
                  })}
                </div>
              )}
              <label className="campo">
                <span>{turmas.length ? 'Criar outras turmas' : 'Criar turmas'} (separe por vírgula)</span>
                <input value={novas} onChange={(e) => setNovas(e.target.value)} placeholder="Ex.: 2A, 2B" />
              </label>
              <p className="pequeno suave">Uma planilha pode servir a várias turmas, cada uma com o seu horário.</p>
            </section>
          )}
          <button className="primario" disabled={!nome.trim() || etapa.resultado.aulas.length === 0} onClick={salvar}>
            {planoExistente ? 'Substituir planejamento' : 'Salvar planejamento'}
          </button>
          {etapa.resultado.aulas.length === 0 && <p className="erro">Nenhuma aula encontrada nesta aba.</p>}
        </>
      )}
    </div>
  );
}
