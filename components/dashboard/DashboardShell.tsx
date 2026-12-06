'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Menu,
  X,
  Search,
  Bell,
  Gauge,
  Store,
  Receipt,
  Users,
  ShieldCheck,
  Megaphone,
  LineChart,
  UtensilsCrossed,
  Bike,
  Tag,
  BookUser,
  MessageCircle,
  Star,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import SignOutButton from '@/components/SignOutButton';

// Componentes de ícone não são serializáveis na fronteira Server -> Client
// (são função/classe, não dado puro) — por isso os itens de navegação
// trafegam como texto (essa chave) em vez do componente de ícone em si, e
// a tradução pra componente de verdade acontece só aqui, já no client.
const ICONS: Record<string, LucideIcon> = {
  gauge: Gauge,
  store: Store,
  receipt: Receipt,
  users: Users,
  'shield-check': ShieldCheck,
  megaphone: Megaphone,
  'line-chart': LineChart,
  utensils: UtensilsCrossed,
  bike: Bike,
  tag: Tag,
  'book-user': BookUser,
  'message-circle': MessageCircle,
  star: Star,
};

export interface DashboardNavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  badge?: number;
  // Só a página exata conta como ativa — igual ao TabBar (ver seu
  // comentário), necessário pro item "Dashboard" (href raiz) não ficar
  // aceso junto com qualquer sub-rota.
  exact?: boolean;
}

export interface DashboardShellProps {
  brandName: string;
  brandLogo: string;
  brandSubtitle?: string;
  navItems: DashboardNavItem[];
  userName: string;
  userRole: string;
  userAvatarUrl?: string | null;
  searchPlaceholder: string;
  // Pra onde a busca navega (acrescenta ?q=<texto>) — a própria página de
  // destino decide como filtrar, isso aqui só monta a URL.
  searchBasePath: string;
  notificationCount?: number;
  notificationHref?: string;
  children: ReactNode;
}

export default function DashboardShell({
  brandName,
  brandLogo,
  brandSubtitle,
  navItems,
  userName,
  userRole,
  userAvatarUrl,
  searchPlaceholder,
  searchBasePath,
  notificationCount = 0,
  notificationHref,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState('');

  const activeHref =
    navItems.find((item) => pathname === item.href)?.href ??
    navItems.find((item) => !item.exact && pathname.startsWith(`${item.href}/`))?.href;

  function handleSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = search.trim();
    if (!trimmed) return;
    router.push(`${searchBasePath}?q=${encodeURIComponent(trimmed)}`);
    setSearch('');
  }

  return (
    <div className="dash-shell">
      {sidebarOpen && <div className="dash-sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      <aside className={sidebarOpen ? 'dash-sidebar dash-sidebar-open' : 'dash-sidebar'}>
        <div className="dash-sidebar-brand">
          <img src={brandLogo} alt="" aria-hidden="true" />
          <div>
            <strong>{brandName}</strong>
            {brandSubtitle && <span>{brandSubtitle}</span>}
          </div>
          <button
            type="button"
            className="dash-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Fechar menu"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav className="dash-sidebar-nav" aria-label="Navegação principal">
          {navItems.map((item) => {
            const active = item.href === activeHref;
            const Icon = ICONS[item.icon];
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? 'dash-nav-item dash-nav-item-active' : 'dash-nav-item'}
                aria-current={active ? 'page' : undefined}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
                {Boolean(item.badge) && <span className="dash-nav-badge">{item.badge}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="dash-sidebar-footer">
          <div className="dash-sidebar-user">
            <div className="dash-avatar" aria-hidden="true">
              {userAvatarUrl ? <img src={userAvatarUrl} alt="" /> : userName.charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>{userName}</strong>
              <span>{userRole}</span>
            </div>
          </div>
          <SignOutButton className="dash-sidebar-signout" />
        </div>
      </aside>

      <div className="dash-main">
        <header className="dash-topbar">
          <button
            type="button"
            className="dash-menu-button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Abrir menu"
          >
            <Menu size={22} aria-hidden="true" />
          </button>

          <form className="dash-search" onSubmit={handleSearchSubmit}>
            <Search size={16} aria-hidden="true" className="dash-search-icon" />
            <input
              type="text"
              placeholder={searchPlaceholder}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={searchPlaceholder}
            />
          </form>

          <div className="dash-topbar-actions">
            <Link href={notificationHref ?? '#'} className="dash-icon-button" aria-label="Notificações">
              <Bell size={19} aria-hidden="true" />
              {notificationCount > 0 && <span className="dash-notification-dot">{notificationCount}</span>}
            </Link>
            <div className="dash-avatar dash-avatar-sm" aria-hidden="true">
              {userAvatarUrl ? <img src={userAvatarUrl} alt="" /> : userName.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        <main className="dash-content">{children}</main>
      </div>
    </div>
  );
}
