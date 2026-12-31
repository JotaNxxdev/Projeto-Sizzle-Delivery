'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Banknote, CalendarClock, ChevronDown, CreditCard, MapPin, MessageSquare, QrCode, Store, Tag, User, Wallet } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';
import { useToast } from '@/contexts/ToastContext';
import BackButton from '@/components/BackButton';
import AddressFields, { EMPTY_ADDRESS, type AddressValue } from '@/components/AddressFields';
import Input from '@/components/ui/Input';
import Textarea from '@/components/ui/Textarea';
import Checkbox from '@/components/ui/Checkbox';
import Radio from '@/components/ui/Radio';
import Button from '@/components/ui/Button';
import { formatCurrency } from '@/lib/format';
import { formatPhone, isValidBrazilianPhone } from '@/lib/phone';
import type { DeliveryMethod, PaymentMethod } from '@/lib/types';
import type { Address } from '@/lib/addresses';
import type { CheckoutDefaults } from '@/lib/checkout-defaults';
import PushNotificationToggle from '@/components/PushNotificationToggle';
import PixPayment from './PixPayment';

interface PendingPayment {
  orderCode: string;
  qrCode: string | null;
  qrCodeBase64: string | null;
}

interface CompletedOrder {
  orderCode: string;
  total: number;
}

const NEW_ADDRESS_OPTION = '__new__';

// Formata pro formato que <input type="datetime-local"> espera
// (YYYY-MM-DDTHH:mm, sem timezone) usando o horário local do navegador.
function toDatetimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toAddressValue(address: Address): AddressValue {
  return {
    street: address.street,
    streetNumber: address.streetNumber,
    complement: address.complement ?? '',
    neighborhood: address.neighborhood,
    city: address.city,
    referencePoint: address.referencePoint ?? '',
  };
}

function CheckoutSection({
  icon,
  title,
  onChange,
  children,
}: {
  icon: ReactNode;
  title: string;
  onChange?: () => void;
  children: ReactNode;
}) {
  return (
    <section className="checkout-section">
      <div className="checkout-section-head">
        <h2>
          {icon}
          {title}
        </h2>
        {onChange && (
          <Button type="button" variant="ghost" size="sm" onClick={onChange} aria-label={`Trocar: ${title}`}>
            Trocar
          </Button>
        )}
      </div>
      {children}
    </section>
  );
}

function OptionalRow({ icon, title, value, children }: { icon: ReactNode; title: string; value?: string; children: ReactNode }) {
  return (
    <details className="checkout-optional">
      <summary>
        {icon}
        <span>{title}</span>
        {value && <span className="checkout-optional-value">{value}</span>}
        <ChevronDown size={16} aria-hidden="true" className="checkout-optional-chevron" />
      </summary>
      <div className="checkout-optional-body">{children}</div>
    </details>
  );
}

export default function CheckoutClient({ defaults }: { defaults: CheckoutDefaults }) {
  const { cart, subtotal, clearCart } = useCart();
  const router = useRouter();
  const { showToast } = useToast();

  const onlinePaymentEnabled = cart[0]?.onlinePaymentEnabled ?? false;

  const [receiverName, setReceiverName] = useState(defaults.receiverName);
  const [contact, setContact] = useState(defaults.contact);
  const [editingContact, setEditingContact] = useState(
    !defaults.receiverName.trim() || !isValidBrazilianPhone(defaults.contact)
  );
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('delivery');
  const [selectedAddressId, setSelectedAddressId] = useState(defaults.selectedAddressId ?? NEW_ADDRESS_OPTION);
  const [choosingAddress, setChoosingAddress] = useState(false);
  const [newAddress, setNewAddress] = useState<AddressValue>(EMPTY_ADDRESS);
  const [saveAddress, setSaveAddress] = useState(true);
  const [whatsappAvailable, setWhatsappAvailable] = useState(false);
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [notes, setNotes] = useState('');
  const [chosenPayment, setChosenPayment] = useState<PaymentMethod | null>(null);
  const [changeFor, setChangeFor] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingPayment, setPendingPayment] = useState<PendingPayment | null>(null);
  const [completedOrder, setCompletedOrder] = useState<CompletedOrder | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  // Só oferece o aviso se o robô de WhatsApp dessa loja está ligado agora.
  const restaurantId = cart[0]?.restaurantId;
  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    fetch(`/api/restaurants/${encodeURIComponent(restaurantId)}/whatsapp`)
      .then((response) => response.json())
      .then((body) => {
        if (!cancelled) setWhatsappAvailable(body?.available === true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  const paymentOptions: { value: PaymentMethod; label: string; icon: ReactNode }[] = [
    ...(onlinePaymentEnabled
      ? [{ value: 'pix' as const, label: 'Pix (pague agora pelo app)', icon: <QrCode size={18} aria-hidden="true" /> }]
      : []),
    {
      value: 'cash',
      label: deliveryMethod === 'pickup' ? 'Dinheiro na retirada' : 'Dinheiro na entrega',
      icon: <Banknote size={18} aria-hidden="true" />,
    },
    {
      value: 'card',
      label: deliveryMethod === 'pickup' ? 'Cartão na retirada' : 'Cartão na entrega',
      icon: <CreditCard size={18} aria-hidden="true" />,
    },
  ];
  // Calculado a cada render, não guardado: o carrinho só é lido depois da
  // montagem, então é só aí que sabemos se a loja aceita Pix online.
  const paymentMethod: PaymentMethod =
    chosenPayment ??
    paymentOptions.find((option) => option.value === defaults.paymentMethod)?.value ??
    paymentOptions[0].value;

  const selectedAddress = defaults.addresses.find((address) => address.id === selectedAddressId);
  const address = selectedAddress ? toAddressValue(selectedAddress) : newAddress;

  const deliveryFee = deliveryMethod === 'pickup' ? 0 : (cart[0]?.deliveryFee ?? 0);
  const discount = appliedCoupon?.discount ?? 0;
  const total = subtotal - discount + deliveryFee;

  function handleSelectAddress(addressId: string) {
    setSelectedAddressId(addressId);
    if (addressId !== NEW_ADDRESS_OPTION) setChoosingAddress(false);
  }

  function focusField(id: string) {
    setTimeout(() => document.getElementById(id)?.focus(), 0);
  }

  async function handleApplyCoupon() {
    if (!couponInput.trim()) return;
    if (cart.length === 0) return;

    setApplyingCoupon(true);
    try {
      const response = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurantId: cart[0].restaurantId, code: couponInput, subtotal }),
      });
      const result = await response.json();

      if (!result.valid) {
        showToast(result.error || 'Cupom inválido.', 'error');
        setAppliedCoupon(null);
        return;
      }

      setAppliedCoupon({ code: couponInput.trim().toUpperCase(), discount: result.discount });
      showToast(`Cupom aplicado! Desconto de ${formatCurrency(result.discount)}.`, 'success');
    } catch (err) {
      console.error('[Sizzle] Erro ao validar cupom:', err);
      showToast('Não foi possível validar o cupom agora.', 'error');
    } finally {
      setApplyingCoupon(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput('');
  }

  async function handleSubmit() {
    // Trava extra contra clique duplo — o botão já fica disabled enquanto
    // submitting é true, isso aqui é só uma segunda camada de segurança.
    if (submitting) return;

    if (cart.length === 0) {
      showToast('Não há itens no carrinho.', 'error');
      router.push('/');
      return;
    }

    if (!receiverName.trim() || !contact.trim()) {
      showToast('Por favor, preencha o nome e o telefone para contato.', 'error');
      setEditingContact(true);
      focusField(receiverName.trim() ? 'contact-number' : 'receiver-name');
      return;
    }

    if (!isValidBrazilianPhone(contact)) {
      showToast('Telefone inválido. Informe um número com DDD, ex: (11) 91234-5678.', 'error');
      setEditingContact(true);
      focusField('contact-number');
      return;
    }

    if (deliveryMethod === 'delivery') {
      const missing = (['street', 'streetNumber', 'neighborhood', 'city'] as const).find((field) => !address[field].trim());
      if (missing) {
        showToast('Por favor, preencha rua, número, bairro e cidade para a entrega.', 'error');
        // Sem os campos abertos ainda, o único na tela é o do CEP.
        focusField(document.getElementById(missing) ? missing : 'cep');
        return;
      }
    }

    if (paymentMethod === 'cash' && changeFor.trim()) {
      const changeForValue = Number(changeFor);
      if (!Number.isFinite(changeForValue) || changeForValue <= total) {
        showToast(`O troco precisa ser maior que o total do pedido (${formatCurrency(total)}).`, 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: cart[0].restaurantId,
          items: cart.map((item) => ({
            menuItemId: item.menuItemId,
            quantity: item.quantity,
            selectedValueIds: item.selectedOptions.map((option) => option.valueId),
          })),
          notes,
          contact,
          receiverName,
          deliveryMethod,
          ...address,
          whatsappOptIn: whatsappAvailable && whatsappOptIn,
          paymentMethod,
          changeFor: paymentMethod === 'cash' && changeFor.trim() ? Number(changeFor) : null,
          couponCode: appliedCoupon?.code || undefined,
          scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
        }),
      });

      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(body?.error || 'Não foi possível enviar o pedido.');
      }

      if (deliveryMethod === 'delivery' && !selectedAddress && saveAddress) {
        // Sem await de propósito: o pedido já foi aceito, e salvar o endereço
        // é só conveniência pra próxima compra.
        fetch('/api/addresses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(address),
        })
          .then((saveResponse) => {
            if (!saveResponse.ok) console.error('[Sizzle] Endereço não foi salvo:', saveResponse.status);
          })
          .catch((err) => console.error('[Sizzle] Erro ao salvar endereço:', err));
      }

      clearCart();

      if (body.payment) {
        // Pagamento Pix configurado: mostra o QR Code em vez de navegar embora.
        setPendingPayment({
          orderCode: body.orderCode,
          qrCode: body.payment.qrCode,
          qrCodeBase64: body.payment.qrCodeBase64,
        });
      } else {
        if (body.paymentError) {
          showToast(
            `Pedido #${body.orderCode} registrado, mas não conseguimos gerar o Pix agora. Combine o pagamento com o restaurante ou tente novamente pela tela de pedidos.`,
            'error'
          );
        }
        setCompletedOrder({ orderCode: body.orderCode, total });
      }
    } catch (err) {
      console.error('[Sizzle] Erro ao finalizar pedido:', err);
      const message = err instanceof Error ? err.message : 'Não foi possível enviar o pedido.';
      showToast(`${message} Seu carrinho foi mantido — tente novamente.`, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (pendingPayment) {
    return (
      <div className="screen">
        <header className="app-header-menu">
          <BackButton />
          <h1>Finalizar Pedido</h1>
        </header>
        <main className="app-main-menu">
          <PixPayment
            orderCode={pendingPayment.orderCode}
            qrCode={pendingPayment.qrCode}
            qrCodeBase64={pendingPayment.qrCodeBase64}
          />
        </main>
      </div>
    );
  }

  if (completedOrder) {
    return (
      <div className="screen">
        <header className="app-header-menu">
          <h1>Pedido confirmado</h1>
        </header>
        <main className="app-main-menu">
          <div className="checkout-form" style={{ textAlign: 'center' }}>
            <h2 style={{ color: 'var(--color-success)' }}>Pedido #{completedOrder.orderCode} enviado!</h2>
            <p style={{ color: 'var(--color-text-muted)' }}>
              O restaurante já recebeu seu pedido. Avisamos aqui quando ele aceitar.
              <br />
              Total: {formatCurrency(completedOrder.total)}
            </p>
            <PushNotificationToggle variant="prompt" />
            <Button variant="primary" fullWidth onClick={() => router.push('/orders')}>
              Acompanhar pedido
            </Button>
            <Button variant="secondary" fullWidth style={{ marginTop: 'var(--space-3)' }} onClick={() => router.push('/')}>
              Voltar para o início
            </Button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="screen">
      <header className="app-header-menu">
        <BackButton />
        <h1>Finalizar Pedido</h1>
      </header>
      <main className="app-main-menu">
        <CheckoutSection
          icon={deliveryMethod === 'pickup' ? <Store size={18} aria-hidden="true" /> : <MapPin size={18} aria-hidden="true" />}
          title={deliveryMethod === 'pickup' ? 'Retirada' : 'Entrega'}
          onChange={
            deliveryMethod === 'delivery' && selectedAddress && !choosingAddress ? () => setChoosingAddress(true) : undefined
          }
        >
          <div className="checkout-choices checkout-choices-inline" role="radiogroup" aria-label="Forma de entrega">
            <Radio
              className="checkout-choice"
              name="deliveryMethod"
              checked={deliveryMethod === 'delivery'}
              onChange={() => setDeliveryMethod('delivery')}
              label="Entregar"
            />
            <Radio
              className="checkout-choice"
              name="deliveryMethod"
              checked={deliveryMethod === 'pickup'}
              onChange={() => setDeliveryMethod('pickup')}
              label="Vou retirar"
            />
          </div>

          {deliveryMethod === 'pickup' ? (
            <p className="checkout-summary-text">
              Local: <strong>{cart[0]?.restaurantName ?? 'restaurante'}</strong>. Sem taxa de entrega.
            </p>
          ) : (
            <>
              {selectedAddress && !choosingAddress && (
                <p className="checkout-summary-text">
                  <strong>
                    {address.street}, {address.streetNumber}
                    {address.complement && ` - ${address.complement}`}
                  </strong>
                  <br />
                  {address.neighborhood}, {address.city}
                  {address.referencePoint && (
                    <>
                      <br />
                      Referência: {address.referencePoint}
                    </>
                  )}
                </p>
              )}
              {defaults.addresses.length > 0 && (choosingAddress || !selectedAddress) && (
                <div className="checkout-choices" role="radiogroup" aria-label="Endereço de entrega">
                  {defaults.addresses.map((option) => (
                    <Radio
                      key={option.id}
                      className="checkout-choice"
                      name="address"
                      checked={selectedAddressId === option.id}
                      onChange={() => handleSelectAddress(option.id)}
                      // Tocar no que já está marcado não dispara onChange, mas
                      // também precisa fechar a lista.
                      onClick={() => handleSelectAddress(option.id)}
                      label={
                        <>
                          <strong>{option.label}</strong>
                          <br />
                          {option.street}, {option.streetNumber} - {option.neighborhood}
                        </>
                      }
                    />
                  ))}
                  <Radio
                    className="checkout-choice"
                    name="address"
                    checked={!selectedAddress}
                    onChange={() => handleSelectAddress(NEW_ADDRESS_OPTION)}
                    label="Outro endereço"
                  />
                </div>
              )}
              {!selectedAddress && (
                <>
                  <AddressFields
                    value={newAddress}
                    onChange={(patch) => setNewAddress((current) => ({ ...current, ...patch }))}
                  />
                  <Checkbox
                    checked={saveAddress}
                    onChange={(event) => setSaveAddress(event.target.checked)}
                    label="Salvar para os próximos pedidos"
                    className="checkout-save-address"
                  />
                </>
              )}
            </>
          )}
        </CheckoutSection>

        <CheckoutSection
          icon={<User size={18} aria-hidden="true" />}
          title={deliveryMethod === 'pickup' ? 'Quem retira' : 'Quem recebe'}
          onChange={editingContact ? undefined : () => setEditingContact(true)}
        >
          {editingContact ? (
            <>
              <Input
                label="Nome"
                id="receiver-name"
                type="text"
                autoComplete="name"
                placeholder="Seu nome"
                value={receiverName}
                onChange={(event) => setReceiverName(event.target.value)}
              />
              <Input
                label="Telefone com DDD"
                id="contact-number"
                type="tel"
                autoComplete="tel-national"
                placeholder="(00) 00000-0000"
                value={contact}
                onChange={(event) => setContact(formatPhone(event.target.value))}
              />
            </>
          ) : (
            <p className="checkout-summary-text">
              <strong>{receiverName}</strong>
              <br />
              {contact}
            </p>
          )}
          {whatsappAvailable && (
            <Checkbox
              checked={whatsappOptIn}
              onChange={(event) => setWhatsappOptIn(event.target.checked)}
              label="Receber avisos do pedido neste WhatsApp"
              className="checkout-save-address"
            />
          )}
        </CheckoutSection>

        <CheckoutSection icon={<Wallet size={18} aria-hidden="true" />} title="Pagamento">
          <div className="checkout-choices" role="radiogroup" aria-label="Forma de pagamento">
            {paymentOptions.map((option) => (
              <Radio
                key={option.value}
                className="checkout-choice"
                name="paymentMethod"
                checked={paymentMethod === option.value}
                onChange={() => setChosenPayment(option.value)}
                label={
                  <span className="checkout-choice-label">
                    {option.icon}
                    {option.label}
                  </span>
                }
              />
            ))}
          </div>
          {paymentMethod === 'cash' && (
            <Input
              label="Troco para quanto? (opcional)"
              id="change-for"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="Ex: 100"
              value={changeFor}
              onChange={(event) => setChangeFor(event.target.value)}
            />
          )}
        </CheckoutSection>

        <div className="checkout-section checkout-optionals">
          <OptionalRow
            icon={<Tag size={18} aria-hidden="true" />}
            title="Cupom de desconto"
            value={appliedCoupon ? `${appliedCoupon.code} (-${formatCurrency(appliedCoupon.discount)})` : undefined}
          >
            {appliedCoupon ? (
              <Button type="button" variant="secondary" size="sm" onClick={handleRemoveCoupon}>
                Remover cupom
              </Button>
            ) : (
              <div className="coupon-row">
                <input
                  id="coupon-code"
                  type="text"
                  className="ui-input"
                  aria-label="Código do cupom"
                  autoCapitalize="characters"
                  placeholder="Ex: BEMVINDO10"
                  value={couponInput}
                  onChange={(event) => setCouponInput(event.target.value)}
                />
                <Button type="button" variant="secondary" size="sm" onClick={handleApplyCoupon} loading={applyingCoupon} disabled={!couponInput.trim()}>
                  Aplicar
                </Button>
              </div>
            )}
          </OptionalRow>
          <OptionalRow
            icon={<MessageSquare size={18} aria-hidden="true" />}
            title="Observação para o restaurante"
            value={notes.trim() || undefined}
          >
            <Textarea
              id="order-notes"
              aria-label="Observação para o restaurante"
              rows={3}
              placeholder="Ex: sem cebola, ponto da carne"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </OptionalRow>
          <OptionalRow
            icon={<CalendarClock size={18} aria-hidden="true" />}
            title="Agendar para depois"
            value={
              scheduledFor
                ? new Date(scheduledFor).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
                : undefined
            }
          >
            <div className="coupon-row">
              <input
                type="datetime-local"
                className="ui-input"
                aria-label="Data e hora do pedido"
                value={scheduledFor}
                onChange={(event) => setScheduledFor(event.target.value)}
                // Limites calculados ao abrir o campo: na renderização o
                // horário do servidor e o do celular não bateriam.
                onFocus={(event) => {
                  event.currentTarget.min = toDatetimeLocal(new Date(Date.now() + 30 * 60 * 1000));
                  event.currentTarget.max = toDatetimeLocal(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
                }}
              />
              {scheduledFor && (
                <Button type="button" variant="secondary" size="sm" onClick={() => setScheduledFor('')}>
                  Quero agora
                </Button>
              )}
            </div>
          </OptionalRow>
        </div>

        <div className="checkout-section">
          <div className="summary-line">
            <span>Subtotal</span>
            <span>{formatCurrency(subtotal)}</span>
          </div>
          {deliveryMethod === 'delivery' && (
            <div className="summary-line">
              <span>Taxa de entrega</span>
              <span>{deliveryFee > 0 ? formatCurrency(deliveryFee) : 'Grátis'}</span>
            </div>
          )}
          {discount > 0 && (
            <div className="summary-line">
              <span>Desconto</span>
              <span>-{formatCurrency(discount)}</span>
            </div>
          )}
          <div className="summary-line total" style={{ marginBottom: 'var(--space-5)' }}>
            <span>Total</span>
            <span>{formatCurrency(total)}</span>
          </div>
          <Button variant="primary" fullWidth size="lg" onClick={handleSubmit} loading={submitting}>
            {paymentMethod === 'pix' ? 'Confirmar e pagar com Pix' : 'Confirmar pedido'}
          </Button>
        </div>
      </main>
    </div>
  );
}
