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
    const p = analyzeFinances(data, day20, 'actual').presupuesto;
    expect(p.secciones.vivienda).toEqual({ monto: 300, pct: 30 });
    expect(p.secciones.obligaciones).toEqual({ monto: 100, pct: 10 });
    expect(p.total).toBe(300 + 100 + p.secciones.tarjetas.monto);
    expect(p.pct).toBeCloseTo(p.total / 10);
  });

  it('presupuesto 50/30/20: vivienda y obligaciones son gastos fijos; tarjetas, gastos variables', () => {
    const p = analyzeFinances(data, day20, 'actual').presupuesto;
    expect(p.grupos.map(g => [g.label, g.secciones, g.meta])).toEqual([
      ['Gastos fijos', ['vivienda', 'obligaciones'], 50],
      ['Gastos variables', ['tarjetas'], 30],
    ]);
    expect(p.grupos[0].pct).toBe(40);
    expect(p.grupos[0].status).toBe('good');
    expect(p.meta).toBe(80);
  });

  it('presupuesto: el estado general es el peor de los grupos', () => {
    const extra = mov({ type: 'expense', name: 'Arriendo', amount: 300, icon: 'arriendo', sourceAccountId: 'b1', date: new Date(2026, 2, 9).toISOString() });
    const p = analyzeFinances({ ...data, expenseMovements: [...(data.expenseMovements || []), extra] } as AppFinanceData, day20, 'actual').presupuesto;
    expect(p.grupos[0].pct).toBe(70);
    expect(p.grupos[0].status).toBe('bad');
    expect(p.status).toBe('bad');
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
    expect(h.neto).toBe(250);                // 100 de ingreso + 200 de transferencia − 50 de retiro
    expect(h.pct).toBe(25);
    expect(h.status).toBe('good');
    expect(h.cuentas).toEqual([{ name: 'CDT', neto: 250 }]);
  });

  it('deudas: pagadas si tienen un gasto con destino a ellas en el mes', () => {
    const conDeudas = {
      ...data,
      deudaItems: [
        { id: 'd1', nombre: 'Banco', monto: 450, moneda: 'COP', tipo: 'por_pagar' },
        { id: 'd2', nombre: 'Juan', monto: 100, moneda: 'COP', tipo: 'por_pagar' },
        { id: 'd3', nombre: 'Tío', monto: 0, moneda: 'COP', tipo: 'por_pagar' },
        { id: 'd4', nombre: 'Me deben', monto: 900, moneda: 'COP', tipo: 'por_cobrar' },
      ],
      expenseMovements: [
        ...(data.expenseMovements || []),
        mov({ type: 'expense', amount: 100, icon: 'otros', destinationType: 'deuda', destinationId: 'd1', sourceAccountId: 'b1', date: new Date(2026, 2, 7).toISOString() }),
        mov({ type: 'expense', amount: 10, icon: 'otros', destinationType: 'deuda', destinationId: 'd-d3', sourceAccountId: 'b1', date: new Date(2026, 2, 8).toISOString() }),
        mov({ type: 'expense', amount: 50, icon: 'otros', destinationType: 'deuda', destinationId: 'd2', sourceAccountId: 'b1', date: new Date(2026, 1, 8).toISOString() }), // mes anterior
      ],
    } as AppFinanceData;
    const d = analyzeFinances(conDeudas, day20, 'actual').deudas;
    expect(d.total).toBe(3);                 // solo las por pagar
    expect(d.pagadas).toBe(2);               // Banco y Tío (un abono parcial basta)
    expect(d.pct).toBeCloseTo(66.67, 1);
    expect(d.items.map(i => i.pagada)).toEqual([true, false, true]);
    // 450 / 100 abonados en marzo = 5 meses: de abril a agosto
    expect(d.items[0]).toMatchObject({ name: 'Banco', saldo: 450, pagadoMes: 100, abono: 100, cuotasRestantes: 5, fin: 'ago 2026' });
    // Juan: último abono en febrero (50) → 2 meses desde marzo
    expect(d.items[1]).toMatchObject({ pagadoMes: 0, abono: 50, cuotasRestantes: 2, fin: 'abr 2026' });
    expect(d.items[2].cuotasRestantes).toBe(0);
    // En el mes anterior, Juan sí quedó pagada
    expect(analyzeFinances(conDeudas, day20, 'anterior').deudas.items.map(i => i.pagada)).toEqual([false, true, false]);
  });

  it('suscripciones: equivalente mensual y salud según el límite de gastos variables', () => {
    const s = analyzeFinances(data, day20, 'actual').suscripciones;
    expect(s.mensual).toBe(60);              // 50 + 120 / 12
    expect(s.pct).toBe(6);
    expect([s.sano, s.moderado]).toEqual([5, 10]); // 30 % de gastos variables ÷ 6 y ÷ 3
    expect(s.status).toBe('warn');
  });

  it('método personalizado y 30/30/30/10', () => {
    const c = analyzeFinances({ ...data, analysisMethod: 'custom', customBudgetSplit: { necesidades: 40, deseos: 30, ahorro: 30 } }, day20, 'actual');
    expect(c.metodo.id).toBe('custom');
    expect(c.presupuesto.grupos.map(g => g.meta)).toEqual([40, 30]);
    expect(c.ahorro.meta).toBe(30);
    const q = analyzeFinances({ ...data, analysisMethod: '30/30/30/10' }, day20, 'actual');
    expect(q.presupuesto.grupos.map(g => [g.label, g.meta])).toEqual([['Necesidades', 30], ['Gastos fijos', 30], ['Gastos variables', 10]]);
    expect(q.ahorro.meta).toBe(30);
    expect(q.suscripciones.moderado).toBeCloseTo(10 / 3);
  });

  it('gastos compartidos: el presupuesto cuenta el valor registrado y la base es el ingreso de "Yo"', () => {
    const shared = {
      ...data,
      mode: 'shared',
      expenseSplitMethod: 'proportional',
      people: [...data.people, { id: 'p2', name: 'Otro', monthlyIncome: 1000, healthPensionRate: 0.08, enabled: true }],
    } as AppFinanceData;
    const a = analyzeFinances(shared, day20, 'actual');
    expect(a.ingresoBase).toBe(1000);
    expect(a.presupuesto.secciones.vivienda.monto).toBe(300);
    expect(a.presupuesto.secciones.obligaciones.monto).toBe(100);
  });

  it('presupuesto real: vivienda por nombre o categoría, deudas a obligaciones y el resto a gastos variables', () => {
    const real = {
      ...data,
      housingExpenses: [{ id: 'h1', name: 'Arriendo', totalAmount: 300 }, { id: 'h2', name: 'Luz', totalAmount: 90, icon: 'servicios' }],
      creditCards: [{ id: 'c1', name: 'Visa', creditLimit: 0, moneda: 'COP', payments: [], purchases: [
        { id: 'p1', concept: 'TV', amount: 300, icon: 'tecnologia', date: new Date(2026, 2, 3).toISOString() },
        { id: 'p2', concept: 'Pago luz', amount: 60, icon: 'servicios', date: new Date(2026, 2, 4).toISOString() },
      ] }],
      expenseMovements: [
        mov({ type: 'expense', name: ' arriendo ', amount: 300, icon: 'otros', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
        mov({ type: 'expense', name: 'Agua', amount: 40, icon: 'servicios', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
        mov({ type: 'expense', name: 'Abono', amount: 120, icon: 'otros', destinationType: 'deuda', destinationId: 'd1', sourceAccountId: 'b1', date: new Date(2026, 2, 3).toISOString() }),
        mov({ type: 'expense', name: 'Pago Visa', amount: 250, icon: 'otros', destinationType: 'card', sourceAccountId: 'b1', date: new Date(2026, 2, 3).toISOString() }),
        mov({ type: 'expense', name: 'Mercado', amount: 80, icon: 'mercado', sourceAccountId: 'b1', date: new Date(2026, 2, 5).toISOString() }),
        mov({ type: 'expense', name: 'Otros', amount: 15, icon: 'otros', sourceAccountId: 'b1', date: new Date(2026, 2, 5).toISOString() }),
      ],
    } as unknown as AppFinanceData;
    const p = analyzeFinances(real, day20, 'actual').presupuesto;
    expect(p.secciones.vivienda.monto).toBe(300 + 40 + 60);
    expect(p.secciones.obligaciones.monto).toBe(120);
    expect(p.secciones.tarjetas.monto).toBe(300 + 80 + 15);  // sin el pago de tarjeta
    expect(p.total).toBe(400 + 120 + 395);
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
      deudaItems: [{ id: 'd1', nombre: 'Carro', monto: 300, moneda: 'COP', tipo: 'por_pagar' }],
      expenseMovements: [
        mov({ type: 'expense', amount: 100, icon: 'otros', destinationType: 'deuda', destinationId: 'd1', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
      ],
    } as unknown as Partial<AppFinanceData>);
    const fin = (m: 'actual' | 'anterior') => analyzeFinances(data, now, m).deudas.items[0].fin;
    expect(fin('actual')).toBe('jun 2026'); // marzo abonado: abril, mayo y junio
    expect(fin('anterior')).toBe('jun 2026');
  });
});
