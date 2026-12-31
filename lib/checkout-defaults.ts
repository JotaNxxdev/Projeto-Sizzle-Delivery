import { supabase } from './supabase';
import { getAddressesForUser, isSameAddress, type Address } from './addresses';
import { formatPhone } from './phone';
import type { CurrentProfile } from './auth';
import type { PaymentMethod } from './types';

export interface CheckoutDefaults {
  receiverName: string;
  contact: string;
  addresses: Address[];
  selectedAddressId: string | null;
  paymentMethod: PaymentMethod | null;
}

// Tudo que já sabemos do cliente pra ele só conferir em vez de digitar: o
// perfil e os endereços salvos primeiro, e o último pedido pra preencher o
// que faltar (quem nunca cadastrou nada, mas já pediu antes).
export async function getCheckoutDefaults(profile: CurrentProfile | null): Promise<CheckoutDefaults> {
  if (!profile || !supabase) {
    return { receiverName: '', contact: '', addresses: [], selectedAddressId: null, paymentMethod: null };
  }

  const [savedAddresses, { data: orders, error }] = await Promise.all([
    getAddressesForUser(profile.id),
    supabase
      .from('orders')
      .select(
        'receiver_name, contact_number, delivery_method, payment_method, street, street_number, complement, neighborhood, city, reference_point'
      )
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(5),
  ]);
  if (error) console.error('[Sizzle] Erro ao buscar último pedido:', error.message);

  const lastOrder = orders?.[0];
  const lastDelivery = orders?.find(
    (order) => order.delivery_method === 'delivery' && order.street && order.street_number && order.neighborhood && order.city
  );
  const lastAddress: Address | null = lastDelivery
    ? {
        id: 'last-order',
        label: 'Último endereço',
        street: lastDelivery.street,
        streetNumber: lastDelivery.street_number,
        complement: lastDelivery.complement,
        neighborhood: lastDelivery.neighborhood,
        city: lastDelivery.city,
        referencePoint: lastDelivery.reference_point,
        isDefault: false,
      }
    : null;

  const addresses = savedAddresses.length === 0 && lastAddress ? [lastAddress] : savedAddresses;
  const selected =
    addresses.find((address) => address.isDefault) ??
    addresses.find((address) => lastAddress && isSameAddress(address, lastAddress)) ??
    addresses[0];

  return {
    receiverName: profile.fullName ?? lastOrder?.receiver_name ?? '',
    contact: formatPhone(profile.phone || lastOrder?.contact_number || ''),
    addresses,
    selectedAddressId: selected?.id ?? null,
    paymentMethod: lastOrder?.payment_method ?? null,
  };
}
