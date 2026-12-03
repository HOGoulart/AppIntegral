import { useLiveQuery } from 'dexie-react-hooks';
import { Fragment, useState } from 'react';
import { criarTurma, db, lerGrade, ordenarPorNome, salvarGradeSemanal } from '../dados/db';
import { somarMinutos } from '../grade';
import type { GradeSemanal } from '../modelo/tipos';
import { novoId } from '../util';

const DIAS = [
  { n: 1, nome: 'Seg' }, { n: 2, nome: 'Ter' }, { n: 3, nome: 'Qua' }, { n: 4, nome: 'Qui' }, { n: 5, nome: 'Sex' }, { n: 6, nome: 'Sáb' },
];
const NOVA = '__nova';

export function HorarioSemanal() {
  const grade = useLiveQuery(lerGrade, []);
  const turmas = useLiveQuery(() => db.turmas.toArray().then(ordenarPorNome), []);
  const [sabado, setSabado] = useState<boolean | null>(null);
  if (!grade || !turmas) return null;

  const comSabado = sabado ?? Object.keys(grade.celulas).some((k) => k.endsWith('|6'));
  const dias = DIAS.filter((d) => d.n <= 5 || comSabado);
  const corDe = new Map(turmas.map((t) => [t.id, t.cor]));
  const salvar = (g: Partial<GradeSemanal>) => salvarGradeSemanal({ ...grade, ...g });

  async function escolher(linhaId: string, dia: number, valor: string) {
    let turmaId = valor;
    if (valor === NOVA) {
      const nome = prompt('Nome da nova turma (como aparece no horário, ex.: 2A):');
      if (!nome?.trim()) return;
      turmaId = (await criarTurma(nome)).id;
    }
    const celulas = { ...grade!.celulas };
    if (turmaId) celulas[`${linhaId}|${dia}`] = turmaId;
    else delete celulas[`${linhaId}|${dia}`];
    await salvar({ celulas });
  }

  function adicionarLinha() {
    const ultima = [...grade!.linhas].sort((a, b) => a.inicio.localeCompare(b.inicio)).at(-1);
    salvar({ linhas: [...grade!.linhas, { id: novoId(), inicio: ultima ? somarMinutos(ultima.inicio, grade!.duracao) : '07:00' }] });
  }

  function removerLinha(id: string) {
    const ocupada = Object.keys(grade!.celulas).some((k) => k.startsWith(`${id}|`));
    if (ocupada && !confirm('Remover este horário e as turmas marcadas nele?')) return;
    salvar({
      linhas: grade!.linhas.filter((l) => l.id !== id),
      celulas: Object.fromEntries(Object.entries(grade!.celulas).filter(([k]) => !k.startsWith(`${id}|`))),
    });
  }

  const ordenar = () => salvar({ linhas: [...grade.linhas].sort((a, b) => a.inicio.localeCompare(b.inicio)) });

  return (
    <main className="tela pilha">
      <h1>Horário</h1>
      <p className="suave">
        Igual ao horário da escola: horários nas linhas, dias nas colunas. Toque numa célula para escolher a turma. O calendário de
        cada turma sai daqui.
      </p>

      <div className="grade-semanal" style={{ gridTemplateColumns: `64px repeat(${dias.length}, minmax(0, 1fr)) 24px` }}>
        <div className="gs-cab">Hor</div>
        {dias.map((d) => <div key={d.n} className="gs-cab">{d.nome}</div>)}
        <div />
        {grade.linhas.map((l) => (
          <Fragment key={l.id}>
            <input
              type="time"
              className="gs-hora"
              aria-label="Início da aula"
              value={l.inicio}
              onChange={(e) => e.target.value && salvar({ linhas: grade.linhas.map((x) => (x.id === l.id ? { ...x, inicio: e.target.value } : x)) })}
              onBlur={ordenar}
            />
            {dias.map((d) => {
              const turmaId = grade.celulas[`${l.id}|${d.n}`] ?? '';
              return (
                <select
                  key={d.n}
                  className={turmaId ? 'gs-celula ocupada' : 'gs-celula'}
                  style={turmaId ? { background: corDe.get(turmaId) } : undefined}
                  aria-label={`${d.nome} ${l.inicio}`}
                  value={turmaId}
                  onChange={(e) => escolher(l.id, d.n, e.target.value)}
                >
                  <option value="">—</option>
                  {turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                  <option value={NOVA}>+ Nova turma…</option>
                </select>
              );
            })}
            <button className="gs-remover" aria-label={`Remover horário ${l.inicio}`} onClick={() => removerLinha(l.id)}>×</button>
          </Fragment>
        ))}
      </div>

      <button onClick={adicionarLinha}>+ Adicionar horário</button>

      <section className="cartao pilha-curta">
        <label className="campo linha-campo">
          <span>Duração de cada aula</span>
          <span className="com-sufixo">
            <input
              type="number"
              inputMode="numeric"
              min={10}
              max={240}
              value={grade.duracao}
              onChange={(e) => +e.target.value > 0 && salvar({ duracao: +e.target.value })}
            />
            min
          </span>
        </label>
        <label className="linha-check">
          <input type="checkbox" checked={comSabado} onChange={(e) => setSabado(e.target.checked)} /> Tem aula no sábado
        </label>
      </section>

      <p className="pequeno suave">
        As aulas do planejamento seguem a numeração (aula 1, 2, 3…): a aula 1 vai para o primeiro horário da turma no ano, a aula 2
        para o seguinte, e assim por diante, pulando feriados e férias. Turmas sem horário aqui usam as datas da planilha.
      </p>
    </main>
  );
}
