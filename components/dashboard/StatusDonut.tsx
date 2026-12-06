'use client';

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';

// Mesmas cores já usadas nos badges de status de pedido (.order-status.* em
// globals.css) — pra uma mesma cor sempre significar a mesma coisa em
// qualquer lugar do painel.
const STATUS_COLORS: Record<string, string> = {
  Pendente: 'var(--color-warning)',
  'Em Preparação': 'var(--color-info)',
  'Saiu para entrega': '#8b5cf6',
  Entregue: 'var(--color-success)',
  Recusado: 'var(--color-text-subtle)',
  Cancelado: 'var(--color-danger)',
};

interface Props {
  data: { status: string; count: number }[];
}

export default function StatusDonut({ data }: Props) {
  const total = data.reduce((sum, d) => sum + d.count, 0);

  return (
    <div className="status-donut">
      <ResponsiveContainer width="100%" height={180}>
        <PieChart>
          <Pie data={data} dataKey="count" nameKey="status" innerRadius={55} outerRadius={80} paddingAngle={2} strokeWidth={0}>
            {data.map((entry) => (
              <Cell key={entry.status} fill={STATUS_COLORS[entry.status] ?? 'var(--color-gray-300)'} />
            ))}
          </Pie>
          <Tooltip formatter={(value, name) => [`${value} pedidos`, String(name)]} />
        </PieChart>
      </ResponsiveContainer>
      <div className="status-donut-center">
        <strong>{total}</strong>
        <span>Total</span>
      </div>
      <ul className="status-donut-legend">
        {data.map((entry) => (
          <li key={entry.status}>
            <span className="status-donut-dot" style={{ backgroundColor: STATUS_COLORS[entry.status] ?? 'var(--color-gray-300)' }} />
            {entry.status}
            <strong>{total > 0 ? Math.round((entry.count / total) * 100) : 0}%</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
