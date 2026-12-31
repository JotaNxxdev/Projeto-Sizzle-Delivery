import { describe, expect, it } from 'vitest';
import { formatPhone, isValidBrazilianPhone } from './phone';

describe('isValidBrazilianPhone', () => {
  it('aceita celular com 11 dígitos formatado', () => {
    expect(isValidBrazilianPhone('(11) 91234-5678')).toBe(true);
  });

  it('aceita fixo com 10 dígitos sem formatação', () => {
    expect(isValidBrazilianPhone('1133334444')).toBe(true);
  });

  it('rejeita quantidade de dígitos errada', () => {
    expect(isValidBrazilianPhone('123456789')).toBe(false);
    expect(isValidBrazilianPhone('123456789012')).toBe(false);
  });

  it('rejeita DDD começando com 0', () => {
    expect(isValidBrazilianPhone('01123456789')).toBe(false);
  });

  it('rejeita string vazia', () => {
    expect(isValidBrazilianPhone('')).toBe(false);
  });
});

describe('formatPhone', () => {
  it('formata celular e fixo', () => {
    expect(formatPhone('11912345678')).toBe('(11) 91234-5678');
    expect(formatPhone('1133334444')).toBe('(11) 3333-4444');
  });

  it('formata aos poucos e permite apagar', () => {
    expect(formatPhone('')).toBe('');
    expect(formatPhone('11')).toBe('11');
    expect(formatPhone('119')).toBe('(11) 9');
    expect(formatPhone('(11) ')).toBe('11');
  });

  it('remove o código do Brasil', () => {
    expect(formatPhone('+55 11 91234-5678')).toBe('(11) 91234-5678');
  });
});
