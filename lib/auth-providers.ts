// Pergunta ao Supabase se o login com Google está ativado no painel, pra o
// botão só aparecer quando ele realmente funciona (e sumir sozinho se for
// desativado), sem precisar de variável de ambiente nem de novo deploy.
export async function isGoogleLoginEnabled(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return false;

  try {
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 60 },
    });
    if (!response.ok) return false;
    const settings = await response.json();
    return settings?.external?.google === true;
  } catch (err) {
    console.error('[Sizzle] Erro ao consultar provedores de login:', err);
    return false;
  }
}
