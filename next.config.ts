import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === 'development';
// O navegador só fala com o Supabase pra login (ver lib/supabase-auth-browser.ts).
const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : '';

// 'unsafe-inline' em script é necessário sem nonce, e nonce impediria o cache
// da home e das telas de login. Ainda assim, só rodam scripts do próprio site
// e do botão do Google, e os dados só podem sair pros endereços listados.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://accounts.google.com/gsi/client`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' blob: data: https:",
  "font-src 'self'",
  `connect-src 'self' ${supabaseOrigin} https://viacep.com.br https://accounts.google.com/gsi/${isDev ? ' ws:' : ''}`,
  'frame-src https://accounts.google.com/gsi/',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.mercadopago.com.br https://*.mercadopago.com",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Padrão é 1mb — fotos de perfil/loja enviadas como data URL (base64)
      // passam disso fácil. Ainda vale orientar a escolher fotos leves.
      bodySizeLimit: '4mb',
    },
  },
  async redirects() {
    return [
      // Rota que não existe mas seria a expectativa natural de quem navega
      // direto pela URL: o dashboard do admin mora na raiz do painel.
      { source: '/admin/dashboard', destination: '/admin', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // Impede o site de ser carregado num <iframe> de outro domínio
          // (clickjacking) e alguns comportamentos de sniffing de MIME.
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          // Câmera só pro leitor de QR Code do entregador.
          { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(), microphone=(), payment=(), usb=()' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
