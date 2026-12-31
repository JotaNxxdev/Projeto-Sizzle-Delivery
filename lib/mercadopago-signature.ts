import { createHmac, timingSafeEqual } from 'node:crypto';

// Confere a assinatura que o Mercado Pago manda em cada notificação.
// x-signature: "ts=1704908010,v1=<hmac>". O texto assinado é
// "id:<data.id da URL>;request-id:<x-request-id>;ts:<ts>;", sem a parte que
// não tiver vindo na requisição.
export function isValidMercadoPagoSignature(params: {
  signatureHeader: string | null;
  requestId: string | null;
  dataId: string | null;
  secret: string;
}): boolean {
  const parts = new Map(
    (params.signatureHeader ?? '').split(',').map((part) => {
      const [key, ...value] = part.split('=');
      return [key.trim(), value.join('=').trim()] as const;
    })
  );
  const ts = parts.get('ts');
  const received = parts.get('v1');
  if (!ts || !received) return false;

  const manifest =
    (params.dataId ? `id:${params.dataId.toLowerCase()};` : '') +
    (params.requestId ? `request-id:${params.requestId};` : '') +
    `ts:${ts};`;
  const expected = createHmac('sha256', params.secret).update(manifest).digest();
  const actual = Buffer.from(received, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
