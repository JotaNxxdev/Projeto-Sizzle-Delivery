'use client';

import { ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function BackButton({
  label = 'Voltar',
  variant = 'inline',
}: {
  label?: string;
  // "inline": seta simples no fluxo normal (cabeçalho sem imagem).
  // "overlay": chip circular posicionado sobre uma foto de capa.
  variant?: 'inline' | 'overlay';
}) {
  const router = useRouter();

  function goBack() {
    router.back();
  }

  return (
    <ArrowLeft
      className={variant === 'overlay' ? 'back-button back-button-overlay' : 'back-button'}
      size={variant === 'overlay' ? 20 : 24}
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={goBack}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          goBack();
        }
      }}
    />
  );
}
