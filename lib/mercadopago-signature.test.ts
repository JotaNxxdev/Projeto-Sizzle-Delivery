import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isValidMercadoPagoSignature } from './mercadopago-signature';

const secret = 'segredo';
const sign = (manifest: string) => createHmac('sha256', secret).update(manifest).digest('hex');

describe('isValidMercadoPagoSignature', () => {
  const valid = {
    signatureHeader: `ts=1704908010,v1=${sign('id:123;request-id:req-1;ts:1704908010;')}`,
    requestId: 'req-1',
    dataId: '123',
    secret,
  };

  it('aceita a assinatura certa', () => {
    expect(isValidMercadoPagoSignature(valid)).toBe(true);
  });

  it('recusa pagamento trocado, segredo errado e cabeçalho ausente ou torto', () => {
    expect(isValidMercadoPagoSignature({ ...valid, dataId: '999' })).toBe(false);
    expect(isValidMercadoPagoSignature({ ...valid, secret: 'outro' })).toBe(false);
    expect(isValidMercadoPagoSignature({ ...valid, signatureHeader: null })).toBe(false);
    expect(isValidMercadoPagoSignature({ ...valid, signatureHeader: 'ts=1,v1=zz' })).toBe(false);
  });
});
