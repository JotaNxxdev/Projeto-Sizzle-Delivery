import { NextResponse } from 'next/server';
import { supabase } from './supabase';

const LIMITS = {
  order: { max: 10, windowSeconds: 10 * 60 },
  coupon: { max: 30, windowSeconds: 10 * 60 },
  upload: { max: 40, windowSeconds: 60 * 60 },
  push: { max: 20, windowSeconds: 60 * 60 },
} as const;

// Devolve a resposta 429 se a conta passou do limite, ou null se pode seguir.
// Se o contador falhar, deixa passar: ele protege contra abuso, não pode
// virar motivo pra ninguém conseguir pedir.
export async function enforceRateLimit(action: keyof typeof LIMITS, userId: string): Promise<NextResponse | null> {
  if (!supabase) return null;

  const { max, windowSeconds } = LIMITS[action];
  const { data: allowed, error } = await supabase.rpc('hit_rate_limit', {
    p_key: `${action}:${userId}`,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error('[Sizzle] Erro no limite de requisições:', error.message);
    return null;
  }
  if (allowed !== false) return null;

  return NextResponse.json(
    { valid: false, error: 'Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.' },
    { status: 429, headers: { 'Retry-After': String(windowSeconds) } }
  );
}
