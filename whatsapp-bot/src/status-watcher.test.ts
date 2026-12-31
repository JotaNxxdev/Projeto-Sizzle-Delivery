import { beforeEach, describe, expect, it, vi } from 'vitest';

const marked: unknown[] = [];
vi.mock('./db', () => ({
  db: { from: () => ({ update: (values: unknown) => ({ eq: async () => (marked.push(values), { error: null }) }) }) },
}));

import { notifyAndMark, type OrderStatusRow } from './status-watcher';

const order: OrderStatusRow = {
  id: 'o1',
  order_code: 'PED-1',
  contact_number: '(11) 91234-5678',
  status: 'Saiu para entrega',
  delivery_method: 'delivery',
  origin: 'web',
  whatsapp_opt_in: true,
  whatsapp_notified_status: 'Em Preparação',
};

function makeAdapter(jid: string | null = '5511912345678@s.whatsapp.net') {
  return { start: vi.fn(), onMessage: vi.fn(), isConnected: () => true, findJid: vi.fn(async () => jid), sendText: vi.fn(async () => {}) };
}

beforeEach(() => {
  marked.length = 0;
});

describe('notifyAndMark', () => {
  it('avisa pedido do site só com autorização', async () => {
    const adapter = makeAdapter();
    await notifyAndMark(adapter, { ...order, whatsapp_opt_in: false });
    expect(adapter.sendText).not.toHaveBeenCalled();
    await notifyAndMark(adapter, order);
    expect(adapter.sendText).toHaveBeenCalledTimes(1);
    expect(marked).toEqual([{ whatsapp_notified_status: 'Saiu para entrega' }]);
  });

  it('não repete aviso já enviado nem envia em dobro ao mesmo tempo', async () => {
    const adapter = makeAdapter();
    await notifyAndMark(adapter, { ...order, whatsapp_notified_status: order.status });
    await Promise.all([notifyAndMark(adapter, order), notifyAndMark(adapter, order)]);
    expect(adapter.sendText).toHaveBeenCalledTimes(1);
  });

  it('tenta de novo depois se o envio falhar', async () => {
    const adapter = makeAdapter();
    adapter.sendText.mockRejectedValueOnce(new Error('sem conexão'));
    await notifyAndMark(adapter, order);
    expect(marked).toEqual([]);
    await notifyAndMark(adapter, order);
    expect(marked).toHaveLength(1);
  });

  it('para de insistir depois de 5 falhas, mas tenta no próximo status', async () => {
    const adapter = makeAdapter();
    adapter.sendText.mockRejectedValue(new Error('bad-request'));
    const failing = { ...order, id: 'o2' };
    for (let i = 0; i < 8; i++) await notifyAndMark(adapter, failing);
    expect(adapter.sendText).toHaveBeenCalledTimes(5);
    await notifyAndMark(adapter, { ...failing, status: 'Entregue' });
    expect(adapter.sendText).toHaveBeenCalledTimes(6);
  });

  it('desiste de telefone sem WhatsApp', async () => {
    const adapter = makeAdapter(null);
    await notifyAndMark(adapter, order);
    expect(adapter.sendText).not.toHaveBeenCalled();
    expect(marked).toHaveLength(1);
  });

  it('fala em retirada quando o cliente vai buscar', async () => {
    const adapter = makeAdapter();
    await notifyAndMark(adapter, { ...order, delivery_method: 'pickup' });
    expect((adapter.sendText.mock.calls as unknown as string[][])[0][1]).toContain('pronto para retirar');
  });
});
