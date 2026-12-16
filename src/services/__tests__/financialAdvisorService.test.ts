// Pruebas del asesor financiero (sección Análisis → Finanzas)
import { describe, it, expect } from 'vitest';
import { analyzeFinances, getAnalysisPeriod } from '../financialAdvisorService';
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
    people: [{ id: 'p1', name: 'Yo', monthlyIncome: 1000, healthPensionRate: 0.08, enabled: true }],
    billeteraItems: [{ id: 'b1', nombre: 'Banco', moneda: 'COP', saldo: 0 }, { id: 'b2', nombre: 'Nequi', moneda: 'COP', saldo: 0 }],
    portfolioItems: [{ id: 'pf1', nombre: 'CDT', moneda: 'COP', saldo: 0 }],
    housingExpenses: [{ id: 'h1', name: 'Arriendo', totalAmount: 300 }],
    obligations: [{ id: 'o1', name: 'Carro', totalAmount: 100, totalDebtBalance: 450 }],
    subscriptions: [
      { id: 's1', name: 'Netflix', totalPrice: 50, members: 1, billing: 'monthly' },
      { id: 's2', name: 'Prime', totalPrice: 120, members: 1, billing: 'yearly' },
    ],
    creditCards: [{ id: 'c1', name: 'Visa', creditLimit: 0, moneda: 'COP', payments: [],
      purchases: [{ id: 'p1', concept: 'TV', amount: 300, installments: 6, icon: 'tecnologia', date: new Date(2026, 2, 3).toISOString() }] }],
    expenseMovements: [
      mov({ type: 'income', amount: 2000, icon: 'pago', sourceAccountId: 'b1', date: new Date(2026, 2, 1).toISOString() }),
      mov({ type: 'income', amount: 100, icon: 'pago', sourceAccountId: 'pf1', sourceKind: 'portfolio', date: new Date(2026, 2, 1).toISOString() }),
      mov({ type: 'expense', name: 'Arriendo', amount: 300, icon: 'arriendo', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
      mov({ type: 'expense', amount: 100, icon: 'otros', destinationType: 'obligation', destinationId: 'o-o1', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
      mov({ type: 'expense', amount: 250, icon: 'otros', destinationType: 'card', sourceAccountId: 'b1', date: new Date(2026, 2, 3).toISOString() }),
      mov({ type: 'expense', name: 'Mercado', amount: 80, icon: 'mercado', sourceAccountId: 'b1', date: new Date(2026, 2, 5).toISOString() }),
      mov({ type: 'transfer', amount: 200, sourceAccountId: 'b1', sourceKind: 'billetera', destKind: 'portfolio', destinationId: 'pf1', date: new Date(2026, 2, 4).toISOString() }),
      mov({ type: 'transfer', amount: 70, sourceAccountId: 'b1', sourceKind: 'billetera', destKind: 'billetera', destinationId: 'b2', date: new Date(2026, 2, 4).toISOString() }),
      mov({ type: 'transfer', amount: 50, sourceAccountId: 'pf1', sourceKind: 'portfolio', destKind: 'billetera', destinationId: 'b1', date: new Date(2026, 2, 6).toISOString() }),
      mov({ type: 'expense', name: 'Mercado', amount: 280, icon: 'mercado', sourceAccountId: 'b1', date: new Date(2026, 1, 4).toISOString() }), // mes anterior
    ],
  } as unknown as Partial<AppFinanceData>);

  it('la base es el ingreso de "Yo" configurado en Ajustes', () => {
    const a = analyzeFinances(data, day20, 'actual');
    expect(a.ingresoBase).toBe(1000);
    expect(a.presupuesto.vivienda).toBe(300);
    expect(a.presupuesto.obligaciones).toBe(100);
    expect(a.presupuesto.total).toBe(a.presupuesto.vivienda + a.presupuesto.obligaciones + a.presupuesto.tarjetas);
    expect(a.presupuesto.pct).toBeCloseTo(a.presupuesto.total / 10);
  });

  it('ritmo: ingresos del mes contra gastos, con compras por su valor total y sin pagos a tarjeta ni transferencias', () => {
    const r = analyzeFinances(data, day20, 'actual').ritmo;
    expect(r.ingresos).toBe(2100);
    expect(r.gastos).toBe(780);              // 300 + 100 + 80 + 300 de la compra con tarjeta
    expect(r.gastosAcum).toHaveLength(20);
    expect(r.gastosAcum[19]).toBe(780);
    expect(r.promedioDiario).toBe(39);
    expect(r.proyeccion).toBe(39 * 31);
  });

  it('ahorro: todo lo que entra y sale del portafolio, incluidos los ingresos directos', () => {
    const h = analyzeFinances(data, day20, 'actual').ahorro;
    expect(h.aportes).toBe(300);             // 100 de ingreso + 200 de transferencia
    expect(h.retiros).toBe(50);
    expect(h.neto).toBe(250);
    expect(h.pct).toBe(25);
    expect(h.status).toBe('good');
    expect(h.cuentas).toEqual([{ name: 'CDT', neto: 250 }]);
  });

  it('deudas: pagos a obligaciones contra la cuota y proyección del saldo', () => {
    const d = analyzeFinances(data, day20, 'actual').deudas;
    expect(d.pagado).toBe(100);
    expect(d.cuota).toBe(100);
    expect(d.status).toBe('good');
    // 450 / 100 = 5 cuotas; la de marzo ya se pagó, así que van de abril a agosto
    expect(d.obligaciones[0]).toMatchObject({ name: 'Carro', saldo: 450, cuotasRestantes: 5, fin: 'ago 2026' });
  });

  it('suscripciones: equivalente mensual, solo informativo', () => {
    const s = analyzeFinances(data, day20, 'actual').suscripciones;
    expect(s.mensual).toBe(60);              // 50 + 120 / 12
    expect(s.pct).toBe(6);
    expect(s.anuales).toBe(1);
  });

  it('método 50/30/20 por defecto', () => {
    const m = analyzeFinances(data, day20, 'actual').metodo;
    expect(m.id).toBe('50/30/20');
    expect(m.grupos.map(g => [g.key, g.meta])).toEqual([['necesidades', 50], ['deseos', 30], ['ahorro', 20]]);
    expect(m.grupos[1].valor).toBe(80);      // solo el mercado: vivienda y obligaciones no son deseos
  });

  it('método personalizado y 30/30/30/10', () => {
    const c = analyzeFinances({ ...data, analysisMethod: 'custom', customBudgetSplit: { necesidades: 40, deseos: 30, ahorro: 30 } }, day20, 'actual');
    expect(c.metodo.grupos.map(g => g.meta)).toEqual([40, 30, 30]);
    expect(c.presupuesto.meta).toBe(40);
    expect(c.ahorro.meta).toBe(30);
    const q = analyzeFinances({ ...data, analysisMethod: '30/30/30/10' }, day20, 'actual');
    expect(q.presupuesto.meta).toBe(60);
    expect(q.metodo.grupos.find(g => g.key === 'metas')?.valor).toBe(250);
  });

  it('gastos compartidos: solo la parte de "Yo"', () => {
    const shared = {
      ...data,
      mode: 'shared',
      expenseSplitMethod: 'proportional',
      people: [...data.people, { id: 'p2', name: 'Otro', monthlyIncome: 1000, healthPensionRate: 0.08, enabled: true }],
    } as AppFinanceData;
    const a = analyzeFinances(shared, day20, 'actual');
    expect(a.ingresoBase).toBe(1000);
    expect(a.presupuesto.vivienda).toBe(150);
    expect(a.deudas.cuota).toBe(50);
  });

  it('mes anterior: el mes calendario completo y sin proyección', () => {
    const a = analyzeFinances(data, day20, 'anterior');
    expect(a.periodLabel).toBe('Febrero');
    expect(a.ritmo.gastos).toBe(280);
    expect(a.ritmo.promedioDiario).toBe(10); // 280 / 28 días
    expect(a.ritmo.proyeccion).toBeNull();
  });
});

describe('analyzeFinances: proyección de deudas', () => {
  it('la fecha de fin es la misma al mirar el mes anterior', () => {
    const data = make({
      people: [{ id: 'p1', name: 'Yo', monthlyIncome: 1000, healthPensionRate: 0.08, enabled: true }],
      billeteraItems: [{ id: 'b1', nombre: 'Banco', moneda: 'COP', saldo: 0 }],
      obligations: [{ id: 'o1', name: 'Carro', totalAmount: 100, totalDebtBalance: 300 }],
      expenseMovements: [
        mov({ type: 'expense', amount: 100, icon: 'otros', destinationType: 'obligation', destinationId: 'o1', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
      ],
    } as unknown as Partial<AppFinanceData>);
    const fin = (m: 'actual' | 'anterior') => analyzeFinances(data, now, m).deudas.obligaciones[0].fin;
    expect(fin('actual')).toBe('jun 2026'); // marzo pagado: abril, mayo y junio
    expect(fin('anterior')).toBe('jun 2026');
  });
});
