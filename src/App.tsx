import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { lerPerfil } from './dados/db';
import { AulaDetalhe } from './telas/AulaDetalhe';
import { BoasVindas } from './telas/BoasVindas';
import { Calendario } from './telas/Calendario';
import { Configuracoes } from './telas/Configuracoes';
import { HorarioSemanal } from './telas/HorarioSemanal';
import { Turmas } from './telas/Turmas';

type Aba = 'inicio' | 'horario' | 'turmas' | 'config';

export default function App() {
  // 'carregando' até ler o banco; null = primeiro acesso
  const config = useLiveQuery(async () => (await lerPerfil()) ?? null, [], 'carregando' as const);
  const [aba, setAba] = useState<Aba>('inicio');
  const [abrirImportacao, setAbrirImportacao] = useState(false);
  const [aulaAberta, setAulaAberta] = useState<string | null>(null);

  // A aula aberta entra no histórico: o botão "voltar" do celular fecha a aula.
  useEffect(() => {
    const aoVoltar = (e: PopStateEvent) => setAulaAberta(e.state?.aula ?? null);
    window.addEventListener('popstate', aoVoltar);
    return () => window.removeEventListener('popstate', aoVoltar);
  }, []);

  function abrirAula(id: string) {
    history.pushState({ aula: id }, '');
    setAulaAberta(id);
  }

  if (config === 'carregando') return null;
  if (config === null) return <BoasVindas />;
  const perfil = config;

  return (
    <div className="app">
      <div hidden={!!aulaAberta}>
        {aba === 'inicio' && (
          <Calendario perfil={perfil} abrirAula={abrirAula} irParaTurmas={() => { setAbrirImportacao(true); setAba('turmas'); }} />
        )}
        {aba === 'horario' && <HorarioSemanal />}
        {aba === 'turmas' && <Turmas abrirImportacao={abrirImportacao} irParaHorario={() => setAba('horario')} />}
        {aba === 'config' && <Configuracoes perfil={perfil} />}
        <nav className="abas">
          <button className={aba === 'inicio' ? 'ativo' : ''} onClick={() => setAba('inicio')}>Calendário</button>
          <button className={aba === 'horario' ? 'ativo' : ''} onClick={() => setAba('horario')}>Horário</button>
          <button className={aba === 'turmas' ? 'ativo' : ''} onClick={() => { setAbrirImportacao(false); setAba('turmas'); }}>Turmas</button>
          <button className={aba === 'config' ? 'ativo' : ''} onClick={() => setAba('config')}>Configurações</button>
        </nav>
      </div>
      {aulaAberta && <AulaDetalhe key={aulaAberta} id={aulaAberta} onVoltar={() => history.back()} abrirAula={abrirAula} />}
    </div>
  );
}
