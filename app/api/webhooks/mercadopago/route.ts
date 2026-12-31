import { NextRequest, NextResponse } from 'next/server';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getPaymentStatus, getPlatformPayment } from '@/lib/mercadopago';
import { isValidMercadoPagoSignature } from '@/lib/mercadopago-signature';

// O Mercado Pago chama esta rota quando o status de um pagamento muda.
// Nunca confiamos no corpo da notificação em si (qualquer um pode fazer um
// POST fingindo ser o Mercado Pago) — usamos só o ID que ele informa pra
// perguntar pro próprio Mercado Pago qual é o status real daquele pagamento,
// usando o token do restaurante dono do pedido (cada um tem sua própria
// conta conectada via Mercado Pago Connect).
//
// Com MERCADOPAGO_WEBHOOK_SECRET configurada, também exigimos a assinatura.
//
// Sempre respondemos 200 rapidamente (mesmo em erro interno) pra evitar que
// o Mercado Pago fique reenviando a notificação sem parar.
export async function POST(request: NextRequest) {
  try {
    if (!isSupabaseConfigured || !supabase) {
      return NextResponse.json({ received: true });
    }

    const body = (await request.json().catch(() => null)) as { id?: string | number; data?: { id?: string | number } } | null;
    const paymentId =
      body?.data?.id != null
        ? String(body.data.id)
        : request.nextUrl.searchParams.get('data.id') || request.nextUrl.searchParams.get('id');

    // Id de pagamento é sempre numérico: qualquer outra coisa nem chega a
    // entrar no endereço que consultamos na API do Mercado Pago.
    if (!paymentId || !/^\d{1,30}$/.test(paymentId)) {
      return NextResponse.json({ received: true });
    }

    const webhookSecret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
    if (
      webhookSecret &&
      !isValidMercadoPagoSignature({
        signatureHeader: request.headers.get('x-signature'),
        requestId: request.headers.get('x-request-id'),
        dataId: request.nextUrl.searchParams.get('data.id'),
        secret: webhookSecret,
      })
    ) {
      return NextResponse.json({ error: 'Assinatura inválida.' }, { status: 401 });
    }

    const { data: order } = await supabase
      .from('orders')
      .select('id, restaurant_id')
      .eq('mp_payment_id', paymentId)
      .single();

    if (order) {
      let restaurantToken: string | null = null;
      if (order.restaurant_id) {
        const { data: restaurant } = await supabase
          .from('restaurants')
          .select('mp_access_token')
          .eq('id', order.restaurant_id)
          .single();
        restaurantToken = restaurant?.mp_access_token ?? null;
      }

      const status = await getPaymentStatus(paymentId, restaurantToken);
      if (status) {
        await supabase.from('orders').update({ payment_status: status }).eq('id', order.id);
        await recordEvent(supabase, body?.id, paymentId, status);
      }

      return NextResponse.json({ received: true });
    }

    // Não é pagamento de pedido de cliente — pode ser um pagamento feito na
    // conta da própria plataforma (ex.: destaque pago via Checkout Pro).
    // Nesse caso o "external_reference" que a gente definiu ao criar a
    // preferência é o id da linha em restaurant_promotions.
    await resolvePromotionPayment(supabase, paymentId);
  } catch (err) {
    console.error('[Sizzle] Erro ao processar webhook do Mercado Pago:', err);
  }

  return NextResponse.json({ received: true });
}

// Só um registro pra consulta, gravado DEPOIS de confirmar com o Mercado Pago
// que o pagamento existe. Antes a notificação era gravada na chegada e as
// repetidas eram ignoradas: quem mandasse um id inventado primeiro fazia a
// notificação verdadeira ser descartada. Reprocessar é seguro, porque o
// status sempre vem do Mercado Pago.
async function recordEvent(
  db: NonNullable<typeof supabase>,
  notificationId: string | number | undefined,
  paymentId: string,
  status: string
): Promise<void> {
  const { error } = await db.from('webhook_events').upsert(
    { source: 'mercadopago', external_id: String(notificationId ?? paymentId), payload: { paymentId, status } },
    { onConflict: 'source,external_id', ignoreDuplicates: true }
  );
  if (error) console.error('[Sizzle] Erro ao registrar evento de webhook:', error.message);
}

async function resolvePromotionPayment(db: NonNullable<typeof supabase>, paymentId: string): Promise<void> {
  const payment = await getPlatformPayment(paymentId);
  if (!payment?.externalReference) return;

  const { data: promotion } = await db
    .from('restaurant_promotions')
    .select('id, duration_days, status')
    .eq('id', payment.externalReference)
    .eq('payment_method', 'mercadopago')
    .single();

  if (!promotion || promotion.status !== 'pending_payment') return;

  if (payment.status === 'approved') {
    const startsAt = new Date();
    const expiresAt = new Date(startsAt.getTime() + promotion.duration_days * 24 * 60 * 60 * 1000);
    await db
      .from('restaurant_promotions')
      .update({
        status: 'active',
        mp_payment_id: paymentId,
        starts_at: startsAt.toISOString(),
        expires_at: expiresAt.toISOString(),
      })
      .eq('id', promotion.id);
  } else if (payment.status === 'rejected' || payment.status === 'cancelled') {
    await db.from('restaurant_promotions').update({ status: 'cancelled', mp_payment_id: paymentId }).eq('id', promotion.id);
  }
  // 'pending'/'in_process': não faz nada ainda, próxima notificação resolve.
}
