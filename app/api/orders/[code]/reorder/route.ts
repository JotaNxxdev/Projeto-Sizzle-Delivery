import { NextRequest, NextResponse } from 'next/server';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getCurrentProfile } from '@/lib/auth';
import { getRestaurantById } from '@/lib/restaurants';
import { buildReorder } from '@/lib/reorder';

// "Pedir de novo": devolve os itens de um pedido antigo prontos pro
// carrinho. Não cria pedido nenhum — a pessoa ainda revisa e confirma.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  if (!isSupabaseConfigured || !supabase) {
    return NextResponse.json({ error: 'Banco de dados não configurado.' }, { status: 503 });
  }

  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Você precisa estar logado.' }, { status: 401 });
  }

  const { code } = await params;
  const { data: order, error } = await supabase
    .from('orders')
    .select('restaurant_id, order_items(id, menu_item_name, quantity)')
    .eq('order_code', code)
    .eq('user_id', profile.id)
    .maybeSingle();
  if (error) {
    console.error('[Sizzle] Erro ao buscar pedido pra repetir:', error.message);
    return NextResponse.json({ error: 'Não foi possível repetir esse pedido agora.' }, { status: 500 });
  }
  if (!order) {
    return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 });
  }

  const restaurant = order.restaurant_id ? await getRestaurantById(order.restaurant_id) : null;
  if (!restaurant) {
    return NextResponse.json({ error: 'Esse restaurante não está mais disponível.' }, { status: 404 });
  }

  const orderItems = order.order_items ?? [];
  const { data: options, error: optionsError } = await supabase
    .from('order_item_options')
    .select('order_item_id, group_name, option_name')
    .in('order_item_id', orderItems.map((item) => item.id));
  // Sem os adicionais o carrinho sairia errado sem ninguém perceber.
  if (optionsError) {
    console.error('[Sizzle] Erro ao buscar adicionais pra repetir pedido:', optionsError.message);
    return NextResponse.json({ error: 'Não foi possível repetir esse pedido agora.' }, { status: 500 });
  }

  const { items, unavailable } = buildReorder(
    restaurant,
    orderItems.map((item) => ({
      name: item.menu_item_name,
      quantity: item.quantity,
      options: (options ?? [])
        .filter((option) => option.order_item_id === item.id)
        .map((option) => ({ groupName: option.group_name, optionName: option.option_name })),
    }))
  );

  return NextResponse.json({ items, unavailable, isOpenNow: restaurant.isOpenNow });
}
