import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, salvarGrade } from '../dados/db';
import { NOMES_DIAS, somarMinutos, vagasDaGrade, validarGrade, type DiaUtil } from '../grade';
import type { Horario, Turma } from '../modelo/tipos';

type Celula = { inicio: string; fim: string };
const chave = (dia: number, ordem: number) => `${dia}-${ordem}`;

/** Grade horária manual de uma turma. Só aparecem os dias que têm aula no planejamento. */
export function GradeHoraria({ turma, onFim }: { turma: Turma; onFim: () => void }) {
  const dados = useLiveQuery(async () => ({
    vagas: vagasDaGrade(await db.aulas.where('turmaId').equals(turma.id).toArray()),
    horarios: await db.horarios.where('turmaId').equals(turma.id).toArray(),
  }), [turma.id]);

  if (!dados) return null;
  return <Editor turma={turma} vagas={dados.vagas} iniciais={dados.horarios} onFim={onFim} />;
}

function Editor({ turma, vagas, iniciais, onFim }: { turma: Turma; vagas: Map<DiaUtil, number>; iniciais: Horario[]; onFim: () => void }) {
  const [celulas, setCelulas] = useState<Record<string, Celula>>(() =>
    Object.fromEntries(iniciais.map((h) => [chave(h.diaSemana, h.ordemNoDia), { inicio: h.inicio, fim: h.fim }])),
  );
  const [duracao, setDuracao] = useState(() => {
    const h = iniciais[0];
    if (!h) return 50;
    const d = (+h.fim.slice(0, 2) * 60 + +h.fim.slice(3)) - (+h.inicio.slice(0, 2) * 60 + +h.inicio.slice(3));
    return d > 0 ? d : 50;
  });
  const [erros, setErros] = useState<string[]>([]);

  const pega = (dia: number, ordem: number): Celula => celulas[chave(dia, ordem)] ?? { inicio: '', fim: '' };

  function mudarInicio(dia: number, ordem: number, inicio: string) {
    setCelulas((c) => {
      const novo = { ...c };
      const atual = novo[chave(dia, ordem)] ?? { inicio: '', fim: '' };
      // Preenche o fim pela duração, a não ser que o professor já tenha mudado o fim na mão.
      const fimAutomatico = !atual.fim || (atual.inicio && atual.fim === somarMinutos(atual.inicio, duracao));
      novo[chave(dia, ordem)] = { inicio, fim: inicio && fimAutomatico ? somarMinutos(inicio, duracao) : atual.fim };
      return novo;
    });
  }

  function mudarFim(dia: number, ordem: number, fim: string) {
    setCelulas((c) => ({ ...c, [chave(dia, ordem)]: { ...(c[chave(dia, ordem)] ?? { inicio: '' }), fim } }));
  }

  /** Sugere o início da próxima aula como o fim da anterior (aulas seguidas). */
  function sugerirInicio(dia: number, ordem: number): string | undefined {
    const ant = celulas[chave(dia, ordem - 1)];
    return ordem > 1 && ant?.fim ? ant.fim : undefined;
  }

  async function salvar() {
    const horarios: Horario[] = [];
    const problemas: string[] = [];
    for (const [dia, n] of vagas)
      for (let ordem = 1; ordem <= n; ordem++) {
        const { inicio, fim } = pega(dia, ordem);
        if (!inicio && !fim) continue;
        if (!inicio || !fim) problemas.push(`${NOMES_DIAS[dia]}, ${ordem}ª aula: preencha início e fim.`);
        else horarios.push({ turmaId: turma.id, diaSemana: dia, ordemNoDia: ordem, inicio, fim });
      }
    problemas.push(...validarGrade(horarios));
    setErros(problemas);
    if (problemas.length) return;
    await salvarGrade(turma.id, horarios);
    onFim();
  }

  return (
    <div className="pilha">
      <div className="linha-titulo">
        <h2>Horários · <span style={{ color: turma.cor }}>{turma.nome}</span></h2>
        <button className="texto" onClick={onFim}>Cancelar</button>
      </div>
      <p className="suave">
        Opcional. Com os horários, o dia mostra "07:30–08:20" no lugar de "1ª aula" e as turmas ficam na ordem do horário.
      </p>

      {vagas.size === 0 && <p className="aviso">Esta turma não tem aulas de segunda a sábado no planejamento.</p>}

      <label className="campo linha-campo">
        <span>Duração de cada aula</span>
        <span className="com-sufixo">
          <input type="number" inputMode="numeric" min={10} max={240} value={duracao} onChange={(e) => setDuracao(Math.max(1, +e.target.value || 50))} />
          min
        </span>
      </label>

      {[...vagas].map(([dia, n]) => (
        <section key={dia} className="cartao pilha-curta">
          <h3>{NOMES_DIAS[dia]}</h3>
          {Array.from({ length: n }, (_, i) => i + 1).map((ordem) => {
            const c = pega(dia, ordem);
            const sugestao = !c.inicio ? sugerirInicio(dia, ordem) : undefined;
            return (
              <div key={ordem} className="linha-horario">
                <span className="ordem">{ordem}ª aula</span>
                <input type="time" aria-label={`${NOMES_DIAS[dia]}, ${ordem}ª aula, início`} value={c.inicio} onChange={(e) => mudarInicio(dia, ordem, e.target.value)} />
                <span className="suave">até</span>
                <input type="time" aria-label={`${NOMES_DIAS[dia]}, ${ordem}ª aula, fim`} value={c.fim} onChange={(e) => mudarFim(dia, ordem, e.target.value)} />
                {sugestao && (
                  <button type="button" className="texto sugestao" onClick={() => mudarInicio(dia, ordem, sugestao)}>
                    Logo depois ({sugestao})
                  </button>
                )}
              </div>
            );
          })}
        </section>
      ))}

      {erros.length > 0 && <ul className="erro">{erros.map((e) => <li key={e}>{e}</li>)}</ul>}

      <button className="primario" onClick={salvar}>Salvar horários</button>
      {iniciais.length > 0 && (
        <button
          className="perigo"
          onClick={async () => {
            if (!confirm(`Apagar os horários de ${turma.nome}?`)) return;
            await salvarGrade(turma.id, []);
            onFim();
          }}
        >
          Apagar horários
        </button>
      )}
    </div>
  );
}
