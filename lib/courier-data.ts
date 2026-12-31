import { dayKeyDaysAgo, toDayKey } from './day-key';
import { formatDateTime } from './format';
import { supabase } from './supabase';

export interface CourierOrderRow {
  id: string;
  orderCode: string;
  status: string;
  receiverName: string | null;
  contact: string;
  address: string;
  street: string | null;
  streetNumber: string | null;
  neighborhood: string | null;
  city: string | null;
  referencePoint: string | null;
  deliveryMethod: string;
  paymentMethod: string;
  paymentStatus: string;
  changeFor: number | null;
  total: number;
  createdAt: string;
}

const COURIER_ORDER_SELECT =
  'id, order_code, status, receiver_name, contact_number, delivery_address, street, street_number, neighborhood, city, reference_point, delivery_method, payment_method, payment_status, change_for, total, created_at';

function mapCourierOrder(o: {
  id: string;
  order_code: string;
  status: string;
  receiver_name: string | null;
  contact_number: string;
  delivery_address: string;
  street: string | null;
  street_number: string | null;
  neighborhood: string | null;
  city: string | null;
  reference_point: string | null;
  delivery_method: string;
  payment_method: string;
  payment_status: string;
  change_for: number | string | null;
  total: number | string;
  created_at: string;
}): CourierOrderRow {
  return {
    id: o.id,
    orderCode: o.order_code,
    status: o.status,
    receiverName: o.receiver_name,
    contact: o.contact_number,
    address: o.delivery_address,
    street: o.street,
    streetNumber: o.street_number,
    neighborhood: o.neighborhood,
    city: o.city,
    referencePoint: o.reference_point,
    deliveryMethod: o.delivery_method,
    paymentMethod: o.payment_method,
    paymentStatus: o.payment_status,
    changeFor: o.change_for != null ? Number(o.change_for) : null,
    total: Number(o.total),
    createdAt: formatDateTime(o.created_at),
  };
}

export async function getCourierActiveOrders(courierId: string): Promise<CourierOrderRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('orders')
    .select(COURIER_ORDER_SELECT)
    .eq('courier_id', courierId)
    .in('status', ['Pendente', 'Em Preparação', 'Saiu para entrega'])
    .order('created_at', { ascending: true });

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar entregas do entregador:', error?.message);
    return [];
  }

  return data.map(mapCourierOrder);
}

export interface CourierDelivery {
  id: string;
  orderCode: string;
  receiverName: string | null;
  address: string;
  paymentMethod: string;
  total: number;
  deliveredAt: string;
}

export interface CourierHistory {
  today: CourierDelivery[];
  previousDays: CourierDelivery[];
  // Dinheiro vivo recebido hoje: o que ele acerta com o restaurante no fim.
  cashToday: number;
}

const HISTORY_DAYS = 7;

export async function getCourierHistory(courierId: string): Promise<CourierHistory> {
  const empty: CourierHistory = { today: [], previousDays: [], cashToday: 0 };
  if (!supabase) return empty;

  const since = new Date(Date.now() - (HISTORY_DAYS + 1) * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('orders')
    .select('id, order_code, receiver_name, delivery_address, payment_method, payment_status, total, created_at, delivered_at')
    .eq('courier_id', courierId)
    .eq('status', 'Entregue')
    // Pedido agendado pode ter sido feito até 7 dias antes da entrega.
    .or(`delivered_at.gte.${since},created_at.gte.${since}`)
    .order('created_at', { ascending: false });

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar histórico do entregador:', error?.message);
    return empty;
  }

  const today = dayKeyDaysAgo(0);
  const oldest = dayKeyDaysAgo(HISTORY_DAYS);
  const history = empty;
  // delivered_at fica vazio quando é o restaurante que marca como entregue.
  const deliveries = data
    .map((order) => ({ order, at: order.delivered_at ?? order.created_at }))
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  for (const { order, at } of deliveries) {
    const day = toDayKey(at);
    if (day < oldest) continue;
    const delivery: CourierDelivery = {
      id: order.id,
      orderCode: order.order_code,
      receiverName: order.receiver_name,
      address: order.delivery_address,
      paymentMethod: order.payment_method,
      total: Number(order.total),
      deliveredAt: formatDateTime(at),
    };
    if (day === today) {
      history.today.push(delivery);
      if (order.payment_method === 'cash' && order.payment_status !== 'approved') history.cashToday += delivery.total;
    } else {
      history.previousDays.push(delivery);
    }
  }
  return history;
}
