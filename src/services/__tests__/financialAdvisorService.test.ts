// Pruebas del asesor financiero (sección Análisis → Finanzas)
import { describe, it, expect } from 'vitest';
import { analyzeFinances, buildInsights, getAnalysisPeriod } from '../financialAdvisorService';
import { getCategorySpendingBetween } from '../analyticsService';
import { initialFinanceData } from '../defaultData';
import { AppFinanceData } from '../../models/finance';

const now = new Date(2026, 2, 10, 12); // 10 de marzo de 2026
const inicioMes = new Date(2026, 2, 1);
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

describe('getCategorySpendingBetween', () => {
  it('solo cuenta lo que va del mes en curso', () => {
    const data = make({ expenseMovements: [
      mov({ type: 'expense', amount: 100, icon: 'mercado', date: new Date(2026, 2, 2).toISOString() }),
      mov({ type: 'expense', amount: 999, icon: 'mercado', date: new Date(2026, 1, 25).toISOString() }),
    ] } as Partial<AppFinanceData>);
    const r = getCategorySpendingBetween(data, inicioMes, now);
    expect(r).toHaveLength(1);
    expect(r[0].total).toBe(100);
  });
});

describe('getCategorySpendingBetween: compras con tarjeta', () => {
  it('cuenta la compra en cuotas una sola vez por su valor total y no los pagos a tarjeta', () => {
    const data = make({
      creditCards: [{ id: 'c1', name: 'Visa', creditLimit: 0, moneda: 'COP', payments: [],
        purchases: [{ id: 'p1', concept: 'TV', amount: 600, installments: 6, icon: 'tecnologia', date: new Date(2026, 2, 3).toISOString() }] }],
      expenseMovements: [
        mov({ type: 'expense', amount: 100, icon: 'otros', destinationType: 'card', date: new Date(2026, 2, 5).toISOString() }),
        mov({ type: 'expense', amount: 50, icon: 'mercado', date: new Date(2026, 2, 4).toISOString() }),
      ],
    } as unknown as Partial<AppFinanceData>);
    const r = getCategorySpendingBetween(data, inicioMes, now, true);
    expect(r.map(c => [c.id, c.total])).toEqual([['tecnologia', 600], ['mercado', 50]]);
  });
});

describe('getAnalysisPeriod', () => {
  it('mes actual: del día 1 a hoy, sin importar el día', () => {
    const p = getAnalysisPeriod(new Date(2026, 2, 10), 'actual');
    expect(p.label).toBe('Marzo');
    expect(p.from.getDate()).toBe(1);
    expect(p.partial).toBe(true);
  });
  it('mes anterior: el mes calendario anterior completo', () => {
    const p = getAnalysisPeriod(new Date(2026, 2, 20), 'anterior');
    expect(p.label).toBe('Febrero');
    expect(p.from.getMonth()).toBe(1);
    expect(p.to.getDate()).toBe(28);
    expect(p.partial).toBe(false);
  });
});

describe('analyzeFinances', () => {
  const day20 = new Date(2026, 2, 20, 12); // mes actual (1 al 20)
  const data = make({
    people: [{ id: 'p1', name: 'Yo', monthlyIncome: 99999, healthPensionRate: 0.08, enabled: true }],
    billeteraItems: [{ id: 'b1', nombre: 'Banco', moneda: 'COP', saldo: 0 }, { id: 'b2', nombre: 'Nequi', moneda: 'COP', saldo: 0 }],
    deudaItems: [{ id: 'd1', nombre: 'Juan', monto: 500, moneda: 'COP', tipo: 'por_pagar' }],
    subscriptions: [
      { id: 's1', name: 'Netflix', totalPrice: 50, members: 1, billing: 'monthly', active: true },
      { id: 's2', name: 'Prime', totalPrice: 120, members: 1, billing: 'yearly', active: true },
    ],
    creditCards: [{ id: 'c1', name: 'Visa', creditLimit: 0, moneda: 'COP', payments: [],
      purchases: [{ id: 'p1', concept: 'TV', amount: 300, installments: 6, icon: 'tecnologia', date: new Date(2026, 2, 3).toISOString() }] }],
    expenseMovements: [
      mov({ type: 'income', amount: 2000, icon: 'pago', sourceAccountId: 'b1', date: new Date(2026, 2, 1).toISOString() }),
      mov({ type: 'income', amount: 777, icon: 'pago', sourceAccountId: 'pf', sourceKind: 'portfolio', date: new Date(2026, 2, 1).toISOString() }), // no entra a billetera
      mov({ type: 'expense', name: 'Arriendo', amount: 400, icon: 'arriendo', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
      mov({ type: 'expense', amount: 100, icon: 'otros', destinationType: 'deuda', destinationId: 'd1', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
      mov({ type: 'expense', amount: 250, icon: 'otros', destinationType: 'card', sourceAccountId: 'b1', date: new Date(2026, 2, 3).toISOString() }),
      mov({ type: 'transfer', amount: 200, sourceAccountId: 'b1', sourceKind: 'billetera', destKind: 'portfolio', date: new Date(2026, 2, 4).toISOString() }),
      mov({ type: 'transfer', amount: 70, sourceAccountId: 'b1', sourceKind: 'billetera', destKind: 'billetera', date: new Date(2026, 2, 4).toISOString() }),
      mov({ type: 'expense', name: 'Mercado', amount: 280, icon: 'mercado', sourceAccountId: 'b1', date: new Date(2026, 1, 4).toISOString() }), // mes anterior
    ],
  } as unknown as Partial<AppFinanceData>);

  it('mes actual: ingresos a billeteras; gastos con tarjeta y deudas, sin pagos a tarjeta', () => {
    const a = analyzeFinances(data, day20, 'actual');
    expect(a.ingresos).toBe(2000);        // no usa el sueldo ni ingresos al portafolio
    expect(a.gastos).toBe(800);           // 400 + 100 deuda + 300 tarjeta (valor total)
    expect(a.vivienda).toBe(400);         // arriendo registrado
    expect(a.gastosVariables).toBe(400);  // sin el arriendo (vivienda)
    expect(a.fijosEsperados).toBe(400);
    expect(a.suscripciones).toEqual({ mensuales: 1, costoMensual: 50, anuales: 1, costoAnual: 120 });
    expect(a.pagosDeudas).toBe(100);
    expect(a.deudaPendiente).toBe(500);
    expect(a.ahorrado).toBe(200);         // sin la transferencia entre billeteras
    expect(a.promedioDiario).toBe(20);    // 400 variables / 20 días
    expect(a.proyeccion).toBe(20 * 31);
    expect(a.mayorGasto).toMatchObject({ name: 'Arriendo', amount: 400 });
  });

  it('mes anterior: el mes calendario completo y sin proyección', () => {
    const a = analyzeFinances(data, day20, 'anterior');
    expect(a.periodLabel).toBe('Febrero');
    expect(a.gastos).toBe(280);
    expect(a.promedioDiario).toBe(10);    // 280 / 28 días
    expect(a.proyeccion).toBeNull();
  });

  it('el diagnóstico se basa en los ingresos registrados', () => {
    const ins = buildInsights(analyzeFinances(data, day20, 'actual'), v => String(Math.round(v)));
    const by = (k: string) => ins.find(i => i.key === k)!;
    expect(by('gastos').value).toBe('25%');           // 400 variables / (2000 − 400 de vivienda)
    expect(by('ahorro').value).toBe('10%');           // 200 / 2000
    expect(by('deudas').text).toContain('5 meses');   // 500 / 100
    expect(by('vivienda').value).toBe('20%');         // 400 / 2000
    expect(by('suscripciones').value).toBe('60/mes');  // 50 + 120 / 12
    expect(by('suscripciones').text).toContain('720');  // 60 × 12 al año
    expect(ins.some(i => (i.key as string) === 'estructura')).toBe(false);
  });
});
