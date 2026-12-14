// Pruebas del asesor financiero (sección Análisis → Finanzas)
import { describe, it, expect } from 'vitest';
import { analyzeFinances, getAnalysisPeriod } from '../financialAdvisorService';
import { getMonthCategorySpending } from '../analyticsService';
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

describe('getAnalysisPeriod', () => {
  it('hasta el día 14 analiza el mes anterior completo', () => {
    const p = getAnalysisPeriod(new Date(2026, 2, 10));
    expect(p.label).toBe('Febrero');
    expect(p.from.getMonth()).toBe(1);
    expect(p.to.getDate()).toBe(28);
  });
  it('desde el día 15 analiza el mes actual hasta hoy', () => {
    const p = getAnalysisPeriod(new Date(2026, 2, 15, 9));
    expect(p.label).toBe('Marzo (1 al 15)');
    expect(p.from.getDate()).toBe(1);
  });
});

describe('analyzeFinances', () => {
  const day20 = new Date(2026, 2, 20, 12); // mes actual (1 al 20)

  it('pide registrar ingresos cuando no hay movimientos de ingreso', () => {
    const data = make({ people: initialFinanceData.people });
    const a = analyzeFinances(data, money, day20);
    expect(a.ingresos).toBe(0); // no usa el ingreso configurado
    expect(a.insights.some(i => i.id === 'sin-ingreso')).toBe(true);
  });

  it('usa solo lo registrado: ingresos, gastos, ahorro y comparación', () => {
    const data = make({
      billeteraItems: [{ id: 'b1', nombre: 'Banco', moneda: 'COP', saldo: 0 }],
      portfolioItems: [{ id: 'p1', nombre: 'CDT', moneda: 'COP', saldo: 0 }],
      expenseMovements: [
        mov({ type: 'income', amount: 1000, icon: 'pago', sourceAccountId: 'b1', date: new Date(2026, 2, 1).toISOString() }),
        mov({ type: 'expense', amount: 1200, icon: 'restaurante', sourceAccountId: 'b1', date: new Date(2026, 2, 5).toISOString() }),
        mov({ type: 'transfer', amount: 300, icon: 'ahorro', sourceAccountId: 'b1', sourceKind: 'billetera', destKind: 'portfolio', date: new Date(2026, 2, 6).toISOString() }),
        mov({ type: 'expense', amount: 100, icon: 'restaurante', sourceAccountId: 'b1', date: new Date(2026, 1, 5).toISOString() }),
      ],
    } as Partial<AppFinanceData>);
    const a = analyzeFinances(data, money, day20);
    expect(a.ingresos).toBe(1000);
    expect(a.gastos).toBe(1200);
    expect(a.ahorrado).toBe(300);
    const ids = a.insights.map(i => i.id);
    expect(ids).toEqual(expect.arrayContaining(['balance', 'ahorro', 'vs-anterior', 'alza-cat']));
    expect(ids).not.toContain('gustos');
    expect(a.insights[0].tone).toBe('bad'); // gastó más de lo que ingresó
  });

  it('analiza las compras con tarjeta aparte y calcula la regla 50/30/20', () => {
    const data = make({
      billeteraItems: [{ id: 'b1', nombre: 'Banco', moneda: 'COP', saldo: 0 }],
      creditCards: [{ id: 'c1', name: 'Visa', creditLimit: 0, moneda: 'COP', payments: [],
        purchases: [{ id: 'p1', concept: 'TV', amount: 5000, icon: 'tecnologia', date: new Date(2026, 2, 3).toISOString() }] }],
      expenseMovements: [
        mov({ type: 'income', amount: 1000, icon: 'pago', sourceAccountId: 'b1', date: new Date(2026, 2, 1).toISOString() }),
        mov({ type: 'expense', amount: 400, icon: 'mercado', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
        mov({ type: 'expense', amount: 300, icon: 'restaurante', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
        mov({ type: 'transfer', amount: 200, sourceAccountId: 'b1', sourceKind: 'billetera', destKind: 'portfolio', date: new Date(2026, 2, 4).toISOString() }),
      ],
    } as unknown as Partial<AppFinanceData>);
    const a = analyzeFinances(data, money, new Date(2026, 2, 20, 12));
    expect(a.gastos).toBe(700);     // sin la compra con tarjeta
    expect(a.tarjetas).toBe(5000);
    expect(a.insights.find(i => i.id === 'tarjetas')?.section).toBe('Tarjetas');
    expect(Math.round(a.regla!.necesidades)).toBe(40);
    expect(Math.round(a.regla!.gustos)).toBe(30);
    expect(Math.round(a.regla!.ahorro)).toBe(20);
  });
});
