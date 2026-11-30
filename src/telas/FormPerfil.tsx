import { useState } from 'react';
import type { Perfil, Tratamento } from '../modelo/tipos';

const OPCOES: { valor: Tratamento; rotulo: string }[] = [
  { valor: 'Prof.', rotulo: 'Prof.' },
  { valor: 'Profa.', rotulo: 'Profa.' },
  { valor: '', rotulo: 'Sem tratamento' },
];

export function FormPerfil({ inicial, textoBotao, onSalvar }: { inicial?: Perfil; textoBotao: string; onSalvar: (p: Perfil) => void }) {
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [tratamento, setTratamento] = useState<Tratamento>(inicial?.tratamento ?? 'Prof.');
  const nomeLimpo = nome.trim();

  return (
    <form
      className="pilha"
      onSubmit={(e) => {
        e.preventDefault();
        if (nomeLimpo) onSalvar({ nome: nomeLimpo, tratamento });
      }}
    >
      <label className="campo">
        <span>Como você quer ser chamado(a)?</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" autoComplete="given-name" autoFocus />
      </label>
      <fieldset className="campo">
        <legend>Tratamento</legend>
        <div className="segmentado">
          {OPCOES.map((o) => (
            <button type="button" key={o.rotulo} className={tratamento === o.valor ? 'ativo' : ''} onClick={() => setTratamento(o.valor)}>
              {o.rotulo}
            </button>
          ))}
        </div>
      </fieldset>
      {nomeLimpo && <p className="previa">Vai aparecer assim: <strong>Olá, {[tratamento, nomeLimpo].filter(Boolean).join(' ')}</strong></p>}
      <button className="primario" disabled={!nomeLimpo}>{textoBotao}</button>
    </form>
  );
}
