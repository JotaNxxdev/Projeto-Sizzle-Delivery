const DAY_MS = 24 * 60 * 60 * 1000;

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Dia no calendário de São Paulo, "AAAA-MM-DD" (dá pra comparar com < e >).
// O servidor roda em UTC: com a data crua, o "hoje" dos painéis virava às
// 21h e zerava as vendas no meio do jantar.
export function toDayKey(date: Date | string): string {
  return dayFormatter.format(new Date(date));
}

// Dia de N dias atrás. Subtrair 24h é seguro: o Brasil não tem mais horário
// de verão desde 2019.
export function dayKeyDaysAgo(days: number, now: Date = new Date()): string {
  return toDayKey(new Date(now.getTime() - days * DAY_MS));
}

// Os últimos N dias, do mais antigo até hoje.
export function lastDayKeys(count: number, now: Date = new Date()): string[] {
  return Array.from({ length: count }, (_, index) => dayKeyDaysAgo(count - 1 - index, now));
}
