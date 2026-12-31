'use client';

import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import { cepDigits, formatCep, lookupCep } from '@/lib/cep';

export interface AddressValue {
  street: string;
  streetNumber: string;
  complement: string;
  neighborhood: string;
  city: string;
  referencePoint: string;
}

export const EMPTY_ADDRESS: AddressValue = {
  street: '',
  streetNumber: '',
  complement: '',
  neighborhood: '',
  city: '',
  referencePoint: '',
};

interface Props {
  value: AddressValue;
  // Recebe só o que mudou: a busca do CEP termina depois, e sobrescrever o
  // endereço inteiro apagaria o que a pessoa digitou nesse meio-tempo.
  onChange: (patch: Partial<AddressValue>) => void;
}

// Começa só com o CEP; rua, bairro e cidade aparecem já preenchidos. Se o
// CEP falhar por qualquer motivo, os campos abrem pra digitar à mão — a
// busca nunca pode impedir alguém de pedir.
export default function AddressFields({ value, onChange }: Props) {
  const [cep, setCep] = useState('');
  const [expanded, setExpanded] = useState(Boolean(value.street));
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState('');
  const latestCep = useRef('');

  async function handleCepChange(raw: string) {
    const formatted = formatCep(raw);
    const digits = cepDigits(formatted);
    setCep(formatted);
    if (digits === latestCep.current) return;
    setMessage('');
    latestCep.current = digits;
    if (digits.length !== 8) {
      setSearching(false);
      return;
    }

    setSearching(true);
    const result = await lookupCep(digits);
    // A pessoa corrigiu o CEP enquanto a busca anterior ainda rodava.
    if (latestCep.current !== digits) return;
    const cepStillFocused = document.activeElement?.id === 'cep';
    // flushSync: os campos precisam existir na tela antes de receber o foco.
    flushSync(() => {
      setSearching(false);
      setExpanded(true);
      if (result.status === 'found') onChange(result.address);
    });

    if (result.status === 'found') {
      if (cepStillFocused) document.getElementById(result.address.street ? 'streetNumber' : 'street')?.focus();
    } else {
      setMessage(
        result.status === 'not_found'
          ? 'Não achamos esse CEP. Confira ou preencha o endereço abaixo.'
          : 'A busca por CEP não respondeu. Preencha o endereço abaixo.'
      );
    }
  }

  return (
    <>
      <Input
        label="CEP"
        id="cep"
        inputMode="numeric"
        autoComplete="postal-code"
        placeholder="00000-000"
        required={!expanded}
        value={cep}
        onChange={(event) => handleCepChange(event.target.value)}
        hint={searching ? 'Buscando endereço...' : message || undefined}
      />
      {!expanded ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setExpanded(true)}>
          Não sei o CEP
        </Button>
      ) : (
        <>
          <Input
            label="Rua"
            id="street"
            name="street"
            required
            autoComplete="address-line1"
            value={value.street}
            onChange={(event) => onChange({ street: event.target.value })}
          />
          <div className="form-row">
            <Input
              label="Número"
              id="streetNumber"
              name="streetNumber"
              required
              value={value.streetNumber}
              onChange={(event) => onChange({ streetNumber: event.target.value })}
            />
            <Input
              label="Complemento"
              id="complement"
              name="complement"
              placeholder="Apto, bloco (opcional)"
              value={value.complement}
              onChange={(event) => onChange({ complement: event.target.value })}
            />
          </div>
          <div className="form-row">
            <Input
              label="Bairro"
              id="neighborhood"
              name="neighborhood"
              required
              value={value.neighborhood}
              onChange={(event) => onChange({ neighborhood: event.target.value })}
            />
            <Input
              label="Cidade"
              id="city"
              name="city"
              required
              autoComplete="address-level2"
              value={value.city}
              onChange={(event) => onChange({ city: event.target.value })}
            />
          </div>
          <Input
            label="Ponto de referência"
            id="referencePoint"
            name="referencePoint"
            placeholder="Opcional"
            value={value.referencePoint}
            onChange={(event) => onChange({ referencePoint: event.target.value })}
          />
        </>
      )}
    </>
  );
}
