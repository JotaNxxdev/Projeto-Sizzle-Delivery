import Link from 'next/link';
import { statusWhatsappUrl } from '@/lib/delivery-helpers';
import { formatCurrency } from '@/lib/format';
import type { OwnerOrderRow } from '@/lib/restaurant-data';
import { acceptOrder, updateOrderStatusAsOwner } from '@/app/restaurant/actions';

const COLUMNS = [
  { status: 'Pendente', label: 'Recebidos' },
  { status: 'Em Preparação', label: 'Em Preparo' },
  { status: 'Saiu para entrega', label: 'Em Entrega' },
  { status: 'Entregue', label: 'Entregues' },
] as const;

const NEXT_LABEL: Partial<Record<(typeof COLUMNS)[number]['status'], string>> = {
  'Em Preparação': 'Saiu para entrega',
  'Saiu para entrega': 'Entregue',
};

interface Props {
  restaurantId: string;
  ordersByStatus: Record<(typeof COLUMNS)[number]['status'], OwnerOrderRow[]>;
}

export default function OrderKanban({ restaurantId, ordersByStatus }: Props) {
  return (
    <div className="kanban-board">
      {COLUMNS.map((column) => {
        const orders = ordersByStatus[column.status] ?? [];
        const nextStatus = NEXT_LABEL[column.status];
        return (
          <div className="kanban-column" key={column.status}>
            <div className="kanban-column-header">
              <span>{column.label}</span>
              <span className="kanban-column-count">{orders.length}</span>
            </div>
            <div className="kanban-column-body">
              {orders.length === 0 && <p className="kanban-empty">Nenhum pedido</p>}
              {orders.map((order) => (
                <div className="kanban-card" key={order.id}>
                  <div className="kanban-card-top">
                    <strong>#{order.orderCode}</strong>
                    <span>{order.createdAt.split(' ')[1] ?? order.createdAt}</span>
                  </div>
                  <p className="kanban-card-customer">{order.receiverName || 'Cliente'}</p>
                  <p className="kanban-card-total">{formatCurrency(order.total)}</p>

                  {column.status === 'Pendente' ? (
                    <form action={acceptOrder}>
                      <input type="hidden" name="restaurantId" value={restaurantId} />
                      <input type="hidden" name="orderId" value={order.id} />
                      <button type="submit" className="kanban-card-action">
                        Aceitar pedido
                      </button>
                    </form>
                  ) : nextStatus ? (
                    <form action={updateOrderStatusAsOwner}>
                      <input type="hidden" name="restaurantId" value={restaurantId} />
                      <input type="hidden" name="orderId" value={order.id} />
                      <input type="hidden" name="status" value={nextStatus} />
                      <button type="submit" className="kanban-card-action">
                        Mover p/ {nextStatus}
                      </button>
                    </form>
                  ) : (
                    <Link href={`/print/orders/${order.id}`} target="_blank" className="kanban-card-link">
                      Ver comanda
                    </Link>
                  )}
                  {column.status !== 'Pendente' && (
                    <a href={statusWhatsappUrl(order)} target="_blank" rel="noopener noreferrer" className="kanban-card-link">
                      Avisar no WhatsApp
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
