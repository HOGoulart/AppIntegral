# Professor Integral

App para o professor consultar o planejamento anual de aulas no celular.

- Importa o planejamento em **.xlsx** (Google Planilhas → Arquivo → Fazer download → Microsoft Excel).
- Calendário com as aulas de cada turma, provas e feriados; ao tocar numa aula, mostra **o que** e **como** trabalhar.
- Grade horária opcional por turma.
- **Sem conta e sem servidor:** os dados ficam só no aparelho de cada professor (IndexedDB). Funciona offline e pode ser instalado na tela inicial (PWA).

## Desenvolvimento

```bash
npm install
npm run dev      # servidor local
npm test         # testes (os de planilhas reais rodam se houver arquivos em dados/)
npm run build    # gera dist/
```

A cada push na branch `main`, o GitHub Actions roda os testes e publica no GitHub Pages.
