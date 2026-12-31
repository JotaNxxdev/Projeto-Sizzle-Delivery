export function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// O servidor (Vercel) roda em UTC: sem fixar o fuso, todo horário formatado
// lá sai 3 horas adiantado, inclusive o de pedido agendado.
export function formatDateTime(value: string | Date): string {
  return new Date(value).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

// % de variação entre dois períodos, pros cards de estatística dos
// dashboards. Sem base anterior (previous = 0) não dá pra calcular uma
// porcentagem que signifique algo — retorna undefined, e o StatCard
// simplesmente não mostra seta nenhuma em vez de inventar um número.
export function computeDelta(current: number, previous: number): number | undefined {
  if (previous === 0) return undefined;
  return ((current - previous) / previous) * 100;
}
