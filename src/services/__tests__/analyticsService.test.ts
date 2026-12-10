// Pruebas de los cálculos de la sección Análisis
import { describe, it, expect } from 'vitest';
import { getMonthlyFlow, getCategorySpending, getBalanceTrend } from '../analyticsService';
import { AppFinanceData } from '../../models/finance';

// Datos mínimos de prueba (fecha de referencia: 15 de marzo de 2026)
const now = new Date(2026, 2, 15, 12);
const base = {
  mode: 'single', people: [], dolarRate: 4000, baseCurrency: 'COP',
  billeteraItems: [], deudaItems: [], creditCards: [],
} as unknown as AppFinanceData;

const mov = (o: Record<string, unknown>) => ({
  id: Math.random().toString(), name: 'x', moneda: 'COP', sourceAccountId: 'a', sourceAccountName: 'A', ...o,
});

describe('getMonthlyFlow', () => {
  it('agrupa ingresos y gastos de los últimos 3 meses y excluye transferencias', () => {
    const data = { ...base, expenseMovements: [
      mov({ type: 'income', amount: 1000, date: new Date(2026, 2, 1).toISOString() }),
      mov({ type: 'expense', amount: 300, date: new Date(2026, 1, 10).toISOString() }),
      mov({ type: 'expense', amount: 10, moneda: 'USD', date: new Date(2026, 0, 5).toISOString() }),
      mov({ type: 'transfer', amount: 999, date: new Date(2026, 2, 2).toISOString() }),
      mov({ type: 'expense', amount: 50, date: new Date(2025, 11, 31).toISOString() }), // fuera de rango
    ] } as AppFinanceData;
    const r = getMonthlyFlow(data, now);
    expect(r.map(m => m.label)).toEqual(['Ene', 'Feb', 'Mar']);
    expect(r[0].gastos).toBe(40000);
    expect(r[1].gastos).toBe(300);
    expect(r[2]).toMatchObject({ ingresos: 1000, gastos: 0 });
  });
});

describe('getCategorySpending', () => {
  it('suma gastos y compras con tarjeta por categoría, sin contar pagos de tarjeta', () => {
    const data = { ...base,
      expenseMovements: [
        mov({ type: 'expense', amount: 200, icon: 'mercado', date: new Date(2026, 2, 10).toISOString() }),
        mov({ type: 'expense', amount: 500, icon: 'tarjeta', destinationType: 'card', date: new Date(2026, 2, 11).toISOString() }),
        mov({ type: 'expense', amount: 70, icon: 'mercado', date: new Date(2026, 0, 1).toISOString() }), // > 30 días
      ],
      creditCards: [{ id: 'c', name: 'Visa', creditLimit: 0, moneda: 'COP', purchases: [
        { id: 'p1', concept: 'Cena', amount: 600, icon: 'restaurante', date: new Date(2026, 2, 5).toISOString() },
      ] }],
    } as unknown as AppFinanceData;
    const r = getCategorySpending(data, now);
    expect(r.map(c => [c.id, c.total])).toEqual([['restaurante', 600], ['mercado', 200]]);
    expect(Math.round(r[0].percentage)).toBe(75);
  });
});

describe('getBalanceTrend', () => {
  it('reconstruye el saldo diario hacia atrás desde el saldo actual', () => {
    const data = { ...base,
      billeteraItems: [{ id: 'a', nombre: 'A', moneda: 'COP', saldo: 1000 }],
      expenseMovements: [
        mov({ type: 'income', amount: 500, date: new Date(2026, 2, 10, 9).toISOString() }),
        mov({ type: 'expense', amount: 200, date: new Date(2026, 2, 12, 9).toISOString() }),
        mov({ type: 'transfer', amount: 100, destinationType: 'portfolio', date: new Date(2026, 2, 14, 9).toISOString() }),
      ],
    } as unknown as AppFinanceData;
    const r = getBalanceTrend(data, 1000, now, 10);
    const at = (day: number) => r.find(p => p.label === `${day} Mar`)!;
    expect(r).toHaveLength(10);
    expect(at(15).saldo).toBe(1000);
    expect(at(14)).toMatchObject({ saldo: 1000, salidas: 100 });
    expect(at(13).saldo).toBe(1100);
    expect(at(12)).toMatchObject({ saldo: 1100, salidas: 200 });
    expect(at(10)).toMatchObject({ saldo: 1300, entradas: 500 });
    expect(at(9).saldo).toBe(800);
  });
});
