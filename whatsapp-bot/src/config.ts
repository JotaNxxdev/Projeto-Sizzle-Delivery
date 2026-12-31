import 'dotenv/config';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Variável de ambiente obrigatória ausente: ${name}. Veja .env.example.`);
  }
  return value;
}

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

// Pedido pelo WhatsApp vem desligado: o robô só manda avisos de status.
const ordersEnabled = process.env.WHATSAPP_ORDERS_ENABLED === 'true';

export const config = {
  supabaseUrl: requireEnv('SUPABASE_URL'),
  supabaseServiceRoleKey: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  apiBaseUrl: requireEnv('SIZZLE_API_BASE_URL').replace(/\/$/, ''),
  ordersEnabled,
  // Desligado, o robô nunca responde a quem escreve: seguro até num número
  // pessoal, onde a resposta iria pra amigos e família.
  autoReplyEnabled: process.env.WHATSAPP_AUTO_REPLY_ENABLED === 'true',
  // Só é preciso pra criar pedido e pro pareamento pelo painel do site.
  botApiToken: ordersEnabled ? requireEnv('WHATSAPP_BOT_API_TOKEN') : process.env.WHATSAPP_BOT_API_TOKEN || null,
  sessionExpiryMinutes: intEnv('SESSION_EXPIRY_MINUTES', 30),
  rateLimitMaxMessages: intEnv('RATE_LIMIT_MAX_MESSAGES', 20),
  rateLimitWindowSeconds: intEnv('RATE_LIMIT_WINDOW_SECONDS', 60),
  pauseAutoExpireHours: intEnv('PAUSE_AUTO_EXPIRE_HOURS', 4),
  // Porta do servidor HTTP interno que o site chama pra iniciar o
  // pareamento e buscar o QR Code (tela /restaurant/whatsapp). Precisa
  // ficar atrás de HTTPS/reverse proxy no VPS — ver whatsapp-bot/README.md.
  pairingServerPort: intEnv('PAIRING_SERVER_PORT', 3344),
};
