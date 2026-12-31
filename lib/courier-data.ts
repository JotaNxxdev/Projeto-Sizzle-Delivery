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

const INACTIVE_STATUSES = new Set(['Entregue', 'Recusado', 'Cancelado']);

export async function getCourierActiveOrders(courierId: string): Promise<CourierOrderRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('orders')
    .select(COURIER_ORDER_SELECT)
    .eq('courier_id', courierId)
    .order('created_at', { ascending: true });

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar entregas do entregador:', error?.message);
    return [];
  }

  return data.filter((o) => !INACTIVE_STATUSES.has(o.status)).map(mapCourierOrder);
}
