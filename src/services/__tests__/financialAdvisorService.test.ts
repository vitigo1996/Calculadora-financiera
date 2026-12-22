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
    people: [{ id: 'p1', name: 'Principal', monthlyIncome: 1000, healthPensionRate: 0.08, enabled: true }],
    billeteraItems: [{ id: 'b1', nombre: 'Banco', moneda: 'COP', saldo: 0 }, { id: 'b2', nombre: 'Nequi', moneda: 'COP', saldo: 0 }],
    portfolioItems: [{ id: 'pf1', nombre: 'CDT', moneda: 'COP', saldo: 0 }],
    housingExpenses: [{ id: 'h1', name: 'Arriendo', totalAmount: 300 }],
    obligations: [{ id: 'o1', name: 'Carro', totalAmount: 100, totalDebtBalance: 450 }],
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

  it('presupuesto 50/30/20: cada grupo frente a los ingresos registrados del mes', () => {
    const a = analyzeFinances(data, day20, 'actual');
    const p = a.presupuesto;
    expect(a.ingresoBase).toBe(2100);                   // ingresos registrados, no el configurado
    expect(p.secciones.fijos.monto).toBe(400);          // arriendo (vivienda) + pago a la obligación
    expect(p.secciones.variables.monto).toBe(380);      // 80 + 300 de la compra con tarjeta
    expect(p.secciones.ahorro.monto).toBe(250);         // lo que quedó en el portafolio
    expect(p.total).toBe(1030);                         // sin el pago de tarjeta ni transferencias
    expect(p.secciones.fijos.pct).toBeCloseTo((400 / 2100) * 100);
    expect([p.secciones.fijos.meta, p.secciones.variables.meta, p.secciones.ahorro.meta]).toEqual([50, 30, 20]);
    expect(p.secciones.fijos.status).toBe('good');      // 19 % ≤ 50 %
    expect(p.secciones.variables.status).toBe('good');  // 18 % ≤ 30 %
    expect(p.secciones.ahorro.status).toBe('warn');     // 11,9 %: más de la mitad de la meta del 20 %
  });

  it('presupuesto: un grupo que pasa su parte queda en rojo', () => {
    const p = analyzeFinances({ ...data, expenseMovements: [
      mov({ type: 'income', amount: 1000, icon: 'pago', sourceAccountId: 'b1', date: new Date(2026, 2, 1).toISOString() }),
      mov({ type: 'expense', name: 'Mercado', amount: 400, icon: 'mercado', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
    ], creditCards: [] } as unknown as AppFinanceData, day20, 'actual').presupuesto;
    expect(p.secciones.variables.pct).toBe(40);
    expect(p.secciones.variables.status).toBe('bad');
  });

  it('presupuesto sin gastos: porcentajes en cero', () => {
    const p = analyzeFinances({ ...data, expenseMovements: [], creditCards: [] } as AppFinanceData, day20, 'actual').presupuesto;
    expect(p.total).toBe(0);
    expect(p.secciones.variables.pct).toBe(0);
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
    expect(h.pct).toBeCloseTo((250 / 2100) * 100); // frente a los ingresos registrados del mes
    expect(h.status).toBe('warn');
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
    expect(d.items[0]).toMatchObject({ name: 'Banco', saldo: 450, pagadoMes: 100, cuotasRestantes: 5, fin: 'ago 2026' });
    // Juan: sin abono en marzo → sin proyección
    expect(d.items[1]).toMatchObject({ pagadoMes: 0, cuotasRestantes: null, fin: null });
    expect(d.items[2].cuotasRestantes).toBe(0);
    // En el mes anterior, Juan sí quedó pagada
    const ant = analyzeFinances(conDeudas, day20, 'anterior').deudas.items;
    expect(ant.map(i => i.pagada)).toEqual([false, true, false]);
    // Al ritmo de febrero (50), Juan termina en 2 meses desde marzo
    expect(ant[1]).toMatchObject({ pagadoMes: 50, cuotasRestantes: 2, fin: 'abr 2026' });
  });

  it('ahorro: meta del 20 % de los ingresos del mes', () => {
    expect(analyzeFinances(data, day20, 'actual').ahorro.meta).toBe(20);
  });

  it('gastos compartidos: el presupuesto cuenta el valor registrado y la base son los ingresos registrados', () => {
    const shared = {
      ...data,
      mode: 'shared',
      expenseSplitMethod: 'proportional',
      people: [...data.people, { id: 'p2', name: 'Otro', monthlyIncome: 1000, healthPensionRate: 0.08, enabled: true }],
    } as AppFinanceData;
    const a = analyzeFinances(shared, day20, 'actual');
    expect(a.ingresoBase).toBe(2100);
    expect(a.presupuesto.secciones.fijos.monto).toBe(400);
  });

  it('presupuesto real: vivienda y obligaciones por nombre y deudas a gastos fijos; el resto a gastos variables', () => {
    const real = {
      ...data,
      housingExpenses: [{ id: 'h1', name: 'Arriendo', totalAmount: 300 }, { id: 'h2', name: 'Luz', totalAmount: 90 }],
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
        mov({ type: 'expense', name: 'Carro', amount: 100, icon: 'otros', sourceAccountId: 'b1', date: new Date(2026, 2, 6).toISOString() }), // coincide con Obligaciones
      ],
    } as unknown as AppFinanceData;
    const p = analyzeFinances(real, day20, 'actual').presupuesto;
    expect(p.secciones.fijos.monto).toBe(300 + 120 + 100 + 60);        // 'Pago luz' contiene el nombre 'Luz'
    expect(p.secciones.variables.monto).toBe(300 + 40 + 80 + 15);      // sin el pago de tarjeta
    expect(p.total).toBe(580 + 435);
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
  it('la fecha de fin usa el abono del mes que se mira', () => {
    const data = make({
      people: [{ id: 'p1', name: 'Principal', monthlyIncome: 1000, healthPensionRate: 0.08, enabled: true }],
      billeteraItems: [{ id: 'b1', nombre: 'Banco', moneda: 'COP', saldo: 0 }],
      deudaItems: [{ id: 'd1', nombre: 'Carro', monto: 300, moneda: 'COP', tipo: 'por_pagar' }],
      expenseMovements: [
        mov({ type: 'expense', amount: 100, icon: 'otros', destinationType: 'deuda', destinationId: 'd1', sourceAccountId: 'b1', date: new Date(2026, 2, 2).toISOString() }),
      ],
    } as unknown as Partial<AppFinanceData>);
    const fin = (m: 'actual' | 'anterior') => analyzeFinances(data, now, m).deudas.items[0].fin;
    expect(fin('actual')).toBe('jun 2026'); // marzo abonado: abril, mayo y junio
    expect(fin('anterior')).toBeNull();     // febrero sin abono: sin proyección
  });
});

describe('analyzeFinances: movimiento del ahorro y portafolio por tipo', () => {
  it('separa aportes, rendimientos y pérdidas (todo lo que sale de un activo)', () => {
    const d = (dia: number) => new Date(2026, 2, dia).toISOString();
    const data = make({
      billeteraItems: [{ id: 'b1', nombre: 'Banco', saldo: 0, moneda: 'COP' }],
      portfolioItems: [{ id: 'p1', nombre: 'CDT', saldo: 0, moneda: 'COP' }],
      expenseMovements: [
        mov({ type: 'transfer', amount: 500, sourceAccountId: 'b1', destinationType: 'portfolio', destinationId: 'p1', date: d(2) }),
        mov({ type: 'transfer', amount: 100, sourceAccountId: 'p1', destinationType: 'account', destinationId: 'b1', date: d(3) }),
        mov({ type: 'income', amount: 20, sourceAccountId: 'p1', date: d(4) }),
        mov({ type: 'expense', amount: 5, sourceAccountId: 'p1', date: d(5) }),
      ],
    } as unknown as Partial<AppFinanceData>);
    const h = analyzeFinances(data, now).ahorro;
    expect([h.entradas, h.rendimientos, h.perdidas, h.neto]).toEqual([500, 20, 105, 415]);
  });

  it('suma el portafolio por tipo (sin tipo = ahorro) y mide el fondo de emergencia contra el presupuesto', () => {
    const data = make({
      housingExpenses: [{ id: 'h1', name: 'Arriendo', totalAmount: 1000, paymentDay: 5 }],
      portfolioItems: [
        { id: 'p1', nombre: 'Cuenta', saldo: 300, moneda: 'COP' },
        { id: 'p2', nombre: 'Fondo', saldo: 3000, moneda: 'COP', tipo: 'emergencia' },
        { id: 'p3', nombre: 'Acciones', saldo: 700, moneda: 'COP', tipo: 'inversion' },
      ],
    } as unknown as Partial<AppFinanceData>);
    const p = analyzeFinances(data, now).portafolio;
    expect(p.porTipo).toEqual({ ahorro: 300, inversion: 700, emergencia: 3000 });
    expect(p.total).toBe(4000);
    expect(p.presupuestoMensual).toBe(1000);
    expect(p.mesesCubiertos).toBe(3);
  });
});

describe('analyzeFinances: factores adicionales', () => {
  const d = (mes: number, dia: number) => new Date(2026, mes, dia, 10).toISOString();
  const base = () => make({
    billeteraItems: [{ id: 'b1', nombre: 'Banco', saldo: 1000, moneda: 'COP' }],
    portfolioItems: [
      { id: 'f1', nombre: 'Fondo', saldo: 0, moneda: 'COP', tipo: 'emergencia' },
      { id: 'i1', nombre: 'Acciones', saldo: 0, moneda: 'COP', tipo: 'inversion' },
    ],
    housingExpenses: [
      { id: 'h1', name: 'Arriendo', totalAmount: 500, paymentDay: 5 },
      { id: 'h2', name: 'Agua', totalAmount: 50, paymentDay: 8 },
      { id: 'h3', name: 'Internet', totalAmount: 80, paymentDay: 25 },
    ],
    deudaItems: [
      { id: 'd1', nombre: 'Banco', monto: 1000, moneda: 'COP', tipo: 'por_pagar' },
      { id: 'd2', nombre: 'Tío', monto: 100, moneda: 'COP', tipo: 'por_pagar' },
      { id: 'd3', nombre: 'Ana', monto: 70, moneda: 'COP', tipo: 'por_cobrar' },
    ],
    expenseMovements: [
      mov({ type: 'income', amount: 2000, sourceAccountId: 'b1', date: d(2, 1) }),
      mov({ type: 'expense', name: 'Arriendo', amount: 500, sourceAccountId: 'b1', date: d(2, 5) }),
      mov({ type: 'transfer', amount: 30, sourceAccountId: 'f1', destinationType: 'account', destinationId: 'b1', date: d(2, 6) }),
      mov({ type: 'expense', amount: 10, sourceAccountId: 'i1', date: d(2, 6) }),
      ...[2, 3, 4, 6, 7].map(dia => mov({ type: 'expense', name: 'Café', icon: 'bebidas', amount: 8, sourceAccountId: 'b1', date: d(2, dia) })),
      mov({ type: 'expense', amount: 40, destinationType: 'deuda', destinationId: 'd-d1', sourceAccountId: 'b1', date: d(0, 10) }),
      mov({ type: 'transfer', amount: 100, sourceAccountId: 'b1', destinationType: 'portfolio', destinationId: 'f1', date: d(1, 3) }),
      mov({ type: 'expense', amount: 200, icon: 'mercado', sourceAccountId: 'b1', date: d(1, 3) }),
    ],
  } as unknown as Partial<AppFinanceData>);

  it('pagos fijos sin registrar: vencidos y próximos', () => {
    const p = analyzeFinances(base(), now).presupuesto.pendientes;
    expect(p.map(x => [x.name, x.vencido])).toEqual([['Agua', true], ['Internet', false]]);
  });

  it('pérdidas por tipo de activo y comparación con el mes anterior', () => {
    const a = analyzeFinances(base(), now);
    expect(a.ahorro.perdidasPorTipo).toEqual({ ahorro: 0, inversion: 10, emergencia: 30 });
    expect(a.anterior.label).toBe('Febrero');
    expect(a.anterior.ahorroNeto).toBe(100);
    expect(a.anterior.categorias.mercado).toBe(200);
    expect(a.cuentas).toBe(1000);
  });

  it('gastos hormiga y meses sin abono', () => {
    const a = analyzeFinances(base(), now);
    expect(a.gastosDetalle.hormiga).toMatchObject({ id: 'bebidas', cantidad: 5, total: 40 });
    const banco = a.deudas.items.find(i => i.name === 'Banco')!;
    expect(banco.mesesSinAbono).toBe(2); // último abono en enero
    expect(a.deudas.items.find(i => i.name === 'Tío')!.mesesSinAbono).toBeNull();
    expect(a.deudas.porCobrar).toEqual({ total: 70, cantidad: 1 });
  });

  it('racha de ahorro: meses seguidos con ahorro positivo', () => {
    const data = base();
    data.expenseMovements = [
      mov({ type: 'transfer', amount: 50, sourceAccountId: 'b1', destinationType: 'portfolio', destinationId: 'f1', date: d(2, 2) }),
      mov({ type: 'transfer', amount: 50, sourceAccountId: 'b1', destinationType: 'portfolio', destinationId: 'f1', date: d(1, 2) }),
      mov({ type: 'transfer', amount: 50, sourceAccountId: 'b1', destinationType: 'portfolio', destinationId: 'f1', date: d(0, 2) }),
    ] as AppFinanceData['expenseMovements'];
    expect(analyzeFinances(data, now).ahorro.racha).toBe(3);
  });
});
