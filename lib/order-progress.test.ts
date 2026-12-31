import { describe, expect, it } from 'vitest';
import { getOrderStatusMessage, getOrderSteps, isActiveOrder } from './order-progress';

describe('getOrderSteps', () => {
  it('posiciona o pedido na etapa certa', () => {
    expect(getOrderSteps('Pendente', 'delivery').currentIndex).toBe(0);
    expect(getOrderSteps('Entregue', 'delivery').currentIndex).toBe(3);
  });

  it('usa termos de retirada pra quem vai buscar', () => {
    expect(getOrderSteps('Saiu para entrega', 'pickup').labels[2]).toBe('Pronto');
    expect(getOrderStatusMessage('Saiu para entrega', 'pickup')).toContain('retirar');
  });

  it('não tem etapa pra pedido encerrado sem entrega', () => {
    expect(getOrderSteps('Recusado', 'delivery').currentIndex).toBe(-1);
    expect(isActiveOrder('Cancelado')).toBe(false);
    expect(isActiveOrder('Em Preparação')).toBe(true);
  });
});
