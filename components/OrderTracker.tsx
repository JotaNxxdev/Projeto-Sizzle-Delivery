import { Check } from 'lucide-react';
import { getOrderSteps } from '@/lib/order-progress';
import type { DeliveryMethod, OrderStatus } from '@/lib/types';

export default function OrderTracker({ status, deliveryMethod }: { status: OrderStatus; deliveryMethod: DeliveryMethod }) {
  const { labels, currentIndex } = getOrderSteps(status, deliveryMethod);
  if (currentIndex < 0) return null;

  return (
    <ol className="order-tracker" aria-label="Andamento do pedido">
      {labels.map((label, index) => {
        const state = index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'next';
        return (
          <li key={label} className={`order-tracker-step ${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="order-tracker-dot">{state === 'done' && <Check size={14} strokeWidth={3} aria-hidden="true" />}</span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
