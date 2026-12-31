import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { afterLoginPath, safeNextPath } from '@/lib/safe-next';

// Volta do login com Google: troca o código por uma sessão (gravada em
// cookies) e devolve a pessoa pra onde ela estava.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const next = safeNextPath(request.nextUrl.searchParams.get('next'));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (code && url && publishableKey) {
    const cookieStore = await cookies();
    const supabase = createServerClient(url, publishableKey, {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        },
      },
    });

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(afterLoginPath(next), request.url));
    console.error('[Sizzle] Erro ao concluir login com Google:', error.message);
  }

  // Sem código também é o caso de quem cancelou na tela do Google.
  const loginUrl = new URL('/login', request.url);
  loginUrl.searchParams.set('error', 'google');
  loginUrl.searchParams.set('next', next);
  return NextResponse.redirect(loginUrl);
}
