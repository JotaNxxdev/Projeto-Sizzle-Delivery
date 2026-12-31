import { db } from './db';
import { formatStatusNotification } from './conversation/flow';
import type { MessagingAdapter } from './messaging/adapter';

export interface OrderStatusRow {
  id: string;
  order_code: string;
  contact_number: string;
  status: string;
  delivery_method: string;
  origin: string;
  whatsapp_opt_in: boolean;
  whatsapp_notified_status: string | null;
}

const ORDER_COLUMNS =
  'id, order_code, contact_number, status, delivery_method, origin, whatsapp_opt_in, whatsapp_notified_status';
const SWEEP_INTERVAL_MS = 60 * 1000;

// Quem pediu pelo WhatsApp já está na conversa. Quem pediu pelo site só
// recebe se marcou a opção no checkout.
function wantsUpdates(order: OrderStatusRow): boolean {
  return order.origin === 'whatsapp' || order.whatsapp_opt_in;
}

// O tempo real e a varredura podem pegar o mesmo pedido ao mesmo tempo.
const inProgress = new Set<string>();

// Envio recusado várias vezes não vai passar na próxima: insistir a cada
// minuto, por dois dias, só chamaria a atenção do WhatsApp pro número.
const MAX_ATTEMPTS = 5;
const failedAttempts = new Map<string, number>();

// Envia (ou só marca, se for o status inicial) e grava
// whatsapp_notified_status = status atual — é essa coluna que garante "sem
// perda nem duplicidade": só reenvia se status atual != último já avisado.
export async function notifyAndMark(adapter: MessagingAdapter, order: OrderStatusRow): Promise<void> {
  if (!wantsUpdates(order) || order.status === order.whatsapp_notified_status || inProgress.has(order.id)) return;
  const attemptKey = `${order.id}:${order.status}`;
  const attempts = failedAttempts.get(attemptKey) ?? 0;
  if (attempts >= MAX_ATTEMPTS) return;

  inProgress.add(order.id);
  try {
    // "Pendente" é o status com que todo pedido nasce — o cliente já viu a
    // confirmação na hora, não precisa de um aviso extra.
    if (order.status !== 'Pendente') {
      const jid = await adapter.findJid(order.contact_number);
      if (jid) {
        await adapter.sendText(jid, formatStatusNotification(order.order_code, order.status, order.delivery_method));
      } else {
        // Marca mesmo assim: tentar de novo a cada minuto não cria a conta.
        console.warn(`[Bot] Pedido ${order.order_code}: o telefone informado não tem WhatsApp.`);
      }
    }

    const { error } = await db.from('orders').update({ whatsapp_notified_status: order.status }).eq('id', order.id);
    if (error) {
      console.error(`[Bot] Erro ao marcar status notificado do pedido ${order.order_code}:`, error.message);
    }
  } catch (err) {
    // Não marca como notificado — a próxima varredura tenta de novo.
    failedAttempts.set(attemptKey, attempts + 1);
    const reason = err instanceof Error ? err.message : String(err);
    const next = attempts + 1 < MAX_ATTEMPTS ? 'Vou tentar de novo.' : 'Desisti deste aviso.';
    console.error(`[Bot] O aviso do pedido ${order.order_code} não saiu (${reason}). ${next}`);
  } finally {
    inProgress.delete(order.id);
  }
}

// Varre pedidos cujo status ainda não foi avisado (perdidos enquanto o bot ou
// a internet estava fora) e avisa agora. Olha só as últimas 48h pra não
// reprocessar um histórico antigo. Sempre escopado por restaurantId.
export async function catchUpPendingStatusNotifications(restaurantId: string, adapter: MessagingAdapter): Promise<void> {
  if (!restaurantId) throw new Error('restaurantId é obrigatório.');

  const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const { data, error } = await db
    .from('orders')
    .select(ORDER_COLUMNS)
    .eq('restaurant_id', restaurantId)
    .or('origin.eq.whatsapp,whatsapp_opt_in.eq.true')
    .gte('created_at', since);

  if (error) {
    console.error(`[Bot ${restaurantId}] Erro ao buscar avisos de status pendentes:`, error.message);
    return;
  }

  for (const order of (data ?? []) as OrderStatusRow[]) {
    await notifyAndMark(adapter, order);
  }
}

// A cada minuto, com o WhatsApp conectado: avisa o site que está vivo (o
// checkout só oferece o aviso assim) e recupera o que o tempo real perdeu.
// Computador que dormiu ou internet que caiu voltam a funcionar sozinhos.
export function startSweep(restaurantId: string, adapter: MessagingAdapter): void {
  let running = false;

  async function sweep(): Promise<void> {
    if (running || !adapter.isConnected()) return;
    running = true;
    try {
      const { error } = await db
        .from('restaurants')
        .update({ whatsapp_bot_seen_at: new Date().toISOString() })
        .eq('id', restaurantId);
      if (error) console.error(`[Bot ${restaurantId}] Erro ao registrar sinal de vida:`, error.message);
      await catchUpPendingStatusNotifications(restaurantId, adapter);
    } catch (err) {
      console.error(`[Bot ${restaurantId}] Erro na varredura de avisos:`, err);
    } finally {
      running = false;
    }
  }

  setInterval(sweep, SWEEP_INTERVAL_MS);
}

// Escuta em tempo real (Supabase Realtime) as mudanças de status desse
// restaurante. Um canal por restaurante — nunca um canal "global" sem
// filtro de restaurantId.
export function watchOrderStatus(restaurantId: string, adapter: MessagingAdapter): void {
  if (!restaurantId) throw new Error('restaurantId é obrigatório.');

  db.channel(`orders-status-${restaurantId}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurantId}` },
      (payload) => {
        // Desconectado: a varredura avisa quando a conexão voltar.
        if (adapter.isConnected()) void notifyAndMark(adapter, payload.new as OrderStatusRow);
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        console.log(`[Bot ${restaurantId}] Escutando mudanças de status em tempo real.`);
      }
    });
}
