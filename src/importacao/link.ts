/**
 * Importação pelo link do Google Planilhas. Funciona quando a planilha está compartilhada como
 * "qualquer pessoa com o link pode ver" (ou publicada na web): o Google libera o download em .xlsx
 * direto para o navegador (CORS), sem servidor no meio.
 */

export class ErroLink extends Error {}

/** Converte o link que o professor copiou no link de download em .xlsx. */
export function linkDeExportacao(texto: string): string | undefined {
  const s = texto.trim();
  // Planilha publicada na web: /spreadsheets/d/e/2PACX-…/pubhtml
  let m = s.match(/docs\.google\.com\/spreadsheets\/d\/e\/([\w-]+)/);
  if (m) return `https://docs.google.com/spreadsheets/d/e/${m[1]}/pub?output=xlsx`;
  // Link normal: /spreadsheets/d/<ID>/edit…  (também /u/0/d/<ID>)
  m = s.match(/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/);
  if (m) return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=xlsx`;
  return undefined;
}

/** Nome do arquivo no cabeçalho Content-Disposition (prefere o filename* com acentos). */
export function nomeDoArquivo(disposicao: string | null): string | undefined {
  if (!disposicao) return undefined;
  const utf8 = disposicao.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      /* segue para o filename simples */
    }
  }
  return disposicao.match(/filename="?([^";]+)"?/i)?.[1];
}

const AJUDA_COMPARTILHAR =
  'No Google Planilhas, toque em Compartilhar → Acesso geral → "Qualquer pessoa com o link" (Leitor) e copie o link de novo.';

/** Baixa a planilha do link. Devolve os bytes do .xlsx e o nome do arquivo. */
export async function baixarDoLink(texto: string): Promise<{ dados: Uint8Array; nome: string; link: string }> {
  const url = linkDeExportacao(texto);
  if (!url) {
    if (/drive\.google\.com/.test(texto))
      throw new ErroLink(
        'Este é um link do Google Drive, não do Google Planilhas. Abra o arquivo no Google Planilhas e copie o link de lá.',
      );
    throw new ErroLink('Este não parece um link do Google Planilhas (docs.google.com/spreadsheets/…).');
  }

  let resp: Response;
  try {
    resp = await fetch(url, { credentials: 'omit', cache: 'no-store' });
  } catch {
    if (!navigator.onLine) throw new ErroLink('Sem internet. Conecte-se para buscar a planilha.');
    throw new ErroLink(`Não consegui acessar a planilha. Ela precisa estar compartilhada. ${AJUDA_COMPARTILHAR}`);
  }
  if (resp.status === 404) throw new ErroLink(`Planilha não encontrada ou não compartilhada. ${AJUDA_COMPARTILHAR}`);
  if (!resp.ok) throw new ErroLink(`O Google respondeu com erro (${resp.status}). Tente de novo em instantes.`);

  const tipo = resp.headers.get('content-type') ?? '';
  // Planilha privada costuma devolver a página de login (HTML) em vez do arquivo.
  if (tipo.includes('text/html')) throw new ErroLink(`A planilha não está aberta para quem tem o link. ${AJUDA_COMPARTILHAR}`);

  const dados = new Uint8Array(await resp.arrayBuffer());
  const nome = nomeDoArquivo(resp.headers.get('content-disposition')) ?? 'Google Planilhas';
  return { dados, nome, link: texto.trim() };
}
