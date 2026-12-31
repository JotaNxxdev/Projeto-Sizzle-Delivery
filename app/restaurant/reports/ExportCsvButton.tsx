'use client';

import { Download } from 'lucide-react';
import { toDayKey } from '@/lib/day-key';
import type { RestaurantReport } from '@/lib/restaurant-data';
import Button from '@/components/ui/Button';

function toCsv(rows: (string | number)[][]): string {
  return rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
}

export default function ExportCsvButton({ report }: { report: RestaurantReport }) {
  function handleExport() {
    const rows: (string | number)[][] = [
      ['Período', 'Pedidos', 'Faturamento'],
      ['Hoje', report.ordersToday, report.revenueToday.toFixed(2)],
      ['Últimos 7 dias', report.ordersWeek, report.revenueWeek.toFixed(2)],
      ['Este mês', report.ordersMonth, report.revenueMonth.toFixed(2)],
      ['Total', report.ordersTotal, report.revenueTotal.toFixed(2)],
      ['Ticket médio', '', report.averageTicket.toFixed(2)],
      ['Descontos concedidos', '', report.totalDiscountGiven.toFixed(2)],
      ['Pedidos cancelados', report.cancelledOrders, ''],
      ['Pedidos recusados', report.rejectedOrders, ''],
      [],
      ['Forma de pagamento', 'Pedidos', 'Faturamento'],
      ...report.paymentMethodBreakdown.map((row) => [row.method, row.orders, row.revenue.toFixed(2)]),
      [],
      ['Item mais vendido', 'Quantidade', 'Receita'],
      ...report.topItems.map((item) => [item.name, item.quantity, item.revenue.toFixed(2)]),
    ];

    // BOM no início pro Excel reconhecer UTF-8 corretamente (acentos etc.).
    const csv = '﻿' + toCsv(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-sizzle-${toDayKey(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Button type="button" variant="secondary" size="sm" icon={<Download size={14} aria-hidden="true" />} onClick={handleExport}>
      Baixar CSV
    </Button>
  );
}
