import type { ResultadoImportacao } from '../importacao/parserIntegral';
import { dataBr } from '../util';

export function ResumoImportacao({ resultado: r }: { resultado: ResultadoImportacao }) {
  const avaliacoes = r.aulas.filter((a) => a.tipo === 'avaliacao' || a.tipo === 'reavaliacao').length;
  return (
    <section className="cartao">
      <h3>Resumo da leitura</h3>
      <dl className="resumo">
        <dt>Aulas</dt>
        <dd>{r.resumo.totalAulas}</dd>
        <dt>Período</dt>
        <dd>{dataBr(r.resumo.primeiraAula)} a {dataBr(r.resumo.ultimaAula)}</dd>
        <dt>Avaliações</dt>
        <dd>{avaliacoes}</dd>
        <dt>Dias sem aula</dt>
        <dd>{r.diasSemAula.length}</dd>
        <dt>Linhas ignoradas</dt>
        <dd>{r.resumo.linhasIgnoradas}</dd>
      </dl>
      {r.diasSemAula.length > 0 && (
        <details>
          <summary>Feriados e recessos</summary>
          <ul>
            {r.diasSemAula.map((d) => (
              <li key={d.data}>{dataBr(d.data, false)} — {d.rotulo}</li>
            ))}
          </ul>
        </details>
      )}
      {r.resumo.avisos.length > 0 && (
        <details open>
          <summary className="aviso">{r.resumo.avisos.length} aviso(s)</summary>
          <ul>
            {r.resumo.avisos.map((a, i) => <li key={i}>{a}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}
