'use client';

import { useState } from 'react';
import AddressFields, { EMPTY_ADDRESS } from '@/components/AddressFields';
import Input from '@/components/ui/Input';
import Checkbox from '@/components/ui/Checkbox';
import Button from '@/components/ui/Button';
import { createAddress } from './actions';

export default function NewAddressForm() {
  const [address, setAddress] = useState(EMPTY_ADDRESS);
  // Trocar a key remonta os campos, limpando também o CEP digitado.
  const [formVersion, setFormVersion] = useState(0);

  async function handleCreate(formData: FormData) {
    await createAddress(formData);
    setAddress(EMPTY_ADDRESS);
    setFormVersion((version) => version + 1);
  }

  return (
    <form action={handleCreate} className="checkout-form">
      <Input label="Nome do endereço" id="label" name="label" placeholder="Ex: Casa, Trabalho" defaultValue="Casa" />
      <AddressFields
        key={formVersion}
        value={address}
        onChange={(patch) => setAddress((current) => ({ ...current, ...patch }))}
      />
      <Checkbox name="isDefault" label="Definir como endereço padrão" className="address-default-checkbox" />
      <Button type="submit" variant="primary" fullWidth size="lg">
        Salvar endereço
      </Button>
    </form>
  );
}
