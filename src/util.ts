import type { Perfil } from './modelo/tipos';

export const CORES = ['#2563eb', '#16a34a', '#dc2626', '#9333ea', '#ea580c', '#0891b2', '#db2777', '#ca8a04'];

export function nomeExibido(p: Perfil): string {
  return [p.tratamento, p.nome].filter(Boolean).join(' ');
}

export function saudacao(agora = new Date()): string {
  const h = agora.getHours();
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** "2027-02-03" → "03/02/2027" */
export function dataBr(iso?: string, comAno = true): string {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return comAno ? `${d}/${m}/${a}` : `${d}/${m}`;
}

export function novoId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
