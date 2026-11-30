import { apagarTudo, salvarPerfil } from '../dados/db';
import type { Perfil } from '../modelo/tipos';
import { FormPerfil } from './FormPerfil';

export function Configuracoes({ perfil }: { perfil: Perfil }) {
  return (
    <main className="tela pilha">
      <h1>Configurações</h1>
      <section className="cartao">
        <h3>Seu nome</h3>
        <FormPerfil inicial={perfil} textoBotao="Salvar" onSalvar={async (p) => { await salvarPerfil(p); alert('Salvo.'); }} />
      </section>
      <section className="cartao">
        <h3>Dados do aparelho</h3>
        <p className="suave">Seu planejamento fica guardado só neste aparelho, sem conta e sem servidor.</p>
        <button
          className="perigo"
          onClick={() => confirm('Apagar todas as turmas, aulas e seu nome deste aparelho? Não dá para desfazer.') && apagarTudo()}
        >
          Apagar todos os dados
        </button>
      </section>
    </main>
  );
}
