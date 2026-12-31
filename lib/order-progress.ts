import type { DeliveryMethod, OrderStatus } from './types';

// O banco só tem um status intermediário depois do preparo ("Saiu para
// entrega"), usado pelo restaurante também nos pedidos pra retirar. Pro
// cliente que vai buscar, isso significa que está pronto.
const DELIVERY_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'Pendente', label: 'Enviado' },
  { status: 'Em Preparação', label: 'Em preparo' },
  { status: 'Saiu para entrega', label: 'A caminho' },
  { status: 'Entregue', label: 'Entregue' },
];
const PICKUP_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'Pendente', label: 'Enviado' },
  { status: 'Em Preparação', label: 'Em preparo' },
  { status: 'Saiu para entrega', label: 'Pronto' },
  { status: 'Entregue', label: 'Retirado' },
];

export function isActiveOrder(status: OrderStatus): boolean {
  return status === 'Pendente' || status === 'Em Preparação' || status === 'Saiu para entrega';
}

// currentIndex é -1 pra pedido recusado/cancelado, que não tem andamento.
export function getOrderSteps(status: OrderStatus, deliveryMethod: DeliveryMethod) {
  const steps = deliveryMethod === 'pickup' ? PICKUP_STEPS : DELIVERY_STEPS;
  return { labels: steps.map((step) => step.label), currentIndex: steps.findIndex((step) => step.status === status) };
}

export function getOrderStatusMessage(status: OrderStatus, deliveryMethod: DeliveryMethod): string {
  const pickup = deliveryMethod === 'pickup';
  switch (status) {
    case 'Pendente':
      return 'Aguardando o restaurante aceitar';
    case 'Em Preparação':
      return 'Seu pedido está sendo preparado';
    case 'Saiu para entrega':
      return pickup ? 'Seu pedido está pronto para retirar' : 'Seu pedido saiu para entrega';
    case 'Entregue':
      return pickup ? 'Pedido retirado' : 'Pedido entregue';
    case 'Recusado':
      return 'O restaurante recusou o pedido';
    case 'Cancelado':
      return 'Pedido cancelado';
  }
}
