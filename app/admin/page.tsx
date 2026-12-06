import { ShoppingBag, DollarSign, Store, Bike, Scale, XCircle } from 'lucide-react';
import { getAdminDashboardStats, getRecentActivity } from '@/lib/admin-data';
import { formatCurrency, computeDelta } from '@/lib/format';
import StatCard from '@/components/dashboard/StatCard';
import SalesChart from '@/components/dashboard/SalesChart';
import StatusDonut from '@/components/dashboard/StatusDonut';
import ActivityFeed from '@/components/dashboard/ActivityFeed';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const [stats, activity] = await Promise.all([getAdminDashboardStats(), getRecentActivity()]);

  return (
    <div className="dash-page">
      <div className="dash-page-header">
        <h2>Visão geral</h2>
        <p>Resumo da operação do Sizzle Delivery hoje.</p>
      </div>

      <div className="stat-grid">
        <StatCard icon={ShoppingBag} label="Pedidos hoje" value={String(stats.ordersToday)} delta={computeDelta(stats.ordersToday, stats.ordersYesterday)} />
        <StatCard icon={DollarSign} label="Faturamento hoje" value={formatCurrency(stats.revenueToday)} delta={computeDelta(stats.revenueToday, stats.revenueYesterday)} />
        <StatCard icon={Store} label="Restaurantes ativos" value={String(stats.totalRestaurants)} caption={`${stats.openRestaurants} abertos agora`} />
        <StatCard icon={Bike} label="Entregadores" value={String(stats.totalCouriers)} />
        <StatCard icon={Scale} label="Ticket médio" value={formatCurrency(stats.averageTicket)} />
        <StatCard icon={XCircle} label="Pedidos cancelados" value={String(stats.cancelledOrders)} />
      </div>

      <div className="dash-grid-main">
        <div className="dash-card dash-card-chart">
          <h3>Vendas dos últimos 30 dias</h3>
          <SalesChart data={stats.salesLast30Days} />
        </div>
        <div className="dash-card">
          <h3>Pedidos por status</h3>
          <StatusDonut data={stats.statusBreakdown} />
        </div>
      </div>

      <div className="dash-card">
        <h3>Atividade recente</h3>
        <ActivityFeed items={activity} />
      </div>
    </div>
  );
}
