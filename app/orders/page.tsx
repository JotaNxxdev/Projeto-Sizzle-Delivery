'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardList, RotateCcw } from 'lucide-react';
import BackButton from '@/components/BackButton';
import OrderTracker from '@/components/OrderTracker';
import PushNotificationToggle from '@/components/PushNotificationToggle';
import StarRating from '@/components/StarRating';
import Button from '@/components/ui/Button';
import Textarea from '@/components/ui/Textarea';
import Skeleton from '@/components/ui/Skeleton';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import { formatCurrency } from '@/lib/format';
import { DELIVERY_METHOD_LABEL, PAYMENT_METHOD_LABEL, getPaymentStatusLabel, type CartItem, type Order } from '@/lib/types';
import { getOrderStatusMessage, isActiveOrder } from '@/lib/order-progress';
import { useCart } from '@/contexts/CartContext';
import { useToast } from '@/contexts/ToastContext';
import { useConfirm } from '@/contexts/ConfirmContext';

const POLL_INTERVAL_MS = 15000;

const PAYMENT_STATUS_CLASS: Record<string, string> = {
  pending: 'pending',
  in_process: 'pending',
  approved: 'delivered',
  rejected: 'cancelled',
  cancelled: 'cancelled',
  refunded: 'cancelled',
};

async function fetchOrders(): Promise<Order[]> {
  const response = await fetch('/api/orders', { cache: 'no-store' });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body?.error || 'Erro ao carregar pedidos.');
  }
  return body.orders;
}

export default function OrdersPage() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, { rating: number; comment: string }>>({});
  const [submittingReviewId, setSubmittingReviewId] = useState<string | null>(null);

  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const router = useRouter();
  const { cart, replaceCart } = useCart();
  const latestRequest = useRef(0);

  // Só a busca mais recente vale: uma atualização automática lenta não pode
  // chegar depois de um cancelamento e mostrar o status antigo de volta.
  const refreshOrders = useCallback(async () => {
    const request = ++latestRequest.current;
    const result = await fetchOrders();
    if (request !== latestRequest.current) return;
    setOrders(result);
    setError(null);
  }, []);

  useEffect(() => {
    refreshOrders().catch((err) => {
      console.error('[Sizzle] Erro ao carregar pedidos:', err);
      setError('Não foi possível carregar seus pedidos agora.');
    });
  }, [refreshOrders]);

  const hasActiveOrder = orders?.some((order) => isActiveOrder(order.status)) ?? false;

  // Acompanhamento sozinho, só enquanto há pedido em andamento e a tela
  // está visível. Voltar pro app atualiza na hora, sem esperar o intervalo.
  useEffect(() => {
    if (!hasActiveOrder) return;

    function refreshIfVisible() {
      if (document.hidden) return;
      // Falha momentânea de rede: mantém o que já está na tela e tenta de novo.
      refreshOrders().catch(() => {});
    }

    const interval = setInterval(refreshIfVisible, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [hasActiveOrder, refreshOrders]);

  async function handleReorder(orderCode: string) {
    setReorderingId(orderCode);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderCode)}/reorder`);
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || 'Não foi possível repetir esse pedido.');

      const { items, unavailable, isOpenNow } = body as { items: CartItem[]; unavailable: string[]; isOpenNow: boolean };
      if (items.length === 0) {
        throw new Error('Os itens desse pedido mudaram ou saíram do cardápio.');
      }
      if (cart.length > 0) {
        const ok = await confirm({
          title: 'Trocar o carrinho?',
          message: 'Seu carrinho já tem itens. Pedir de novo troca tudo pelos itens desse pedido.',
          confirmLabel: 'Trocar carrinho',
          cancelLabel: 'Voltar',
        });
        if (!ok) return;
      }

      replaceCart(items);
      if (unavailable.length > 0) {
        showToast(`Ficou de fora, porque mudou ou saiu do cardápio: ${[...new Set(unavailable)].join(', ')}.`, 'error');
      } else if (!isOpenNow) {
        showToast('O restaurante está fechado agora. Você pode agendar o pedido.', 'error');
      }
      router.push('/cart');
    } catch (err) {
      console.error('[Sizzle] Erro ao repetir pedido:', err);
      showToast(err instanceof Error ? err.message : 'Não foi possível repetir esse pedido.', 'error');
    } finally {
      setReorderingId(null);
    }
  }

  async function handleCancel(orderCode: string) {
    const ok = await confirm({
      message: `Cancelar o pedido #${orderCode}? Essa ação não pode ser desfeita.`,
      confirmLabel: 'Cancelar pedido',
      cancelLabel: 'Voltar',
      danger: true,
    });
    if (!ok) return;

    setCancellingId(orderCode);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderCode)}/cancel`, { method: 'POST' });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(body?.error || 'Não foi possível cancelar o pedido.');
      }
      showToast('Pedido cancelado.', 'success');
      await refreshOrders();
    } catch (err) {
      console.error('[Sizzle] Erro ao cancelar pedido:', err);
      const message = err instanceof Error ? err.message : 'Não foi possível cancelar o pedido.';
      showToast(message, 'error');
    } finally {
      setCancellingId(null);
    }
  }

  async function handleSubmitReview(orderCode: string) {
    const draft = reviewDrafts[orderCode];
    if (!draft || draft.rating < 1) {
      showToast('Escolha de 1 a 5 estrelas antes de enviar.', 'error');
      return;
    }

    setSubmittingReviewId(orderCode);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderCode)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: draft.rating, comment: draft.comment }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(body?.error || 'Não foi possível enviar sua avaliação.');
      }
      showToast('Avaliação enviada, obrigado!', 'success');
      await refreshOrders();
    } catch (err) {
      console.error('[Sizzle] Erro ao enviar avaliação:', err);
      const message = err instanceof Error ? err.message : 'Não foi possível enviar sua avaliação.';
      showToast(message, 'error');
    } finally {
      setSubmittingReviewId(null);
    }
  }

  return (
    <div className="screen">
      <header className="app-header-menu">
        <BackButton />
        <h1>Meus Pedidos</h1>
      </header>
      <main className="app-main-menu">
        <div id="orders-list">
          {error && <ErrorState description={error} />}
          {!error && orders === null && (
            <div className="order-item-skeletons">
              <Skeleton height={110} radius="lg" />
              <Skeleton height={110} radius="lg" />
            </div>
          )}
          {!error && orders && orders.length === 0 && (
            <EmptyState icon={ClipboardList} title="Você ainda não fez nenhum pedido" description="Seus pedidos aparecem aqui assim que você finalizar uma compra." />
          )}
          {hasActiveOrder && <PushNotificationToggle variant="prompt" />}
          {orders?.map((order) => (
            <div className="order-item" key={order.id}>
              <div className="order-header">
                <div>
                  <h4>{order.restaurantName}</h4>
                  <p className="order-date">
                    {order.date} · {formatCurrency(order.total)}
                  </p>
                </div>
              </div>
              <p className={`order-message${isActiveOrder(order.status) ? ' active' : ''}`} aria-live="polite">
                {getOrderStatusMessage(order.status, order.deliveryMethod)}
              </p>
              {order.status === 'Recusado' && order.rejectionReason && (
                <p className="order-date">Motivo: {order.rejectionReason}</p>
              )}
              {order.scheduledFor && isActiveOrder(order.status) && (
                <p className="order-date">Agendado para {order.scheduledFor}</p>
              )}
              {isActiveOrder(order.status) && <OrderTracker status={order.status} deliveryMethod={order.deliveryMethod} />}
              <ul className="order-items">
                {order.items.map((item, index) => (
                  <li key={index}>
                    {item.quantity}x {item.name}
                    {item.options.length > 0 && <span> ({item.options.map((o) => o.optionName).join(', ')})</span>}
                  </li>
                ))}
              </ul>
              <details className="order-details">
                <summary>Ver detalhes</summary>
                <p>
                  <strong>Código:</strong> {order.id}
                </p>
                <p>
                  <span className={`order-status ${PAYMENT_STATUS_CLASS[order.paymentStatus] ?? 'pending'}`}>
                    {getPaymentStatusLabel(order.paymentMethod, order.paymentStatus)}
                  </span>
                </p>
                <p>
                  <strong>Recebe:</strong> {order.receiverName || 'Não informado'}
                </p>
                <p>
                  <strong>Entrega:</strong> {DELIVERY_METHOD_LABEL[order.deliveryMethod] ?? order.deliveryMethod}
                </p>
                <p>
                  <strong>Endereço:</strong> {order.address || 'Não informado'}
                </p>
                <p>
                  <strong>Pagamento:</strong> {PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}
                  {order.paymentMethod === 'cash' && order.changeFor != null && (
                    <> — troco para {formatCurrency(order.changeFor)}</>
                  )}
                </p>
                <p>
                  <strong>Observações:</strong> {order.notes || 'Nenhuma'}
                </p>
                {order.discountAmount > 0 && (
                  <p>
                    <strong>Desconto ({order.couponCode}):</strong> -{formatCurrency(order.discountAmount)}
                  </p>
                )}
                <p>
                  <strong>Total:</strong> {formatCurrency(order.total)}
                </p>
              </details>
              {!isActiveOrder(order.status) && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<RotateCcw size={14} aria-hidden="true" />}
                  style={{ marginTop: 'var(--space-3)' }}
                  onClick={() => handleReorder(order.id)}
                  loading={reorderingId === order.id}
                >
                  Pedir de novo
                </Button>
              )}
              {order.status === 'Pendente' && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  style={{ marginTop: 'var(--space-3)' }}
                  onClick={() => handleCancel(order.id)}
                  loading={cancellingId === order.id}
                >
                  Cancelar pedido
                </Button>
              )}
              {order.status === 'Entregue' && (
                <div className="order-review-block">
                  {order.review ? (
                    <>
                      <p style={{ marginBottom: 'var(--space-1)' }}>
                        <strong>Sua avaliação:</strong>
                      </p>
                      <StarRating value={order.review.rating} readOnly size={18} />
                      {order.review.comment && <p style={{ marginTop: 'var(--space-1)' }}>{order.review.comment}</p>}
                      {order.review.restaurantReply && (
                        <p style={{ marginTop: 'var(--space-1)', color: 'var(--color-text-muted)' }}>
                          <strong>Resposta do restaurante:</strong> {order.review.restaurantReply}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p style={{ marginBottom: 'var(--space-1)' }}>
                        <strong>Avalie esse pedido:</strong>
                      </p>
                      <StarRating
                        value={reviewDrafts[order.id]?.rating ?? 0}
                        onChange={(rating) =>
                          setReviewDrafts((prev) => ({
                            ...prev,
                            [order.id]: { rating, comment: prev[order.id]?.comment ?? '' },
                          }))
                        }
                      />
                      <Textarea
                        placeholder="Comentário (opcional)"
                        value={reviewDrafts[order.id]?.comment ?? ''}
                        onChange={(e) =>
                          setReviewDrafts((prev) => ({
                            ...prev,
                            [order.id]: { rating: prev[order.id]?.rating ?? 0, comment: e.target.value },
                          }))
                        }
                        style={{ marginTop: 'var(--space-2)', minHeight: 60 }}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleSubmitReview(order.id)}
                        loading={submittingReviewId === order.id}
                      >
                        Enviar avaliação
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
