// Busca de endereço pelo CEP no ViaCEP (serviço público e gratuito, sem
// chave). Só o CEP sai do app — nunca nome, telefone ou número da casa.
export interface CepAddress {
  street: string;
  neighborhood: string;
  city: string;
}

export type CepResult = { status: 'found'; address: CepAddress } | { status: 'not_found' } | { status: 'unavailable' };

const TIMEOUT_MS = 6000;

export function cepDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 8);
}

export function formatCep(value: string): string {
  const digits = cepDigits(value);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

export async function lookupCep(value: string): Promise<CepResult> {
  const digits = cepDigits(value);
  if (digits.length !== 8) return { status: 'not_found' };

  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return { status: 'unavailable' };

    const data = await response.json();
    // CEP bem formado mas inexistente volta 200 com { erro: true } (ou "true").
    if (data.erro) return { status: 'not_found' };

    // Cidade pequena com CEP único vem sem rua nem bairro: a pessoa completa.
    return {
      status: 'found',
      address: { street: data.logradouro ?? '', neighborhood: data.bairro ?? '', city: data.localidade ?? '' },
    };
  } catch {
    return { status: 'unavailable' };
  }
}
