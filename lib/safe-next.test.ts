import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safe-next';

describe('safeNextPath', () => {
  it('mantém caminhos do site', () => {
    expect(safeNextPath('/checkout')).toBe('/checkout');
    expect(safeNextPath('/restaurants/1?q=x-burger')).toBe('/restaurants/1?q=x-burger');
  });

  it('usa o início quando não há destino', () => {
    expect(safeNextPath(null)).toBe('/');
    expect(safeNextPath('')).toBe('/');
  });

  it.each(['https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', '/.//evil.com', 'javascript:alert(1)', 'evil.com'])(
    'recusa destino externo: %j',
    (value) => {
      expect(safeNextPath(value)).toBe('/');
    }
  );
});
