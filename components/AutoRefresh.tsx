'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Atualiza uma tela renderizada no servidor sozinha enquanto está visível, e
// na hora quando a pessoa volta pra ela (ex.: saiu do mapa e voltou).
export default function AutoRefresh({ intervalMs = 15000 }: { intervalMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    function refreshIfVisible() {
      if (!document.hidden) router.refresh();
    }

    const interval = setInterval(refreshIfVisible, intervalMs);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [router, intervalMs]);

  return null;
}
