import { describe, expect, it } from 'vitest';
import { isKnownPushEndpoint } from './push-endpoint';

describe('isKnownPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-by3p.notify.windows.com/w/?token=abc',
  ])('aceita %s', (url) => expect(isKnownPushEndpoint(url)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/x',
    'https://169.254.169.254/latest/meta-data',
    'https://fcm.googleapis.com.evil.com/x',
    'https://evilfcm.googleapis.com.br/x',
    'https://fcm.googleapis.com@evil.com/x',
    'https://fcm.googleapis.com:8443/x',
    'lixo',
  ])('recusa %s', (url) => expect(isKnownPushEndpoint(url)).toBe(false));
});
