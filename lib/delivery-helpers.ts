import { formatCurrency } from './format';
import { getOrderStatusMessage } from './order-progress';
import type { DeliveryMethod, OrderStatus } from './types';

export interface MapAddress {
  street: string | null;
  streetNumber: string | null;
  neighborhood: string | null;
  city: string | null;
  // Endereço completo em uma linha, pra pedido antigo sem campos separados.
  full: string;
}

// Complemento ("Apto 4") fica de fora de propósito: confunde a busca do mapa.
function mapQuery(address: MapAddress): string {
  if (!address.street || !address.city) return address.full;
  return [address.street, address.streetNumber, address.neighborhood, address.city].filter(Boolean).join(', ');
}

export function googleMapsUrl(address: MapAddress): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapQuery(address))}`;
}

export function wazeUrl(address: MapAddress): string {
  return `https://waze.com/ul?q=${encodeURIComponent(mapQuery(address))}&navigate=yes`;
}

// Só dígitos, com o código do Brasil. O contato pode vir formatado (site) ou
// já com o 55 (pedido feito pelo WhatsApp).
export function toInternationalPhone(contact: string): string {
  const digits = contact.replace(/\D/g, '');
  return digits.length > 11 ? digits : `55${digits}`;
}

export interface CollectInfo {
  title: string;
  detail: string | null;
  tone: 'collect' | 'paid' | 'check';
}

// O que o entregador faz com o dinheiro na porta do cliente.
export function getCollectInfo(order: {
  paymentMethod: string;
  paymentStatus: string;
  changeFor: number | null;
  total: number;
}): CollectInfo {
  const total = formatCurrency(order.total);
  if (order.paymentStatus === 'approved') return { title: 'Já está pago', detail: 'Não cobre nada do cliente.', tone: 'paid' };

  switch (order.paymentMethod) {
    case 'cash':
      return {
        title: `Cobrar ${total} em dinheiro`,
        detail:
          order.changeFor != null && order.changeFor > order.total
            ? `Cliente paga com ${formatCurrency(order.changeFor)}. Leve ${formatCurrency(order.changeFor - order.total)} de troco.`
            : null,
        tone: 'collect',
      };
    case 'card':
      return { title: `Cobrar ${total} no cartão`, detail: 'Leve a maquininha.', tone: 'collect' };
    default:
      return { title: `Pix de ${total} não confirmado`, detail: 'Confirme com o restaurante antes de entregar.', tone: 'check' };
  }
}

// Abre o WhatsApp do próprio restaurante com o aviso já escrito: funciona pra
// qualquer loja, sem robô nem custo.
export function statusWhatsappUrl(order: {
  orderCode: string;
  contact: string;
  receiverName: string | null;
  status: string;
  deliveryMethod: string;
  rejectionReason: string | null;
}): string {
  const greeting = order.receiverName ? `Olá, ${order.receiverName}!` : 'Olá!';
  // Aqui quem fala é o próprio restaurante, não o app.
  const status =
    order.status === 'Recusado'
      ? 'Não conseguimos aceitar seu pedido'
      : getOrderStatusMessage(order.status as OrderStatus, order.deliveryMethod as DeliveryMethod);
  const reason = order.status === 'Recusado' && order.rejectionReason ? ` Motivo: ${order.rejectionReason}.` : '';
  const text = `${greeting} ${status}.${reason} Pedido ${order.orderCode}.`;
  return `https://wa.me/${toInternationalPhone(order.contact)}?text=${encodeURIComponent(text)}`;
}
