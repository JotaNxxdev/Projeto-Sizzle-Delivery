'use client';

import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { claimDelivery } from './actions';
import QrScanButton from './QrScanButton';
import Input from '@/components/ui/Input';
import SubmitButton from '@/components/SubmitButton';

export default function ClaimForm() {
  const [code, setCode] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  // Leu o QR code, já assume a entrega: o servidor confere se o código é
  // mesmo de um pedido dessa loja.
  function handleScan(value: string) {
    flushSync(() => setCode(value));
    formRef.current?.requestSubmit();
  }

  async function handleClaim(formData: FormData) {
    await claimDelivery(formData);
    setCode('');
  }

  return (
    <div className="checkout-form">
      <h3 style={{ marginTop: 0 }}>Assumir uma entrega</h3>
      <p className="hint-text" style={{ marginTop: 0, marginBottom: 'var(--space-4)' }}>
        Digite o código do pedido (o mesmo que aparece na comanda) ou escaneie o QR code.
      </p>
      <QrScanButton onScan={handleScan} />
      <form action={handleClaim} ref={formRef}>
        <Input
          label="Código do pedido"
          id="code"
          name="code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Ex: PED-AB12CD345"
          autoCapitalize="characters"
          autoComplete="off"
          required
        />
        <SubmitButton>Assumir entrega</SubmitButton>
      </form>
    </div>
  );
}
