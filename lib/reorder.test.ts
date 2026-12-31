import { describe, expect, it } from 'vitest';
import { buildReorder } from './reorder';
import type { Restaurant } from './types';

const restaurant = {
  id: 'r1',
  name: 'Loja',
  deliveryFee: 5,
  onlinePaymentEnabled: false,
  minOrderValue: 0,
  menu: [
    { id: 'm1', name: 'Coca', price: 8, image: '', optionGroups: [] },
    {
      id: 'm2',
      name: 'Burger',
      price: 30,
      image: '',
      optionGroups: [
        { id: 'g1', name: 'Ponto', minSelections: 1, maxSelections: 1, values: [{ id: 'v1', name: 'Mal', priceDelta: 0 }] },
        { id: 'g2', name: 'Extra', minSelections: 0, maxSelections: 2, values: [{ id: 'v2', name: 'Bacon', priceDelta: 4 }] },
      ],
    },
  ],
} as unknown as Restaurant;

const mal = { groupName: 'Ponto', optionName: 'Mal' };

describe('buildReorder', () => {
  it('usa o preço atual com os mesmos adicionais', () => {
    const { items, unavailable } = buildReorder(restaurant, [
      { name: 'Burger', quantity: 2, options: [mal, { groupName: 'Extra', optionName: 'Bacon' }] },
    ]);
    expect(unavailable).toEqual([]);
    expect(items[0]).toMatchObject({ menuItemId: 'm2', price: 34, quantity: 2, cartItemId: 'm2:v1,v2' });
  });

  it('avisa item removido, adicional removido e escolha obrigatória faltando', () => {
    const { items, unavailable } = buildReorder(restaurant, [
      { name: 'Sumiu', quantity: 1, options: [] },
      { name: 'Burger', quantity: 1, options: [mal, { groupName: 'Extra', optionName: 'Queijo' }] },
      { name: 'Burger', quantity: 1, options: [] },
      { name: 'Coca', quantity: 1, options: [] },
    ]);
    expect(items.map((item) => item.name)).toEqual(['Coca']);
    expect(unavailable).toEqual(['Sumiu', 'Burger', 'Burger']);
  });

  it('junta linhas iguais e respeita o teto por item', () => {
    const { items } = buildReorder(restaurant, [
      { name: 'Coca', quantity: 30, options: [] },
      { name: 'Coca', quantity: 30, options: [] },
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe(50);
  });
});
