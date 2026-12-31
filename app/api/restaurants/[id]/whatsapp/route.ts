import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

// O bot dá sinal de vida a cada minuto; 5 minutos toleram uma oscilação.
const MAX_SILENCE_MS = 5 * 60 * 1000;

// Diz ao checkout se o robô de WhatsApp dessa loja está ligado agora, pra só
// oferecer o aviso quando ele realmente vai chegar.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!supabase || id.startsWith('seed-')) return NextResponse.json({ available: false });

  const { data, error } = await supabase
    .from('restaurants')
    .select('whatsapp_bot_enabled, whatsapp_bot_seen_at')
    .eq('id', id)
    .maybeSingle();
  if (error) console.error('[Sizzle] Erro ao consultar robô de WhatsApp:', error.message);

  const seenAt = data?.whatsapp_bot_enabled && data.whatsapp_bot_seen_at ? new Date(data.whatsapp_bot_seen_at).getTime() : 0;
  return NextResponse.json({ available: Date.now() - seenAt < MAX_SILENCE_MS });
}
