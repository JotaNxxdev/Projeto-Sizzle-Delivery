'use client';

import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import Button from '@/components/ui/Button';

// Botão principal de um <form action={serverAction}>: fica ocupado enquanto
// a ação roda, pra ninguém tocar duas vezes achando que não funcionou.
export default function SubmitButton({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" size="lg" fullWidth loading={pending}>
      {children}
    </Button>
  );
}
