import { describe, expect, it } from 'vitest';
import { dayKeyDaysAgo, lastDayKeys, toDayKey } from './day-key';

describe('dia em São Paulo', () => {
  // 30/12 às 22h em São Paulo já é 31/12 em UTC.
  const night = new Date('2026-12-31T01:00:00Z');

  it('não vira o dia às 21h', () => {
    expect(toDayKey(night)).toBe('2026-12-30');
    expect(toDayKey('2026-12-31T03:00:00Z')).toBe('2026-12-31');
  });

  it('conta dias pra trás, inclusive na virada do ano', () => {
    expect(dayKeyDaysAgo(1, night)).toBe('2026-12-29');
    expect(lastDayKeys(3, new Date('2027-01-01T15:00:00Z'))).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });
});
