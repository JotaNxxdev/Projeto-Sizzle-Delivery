import { supabase } from './supabase';
import type { UserRole } from './auth';
import { formatCurrency } from './format';

export interface RestaurantWithOwner {
  id: string;
  name: string;
  category: string;
  ownerId: string | null;
  ownerEmail: string | null;
  isArchived: boolean;
  orderCount: number;
}

export interface AdminOrderRow {
  id: string;
  orderCode: string;
  restaurantName: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  total: number;
  createdAt: string;
}

export interface ProfileRow {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  restaurantId: string | null;
}

export interface AdminPromotionRow {
  id: string;
  restaurantId: string;
  restaurantName: string;
  title: string;
  imageUrl: string | null;
  durationDays: number;
  price: number;
  paymentMethod: 'manual' | 'mercadopago';
  status: 'pending_payment' | 'active' | 'paused' | 'cancelled';
  startsAt: string | null;
  expiresAt: string | null;
  // Computado na leitura (mesmo padrão de "isOpenNow" em lib/restaurants.ts):
  // status continua 'active' no banco até alguém mexer, isExpired é quem
  // decide se ainda aparece na home.
  isExpired: boolean;
}

export async function listRestaurantsWithOwner(): Promise<RestaurantWithOwner[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('restaurants')
    .select('id, name, category, owner_id, is_archived')
    .order('name', { ascending: true });

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar restaurantes (admin):', error?.message);
    return [];
  }

  const ownerIds = data.map((r) => r.owner_id).filter((id): id is string => Boolean(id));
  let emailByOwnerId = new Map<string, string>();

  if (ownerIds.length > 0) {
    const { data: owners } = await supabase.from('profiles').select('id, email').in('id', ownerIds);
    emailByOwnerId = new Map((owners ?? []).map((o) => [o.id, o.email]));
  }

  // Conta pedidos por restaurante de uma vez só, pra decidir na UI se dá pra
  // excluir de verdade (sem pedidos) ou só arquivar (com histórico).
  const restaurantIds = data.map((r) => r.id);
  const orderCountByRestaurant = new Map<string, number>();
  if (restaurantIds.length > 0) {
    const { data: orders } = await supabase.from('orders').select('restaurant_id').in('restaurant_id', restaurantIds);
    for (const order of orders ?? []) {
      if (!order.restaurant_id) continue;
      orderCountByRestaurant.set(order.restaurant_id, (orderCountByRestaurant.get(order.restaurant_id) ?? 0) + 1);
    }
  }

  return data.map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    ownerId: r.owner_id,
    ownerEmail: r.owner_id ? emailByOwnerId.get(r.owner_id) ?? null : null,
    isArchived: r.is_archived,
    orderCount: orderCountByRestaurant.get(r.id) ?? 0,
  }));
}

export async function listAllPromotions(): Promise<AdminPromotionRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('restaurant_promotions')
    .select('id, restaurant_id, title, image_url, duration_days, price, payment_method, status, starts_at, expires_at')
    .order('created_at', { ascending: false });

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar destaques (admin):', error?.message);
    return [];
  }

  const restaurantIds = [...new Set(data.map((row) => row.restaurant_id))];
  let nameByRestaurantId = new Map<string, string>();
  if (restaurantIds.length > 0) {
    const { data: restaurants } = await supabase.from('restaurants').select('id, name').in('id', restaurantIds);
    nameByRestaurantId = new Map((restaurants ?? []).map((r) => [r.id, r.name]));
  }

  const now = Date.now();

  return data.map((row) => ({
    id: row.id,
    restaurantId: row.restaurant_id,
    restaurantName: nameByRestaurantId.get(row.restaurant_id) ?? '—',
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

export async function listAllOrders(): Promise<AdminOrderRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('orders')
    .select('id, order_code, restaurant_name, status, payment_method, payment_status, total, created_at')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar pedidos (admin):', error?.message);
    return [];
  }

  return data.map((o) => ({
    id: o.id,
    orderCode: o.order_code,
    restaurantName: o.restaurant_name,
    status: o.status,
    paymentMethod: o.payment_method,
    paymentStatus: o.payment_status,
    total: Number(o.total),
    createdAt: new Date(o.created_at).toLocaleString('pt-BR'),
  }));
}

export interface AdminDashboardStats {
  ordersToday: number;
  revenueToday: number;
  ordersYesterday: number;
  revenueYesterday: number;
  totalRestaurants: number;
  openRestaurants: number;
  totalCustomers: number;
  totalCouriers: number;
  cancelledOrders: number;
  averageTicket: number;
  ordersInProgress: number;
  // Últimos 30 dias (dia -> faturamento), já em ordem cronológica — pro
  // gráfico de vendas do dashboard. Nunca inclui pedido cancelado/recusado.
  salesLast30Days: { date: string; total: number }[];
  // Contagem de pedidos por status atual (dos últimos 1000 pedidos) — pro
  // gráfico de rosca "Pedidos por status".
  statusBreakdown: { status: string; count: number }[];
}

const EMPTY_DASHBOARD_STATS: AdminDashboardStats = {
  ordersToday: 0,
  revenueToday: 0,
  ordersYesterday: 0,
  revenueYesterday: 0,
  totalRestaurants: 0,
  openRestaurants: 0,
  totalCustomers: 0,
  totalCouriers: 0,
  cancelledOrders: 0,
  averageTicket: 0,
  ordersInProgress: 0,
  salesLast30Days: [],
  statusBreakdown: [],
};

// Pedido cancelado/recusado não é faturamento de verdade — não entra em
// nenhuma soma de receita/ticket médio em todo este arquivo.
const EXCLUDED_ORDER_STATUSES = new Set(['Cancelado', 'Recusado']);

export async function getAdminDashboardStats(): Promise<AdminDashboardStats> {
  if (!supabase) return EMPTY_DASHBOARD_STATS;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const start30DaysAgo = new Date(startOfToday);
  start30DaysAgo.setDate(start30DaysAgo.getDate() - 29);

  const [restaurantsRes, customersRes, couriersRes, cancelledRes, inProgressRes, recentOrdersRes] = await Promise.all([
    supabase.from('restaurants').select('id, is_open'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'customer'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'courier'),
    supabase.from('orders').select('id', { count: 'exact', head: true }).in('status', ['Cancelado', 'Recusado']),
    supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .in('status', ['Pendente', 'Em Preparação', 'Saiu para entrega']),
    // Últimos 1000 pedidos bastam pra cobrir os últimos 30 dias de vendas e
    // o status atual com folga, num volume que uma loja de delivery real gera.
    supabase.from('orders').select('total, status, created_at').order('created_at', { ascending: false }).limit(1000),
  ]);

  const restaurants = restaurantsRes.data ?? [];
  const recentOrders = recentOrdersRes.data ?? [];
  const validOrders = recentOrders.filter((o) => !EXCLUDED_ORDER_STATUSES.has(o.status));

  const ordersToday = validOrders.filter((o) => new Date(o.created_at) >= startOfToday);
  const ordersYesterday = validOrders.filter(
    (o) => new Date(o.created_at) >= startOfYesterday && new Date(o.created_at) < startOfToday
  );

  const salesByDay = new Map<string, number>();
  for (let i = 0; i < 30; i++) {
    const day = new Date(start30DaysAgo);
    day.setDate(day.getDate() + i);
    salesByDay.set(day.toISOString().slice(0, 10), 0);
  }
  for (const order of validOrders) {
    const createdAt = new Date(order.created_at);
    if (createdAt < start30DaysAgo) continue;
    const key = createdAt.toISOString().slice(0, 10);
    if (!salesByDay.has(key)) continue;
    salesByDay.set(key, (salesByDay.get(key) ?? 0) + Number(order.total));
  }

  const statusCounts = new Map<string, number>();
  for (const order of recentOrders) {
    statusCounts.set(order.status, (statusCounts.get(order.status) ?? 0) + 1);
  }

  return {
    ordersToday: ordersToday.length,
    revenueToday: ordersToday.reduce((sum, o) => sum + Number(o.total), 0),
    ordersYesterday: ordersYesterday.length,
    revenueYesterday: ordersYesterday.reduce((sum, o) => sum + Number(o.total), 0),
    totalRestaurants: restaurants.length,
    openRestaurants: restaurants.filter((r) => r.is_open).length,
    totalCustomers: customersRes.count ?? 0,
    totalCouriers: couriersRes.count ?? 0,
    cancelledOrders: cancelledRes.count ?? 0,
    ordersInProgress: inProgressRes.count ?? 0,
    averageTicket: validOrders.length > 0 ? validOrders.reduce((sum, o) => sum + Number(o.total), 0) / validOrders.length : 0,
    salesLast30Days: Array.from(salesByDay.entries()).map(([date, total]) => ({ date, total })),
    statusBreakdown: Array.from(statusCounts.entries()).map(([status, count]) => ({ status, count })),
  };
}

export interface ActivityItem {
  id: string;
  kind: 'order' | 'restaurant' | 'user';
  title: string;
  subtitle: string;
  at: string;
  atIso: string;
}

// Feed de atividade recente do dashboard — montado a partir de dado que já
// existe (pedido, restaurante, usuário mais recentes), não de um log de
// auditoria pensado pra outra coisa (ver listAuditLogs, que é por ação
// administrativa, não por evento de negócio).
export async function getRecentActivity(limit = 6): Promise<ActivityItem[]> {
  if (!supabase) return [];

  const [ordersRes, restaurantsRes, profilesRes] = await Promise.all([
    supabase.from('orders').select('id, order_code, restaurant_name, status, total, created_at').order('created_at', { ascending: false }).limit(limit),
    supabase.from('restaurants').select('id, name, created_at').order('created_at', { ascending: false }).limit(limit),
    supabase.from('profiles').select('id, email, full_name, role, created_at').order('created_at', { ascending: false }).limit(limit),
  ]);

  const items: ActivityItem[] = [];

  for (const o of ordersRes.data ?? []) {
    items.push({
      id: `order-${o.id}`,
      kind: 'order',
      title: `Novo pedido #${o.order_code}`,
      subtitle: `${o.restaurant_name} — ${formatCurrency(Number(o.total))}`,
      at: new Date(o.created_at).toLocaleString('pt-BR'),
      atIso: o.created_at,
    });
  }
  for (const r of restaurantsRes.data ?? []) {
    items.push({
      id: `restaurant-${r.id}`,
      kind: 'restaurant',
      title: 'Novo restaurante cadastrado',
      subtitle: r.name,
      at: new Date(r.created_at).toLocaleString('pt-BR'),
      atIso: r.created_at,
    });
  }
  for (const p of profilesRes.data ?? []) {
    items.push({
      id: `user-${p.id}`,
      kind: 'user',
      title: 'Novo usuário registrado',
      subtitle: p.full_name || p.email,
      at: new Date(p.created_at).toLocaleString('pt-BR'),
      atIso: p.created_at,
    });
  }

  return items.sort((a, b) => new Date(b.atIso).getTime() - new Date(a.atIso).getTime()).slice(0, limit);
}

export async function listAllProfiles(): Promise<ProfileRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, restaurant_id')
    .order('email', { ascending: true });

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar usuários (admin):', error?.message);
    return [];
  }

  return data.map((p) => ({
    id: p.id,
    email: p.email,
    fullName: p.full_name,
    role: p.role as UserRole,
    restaurantId: p.restaurant_id,
  }));
}

export interface AuditLogRow {
  id: string;
  userEmail: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  oldValue: unknown;
  newValue: unknown;
  createdAt: string;
}

export async function listAuditLogs(): Promise<AuditLogRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('audit_logs')
    .select('id, user_email, action, entity, entity_id, old_value, new_value, created_at')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error || !data) {
    console.error('[Sizzle] Erro ao listar logs de auditoria:', error?.message);
    return [];
  }

  return data.map((log) => ({
    id: log.id,
    userEmail: log.user_email,
    action: log.action,
    entity: log.entity,
    entityId: log.entity_id,
    oldValue: log.old_value,
    newValue: log.new_value,
    createdAt: new Date(log.created_at).toLocaleString('pt-BR'),
  }));
}
