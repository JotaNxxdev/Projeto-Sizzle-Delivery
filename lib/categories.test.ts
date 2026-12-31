import { describe, expect, it } from 'vitest';
import { matchesCategory } from './categories';

describe('matchesCategory', () => {
  it.each(['pizza', 'Pizza', 'Pizzaria', 'Pizzas, Hamburgues , Batatas'])('reconhece pizza em %j', (category) => {
    expect(matchesCategory(category, 'pizza')).toBe(true);
  });

  it('aceita mais de uma categoria e ignora acento', () => {
    expect(matchesCategory('Pizzas, Hamburgues , Batatas', 'lanches')).toBe(true);
    expect(matchesCategory('Açaí', 'doces')).toBe(true);
  });

  it('não mistura categorias diferentes', () => {
    expect(matchesCategory('japonesa', 'brasileira')).toBe(false);
    expect(matchesCategory('Geral', 'pizza')).toBe(false);
  });
});
