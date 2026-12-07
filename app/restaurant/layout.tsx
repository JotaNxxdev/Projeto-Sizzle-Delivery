import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/lib/auth';
import { getRestaurantSettings } from '@/lib/restaurant-data';
import { supabase } from '@/lib/supabase';
import DashboardShell, { type DashboardNavItem } from '@/components/dashboard/DashboardShell';
import NewOrderNotifier from './NewOrderNotifier';

export const dynamic = 'force-dynamic';

const NAV_ITEMS: DashboardNavItem[] = [
  { href: '/restaurant', label: 'Dashboard', icon: 'gauge', exact: true },
  { href: '/restaurant/orders', label: 'Pedidos', icon: 'receipt' },
  { href: '/restaurant/reports', label: 'Relatórios', icon: 'line-chart' },
  { href: '/restaurant/menu', label: 'Cardápio', icon: 'utensils' },
  { href: '/restaurant/couriers', label: 'Entregadores', icon: 'bike' },
  { href: '/restaurant/coupons', label: 'Cupons', icon: 'tag' },
  { href: '/restaurant/promote', label: 'Divulgar', icon: 'megaphone' },
  { href: '/restaurant/customers', label: 'Clientes', icon: 'book-user' },
  { href: '/restaurant/whatsapp', label: 'WhatsApp', icon: 'message-circle' },
  { href: '/restaurant/reviews', label: 'Avaliações', icon: 'star' },
  { href: '/restaurant/settings', label: 'Loja', icon: 'store' },
];

export default async function RestaurantOwnerLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();

  if (!profile) redirect('/login?next=/restaurant');
  if (profile.role !== 'restaurant_owner') redirect('/');

  if (!profile.restaurantId) {
    return (
      <div className="screen">
        <header className="app-header-menu">
          <h1>Painel do Restaurante</h1>
        </header>
        <main className="app-main-menu">
          <p className="empty-state">
            Sua conta ainda não está vinculada a nenhum restaurante. Peça para um administrador do sistema te
            atribuir um.
          </p>
        </main>
      </div>
    );
  }

  const settings = await getRestaurantSettings(profile.restaurantId);

  if (settings?.isTrialExpired) {
    return (
      <div className="trial-expired-screen">
        <img src="/logo-mark.svg" alt="" aria-hidden="true" />
        <h1>Seu teste grátis acabou</h1>
        <p>
          Os 5 dias de teste do <strong>{settings.name}</strong> chegaram ao fim. Fale com a gente pra continuar
          usando o Sizzle Delivery no seu restaurante, sem perder nada do que você já cadastrou.
        </p>
        <a href="/para-restaurantes#planos" className="ui-button ui-button-primary ui-button-lg">
          Ver planos e continuar
        </a>
      </div>
    );
  }

  const trialDaysLeft = settings?.trialEndsAt
    ? Math.max(0, Math.ceil((new Date(settings.trialEndsAt).getTime() - Date.now()) / 86_400_000))
    : null;

  let pendingOrders = 0;
  if (supabase) {
    const { count } = await supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('restaurant_id', profile.restaurantId)
      .eq('status', 'Pendente');
    pendingOrders = count ?? 0;
  }

  return (
    <DashboardShell
      brandName={settings?.name ?? 'Meu restaurante'}
      brandLogo={settings?.imageUrl && !settings.imageUrl.startsWith('/placeholder-') ? settings.imageUrl : '/logo-mark.svg'}
      brandSubtitle="Restaurante"
      navItems={NAV_ITEMS}
      userName={profile.fullName || profile.email}
      userRole="Dono do restaurante"
      userAvatarUrl={profile.avatarUrl}
      searchPlaceholder="Buscar por pedido ou cliente…"
      searchBasePath="/restaurant/orders"
      notificationCount={pendingOrders}
      notificationHref="/restaurant/orders?status=Pendente"
    >
      <NewOrderNotifier restaurantId={profile.restaurantId} />
      {trialDaysLeft !== null && (
        <div className="trial-banner">
          <span>
            Teste grátis: {trialDaysLeft === 0 ? 'último dia' : `${trialDaysLeft} dia${trialDaysLeft === 1 ? '' : 's'} restante${trialDaysLeft === 1 ? '' : 's'}`}
          </span>
          <a href="/para-restaurantes#planos">Ver planos</a>
        </div>
      )}
      {children}
    </DashboardShell>
  );
}
