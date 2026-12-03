import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useRef, useState } from 'react';
import {
  DIAS_CURTOS, MESES, deIso, ehProva, gradeDoMes, hojeIso, ordenarAulasDoDia, ROTULO_TIPO, somarDias, tituloDia,
} from '../calendario';
import { db, ordenarTurmas } from '../dados/db';
import type { Aula, DiaSemAula, Marcacao, Perfil } from '../modelo/tipos';
import { calcularPendencias, marcacoesPorAula, ROTULO_MARCACAO, type Pendencia } from '../pendencias';
import { nomeExibido, saudacao } from '../util';

type InfoDia = { aulas: Aula[]; feriados: DiaSemAula[] };

export function Calendario({ perfil, irParaTurmas, abrirAula }: { perfil: Perfil; irParaTurmas: () => void; abrirAula: (id: string) => void }) {
  const dados = useLiveQuery(async () => {
    const [turmas, aulas, dias, horarios, marcacoes] = await Promise.all([
      db.turmas.toArray().then(ordenarTurmas), db.aulas.toArray(), db.diasSemAula.toArray(), db.horarios.toArray(), db.marcacoes.toArray(),
    ]);
    return { turmas, aulas, dias, horarios, marcacoes };
  }, []);

  const hoje = hojeIso();
  const [selecionado, setSelecionado] = useState(hoje);
  const [mes, setMes] = useState(() => ({ ano: deIso(hoje).getFullYear(), mes: deIso(hoje).getMonth() }));

  const porDia = useMemo(() => {
    const m = new Map<string, InfoDia>();
    const pega = (d: string) => m.get(d) ?? m.set(d, { aulas: [], feriados: [] }).get(d)!;
    dados?.aulas.forEach((a) => pega(a.data).aulas.push(a));
    dados?.dias.forEach((f) => pega(f.data).feriados.push(f));
    return m;
  }, [dados]);

  const marcas = useMemo(() => {
    const aulas = dados?.aulas ?? [];
    const marcacoes = dados?.marcacoes ?? [];
    return { porAula: marcacoesPorAula(aulas, marcacoes), pendencias: calcularPendencias(aulas, marcacoes) };
  }, [dados]);

  if (!dados) return null;
  const { turmas, horarios } = dados;
  const corDe = new Map(turmas.map((t) => [t.id, t.cor]));

  function selecionar(d: string) {
    setSelecionado(d);
    const dt = deIso(d);
    setMes({ ano: dt.getFullYear(), mes: dt.getMonth() });
  }

  function mudarMes(delta: number) {
    setMes((m) => {
      const dt = new Date(m.ano, m.mes + delta, 1);
      return { ano: dt.getFullYear(), mes: dt.getMonth() };
    });
  }

  const semanas = gradeDoMes(mes.ano, mes.mes);

  return (
    <main className="tela pilha">
      <h1>{saudacao()}, {nomeExibido(perfil)}</h1>

      {turmas.length === 0 && (
        <section className="cartao pilha">
          <p>Para começar, importe a planilha do seu planejamento anual.</p>
          <button className="primario" onClick={irParaTurmas}>Importar planejamento</button>
        </section>
      )}

      <section className="calendario">
        <div className="cal-topo">
          <button className="icone" aria-label="Mês anterior" onClick={() => mudarMes(-1)}>‹</button>
          <h2>{MESES[mes.mes]} {mes.ano}</h2>
          <button className="icone" aria-label="Próximo mês" onClick={() => mudarMes(1)}>›</button>
          <button className="hoje" onClick={() => selecionar(hoje)}>Hoje</button>
        </div>
        <div className="cal-grade" role="grid">
          {DIAS_CURTOS.map((d) => <div key={d} className="cal-sem">{d}</div>)}
          {semanas.flat().map((d) => {
            const info = porDia.get(d);
            const cores = [...new Set(info?.aulas.map((a) => corDe.get(a.turmaId)).filter(Boolean))];
            const prova = info?.aulas.some((a) => ehProva(a.tipo));
            const feriado = !info?.aulas.length && info?.feriados.length ? info.feriados[0].rotulo : undefined;
            const classes = [
              'cal-dia',
              deIso(d).getMonth() !== mes.mes && 'fora',
              d === hoje && 'hoje',
              d === selecionado && 'sel',
              prova && 'prova',
              feriado && 'feriado',
            ].filter(Boolean).join(' ');
            return (
              <button key={d} className={classes} onClick={() => selecionar(d)} aria-label={tituloDia(d)} aria-pressed={d === selecionado}>
                <span className="num">{deIso(d).getDate()}</span>
                {feriado ? (
                  <span className="rotulo">{feriado.split(/[\s(]/)[0]}</span>
                ) : (
                  <span className="pontos">{cores.slice(0, 4).map((c) => <i key={c} style={{ background: c }} />)}</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="legenda pequeno suave">
          <span><i className="leg-prova" /> prova</span>
          <span><i className="leg-feriado" /> sem aula</span>
        </div>
      </section>

      <PainelDia
        dia={selecionado}
        info={porDia.get(selecionado)}
        itens={ordenarAulasDoDia(porDia.get(selecionado)?.aulas ?? [], turmas, horarios)}
        nomeTurma={(id) => turmas.find((t) => t.id === id)?.nome ?? ''}
        variasTurmas={turmas.length > 1}
        mudarDia={(n) => selecionar(somarDias(selecionado, n))}
        abrirAula={abrirAula}
        marcacoes={marcas.porAula}
        pendencias={marcas.pendencias}
      />
    </main>
  );
}

function PainelDia({
  dia, info, itens, nomeTurma, variasTurmas, mudarDia, abrirAula, marcacoes, pendencias,
}: {
  marcacoes: Map<string, Marcacao>;
  pendencias: Map<string, Pendencia[]>;
  dia: string;
  info?: InfoDia;
  itens: ReturnType<typeof ordenarAulasDoDia>;
  nomeTurma: (id: string) => string;
  variasTurmas: boolean;
  mudarDia: (n: number) => void;
  abrirAula: (id: string) => void;
}) {
  const toque = useRef<{ x: number; y: number } | null>(null);
  const rotulos = [...new Set(info?.feriados.map((f) => (variasTurmas && itens.length ? `${nomeTurma(f.turmaId)}: ${f.rotulo}` : f.rotulo)))];

  return (
    <section
      className="painel-dia"
      onTouchStart={(e) => (toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        if (!toque.current) return;
        const dx = e.changedTouches[0].clientX - toque.current.x;
        const dy = e.changedTouches[0].clientY - toque.current.y;
        toque.current = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) mudarDia(dx < 0 ? 1 : -1);
      }}
    >
      <div className="linha-titulo">
        <button className="icone" aria-label="Dia anterior" onClick={() => mudarDia(-1)}>‹</button>
        <h2 className="dia-titulo">{tituloDia(dia)}</h2>
        <button className="icone" aria-label="Dia seguinte" onClick={() => mudarDia(1)}>›</button>
      </div>

      {rotulos.map((r) => <p key={r} className="chip-feriado">{r}</p>)}

      {itens.length === 0 && !rotulos.length && <p className="suave vazio">Nenhuma aula neste dia.</p>}

      <div className="lista">
        {itens.map(({ aula, turma, horario }) => (
          <button key={aula.id} className="item-aula" style={{ borderLeftColor: turma.cor }} onClick={() => abrirAula(aula.id)}>
            <span className="item-topo">
              <span className="quando">{horario ? `${horario.inicio}–${horario.fim}` : `${aula.ordemNoDia}ª aula`}</span>
              <span className="turma" style={{ color: turma.cor }}>{turma.nome}</span>
              {aula.tipo !== 'aula' && <span className={`selo selo-${aula.tipo}`}>{ROTULO_TIPO[aula.tipo]}</span>}
              {marcacoes.has(aula.id) && <span className="selo selo-marcada">{ROTULO_MARCACAO[marcacoes.get(aula.id)!.estado]}</span>}
              {pendencias.has(aula.id) && (
                <span className="selo selo-pendente">+{pendencias.get(aula.id)!.length} pendente{pendencias.get(aula.id)!.length > 1 ? 's' : ''}</span>
              )}
            </span>
            <span className="tema">{aula.tema}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
