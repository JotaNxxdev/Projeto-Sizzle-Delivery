import { Bike, Map, MapPin, MessageCircle, Navigation, Phone, User, Wallet } from 'lucide-react';
import { getCurrentProfile } from '@/lib/auth';
import { getCourierActiveOrders, type CourierOrderRow } from '@/lib/courier-data';
import { getCollectInfo, googleMapsUrl, toInternationalPhone, wazeUrl } from '@/lib/delivery-helpers';
import { markPickedUp, markDelivered } from './actions';
import ClaimForm from './ClaimForm';
import AutoRefresh from '@/components/AutoRefresh';
import ConfirmSubmitButton from '@/components/ConfirmSubmitButton';
import PushNotificationToggle from '@/components/PushNotificationToggle';
import SubmitButton from '@/components/SubmitButton';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';

export const dynamic = 'force-dynamic';

function DeliveryCard({ order }: { order: CourierOrderRow }) {
  const pickedUp = order.status === 'Saiu para entrega';
  const isPickup = order.deliveryMethod === 'pickup';
  const collect = getCollectInfo(order);
  const mapAddress = { ...order, full: order.address };
  const phone = toInternationalPhone(order.contact);

  return (
    <article className="order-item">
      <div className="order-header">
        <h4>{order.orderCode}</h4>
        <span className={`order-status ${pickedUp ? 'out-for-delivery' : 'in-progress'}`}>
          {pickedUp ? 'Em entrega' : 'Retirar no restaurante'}
        </span>
      </div>

      <div className="courier-row">
        <MapPin size={18} aria-hidden="true" />
        <p>
          <strong>{order.address}</strong>
          {order.referencePoint && <span>Referência: {order.referencePoint}</span>}
        </p>
      </div>
      {!isPickup && (
        <div className="courier-actions">
          <a href={googleMapsUrl(mapAddress)} target="_blank" rel="noopener noreferrer" className="ui-button ui-button-secondary ui-button-md">
            <Map size={16} aria-hidden="true" /> Google Maps
          </a>
          <a href={wazeUrl(mapAddress)} target="_blank" rel="noopener noreferrer" className="ui-button ui-button-secondary ui-button-md">
            <Navigation size={16} aria-hidden="true" /> Waze
          </a>
        </div>
      )}

      <div className="courier-row">
        <User size={18} aria-hidden="true" />
        <p>
          <strong>{order.receiverName || 'Cliente'}</strong>
          <span>{order.contact}</span>
        </p>
      </div>
      <div className="courier-actions">
        <a href={`tel:+${phone}`} className="ui-button ui-button-secondary ui-button-md">
          <Phone size={16} aria-hidden="true" /> Ligar
        </a>
        <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer" className="ui-button ui-button-secondary ui-button-md">
          <MessageCircle size={16} aria-hidden="true" /> WhatsApp
        </a>
      </div>

      <div className={`courier-row courier-collect ${collect.tone}`}>
        <Wallet size={18} aria-hidden="true" />
        <p>
          <strong>{collect.title}</strong>
          {collect.detail && <span>{collect.detail}</span>}
        </p>
      </div>

      {/* key: ao mudar de etapa, o formulário é outro, nunca o mesmo botão
          trocando de função embaixo do dedo. */}
      {pickedUp ? (
        <form action={markDelivered} key="deliver">
          <input type="hidden" name="orderId" value={order.id} />
          <ConfirmSubmitButton
            confirmMessage={`Confirmar que o pedido ${order.orderCode} foi entregue?`}
            className="ui-button ui-button-success ui-button-lg ui-button-block"
            danger={false}
          >
            Entreguei o pedido
          </ConfirmSubmitButton>
        </form>
      ) : (
        <form action={markPickedUp} key="pickup">
          <input type="hidden" name="orderId" value={order.id} />
          <SubmitButton>Retirei, estou a caminho</SubmitButton>
        </form>
      )}
    </article>
  );
}

export default async function CourierPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile?.restaurantId) return null; // o layout já trata esse caso

  const orders = await getCourierActiveOrders(profile.id);

  return (
    <div className="courier-page">
      <AutoRefresh />
      {error && <ErrorState title="Não deu certo" description={error} />}
      <PushNotificationToggle variant="prompt" promptText="Quer receber um aviso a cada nova entrega?" />

      <h2>Minhas entregas ({orders.length})</h2>
      {orders.length === 0 ? (
        <EmptyState icon={Bike} title="Nenhuma entrega agora" description="Quando o restaurante passar um pedido para você, ele aparece aqui sozinho." />
      ) : (
        orders.map((order) => <DeliveryCard key={order.id} order={order} />)
      )}

      <ClaimForm />
    </div>
  );
}
