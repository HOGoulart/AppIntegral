import { useMemo, useState } from 'react';
import {
  CAMPOS, ErroImportacao, letraColuna, lerData, mapearColunas, parsePlanilha, sugerirCabecalho,
  type Campo, type Celula, type Mapeamento,
} from '../importacao/parserIntegral';
import { dataBr } from '../util';

const curto = (s: string, n = 40) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function mostrar(c: Celula): string {
  if (typeof c === 'number' && c > 20000 && c < 80000) return dataBr(lerData(c, 0));
  return String(c ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Para planilhas fora do modelo Integral: o professor indica a linha do cabeçalho
 * e qual coluna é cada campo (só data e tema são obrigatórios). Mostra a prévia ao vivo.
 */
export function MapearColunas({
  linhas, inicial, onConfirmar, onCancelar,
}: {
  linhas: Celula[][];
  inicial?: Mapeamento;
  onConfirmar: (m: Mapeamento) => void;
  onCancelar: () => void;
}) {
  const [linhaCab, setLinhaCab] = useState(() => inicial?.linhaCabecalho ?? sugerirCabecalho(linhas));
  const [colunas, setColunas] = useState<Partial<Record<Campo, number>>>(() => inicial?.colunas ?? mapearColunas(linhas[linhaCab]));

  // Linhas candidatas a cabeçalho: as primeiras 20 que não estão vazias.
  const candidatas = useMemo(
    () => linhas.slice(0, 20).map((l, i) => ({ i, l: l ?? [] })).filter(({ l }) => l.some((c) => mostrar(c))),
    [linhas],
  );

  // Colunas disponíveis: as que têm cabeçalho ou algum dado, com um exemplo do conteúdo.
  const opcoes = useMemo(() => {
    const cab = linhas[linhaCab] ?? [];
    const dados = linhas.slice(linhaCab + 1);
    const largura = Math.max(cab.length, ...dados.slice(0, 50).map((l) => l?.length ?? 0));
    return Array.from({ length: largura }, (_, i) => {
      const exemplo = dados.map((l) => mostrar(l?.[i])).find(Boolean) ?? '';
      return { i, titulo: mostrar(cab[i]), exemplo };
    }).filter((o) => o.titulo || o.exemplo);
  }, [linhas, linhaCab]);

  const mapeamento: Mapeamento = { linhaCabecalho: linhaCab, colunas };
  const previa = useMemo(() => {
    if (colunas.data === undefined || colunas.tema === undefined) return { erro: 'Escolha pelo menos as colunas da data e do tema.' };
    try {
      return { resultado: parsePlanilha(linhas, { planejamentoId: 'previa', mapeamento: { linhaCabecalho: linhaCab, colunas } }) };
    } catch (e) {
      return { erro: e instanceof ErroImportacao ? e.message : 'Não consegui ler com estas colunas.' };
    }
  }, [linhas, linhaCab, colunas]);

  function mudarCabecalho(i: number) {
    setLinhaCab(i);
    setColunas(mapearColunas(linhas[i])); // novo palpite a partir dos nomes da nova linha
  }

  function mudarColuna(campo: Campo, valor: string) {
    setColunas((c) => {
      const novo = { ...c };
      if (valor === '') delete novo[campo];
      else novo[campo] = +valor;
      return novo;
    });
  }

  const r = previa.resultado;

  return (
    <div className="pilha">
      <p>
        Esta planilha não está no modelo Integral. Indique onde está cada informação. Só <strong>data</strong> e{' '}
        <strong>tema</strong> são obrigatórios; o app lembra destas escolhas para a próxima importação.
      </p>

      <label className="campo">
        <span>Linha do cabeçalho (nomes das colunas)</span>
        <select value={linhaCab} onChange={(e) => mudarCabecalho(+e.target.value)}>
          {candidatas.map(({ i, l }) => (
            <option key={i} value={i}>
              Linha {i + 1}: {curto(l.map(mostrar).filter(Boolean).join(' | '), 60)}
            </option>
          ))}
        </select>
      </label>

      <section className="cartao pilha-curta">
        {CAMPOS.map(({ campo, rotulo, obrigatorio }) => (
          <label key={campo} className="campo">
            <span>{rotulo}{obrigatorio && <strong className="obrigatorio"> *</strong>}</span>
            <select value={colunas[campo] ?? ''} onChange={(e) => mudarColuna(campo, e.target.value)}>
              <option value="">{obrigatorio ? 'Escolha a coluna…' : '— não usar —'}</option>
              {opcoes.map((o) => (
                <option key={o.i} value={o.i}>
                  {letraColuna(o.i)} — {o.titulo ? curto(o.titulo, 30) : `ex.: ${curto(o.exemplo, 30)}`}
                </option>
              ))}
            </select>
          </label>
        ))}
      </section>

      <section className="cartao">
        <h3>Prévia</h3>
        {previa.erro && <p className="erro">{previa.erro}</p>}
        {r && (
          <>
            <p>
              <strong>{r.resumo.totalAulas}</strong> aulas
              {r.resumo.primeiraAula && <> · {dataBr(r.resumo.primeiraAula)} a {dataBr(r.resumo.ultimaAula)}</>}
              {r.diasSemAula.length > 0 && <> · {r.diasSemAula.length} dias sem aula</>}
            </p>
            {r.aulas.length === 0 && <p className="aviso">Nenhuma aula encontrada. Confira a coluna da data.</p>}
            <ul className="previa-aulas">
              {r.aulas.slice(0, 4).map((a) => (
                <li key={a.id}><span className="suave">{dataBr(a.data, false)}</span> {curto(a.tema, 60)}</li>
              ))}
            </ul>
            {r.resumo.avisos.length > 0 && <p className="aviso pequeno">{r.resumo.avisos.length} aviso(s), por exemplo: {r.resumo.avisos[0]}</p>}
          </>
        )}
      </section>

      <button className="primario" disabled={!r || r.aulas.length === 0} onClick={() => onConfirmar(mapeamento)}>
        Usar estas colunas
      </button>
      <button onClick={onCancelar}>Cancelar</button>
    </div>
  );
}
