import { useEffect, useState } from 'react';
import { apagarTudo, salvarPerfil } from '../dados/db';
import type { Perfil } from '../modelo/tipos';
import { apagarPreferencia, ehEscuro, lerPreferencia, paletaDe, salvarPreferencia, TEMAS, type Modo, type Preferencia } from '../tema';
import { FormPerfil } from './FormPerfil';

const MODOS: { id: Modo; nome: string }[] = [
  { id: 'auto', nome: 'Automático' },
  { id: 'claro', nome: 'Claro' },
  { id: 'escuro', nome: 'Escuro' },
];

function Aparencia() {
  const [pref, setPref] = useState<Preferencia>(lerPreferencia);
  const [escuro, setEscuro] = useState(() => ehEscuro(pref.modo));

  // No modo automático, a prévia acompanha a troca claro/escuro do celular.
  useEffect(() => {
    setEscuro(ehEscuro(pref.modo));
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const aoMudar = () => setEscuro(ehEscuro(pref.modo));
    mq?.addEventListener('change', aoMudar);
    return () => mq?.removeEventListener('change', aoMudar);
  }, [pref.modo]);

  function mudar(p: Preferencia) {
    setPref(p);
    salvarPreferencia(p);
  }

  return (
    <section className="cartao pilha-curta">
      <h3>Aparência</h3>
      <div className="segmentado" role="radiogroup" aria-label="Modo">
        {MODOS.map((m) => (
          <button key={m.id} role="radio" aria-checked={pref.modo === m.id} className={pref.modo === m.id ? 'ativo' : ''} onClick={() => mudar({ ...pref, modo: m.id })}>
            {m.nome}
          </button>
        ))}
      </div>
      {pref.modo === 'auto' && <p className="suave pequeno">Segue o modo claro/escuro do celular.</p>}
      <div className="temas" role="radiogroup" aria-label="Tema">
        {TEMAS.map((t) => {
          const c = paletaDe(t.id, escuro);
          return (
            <button key={t.id} role="radio" aria-checked={pref.tema === t.id} className={pref.tema === t.id ? 'ativo' : ''} onClick={() => mudar({ ...pref, tema: t.id })}>
              <div className="mini" style={{ background: c.fundo }} aria-hidden>
                <div className="mini-cartao" style={{ background: c.superficie, border: `1px solid ${c.borda}` }}>
                  <div className="mini-linha" style={{ background: c.texto }} />
                  <div className="mini-linha" style={{ background: c.suave, flex: 0.6 }} />
                </div>
                <div className="mini-botao" style={{ background: c.primaria, color: c['primaria-texto'] }}>Aa</div>
              </div>
              <span>
                <div className="nome-tema">{t.nome}</div>
                <div className="desc-tema">{t.descricao}</div>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function Configuracoes({ perfil }: { perfil: Perfil }) {
  return (
    <main className="tela pilha">
      <h1>Configurações</h1>
      <section className="cartao">
        <h3>Seu nome</h3>
        <FormPerfil inicial={perfil} textoBotao="Salvar" onSalvar={async (p) => { await salvarPerfil(p); alert('Salvo.'); }} />
      </section>
      <Aparencia />
      <section className="cartao">
        <h3>Dados do aparelho</h3>
        <p className="suave">Seu planejamento fica guardado só neste aparelho, sem conta e sem servidor.</p>
        <button
          className="perigo"
          onClick={async () => {
            if (!confirm('Apagar todas as turmas, aulas e seu nome deste aparelho? Não dá para desfazer.')) return;
            apagarPreferencia();
            await apagarTudo();
          }}
        >
          Apagar todos os dados
        </button>
      </section>
    </main>
  );
}
