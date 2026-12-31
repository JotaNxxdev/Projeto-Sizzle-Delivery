'use client';

import { useRef, useState } from 'react';
import Script from 'next/script';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { afterLoginPath } from '@/lib/safe-next';
import { createAuthBrowserClient } from '@/lib/supabase-auth-browser';

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

interface GoogleIdentity {
  initialize: (config: {
    client_id: string;
    nonce: string;
    ux_mode: 'popup';
    callback: (response: { credential: string }) => void;
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void;
}

function getGoogleIdentity(): GoogleIdentity | undefined {
  return (window as unknown as { google?: { accounts?: { id?: GoogleIdentity } } }).google?.accounts?.id;
}

// O nonce amarra a resposta do Google a esta tentativa de login: o Google
// recebe só o hash, e o Supabase confere com o valor original.
async function createNonce(): Promise<{ raw: string; hashed: string }> {
  const toHex = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const raw = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return { raw, hashed: toHex(new Uint8Array(digest)) };
}

const MAX_GOOGLE_BUTTON_WIDTH = 400;

// Usa o botão oficial do Google: o login abre numa janela em cima do Sizzle
// e mostra o endereço do Sizzle, não o do Supabase. Se o script do Google não
// carregar (bloqueador, rede), sobra o botão que passa pelo Supabase.
export default function GoogleSignInButton({
  clientId,
  next,
  onError,
}: {
  clientId: string;
  next: string;
  onError: (message: string) => void;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  async function handleReady() {
    try {
      const google = getGoogleIdentity();
      if (!google) throw new Error('Biblioteca do Google indisponível.');
      const nonce = await createNonce();
      // A pessoa pode ter saído da tela enquanto o nonce era criado.
      const container = containerRef.current;
      if (!container) return;

      google.initialize({
        client_id: clientId,
        nonce: nonce.hashed,
        ux_mode: 'popup',
        callback: ({ credential }) => handleCredential(credential, nonce.raw),
      });
      google.renderButton(container, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        locale: 'pt-BR',
        width: Math.min(container.clientWidth, MAX_GOOGLE_BUTTON_WIDTH),
      });
    } catch (err) {
      console.error('[Sizzle] Erro ao preparar login com Google:', err);
      setFallback(true);
    }
  }

  async function handleCredential(credential: string, nonce: string) {
    setSigningIn(true);
    try {
      const { error } = await createAuthBrowserClient().auth.signInWithIdToken({
        provider: 'google',
        token: credential,
        nonce,
      });
      if (error) throw error;
      router.push(afterLoginPath(next));
      router.refresh();
    } catch (err) {
      console.error('[Sizzle] Erro ao entrar com Google:', err);
      onError('Não foi possível entrar com o Google. Tente de novo ou use seu e-mail.');
      setSigningIn(false);
    }
  }

  async function handleFallbackClick() {
    setSigningIn(true);
    try {
      const callbackUrl = new URL('/auth/callback', window.location.origin);
      callbackUrl.searchParams.set('next', next);
      const { error } = await createAuthBrowserClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: callbackUrl.toString() },
      });
      if (error) throw error;
      // Deu certo: o navegador já está indo pro Google, o botão segue ocupado.
    } catch (err) {
      console.error('[Sizzle] Erro ao abrir login com Google:', err);
      onError('Não foi possível abrir o login com Google. Tente de novo.');
      setSigningIn(false);
    }
  }

  return (
    <>
      <Script src="https://accounts.google.com/gsi/client?hl=pt-BR" onReady={() => void handleReady()} onError={() => setFallback(true)} />
      {fallback ? (
        <Button type="button" variant="secondary" fullWidth icon={<GoogleLogo />} loading={signingIn} onClick={handleFallbackClick}>
          Continuar com Google
        </Button>
      ) : (
        <>
          <div ref={containerRef} className="google-button" hidden={signingIn} />
          {signingIn && (
            <p className="auth-message" role="status">
              Entrando...
            </p>
          )}
        </>
      )}
      <div className="auth-divider">ou com e-mail</div>
    </>
  );
}
