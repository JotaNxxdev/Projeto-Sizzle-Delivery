import { supabase } from './supabase';
import { isWithinBusinessHours } from './business-hours';
import { getRestaurantRatingAverages } from './reviews';
import type { BusinessHours } from './types';

export interface OwnerOrderItemOption {
  groupName: string;
  optionName: string;
  priceDelta: number;
}

export interface OwnerOrderRow {
  id: string;
  orderCode: string;
  contact: string;
  address: string;
  referencePoint: string | null;
  receiverName: string | null;
  deliveryMethod: string;
  paymentMethod: string;
  changeFor: number | null;
  notes: string | null;
  status: string;
  rejectionReason: string | null;
  paymentStatus: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  createdAt: string;
  createdAtIso: string;
  scheduledFor: string | null;
  courierId: string | null;
  courierName: string | null;
  origin: string;
  items: { name: string; price: number; quantity: number; options: OwnerOrderItemOption[] }[];
}

const ORDER_ROW_SELECT =
  'id, order_code, contact_number, delivery_address, reference_point, receiver_name, delivery_method, payment_method, change_for, notes, status, rejection_reason, payment_status, subtotal, delivery_fee, total, created_at, scheduled_for, courier_id, origin, order_items(id, menu_item_name, price, quantity)';

// Busca os adicionais escolhidos de vários itens de pedido de uma vez
// (mesmo padrão de busca em lote já usado nesse arquivo).
async function fetchOptionsByItemId(
  db: NonNullable<typeof supabase>,
  orderItemIds: string[]
): Promise<Map<string, OwnerOrderItemOption[]>> {
  const result = new Map<string, OwnerOrderItemOption[]>();
  if (orderItemIds.length === 0) return result;

  const { data } = await db
    .from('order_item_options')
    .select('order_item_id, group_name, option_name, price_delta')
    .in('order_item_id', orderItemIds);

  for (const row of data ?? []) {
    const list = result.get(row.order_item_id) ?? [];
    list.push({ groupName: row.group_name, optionName: row.option_name, priceDelta: Number(row.price_delta) });
    result.set(row.order_item_id, list);
  }
  return result;
}

function mapOrderRow(
  o: {
    id: string;
    order_code: string;
    contact_number: string;
    delivery_address: string;
    reference_point: string | null;
    receiver_name: string | null;
    delivery_method: string;
    payment_method: string;
    change_for: number | string | null;
    notes: string | null;
    status: string;
    rejection_reason: string | null;
    payment_status: string;
    subtotal: number | string;
    delivery_fee: number | string;
    total: number | string;
    created_at: string;
    scheduled_for: string | null;
    courier_id: string | null;
    origin: string;
    order_items: { id: string; menu_item_name: string; price: number | string; quantity: number }[] | null;
  },
  optionsByItemId: Map<string, OwnerOrderItemOption[]>
): OwnerOrderRow {
  return {
    id: o.id,
    orderCode: o.order_code,
    contact: o.contact_number,
    address: o.delivery_address,
    referencePoint: o.reference_point,
    receiverName: o.receiver_name,
    deliveryMethod: o.delivery_method,
    paymentMethod: o.payment_method,
    changeFor: o.change_for != null ? Number(o.change_for) : null,
    notes: o.notes,
    status: o.status,
    rejectionReason: o.rejection_reason,
    paymentStatus: o.payment_status,
    subtotal: Number(o.subtotal),
    deliveryFee: Number(o.delivery_fee),
    total: Number(o.total),
    createdAt: new Date(o.created_at).toLocaleString('pt-BR'),
    createdAtIso: o.created_at,
    scheduledFor: o.scheduled_for ? new Date(o.scheduled_for).toLocaleString('pt-BR') : null,
    courierId: o.courier_id,
    courierName: null, // preenchido depois por attachCourierNames
    origin: o.origin,
    items: (o.order_items ?? []).map((item) => ({
      name: item.menu_item_name,
      price: Number(item.price),
      quantity: item.quantity,
      options: optionsByItemId.get(item.id) ?? [],
    })),
  };
}

// Busca os nomes dos entregadores à parte (em vez de um embed do Supabase)
// pra não depender da tipagem incerta de relações to-one sem os tipos
// gerados do schema — mesmo padrão já usado em listRestaurantsWithOwner.
async function attachCourierNames(orders: OwnerOrderRow[]): Promise<OwnerOrderRow[]> {
  if (!supabase) return orders;

  const courierIds = Array.from(new Set(orders.map((o) => o.courierId).filter((id): id is string => Boolean(id))));
  if (courierIds.length === 0) return orders;

  const { data: couriers } = await supabase.from('profiles').select('id, full_name, email').in('id', courierIds);
  const nameById = new Map((couriers ?? []).map((c) => [c.id, c.full_name || c.email]));

  return orders.map((order) => ({
    ...order,
    courierName: order.courierId ? (nameById.get(order.courierId) ?? null) : null,
  }));
}

export async function getOrdersForRestaurant(restaurantId: string, status?: string): Promise<OwnerOrderRow[]> {
  if (!supabase) return [];

  let query = supabase.from('orders').select(ORDER_ROW_SELECT).eq('restaurant_id', restaurantId);

  if (status) {
    query = query.eq('status', status);
  }

  const { data, error } = await query.order('created_at', { ascending: false }).limit(200);

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar pedidos do restaurante:', error?.message);
    return [];
  }

  const orderItemIds = data.flatMap((o) => (o.order_items ?? []).map((item) => item.id));
  const optionsByItemId = await fetchOptionsByItemId(supabase, orderItemIds);

  return attachCourierNames(data.map((row) => mapOrderRow(row, optionsByItemId)));
}

export async function getOrderForOwner(restaurantId: string, orderId: string): Promise<OwnerOrderRow | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_ROW_SELECT)
    .eq('id', orderId)
    .eq('restaurant_id', restaurantId)
    .single();

  if (error || !data) return null;

  const orderItemIds = (data.order_items ?? []).map((item) => item.id);
  const optionsByItemId = await fetchOptionsByItemId(supabase, orderItemIds);

  const [order] = await attachCourierNames([mapOrderRow(data, optionsByItemId)]);
  return order;
}

export interface RestaurantSettings {
  id: string;
  name: string;
  category: string;
  deliveryTime: string;
  deliveryFee: number;
  imageUrl: string | null;
  brandColor: string | null;
  description: string | null;
  onlinePaymentEnabled: boolean;
  // Só diz SE está conectado — o token em si nunca sai do servidor.
  mercadoPagoConnected: boolean;
  isOpen: boolean; // toggle manual (pausar/reabrir loja)
  businessHours: BusinessHours | null;
  isOpenNow: boolean; // computado: isOpen && dentro do horário configurado
  minOrderValue: number;
  // Chave Pix mostrada no fluxo manual do bot de WhatsApp — não tem relação
  // com a conta do Mercado Pago (essa é só pro Pix online do site).
  manualPixKey: string | null;
  // null = restaurante permanente (nunca foi um teste grátis, ou já foi
  // convertido pelo admin). Só restaurantes criados pelo cadastro de teste
  // de 5 dias (ver TrialSignupForm) têm isso preenchido.
  trialEndsAt: string | null;
  isTrialExpired: boolean;
}

export async function getRestaurantSettings(restaurantId: string): Promise<RestaurantSettings | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('restaurants')
    .select(
      'id, name, category, delivery_time, delivery_fee, image_url, brand_color, description, online_payment_enabled, mp_access_token, is_open, business_hours, min_order_value, manual_pix_key, trial_ends_at'
    )
    .eq('id', restaurantId)
    .single();

  if (error || !data) {
    console.error('[Sizzle] Erro ao buscar dados da loja:', error?.message);
    return null;
  }

  const isOpen = data.is_open;
  const businessHours = data.business_hours as BusinessHours | null;

  return {
    id: data.id,
    name: data.name,
    category: data.category,
    deliveryTime: data.delivery_time,
    deliveryFee: Number(data.delivery_fee),
    imageUrl: data.image_url,
    brandColor: data.brand_color,
    description: data.description,
    onlinePaymentEnabled: data.online_payment_enabled,
    mercadoPagoConnected: Boolean(data.mp_access_token),
    isOpen,
    businessHours,
    isOpenNow: isOpen && isWithinBusinessHours(businessHours),
    minOrderValue: Number(data.min_order_value),
    manualPixKey: data.manual_pix_key,
    trialEndsAt: data.trial_ends_at,
    isTrialExpired: Boolean(data.trial_ends_at) && new Date(data.trial_ends_at) < new Date(),
  };
}

export interface OwnerMenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  category: string;
  active: boolean;
}

export async function getMenuItemsForRestaurant(restaurantId: string): Promise<OwnerMenuItem[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('menu_items')
    .select('id, name, description, price, image_url, category, active')
    .eq('restaurant_id', restaurantId)
    .order('category', { ascending: true })
    .order('name', { ascending: true });

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar cardápio do restaurante:', error?.message);
    return [];
  }

  return data.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    price: Number(item.price),
    imageUrl: item.image_url,
    category: item.category,
    active: item.active,
  }));
}

export interface RestaurantReport {
  ordersToday: number;
  revenueToday: number;
  ordersWeek: number;
  revenueWeek: number;
  ordersMonth: number;
  revenueMonth: number;
  ordersTotal: number;
  revenueTotal: number;
  averageTicket: number;
  topItems: { name: string; quantity: number; revenue: number }[];
  paymentMethodBreakdown: { method: string; orders: number; revenue: number }[];
  cancelledOrders: number;
  rejectedOrders: number;
  totalDiscountGiven: number;
}

const EMPTY_REPORT: RestaurantReport = {
  ordersToday: 0,
  revenueToday: 0,
  ordersWeek: 0,
  revenueWeek: 0,
  ordersMonth: 0,
  revenueMonth: 0,
  ordersTotal: 0,
  revenueTotal: 0,
  averageTicket: 0,
  topItems: [],
  paymentMethodBreakdown: [],
  cancelledOrders: 0,
  rejectedOrders: 0,
  totalDiscountGiven: 0,
};

// Pedidos com pagamento recusado/cancelado não entram nas somas de receita.
const EXCLUDED_PAYMENT_STATUSES = new Set(['rejected', 'cancelled']);
// Nem pedidos que o próprio pedido (não o pagamento) marca como cancelado ou
// recusado — ex.: pago em dinheiro na entrega mas recusado pelo restaurante,
// que tem payment_status = 'pending' e escaparia do filtro acima.
const EXCLUDED_ORDER_STATUSES = new Set(['Cancelado', 'Recusado']);

export async function getRestaurantReport(restaurantId: string): Promise<RestaurantReport> {
  if (!supabase) return EMPTY_REPORT;

  const { data, error } = await supabase
    .from('orders')
    .select(
      'total, payment_status, payment_method, status, discount_amount, created_at, order_items(menu_item_name, price, quantity)'
    )
    .eq('restaurant_id', restaurantId)
    .order('created_at', { ascending: false })
    .limit(1000);

  if (error || !data) {
    console.error('[Sizzle] Erro ao gerar relatório do restaurante:', error?.message);
    return EMPTY_REPORT;
  }

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 6);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const itemStats = new Map<string, { quantity: number; revenue: number }>();
  const paymentStats = new Map<string, { orders: number; revenue: number }>();

  let ordersToday = 0;
  let revenueToday = 0;
  let ordersWeek = 0;
  let revenueWeek = 0;
  let ordersMonth = 0;
  let revenueMonth = 0;
  let ordersTotal = 0;
  let revenueTotal = 0;
  let cancelledOrders = 0;
  let rejectedOrders = 0;
  let totalDiscountGiven = 0;

  for (const order of data) {
    if (order.status === 'Cancelado') cancelledOrders += 1;
    if (order.status === 'Recusado') rejectedOrders += 1;

    if (EXCLUDED_PAYMENT_STATUSES.has(order.payment_status) || EXCLUDED_ORDER_STATUSES.has(order.status)) continue;

    const total = Number(order.total);
    const createdAt = new Date(order.created_at);

    ordersTotal += 1;
    revenueTotal += total;
    totalDiscountGiven += Number(order.discount_amount);

    const paymentEntry = paymentStats.get(order.payment_method) ?? { orders: 0, revenue: 0 };
    paymentEntry.orders += 1;
    paymentEntry.revenue += total;
    paymentStats.set(order.payment_method, paymentEntry);

    if (createdAt >= startOfMonth) {
      ordersMonth += 1;
      revenueMonth += total;
    }
    if (createdAt >= startOfWeek) {
      ordersWeek += 1;
      revenueWeek += total;
    }
    if (createdAt >= startOfToday) {
      ordersToday += 1;
      revenueToday += total;
    }

    for (const item of order.order_items ?? []) {
      const stats = itemStats.get(item.menu_item_name) ?? { quantity: 0, revenue: 0 };
      stats.quantity += item.quantity;
      stats.revenue += Number(item.price) * item.quantity;
      itemStats.set(item.menu_item_name, stats);
    }
  }

  const topItems = Array.from(itemStats.entries())
    .map(([name, stats]) => ({ name, ...stats }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const paymentMethodBreakdown = Array.from(paymentStats.entries())
    .map(([method, stats]) => ({ method, ...stats }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    ordersToday,
    revenueToday,
    ordersWeek,
    revenueWeek,
    ordersMonth,
    revenueMonth,
    ordersTotal,
    revenueTotal,
    averageTicket: ordersTotal > 0 ? revenueTotal / ordersTotal : 0,
    topItems,
    paymentMethodBreakdown,
    cancelledOrders,
    rejectedOrders,
    totalDiscountGiven,
  };
}

export interface CourierRow {
  id: string;
  email: string;
  fullName: string | null;
}

export async function getCouriersForRestaurant(restaurantId: string): Promise<CourierRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name')
    .eq('restaurant_id', restaurantId)
    .eq('role', 'courier')
    .order('full_name', { ascending: true });

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar entregadores do restaurante:', error?.message);
    return [];
  }

  return data.map((courier) => ({ id: courier.id, email: courier.email, fullName: courier.full_name }));
}

export interface CouponRow {
  id: string;
  code: string;
  discountType: string;
  discountValue: number;
  minOrderValue: number;
  maxDiscount: number | null;
  expiresAt: string | null;
  usageLimit: number | null;
  usageLimitPerCustomer: number;
  active: boolean;
  timesUsed: number;
}

export async function getCouponsForRestaurant(restaurantId: string): Promise<CouponRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('coupons')
    .select(
      'id, code, discount_type, discount_value, min_order_value, max_discount, expires_at, usage_limit, usage_limit_per_customer, active'
    )
    .eq('restaurant_id', restaurantId)
    .order('created_at', { ascending: false });

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar cupons:', error?.message);
    return [];
  }

  const couponIds = data.map((c) => c.id);
  const usageByCoupon = new Map<string, number>();
  if (couponIds.length > 0) {
    const { data: redemptions } = await supabase.from('coupon_redemptions').select('coupon_id').in('coupon_id', couponIds);
    for (const redemption of redemptions ?? []) {
      usageByCoupon.set(redemption.coupon_id, (usageByCoupon.get(redemption.coupon_id) ?? 0) + 1);
    }
  }

  return data.map((c) => ({
    id: c.id,
    code: c.code,
    discountType: c.discount_type,
    discountValue: Number(c.discount_value),
    minOrderValue: Number(c.min_order_value),
    maxDiscount: c.max_discount != null ? Number(c.max_discount) : null,
    expiresAt: c.expires_at,
    usageLimit: c.usage_limit,
    usageLimitPerCustomer: c.usage_limit_per_customer,
    active: c.active,
    timesUsed: usageByCoupon.get(c.id) ?? 0,
  }));
}

export interface OwnerPromotionRow {
  id: string;
  title: string;
  imageUrl: string | null;
  durationDays: number;
  price: number;
  paymentMethod: 'manual' | 'mercadopago';
  status: 'pending_payment' | 'active' | 'paused' | 'cancelled';
  startsAt: string | null;
  expiresAt: string | null;
  isExpired: boolean;
}

export async function getPromotionsForRestaurant(restaurantId: string): Promise<OwnerPromotionRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('restaurant_promotions')
    .select('id, title, image_url, duration_days, price, payment_method, status, starts_at, expires_at')
    .eq('restaurant_id', restaurantId)
    .order('created_at', { ascending: false });

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar destaques do restaurante:', error?.message);
    return [];
  }

  const now = Date.now();

  return data.map((row) => ({
    id: row.id,
    title: row.title,
    imageUrl: row.image_url,
    durationDays: row.duration_days,
    price: Number(row.price),
    paymentMethod: row.payment_method as 'manual' | 'mercadopago',
    status: row.status as 'pending_payment' | 'active' | 'paused' | 'cancelled',
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    isExpired: row.expires_at ? new Date(row.expires_at).getTime() < now : false,
  }));
}

export interface CustomerRow {
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string;
}

// CRM simples: pra cada cliente que já pediu nessa loja, quantos pedidos
// fez, quanto gastou de verdade (sem contar cancelado/recusado) e quando
// foi o último pedido — ajuda o dono a identificar cliente frequente.
export async function getCustomersForRestaurant(restaurantId: string): Promise<CustomerRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('orders')
    .select('user_id, total, status, created_at')
    .eq('restaurant_id', restaurantId)
    .order('created_at', { ascending: false })
    .limit(2000);

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar clientes do restaurante:', error?.message);
    return [];
  }

  const EXCLUDED_STATUSES = new Set(['Cancelado', 'Recusado']);
  const statsByUser = new Map<string, { orderCount: number; totalSpent: number; lastOrderAtIso: string }>();

  for (const order of data) {
    if (!order.user_id) continue;
    // Os pedidos já vêm ordenados do mais novo pro mais antigo, então o
    // primeiro que aparece por usuário já é o último pedido dele.
    const entry = statsByUser.get(order.user_id) ?? { orderCount: 0, totalSpent: 0, lastOrderAtIso: order.created_at };
    entry.orderCount += 1;
    if (!EXCLUDED_STATUSES.has(order.status)) {
      entry.totalSpent += Number(order.total);
    }
    statsByUser.set(order.user_id, entry);
  }

  const userIds = Array.from(statsByUser.keys());
  let profileById = new Map<string, { full_name: string | null; email: string; phone: string | null }>();
  if (userIds.length > 0) {
    const { data: profiles } = await supabase.from('profiles').select('id, full_name, email, phone').in('id', userIds);
    profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  }

  return Array.from(statsByUser.entries())
    .map(([userId, stats]) => {
      const profile = profileById.get(userId);
      return {
        userId,
        name: profile?.full_name || profile?.email?.split('@')[0] || 'Cliente',
        email: profile?.email ?? '—',
        phone: profile?.phone ?? null,
        orderCount: stats.orderCount,
        totalSpent: stats.totalSpent,
        lastOrderAt: new Date(stats.lastOrderAtIso).toLocaleDateString('pt-BR'),
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent);
}

export interface PausedWhatsappSession {
  id: string;
  phone: string;
  step: string;
  pausedAt: string | null;
  lastInteractionAt: string;
}

// Lista as conversas do bot de WhatsApp que estão com atendimento humano
// pausado (cliente digitou "atendente") pra esse restaurante — sempre
// filtrado por restaurantId, igual todo o resto deste arquivo, mesmo o bot
// usando a mesma service_role key que ignora RLS.
export async function getPausedWhatsappSessions(restaurantId: string): Promise<PausedWhatsappSession[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('whatsapp_customer_sessions')
    .select('id, phone, step, paused_at, last_interaction_at')
    .eq('restaurant_id', restaurantId)
    .eq('paused_for_agent', true)
    .order('paused_at', { ascending: true });

  if (error) {
    console.error('[Sizzle] Erro ao buscar conversas pausadas do WhatsApp:', error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    phone: row.phone,
    step: row.step,
    pausedAt: row.paused_at ? new Date(row.paused_at).toLocaleString('pt-BR') : null,
    lastInteractionAt: new Date(row.last_interaction_at).toLocaleString('pt-BR'),
  }));
}

export interface RestaurantDashboardData {
  ordersToday: number;
  revenueToday: number;
  ordersYesterday: number;
  revenueYesterday: number;
  averageTicket: number;
  rating: number;
  reviewCount: number;
  // Contagem por status (só os 4 que existem de verdade no fluxo de
  // pedidos — ver ORDER_STATUSES em lib/types.ts) — alimenta tanto os
  // cards de estatística quanto as colunas do quadro Kanban.
  countByStatus: Record<'Pendente' | 'Em Preparação' | 'Saiu para entrega' | 'Entregue', number>;
  kanbanOrders: Record<'Pendente' | 'Em Preparação' | 'Saiu para entrega' | 'Entregue', OwnerOrderRow[]>;
  salesLast30Days: { date: string; total: number }[];
}

const KANBAN_STATUSES = ['Pendente', 'Em Preparação', 'Saiu para entrega', 'Entregue'] as const;
const EXCLUDED_DASHBOARD_STATUSES = new Set(['Cancelado', 'Recusado']);

// Tudo que o dashboard do dono precisa, numa busca só (reaproveita
// getOrdersForRestaurant, que já traz os 200 pedidos mais recentes) — sem
// isso seria uma query nova pra cada pedacinho da tela.
export async function getRestaurantDashboardData(restaurantId: string): Promise<RestaurantDashboardData> {
  const [orders, ratingAverages] = await Promise.all([
    getOrdersForRestaurant(restaurantId),
    getRestaurantRatingAverages(),
  ]);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const start30DaysAgo = new Date(startOfToday);
  start30DaysAgo.setDate(start30DaysAgo.getDate() - 29);

  const validOrders = orders.filter((o) => !EXCLUDED_DASHBOARD_STATUSES.has(o.status));
  const ordersToday = validOrders.filter((o) => new Date(o.createdAtIso) >= startOfToday);
  const ordersYesterday = validOrders.filter(
    (o) => new Date(o.createdAtIso) >= startOfYesterday && new Date(o.createdAtIso) < startOfToday
  );

  const salesByDay = new Map<string, number>();
  for (let i = 0; i < 30; i++) {
    const day = new Date(start30DaysAgo);
    day.setDate(day.getDate() + i);
    salesByDay.set(day.toISOString().slice(0, 10), 0);
  }
  for (const order of validOrders) {
    const createdAt = new Date(order.createdAtIso);
    if (createdAt < start30DaysAgo) continue;
    const key = createdAt.toISOString().slice(0, 10);
    if (!salesByDay.has(key)) continue;
    salesByDay.set(key, (salesByDay.get(key) ?? 0) + order.total);
  }

  const countByStatus = { Pendente: 0, 'Em Preparação': 0, 'Saiu para entrega': 0, Entregue: 0 };
  const kanbanOrders: RestaurantDashboardData['kanbanOrders'] = {
    Pendente: [],
    'Em Preparação': [],
    'Saiu para entrega': [],
    Entregue: [],
  };
  for (const order of orders) {
    if ((KANBAN_STATUSES as readonly string[]).includes(order.status)) {
      const status = order.status as (typeof KANBAN_STATUSES)[number];
      countByStatus[status] += 1;
      kanbanOrders[status].push(order);
    }
  }

  const ratingInfo = ratingAverages.get(restaurantId);

  return {
    ordersToday: ordersToday.length,
    revenueToday: ordersToday.reduce((sum, o) => sum + o.total, 0),
    ordersYesterday: ordersYesterday.length,
    revenueYesterday: ordersYesterday.reduce((sum, o) => sum + o.total, 0),
    averageTicket: validOrders.length > 0 ? validOrders.reduce((sum, o) => sum + o.total, 0) / validOrders.length : 0,
    rating: ratingInfo ? Number(ratingInfo.average.toFixed(1)) : 0,
    reviewCount: ratingInfo?.count ?? 0,
    countByStatus,
    kanbanOrders,
    salesLast30Days: Array.from(salesByDay.entries()).map(([date, total]) => ({ date, total })),
  };
}

// Se o número do restaurante já está pareado e atendendo (habilitado pelo
// próprio pareamento — ver whatsapp-bot/src/bot-runtime.ts — ou manualmente
// no banco). Usado só pra decidir o que mostrar em "Configurar WhatsApp".
export async function isWhatsappBotEnabledForRestaurant(restaurantId: string): Promise<boolean> {
  if (!supabase) return false;

  const { data, error } = await supabase.from('restaurants').select('whatsapp_bot_enabled').eq('id', restaurantId).maybeSingle();
  if (error) {
    console.error('[Sizzle] Erro ao verificar whatsapp_bot_enabled:', error.message);
    return false;
  }
  return Boolean(data?.whatsapp_bot_enabled);
}
