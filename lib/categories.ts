// O dono digita a categoria livremente ("Pizzaria", "Pizzas, Hamburgues"),
// então cada botão da home reconhece trechos de palavra em vez de exigir o
// texto exato. Um restaurante pode aparecer em mais de uma categoria.
const CATEGORY_KEYWORDS = {
  pizza: ['pizz', 'esfih'],
  lanches: ['lanch', 'burg', 'sandu', 'dog', 'batata', 'pastel', 'pasteis', 'salgad'],
  japonesa: ['japon', 'sushi', 'temaki', 'oriental'],
  brasileira: ['brasil', 'marmit', 'caseir', 'churrasc', 'feijoad', 'almoco'],
  doces: ['doce', 'acai', 'sorvet', 'sobremes', 'bolo', 'confeit'],
} as const;

export type CategoryId = keyof typeof CATEGORY_KEYWORDS;

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function matchesCategory(restaurantCategory: string, categoryId: CategoryId): boolean {
  const text = normalize(restaurantCategory);
  return CATEGORY_KEYWORDS[categoryId].some((keyword) => text.includes(keyword));
}
