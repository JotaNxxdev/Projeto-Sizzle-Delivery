import { describe, expect, it } from 'vitest';
import { getCollectInfo, googleMapsUrl, statusWhatsappUrl, toInternationalPhone } from './delivery-helpers';

const text = (value: string | null) => (value ?? '').replace(/\u00a0/g, ' ');

describe('googleMapsUrl', () => {
  it('monta o destino sem complemento', () => {
    const url = googleMapsUrl({ street: 'Rua A', streetNumber: '10', neighborhood: 'Centro', city: 'Campinas', full: 'Rua A, 10 - Apto 4' });
    expect(new URL(url).searchParams.get('destination')).toBe('Rua A, 10, Centro, Campinas');
  });

  it('usa o endereço completo quando faltam os campos', () => {
    const url = googleMapsUrl({ street: null, streetNumber: null, neighborhood: null, city: null, full: 'Rua B & C, 5' });
    expect(new URL(url).searchParams.get('destination')).toBe('Rua B & C, 5');
  });
});

describe('toInternationalPhone', () => {
  it('põe o 55 só quando falta', () => {
    expect(toInternationalPhone('(11) 91234-5678')).toBe('5511912345678');
    expect(toInternationalPhone('5511912345678')).toBe('5511912345678');
    // DDD 55 (RS) não é código do país.
    expect(toInternationalPhone('(55) 99999-8888')).toBe('5555999998888');
  });
});

describe('getCollectInfo', () => {
  const base = { paymentStatus: 'pending', changeFor: null, total: 67 };

  it('calcula o troco', () => {
    const info = getCollectInfo({ ...base, paymentMethod: 'cash', changeFor: 100 });
    expect(text(info.title)).toBe('Cobrar R$ 67,00 em dinheiro');
    expect(text(info.detail)).toContain('Leve R$ 33,00 de troco');
  });

  it('não manda cobrar pedido pago nem entregar Pix sem confirmar', () => {
    expect(getCollectInfo({ ...base, paymentMethod: 'pix', paymentStatus: 'approved' }).tone).toBe('paid');
    expect(getCollectInfo({ ...base, paymentMethod: 'pix' }).tone).toBe('check');
    expect(getCollectInfo({ ...base, paymentMethod: 'pix_manual' }).tone).toBe('check');
  });
});

describe('statusWhatsappUrl', () => {
  it('escreve o aviso com o motivo da recusa', () => {
    const url = new URL(
      statusWhatsappUrl({
        orderCode: 'PED-1',
        contact: '(11) 91234-5678',
        receiverName: 'Ana',
        status: 'Recusado',
        deliveryMethod: 'delivery',
        rejectionReason: 'Sem gás & sem pão',
      })
    );
    expect(url.pathname).toBe('/5511912345678');
    expect(url.searchParams.get('text')).toBe('Olá, Ana! Não conseguimos aceitar seu pedido. Motivo: Sem gás & sem pão. Pedido PED-1.');
  });
});
