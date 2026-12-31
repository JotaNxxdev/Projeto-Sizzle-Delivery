import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatCep, lookupCep } from './cep';

afterEach(() => vi.unstubAllGlobals());

function stubResponse(body: unknown, ok = true) {
  const fetchMock = vi.fn().mockResolvedValue({ ok, json: async () => body });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('formatCep', () => {
  it('formata conforme digita e ignora o excesso', () => {
    expect(formatCep('01001')).toBe('01001');
    expect(formatCep('010010')).toBe('01001-0');
    expect(formatCep('01001-0009')).toBe('01001-000');
  });
});

describe('lookupCep', () => {
  it('devolve rua, bairro e cidade', async () => {
    const fetchMock = stubResponse({ logradouro: 'Praça da Sé', bairro: 'Sé', localidade: 'São Paulo' });
    expect(await lookupCep('01001-000')).toEqual({
      status: 'found',
      address: { street: 'Praça da Sé', neighborhood: 'Sé', city: 'São Paulo' },
    });
    expect(fetchMock.mock.calls[0][0]).toBe('https://viacep.com.br/ws/01001000/json/');
  });

  it('trata CEP inexistente', async () => {
    stubResponse({ erro: 'true' });
    expect(await lookupCep('99999999')).toEqual({ status: 'not_found' });
  });

  it('não chama o serviço com CEP incompleto', async () => {
    const fetchMock = stubResponse({});
    expect(await lookupCep('0100')).toEqual({ status: 'not_found' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('trata serviço fora do ar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await lookupCep('01001000')).toEqual({ status: 'unavailable' });
  });
});
