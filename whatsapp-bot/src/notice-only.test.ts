import { describe, expect, it, vi } from 'vitest';

vi.mock('./config', () => ({ config: { apiBaseUrl: 'https://site.test' } }));

import { createNoticeOnlyHandler } from './notice-only';

const message = (waJid: string) => ({ waJid, phone: '11912345678', text: '1', messageId: 'm' });

describe('modo só avisos', () => {
  it('manda pro site uma vez por dia por pessoa, sem abrir pedido', async () => {
    const sendText = vi.fn(async (_jid: string, _text: string) => {});
    const handle = createNoticeOnlyHandler('r1', { start: vi.fn(), onMessage: vi.fn(), isConnected: () => true, findJid: vi.fn(), sendText });
    await handle(message('a'));
    await handle(message('a'));
    await handle(message('b'));
    expect(sendText).toHaveBeenCalledTimes(2);
    expect(sendText.mock.calls[0][1]).toContain('https://site.test/restaurants/r1');
  });
});
