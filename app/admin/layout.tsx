import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import DashboardShell, { type DashboardNavItem } from '@/components/dashboard/DashboardShell';

export const dynamic = 'force-dynamic';

const NAV_ITEMS: DashboardNavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: 'gauge', exact: true },
  { href: '/admin/restaurants', label: 'Restaurantes', icon: 'store' },
  { href: '/admin/orders', label: 'Pedidos', icon: 'receipt' },
  { href: '/admin/promotions', label: 'Destaques', icon: 'megaphone' },
  { href: '/admin/users', label: 'Usuários', icon: 'users' },
  { href: '/admin/audit', label: 'Auditoria', icon: 'shield-check' },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();

  if (!profile) redirect('/login?next=/admin');
  if (profile.role !== 'admin') redirect('/');

  let pendingOrders = 0;
  if (supabase) {
    const { count } = await supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'Pendente');
    pendingOrders = count ?? 0;
  }

  return (
    <DashboardShell
      brandName="Sizzle Delivery"
      brandLogo="/logo-mark.svg"
      brandSubtitle="Administrador"
      navItems={NAV_ITEMS}
      userName={profile.fullName || profile.email}
      userRole="Administrador"
      userAvatarUrl={profile.avatarUrl}
      searchPlaceholder="Buscar por pedido, restaurante ou usuário…"
      searchBasePath="/admin/orders"
      notificationCount={pendingOrders}
      notificationHref="/admin/orders"
    >
      {children}
    </DashboardShell>
  );
}
