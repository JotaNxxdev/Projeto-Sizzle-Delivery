import { cache } from 'react';
import { supabase, isSupabaseConfigured } from './supabase';
import { SEED_RESTAURANTS } from './seed-data';
import { isWithinBusinessHours } from './business-hours';
import { getRestaurantRatingAverages, type RatingAverage } from './reviews';
import { getOptionGroupsForMenuItems } from './menu-options';
import type { BusinessHours, MenuItem, Restaurant } from './types';

interface MenuItemRow {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  category: string;
  active: boolean;
}

interface RestaurantRow {
  id: string;
  name: string;
  category: string;
  rating: number;
  delivery_time: string;
  delivery_fee: number;
  image_url: string | null;
  brand_color: string | null;
  description: string | null;
  online_payment_enabled: boolean;
  mp_access_token: string | null;
  is_open: boolean;
  business_hours: BusinessHours | null;
  min_order_value: number;
  owner_id: string | null;
  is_archived: boolean;
  trial_ends_at: string | null;
  menu_items: MenuItemRow[] | null;
}

function mapRestaurant(row: RestaurantRow, ratingAverages: Map<string, RatingAverage>): Restaurant {
  const isOpen = row.is_open;
  const businessHours = row.business_hours;
  const ratingInfo = ratingAverages.get(row.id);

  return {
    id: row.id,
    name: row.name,
    category: row.category,
    // Usa a média das avaliações reais quando já existe alguma; caso
    // contrário mantém a nota estática cadastrada pelo dono/seed.
    rating: ratingInfo ? Number(ratingInfo.average.toFixed(1)) : Number(row.rating),
    reviewCount: ratingInfo?.count ?? 0,
    deliveryTime: row.delivery_time,
    deliveryFee: Number(row.delivery_fee),
    // Sem foto cadastrada ainda vira placeholder, nunca <img src=""> (imagem
    // quebrada visível pro cliente) — foi o que aconteceu na limpeza de
    // base64 da migração 016.
    image: row.image_url || '/placeholder-restaurant.svg',
    brandColor: row.brand_color,
    description: row.description,
    // Só oferece Pix se a loja tiver ativado E realmente tiver conectado
    // uma conta do Mercado Pago (o toggle sozinho não basta).
    onlinePaymentEnabled: row.online_payment_enabled && Boolean(row.mp_access_token),
    isOpen,
    businessHours,
    isOpenNow: isOpen && isWithinBusinessHours(businessHours),
    minOrderValue: Number(row.min_order_value),
    // Item inativo não aparece pro cliente, mas continua existindo pro dono
    // reativar quando quiser (ver getMenuItemsForRestaurant).
    menu: (row.menu_items ?? [])
      .filter((item) => item.active)
      .map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description ?? '',
        price: Number(item.price),
        image: item.image_url || '/placeholder-food.svg',
        category: item.category,
        optionGroups: [], // preenchido depois, em getRestaurants, com uma busca em lote
      })),
  };
}

export async function getRestaurants(): Promise<Restaurant[]> {
  if (!isSupabaseConfigured || !supabase) {
    return SEED_RESTAURANTS;
  }

  const [{ data, error }, ratingAverages] = await Promise.all([
    supabase
      .from('restaurants')
      .select(
        'id, name, category, rating, delivery_time, delivery_fee, image_url, brand_color, description, online_payment_enabled, mp_access_token, is_open, business_hours, min_order_value, owner_id, is_archived, trial_ends_at, menu_items(id, name, description, price, image_url, category, active)'
      )
      .order('name', { ascending: true }),
    getRestaurantRatingAverages(),
  ]);

  if (error) {
    console.error('[Sizzle] Erro ao buscar restaurantes no Supabase:', error.message);
    return SEED_RESTAURANTS;
  }

  if (!data || data.length === 0) {
    return SEED_RESTAURANTS;
  }

  // Esconde da vitrine do cliente restaurantes arquivados, com teste
  // grátis vencido (ver TrialSignupForm/migração 017), ou sem nenhum item
  // ativo no cardápio — são criações incompletas/órfãs ou de teste, não
  // lojas de verdade prontas pra receber pedido. Não exige dono vinculado:
  // isso só afeta quem acessa o painel do dono, não impede o restaurante
  // de vender (e nem todo restaurante real tem dono vinculado ainda).
  const visibleRows = (data as unknown as RestaurantRow[]).filter(
    (row) =>
      !row.is_archived &&
      !(row.trial_ends_at && new Date(row.trial_ends_at) < new Date()) &&
      (row.menu_items ?? []).some((item) => item.active)
  );

  const restaurants = visibleRows.map((row) => mapRestaurant(row, ratingAverages));

  // Busca os adicionais de todos os itens de uma vez (uma query em lote em
  // vez de uma por item) e liga cada grupo ao item correspondente.
  const allItemIds = restaurants.flatMap((restaurant) => restaurant.menu.map((item) => item.id));
  const optionGroupsByItem = await getOptionGroupsForMenuItems(allItemIds);
  for (const restaurant of restaurants) {
    for (const item of restaurant.menu) {
      item.optionGroups = optionGroupsByItem.get(item.id) ?? [];
    }
  }

  return restaurants;
}

// cache() deduplica dentro do mesmo request — a página do restaurante chama
// isso tanto em generateMetadata quanto no corpo da página, e sem isso
// seria uma busca dobrada (lista inteira de restaurantes) a cada acesso.
export const getRestaurantById = cache(async (id: string): Promise<Restaurant | null> => {
  const restaurants = await getRestaurants();
  return restaurants.find((restaurant) => restaurant.id === id) ?? null;
});

export interface PopularMenuItem {
  restaurant: Restaurant;
  item: MenuItem;
  orderCount: number;
}

interface OrderItemWithOrder {
  menu_item_name: string;
  quantity: number;
  orders: { restaurant_id: string | null; status: string } | null;
}

// Faixa "Peça de novo" da home — item real mais pedido (soma de
// quantidade em pedidos não cancelados/recusados), não um número
// inventado. Casa com o cardápio ATUAL de cada restaurante (já carregado
// em `restaurants`, sem busca extra) pra garantir que o botão de
// adicionar sempre aponta pra um item que ainda existe e está ativo — um
// prato removido ou renomeado depois do pedido simplesmente não aparece.
export async function getPopularMenuItems(restaurants: Restaurant[], limit = 8): Promise<PopularMenuItem[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('order_items')
    .select('menu_item_name, quantity, orders!inner(restaurant_id, status)')
    .not('orders.status', 'in', '(Cancelado,Recusado)')
    .limit(5000);

  if (error || !data) {
    if (error) console.error('[Sizzle] Erro ao buscar itens mais pedidos:', error.message);
    return [];
  }

  const countByKey = new Map<string, number>();
  for (const row of data as unknown as OrderItemWithOrder[]) {
    const restaurantId = row.orders?.restaurant_id;
    if (!restaurantId) continue;
    const key = `${restaurantId}\u0000${row.menu_item_name}`;
    countByKey.set(key, (countByKey.get(key) ?? 0) + row.quantity);
  }

  const restaurantById = new Map(restaurants.map((r) => [r.id, r]));
  const popular: PopularMenuItem[] = [];
  for (const [key, orderCount] of countByKey) {
    const [restaurantId, itemName] = key.split('\u0000');
    const restaurant = restaurantById.get(restaurantId);
    const item = restaurant?.menu.find((m) => m.name === itemName);
    if (restaurant && restaurant.isOpenNow && item) {
      popular.push({ restaurant, item, orderCount });
    }
  }

  return popular.sort((a, b) => b.orderCount - a.orderCount).slice(0, limit);
}
