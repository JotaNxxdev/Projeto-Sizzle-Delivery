// "next" vem da URL, então qualquer um pode montar um link com ele. Só
// aceita caminho do próprio site — senão daria pra usar nosso login pra
// jogar a pessoa num site falso logo depois de entrar.
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/')) return '/';

  const base = 'http://sizzle.invalid';
  try {
    // Deixa o próprio parser decidir: pega "//site.com", "/\site.com" e afins.
    const url = new URL(value, base);
    if (url.origin !== base) return '/';
    const path = url.pathname + url.search + url.hash;
    // "/.//site.com" normaliza pra "//site.com", que o navegador leria como outro site.
    return path.startsWith('//') ? '/' : path;
  } catch {
    return '/';
  }
}

// Sem destino definido, /auth/home escolhe a tela certa pelo papel da conta.
export function afterLoginPath(next: string): string {
  return next === '/' ? '/auth/home' : next;
}
