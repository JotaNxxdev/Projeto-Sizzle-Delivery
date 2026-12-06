import { ShoppingBag, Clock, Truck, CheckCircle2, DollarSign, Star } from 'lucide-react';
import { getCurrentProfile } from '@/lib/auth';
import { getRestaurantDashboardData } from '@/lib/restaurant-data';
import { formatCurrency, computeDelta } from '@/lib/format';
import StatCard from '@/components/dashboard/StatCard';
import SalesChart from '@/components/dashboard/SalesChart';
import OrderKanban from '@/components/dashboard/OrderKanban';

export const dynamic = 'force-dynamic';

export default async function RestaurantDashboardPage() {
  const profile = await getCurrentProfile();
  if (!profile?.restaurantId) return null; // o layout já trata esse caso
  const restaurantId = profile.restaurantId;

  const data = await getRestaurantDashboardData(restaurantId);

  return (
    <div className="dash-page">
      <div className="dash-page-header">
        <h2>Dashboard</h2>
        <p>Acompanhe o desempenho do seu restaurante em tempo real.</p>
      </div>

      <div className="stat-grid">
        <StatCard icon={ShoppingBag} label="Pedidos hoje" value={String(data.ordersToday)} delta={computeDelta(data.ordersToday, data.ordersYesterday)} />
        <StatCard icon={Clock} label="Em preparo" value={String(data.countByStatus['Em Preparação'])} />
        <StatCard icon={Truck} label="Em entrega" value={String(data.countByStatus['Saiu para entrega'])} />
        <StatCard icon={CheckCircle2} label="Entregues hoje" value={String(data.countByStatus.Entregue)} />
        <StatCard icon={DollarSign} label="Faturamento hoje" value={formatCurrency(data.revenueToday)} delta={computeDelta(data.revenueToday, data.revenueYesterday)} />
        <StatCard icon={Star} label="Avaliação média" value={data.reviewCount > 0 ? data.rating.toFixed(1) : '—'} caption={data.reviewCount > 0 ? `${data.reviewCount} avaliações` : 'sem avaliações'} />
      </div>

      <div className="dash-card">
        <h3>Pedidos</h3>
        <OrderKanban restaurantId={restaurantId} ordersByStatus={data.kanbanOrders} />
      </div>

      <div className="dash-card dash-card-chart">
        <h3>Vendas dos últimos 30 dias</h3>
        <SalesChart data={data.salesLast30Days} />
      </div>
    </div>
  );
}
