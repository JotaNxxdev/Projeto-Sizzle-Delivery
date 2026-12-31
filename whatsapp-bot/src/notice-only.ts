import { config } from './config';
import type { IncomingMessage, MessagingAdapter } from './messaging/adapter';

const REPLY_INTERVAL_MS = 24 * 60 * 60 * 1000;

// Usado quando o pedido pelo WhatsApp está desligado: o número só manda
// avisos. Explica isso no máximo uma vez por dia pra cada pessoa — quem
// responde "obrigado" a cada aviso não pode receber um robô insistindo.
export function createNoticeOnlyHandler(restaurantId: string, adapter: MessagingAdapter) {
  const lastReplyAt = new Map<string, number>();

  return async function handleIncoming(message: IncomingMessage): Promise<void> {
    const now = Date.now();
    if (now - (lastReplyAt.get(message.waJid) ?? 0) < REPLY_INTERVAL_MS) return;
    lastReplyAt.set(message.waJid, now);

    await adapter.sendText(
      message.waJid,
      'Olá! Este número só envia avisos dos pedidos e não recebe mensagens. 🙂\n\n' +
        `Para ver o cardápio e pedir: ${config.apiBaseUrl}/restaurants/${restaurantId}\n` +
        `Para acompanhar seu pedido: ${config.apiBaseUrl}/orders`
    );
  };
}
