// Serviços de notificação dos navegadores. O servidor manda uma requisição
// pra esse endereço a cada aviso: aceitar qualquer URL deixaria alguém usar
// o Sizzle pra bater em outros sites ou em redes internas.
const PUSH_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];

export function isKnownPushEndpoint(endpoint: string): boolean {
  if (endpoint.length > 2000) return false;
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === 'https:' &&
      !url.port &&
      !url.username &&
      PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
    );
  } catch {
    return false;
  }
}
