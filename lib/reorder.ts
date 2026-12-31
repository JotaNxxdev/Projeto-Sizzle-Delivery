import type { CartItem, MenuItem, Restaurant, SelectedOption } from './types';
import { MAX_ITEM_QUANTITY } from './order-pricing';

export interface PastOrderItem {
  name: string;
  quantity: number;
  options: { groupName: string; optionName: string }[];
}

export interface ReorderResult {
  items: CartItem[];
  unavailable: string[];
}

// O pedido guarda só nome de item e de adicional (um retrato do momento),
// então a busca é pelo nome no cardápio ATUAL, sempre com o preço de hoje.
// Item que mudou a ponto de não dar pra repetir igual fica de fora e é
// avisado: melhor do que mandar algo diferente do que a pessoa pediu.
export function buildReorder(restaurant: Restaurant, pastItems: PastOrderItem[]): ReorderResult {
  const items: CartItem[] = [];
  const unavailable: string[] = [];

  for (const past of pastItems) {
    const menuItem = restaurant.menu.find((item) => item.name === past.name);
    const selectedOptions = menuItem && matchOptions(menuItem, past.options);
    if (!menuItem || !selectedOptions) {
      unavailable.push(past.name);
      continue;
    }

    const optionIds = selectedOptions.map((option) => option.valueId).sort();
    // Mesma regra de cartItemId do cardápio (MenuClient), pra somar
    // quantidade em vez de duplicar a linha.
    const cartItemId = optionIds.length === 0 ? menuItem.id : `${menuItem.id}:${optionIds.join(',')}`;
    const existing = items.find((item) => item.cartItemId === cartItemId);
    if (existing) {
      existing.quantity = Math.min(existing.quantity + past.quantity, MAX_ITEM_QUANTITY);
      continue;
    }

    items.push({
      cartItemId,
      menuItemId: menuItem.id,
      name: menuItem.name,
      price: menuItem.price + selectedOptions.reduce((sum, option) => sum + option.priceDelta, 0),
      image: menuItem.image,
      quantity: Math.min(past.quantity, MAX_ITEM_QUANTITY),
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      deliveryFee: restaurant.deliveryFee,
      onlinePaymentEnabled: restaurant.onlinePaymentEnabled,
      minOrderValue: restaurant.minOrderValue,
      selectedOptions,
    });
  }

  return { items, unavailable };
}

function matchOptions(menuItem: MenuItem, pastOptions: PastOrderItem['options']): SelectedOption[] | null {
  const selected: SelectedOption[] = [];
  for (const past of pastOptions) {
    const group = menuItem.optionGroups.find((candidate) => candidate.name === past.groupName);
    const value = group?.values.find((candidate) => candidate.name === past.optionName);
    if (!group || !value) return null;
    selected.push({
      groupId: group.id,
      groupName: group.name,
      valueId: value.id,
      valueName: value.name,
      priceDelta: value.priceDelta,
    });
  }

  // O dono pode ter mudado o mínimo/máximo desde então, e o servidor
  // recusaria o pedido lá no checkout.
  const valid = menuItem.optionGroups.every((group) => {
    const count = selected.filter((option) => option.groupId === group.id).length;
    return count >= group.minSelections && count <= group.maxSelections;
  });
  return valid ? selected : null;
}
