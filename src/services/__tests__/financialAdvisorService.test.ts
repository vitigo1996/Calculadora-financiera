// Pruebas del asesor financiero (sección Análisis → Finanzas)
import { describe, it, expect } from 'vitest';
import { analyzeFinances } from '../financialAdvisorService';
import { getMonthCategorySpending } from '../analyticsService';
import { calculateAllFinances } from '../financeCalculations';
import { initialFinanceData } from '../defaultData';
import { AppFinanceData } from '../../models/finance';

const now = new Date(2026, 2, 10, 12); // 10 de marzo de 2026
const money = (v: number) => `$${Math.round(v)}`;
const mov = (o: Record<string, unknown>) => ({
  id: Math.random().toString(), name: 'x', moneda: 'COP', sourceAccountId: 'a', sourceAccountName: 'A', ...o,
});

// Datos base: sin ingresos configurados ni elementos de presupuesto
const make = (extra: Partial<AppFinanceData>): AppFinanceData => ({
  ...initialFinanceData,
  people: [],
  housingExpenses: [],
  obligations: [],
  creditCards: [],
  subscriptions: [],
  portfolioItems: [],
  deudaItems: [],
  expenseMovements: [],
  ...extra,
} as AppFinanceData);

describe('getMonthCategorySpending', () => {
  it('solo cuenta lo que va del mes en curso', () => {
    const data = make({ expenseMovements: [
      mov({ type: 'expense', amount: 100, icon: 'mercado', date: new Date(2026, 2, 2).toISOString() }),
      mov({ type: 'expense', amount: 999, icon: 'mercado', date: new Date(2026, 1, 25).toISOString() }),
    ] } as Partial<AppFinanceData>);
    const r = getMonthCategorySpending(data, now);
    expect(r).toHaveLength(1);
    expect(r[0].total).toBe(100);
  });
});

describe('analyzeFinances', () => {
  it('pide registrar ingresos cuando no hay', () => {
    const data = make({});
    const a = analyzeFinances(data, calculateAllFinances(data), 0, money, now);
    expect(a.insights.some(i => i.id === 'sin-ingreso')).toBe(true);
  });

  it('alerta cuando el ritmo de gasto supera el ingreso y compara con el mes anterior', () => {
    const data = make({ expenseMovements: [
      mov({ type: 'income', amount: 1000, icon: 'pago', date: new Date(2026, 2, 1).toISOString() }),
      mov({ type: 'expense', amount: 600, icon: 'restaurante', date: new Date(2026, 2, 5).toISOString() }),
      mov({ type: 'expense', amount: 100, icon: 'restaurante', date: new Date(2026, 1, 5).toISOString() }),
    ] } as Partial<AppFinanceData>);
    const a = analyzeFinances(data, calculateAllFinances(data), 0, money, now);
    expect(a.ingresoMes).toBe(1000);
    expect(a.gastoMes).toBe(600);
    expect(a.ahorroPosible).toBeLessThan(0);
    const ids = a.insights.map(i => i.id);
    expect(ids).toContain('ritmo');
    expect(ids).toContain('vs-anterior');
    expect(ids).toContain('gustos');
    // Lo urgente va primero
    expect(a.insights[0].tone).toBe('bad');
  });

  it('suma la deuda total por pagar', () => {
    const data = make({
      expenseMovements: [mov({ type: 'income', amount: 1000, icon: 'pago', date: new Date(2026, 2, 1).toISOString() })],
      deudaItems: [{ id: 'd', nombre: 'Banco', monto: 5000, moneda: 'COP', tipo: 'por_pagar' }],
    } as Partial<AppFinanceData>);
    const a = analyzeFinances(data, calculateAllFinances(data), 0, money, now);
    const d = a.insights.find(i => i.id === 'deuda-total');
    expect(d?.title).toContain('$5000');
  });
});
