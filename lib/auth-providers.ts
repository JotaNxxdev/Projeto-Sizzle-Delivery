// ID público do cliente Google configurado no Supabase, ou null se o login
// com Google estiver desativado (aí o botão nem aparece). Vem do próprio
// redirecionamento que o Supabase monta pro Google: assim há um lugar só
// pra configurar, sem variável de ambiente repetida que possa divergir.
export async function getGoogleClientId(): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return null;

  try {
    // Desativado responde 400 em vez de redirecionar. Sem cache aqui: a
    // página que chama já é revalidada a cada 60 segundos.
    const response = await fetch(`${url}/auth/v1/authorize?provider=google`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
    const location = response.headers.get('location');
    if (!location) return null;

    const target = new URL(location);
    return target.hostname === 'accounts.google.com' ? target.searchParams.get('client_id') : null;
  } catch (err) {
    console.error('[Sizzle] Erro ao consultar login com Google:', err);
    return null;
  }
}
