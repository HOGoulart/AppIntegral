import { useRef, useState } from 'react';
import { ordenarDoDia, type Ocorrencia } from '../agenda';
import { DIAS_CURTOS, MESES, deIso, ehProva, gradeDoMes, hojeIso, ROTULO_TIPO, somarDias, tituloDia } from '../calendario';
import { useAgenda, type Agenda } from '../dados/useAgenda';
import type { Perfil } from '../modelo/tipos';
import { chaveMarca, ROTULO_MARCACAO } from '../pendencias';
import { nomeExibido, saudacao } from '../util';

export function Calendario({ perfil, irParaTurmas, abrirAula }: { perfil: Perfil; irParaTurmas: () => void; abrirAula: (id: string) => void }) {
  const agenda = useAgenda();
  const hoje = hojeIso();
  const [selecionado, setSelecionado] = useState(hoje);
  const [mes, setMes] = useState(() => ({ ano: deIso(hoje).getFullYear(), mes: deIso(hoje).getMonth() }));

  if (!agenda) return null;
  const { turmas, porDia, diasSemAula } = agenda;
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

      {agenda.planejamentos.length === 0 && (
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
            const lista = porDia.get(d) ?? [];
            const cores = [...new Set(lista.map((o) => corDe.get(o.turmaId)).filter(Boolean))];
            const prova = lista.some((o) => o.aula && ehProva(o.aula.tipo));
            const feriado = !lista.length ? diasSemAula.get(d) : undefined;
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
        agenda={agenda}
        itens={ordenarDoDia(porDia.get(selecionado) ?? [], turmas.map((t) => t.id))}
        mudarDia={(n) => selecionar(somarDias(selecionado, n))}
        abrirAula={abrirAula}
      />
    </main>
  );
}

function PainelDia({
  dia, agenda, itens, mudarDia, abrirAula,
}: {
  dia: string;
  agenda: Agenda;
  itens: Ocorrencia[];
  mudarDia: (n: number) => void;
  abrirAula: (id: string) => void;
}) {
  const toque = useRef<{ x: number; y: number } | null>(null);
  const feriado = agenda.diasSemAula.get(dia);
  const turma = (id: string) => agenda.turmas.find((t) => t.id === id)!;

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

      {feriado && <p className="chip-feriado">{feriado}</p>}

      {itens.length === 0 && !feriado && <p className="suave vazio">Nenhuma aula neste dia.</p>}

      <div className="lista">
        {itens.map((o) => {
          const t = turma(o.turmaId);
          const marca = agenda.marcas.get(chaveMarca(o.turmaId, o.indice));
          const pend = agenda.pendencias.get(o.id)?.length ?? 0;
          return (
            <button key={o.id} className="item-aula" style={{ borderLeftColor: t.cor }} onClick={() => abrirAula(o.id)}>
              <span className="item-topo">
                <span className="quando">{o.inicio ? `${o.inicio}–${o.fim}` : `${o.ordemNoDia}ª aula`}</span>
                <span className="turma" style={{ color: t.cor }}>{t.nome}</span>
                {o.aula && o.aula.tipo !== 'aula' && <span className={`selo selo-${o.aula.tipo}`}>{ROTULO_TIPO[o.aula.tipo]}</span>}
                {marca && o.aula && <span className="selo selo-marcada">{ROTULO_MARCACAO[marca.estado]}</span>}
                {pend > 0 && <span className="selo selo-pendente">+{pend} pendente{pend > 1 ? 's' : ''}</span>}
              </span>
              <span className={o.aula ? 'tema' : 'tema suave'}>{o.aula?.tema ?? 'Horário livre (o planejamento já terminou)'}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
