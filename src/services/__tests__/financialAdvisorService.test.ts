// Pruebas del asesor financiero (sección Análisis → Finanzas)
import { describe, it, expect } from 'vitest';
import { analyzeFinances, getAnalysisPeriod } from '../financialAdvisorService';
import { getMonthCategorySpending, getMonthWalletSpending } from '../analyticsService';
import { initialFinanceData } from '../defaultData';
import { AppFinanceData } from '../../models/finance';

const now = new Date(2026, 2, 10, 12); // 10 de marzo de 2026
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

describe('getMonthWalletSpending', () => {
  it('incluye todos los gastos de billetera (también pagos a tarjeta) con su conteo', () => {
    const data = make({ expenseMovements: [
      mov({ type: 'expense', amount: 100, icon: 'mercado', date: new Date(2026, 2, 2).toISOString() }),
      mov({ type: 'expense', amount: 50, icon: 'mercado', date: new Date(2026, 2, 3).toISOString() }),
      mov({ type: 'expense', amount: 300, icon: 'otros', destinationType: 'card', date: new Date(2026, 2, 4).toISOString() }),
      mov({ type: 'income', amount: 999, icon: 'pago', date: new Date(2026, 2, 4).toISOString() }),
      mov({ type: 'transfer', amount: 999, icon: 'otros', date: new Date(2026, 2, 4).toISOString() }),
    ] } as Partial<AppFinanceData>);
    const r = getMonthWalletSpending(data, now);
    expect(r.map(c => [c.id, c.total, c.count])).toEqual([['otros', 300, 1], ['mercado', 150, 2]]);
  });
});

describe('analyzeFinances: gastos sobre el sueldo', () => {
  it('calcula el porcentaje del sueldo bruto del usuario principal gastado', () => {
    const data = make({
      people: [{ id: 'p1', name: 'Yo', monthlyIncome: 1000, healthPensionRate: 0.08, enabled: true }],
      expenseMovements: [mov({ type: 'expense', amount: 250, icon: 'mercado', date: new Date(2026, 1, 5).toISOString() })],
    } as Partial<AppFinanceData>);
    const r = analyzeFinances(data, now);
    expect(r.sueldo).toBe(1000);
    expect(r.pctSueldoGastado).toBe(25);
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
    expect(p.label).toBe('Marzo');
    expect(p.from.getDate()).toBe(1);
  });
});

describe('analyzeFinances', () => {
  const day20 = new Date(2026, 2, 20, 12); // mes actual (1 al 20)

  it('sin ingresos registrados no calcula porcentajes sobre ingresos', () => {
    const data = make({ people: initialFinanceData.people });
    const a = analyzeFinances(data, day20);
    expect(a.ingresos).toBe(0);
    expect(a.pctIngresosGastado).toBeNull();
    expect(a.tasaAhorro).toBeNull();
  });

  it('cuenta gastos con tarjetas y deudas, sin pagos a tarjeta ni transferencias entre billeteras', () => {
    const data = make({
      billeteraItems: [{ id: 'b1', nombre: 'Banco', moneda: 'COP', saldo: 0 }, { id: 'b2', nombre: 'Nequi', moneda: 'COP', saldo: 0 }],
      creditCards: [{ id: 'c1', name: 'Visa', creditLimit: 0, moneda: 'COP', payments: [],
        purchases: [{ id: 'p1', concept: 'TV', amount: 300, icon: 'tecnologia', date: new Date(2026, 2, 3).toISOString() }] }],
      expenseMovements: [
        mov({ type: 'income', amount: 1000, icon: 'pago', sourceAccountId: 'b1', date: new Date(2026, 2, 1).toISOString() }),
        mov({ type: 'expense', name: 'Arriendo', amount: 400, icon: 'arriendo', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
        mov({ type: 'expense', amount: 100, icon: 'otros', destinationType: 'deuda', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
        mov({ type: 'expense', amount: 250, icon: 'otros', destinationType: 'card', sourceAccountId: 'b1', date: new Date(2026, 2, 3).toISOString() }),
        mov({ type: 'transfer', amount: 200, sourceAccountId: 'b1', sourceKind: 'billetera', destKind: 'portfolio', date: new Date(2026, 2, 4).toISOString() }),
        mov({ type: 'transfer', amount: 70, sourceAccountId: 'b1', sourceKind: 'billetera', destKind: 'billetera', date: new Date(2026, 2, 4).toISOString() }),
        mov({ type: 'expense', amount: 400, icon: 'mercado', sourceAccountId: 'b1', date: new Date(2026, 1, 4).toISOString() }), // mes anterior
      ],
    } as unknown as Partial<AppFinanceData>);
    const a = analyzeFinances(data, day20);
    expect(a.ingresos).toBe(1000);
    expect(a.gastos).toBe(800);           // 400 + 100 deuda + 300 tarjeta
    expect(a.tarjetas).toBe(300);
    expect(a.pagosDeudas).toBe(100);
    expect(a.ahorrado).toBe(200);         // sin la transferencia entre billeteras
    expect(a.balance).toBe(0);            // 1000 − 800 − 200
    expect(a.pctIngresosGastado).toBe(80);
    expect(a.tasaAhorro).toBe(20);
    expect(a.promedioDiario).toBe(40);    // 800 / 20 días
    expect(a.proyeccion).toBe(40 * 31);
    expect(a.mesAnterior).toMatchObject({ label: 'Febrero', gastos: 400, variacion: 100 });
    expect(a.topCategoria).toMatchObject({ id: 'arriendo', pct: 50 });
    expect(a.mayorGasto).toMatchObject({ name: 'Arriendo', amount: 400 });
  });
});
