import { salvarPerfil } from '../dados/db';
import { FormPerfil } from './FormPerfil';

export function BoasVindas() {
  return (
    <main className="tela centro">
      <h1>Bem-vindo(a) ao Professor Integral</h1>
      <p className="suave">
        Consulte seu planejamento anual no celular. Seus dados ficam só neste aparelho.
      </p>
      <FormPerfil textoBotao="Continuar" onSalvar={salvarPerfil} />
    </main>
  );
}
