import { describe, it, expect } from 'vitest';
import { applyNewMovement, revertMovement, editMovement } from '../movementService';
import { calculateAllFinances, calculateCardPaymentDue } from '../financeCalculations';
import { AppFinanceData } from '../../models/finance';
import { initialFinanceData } from '../defaultData';

/** Datos base: cuentas COP y USD, portafolio, tarjeta con corte, deuda y obligación. */
const makeData = (): AppFinanceData => ({
  ...initialFinanceData,
  dolarRate: 4000,
  billeteraItems: [
    { id: 'acc-cop', nombre: 'Cuenta COP', moneda: 'COP', saldo: 1_000_000 },
    { id: 'acc-usd', nombre: 'Cuenta USD', moneda: 'USD', saldo: 500 }
  ],
  portfolioItems: [{ id: 'port-1', nombre: 'Inversión', moneda: 'COP', saldo: 2_000_000 }],
  deudaItems: [{ id: 'deuda-1', nombre: 'Préstamo', moneda: 'COP', monto: 100_000, tipo: 'por_pagar' }],
  obligations: [{ id: 'ob-1', name: 'Crédito', totalAmount: 50_000, totalDebtBalance: 300_000, moneda: 'COP' }],
  creditCards: [{
    id: 'cc-1', name: 'Visa', creditLimit: 5_000_000, moneda: 'COP',
    purchases: [{ id: 'p-1', concept: 'Compra', amount: 400_000 }],
    payments: [{ id: 'pay-old', amount: 100_000, date: '2026-10-01T00:00:00.000Z' }],
    billingCutoffAmount: 300_000, billingCutoffDate: '2026-10-15T00:00:00.000Z', cutoffBasePayments: 100_000
  }],
  expenseMovements: []
});

const t0 = new Date('2026-11-20T10:00:00.000Z');
const lastId = (d: AppFinanceData) => d.expenseMovements![0].id;
const bal = (d: AppFinanceData, id: string) =>
  [...d.billeteraItems, ...d.portfolioItems].find(a => a.id === id)!.saldo;

describe('movementService: crear y eliminar restaura el estado', () => {
  it('transferencia a Portafolio se revierte en ambas cuentas (punto 1)', () => {
    const base = makeData();
    const after = applyNewMovement(base, {
      type: 'transfer', name: 'Ahorro', amount: 200_000,
      sourceAccountId: 'billetera:acc-cop', destinationType: 'portfolio', destinationId: 'port-1'
    }, t0);
    expect(bal(after, 'acc-cop')).toBe(800_000);
    expect(bal(after, 'port-1')).toBe(2_200_000);
    const reverted = revertMovement(after, lastId(after));
    expect(bal(reverted, 'acc-cop')).toBe(1_000_000);
    expect(bal(reverted, 'port-1')).toBe(2_000_000);
  });

  it('transferencia USD→COP revierte el monto convertido (punto 2)', () => {
    const base = makeData();
    const after = applyNewMovement(base, {
      type: 'transfer', name: 'Cambio', amount: 100,
      sourceAccountId: 'billetera:acc-usd', destinationType: 'account', destinationId: 'acc-cop'
    }, t0);
    expect(bal(after, 'acc-usd')).toBe(400);
    expect(bal(after, 'acc-cop')).toBe(1_400_000);
    const reverted = revertMovement(after, lastId(after));
    expect(bal(reverted, 'acc-usd')).toBe(500);
    expect(bal(reverted, 'acc-cop')).toBe(1_000_000);
  });

  it('gasto mayor al saldo no genera dinero al eliminarse (punto 3)', () => {
    const base = makeData();
    const after = applyNewMovement(base, {
      type: 'expense', name: 'Grande', amount: 1_500_000, sourceAccountId: 'billetera:acc-cop'
    }, t0);
    expect(bal(after, 'acc-cop')).toBe(0);
    const reverted = revertMovement(after, lastId(after));
    expect(bal(reverted, 'acc-cop')).toBe(1_000_000);
  });

  it('abono a deuda mayor al saldo de la deuda se revierte exacto (punto 3)', () => {
    const base = makeData();
    const after = applyNewMovement(base, {
      type: 'expense', name: 'Pago deuda', amount: 150_000,
      sourceAccountId: 'billetera:acc-cop', destinationType: 'deuda', destinationId: 'deuda-1'
    }, t0);
    expect(after.deudaItems[0].monto).toBe(0);
    const reverted = revertMovement(after, lastId(after));
    expect(reverted.deudaItems[0].monto).toBe(100_000);
    expect(bal(reverted, 'acc-cop')).toBe(1_000_000);
  });

  it('pago a tarjeta elimina solo su abono y restaura el corte (punto 4)', () => {
    const base = makeData();
    const after = applyNewMovement(base, {
      type: 'expense', name: 'Pago Visa', amount: 300_000,
      sourceAccountId: 'billetera:acc-cop', destinationType: 'card', destinationId: 'cc-1'
    }, t0);
    const cardAfter = after.creditCards[0];
    expect(cardAfter.payments).toHaveLength(2);
    expect(cardAfter.billingCutoffAmount).toBeUndefined(); // el pago cubrió el corte
    const reverted = revertMovement(after, lastId(after));
    const card = reverted.creditCards[0];
    expect(card.payments).toEqual(base.creditCards[0].payments); // el abono antiguo queda intacto
    expect(card.billingCutoffAmount).toBe(300_000);
    expect(card.cutoffBasePayments).toBe(100_000);
  });

  it('movimiento desde cuenta USD queda registrado en USD (punto 6)', () => {
    const after = applyNewMovement(makeData(), {
      type: 'expense', name: 'Netflix', amount: 10, moneda: 'COP', sourceAccountId: 'billetera:acc-usd'
    }, t0);
    expect(after.expenseMovements![0].moneda).toBe('USD');
  });

  it('pago a tarjeta COP desde cuenta USD se abona convertido', () => {
    const after = applyNewMovement(makeData(), {
      type: 'expense', name: 'Pago', amount: 25,
      sourceAccountId: 'billetera:acc-usd', destinationType: 'card', destinationId: 'cc-1'
    }, t0);
    expect(after.creditCards[0].payments![0].amount).toBe(100_000);
  });

  it('registro antiguo (sin trazabilidad) hacia Portafolio también se revierte', () => {
    const base = makeData();
    const legacy: AppFinanceData = {
      ...base,
      billeteraItems: base.billeteraItems.map(b => (b.id === 'acc-cop' ? { ...b, saldo: 800_000 } : b)),
      portfolioItems: [{ ...base.portfolioItems[0], saldo: 2_200_000 }],
      expenseMovements: [{
        id: 'mov-legacy', type: 'transfer', name: 'Ahorro', amount: 200_000, moneda: 'COP',
        sourceAccountId: 'billetera:acc-cop', sourceAccountName: 'Cuenta COP',
        destinationType: 'portfolio', destinationId: 'port-1', destinationName: 'Inversión',
        date: '2026-11-01T00:00:00.000Z'
      }]
    };
    const reverted = revertMovement(legacy, 'mov-legacy');
    expect(bal(reverted, 'acc-cop')).toBe(1_000_000);
    expect(bal(reverted, 'port-1')).toBe(2_000_000);
  });
});

describe('movementService: pagos a compras en cuotas', () => {
  const withInstallments = (): AppFinanceData => ({
    ...makeData(),
    creditCards: [{
      id: 'cc-1', name: 'Visa', creditLimit: 5_000_000, moneda: 'COP',
      purchases: [
        { id: 'p-tv', concept: 'TV', amount: 1_200_000, installments: 12, date: '2026-09-01T00:00:00.000Z' },
        { id: 'p-nev', concept: 'Nevera', amount: 2_400_000, installments: 12, date: '2026-11-10T00:00:00.000Z' }
      ],
      payments: []
    }]
  });

  it('un pago desde Registro abona una cuota a cada compra y no cambia la cuota mensual', () => {
    const after = applyNewMovement(withInstallments(), {
      type: 'expense', name: 'Pago Visa', amount: 300_000,
      sourceAccountId: 'billetera:acc-cop', destinationType: 'card', destinationId: 'cc-1'
    }, t0);
    const [tv, nev] = after.creditCards[0].purchases;
    expect(tv.paidAmount).toBe(100_000);
    expect(nev.paidAmount).toBe(200_000);
    expect(calculateCardPaymentDue(after.creditCards[0])).toBe(300_000);
  });

  it('eliminar el pago revierte el avance de cuotas', () => {
    const after = applyNewMovement(withInstallments(), {
      type: 'expense', name: 'Pago Visa', amount: 300_000,
      sourceAccountId: 'billetera:acc-cop', destinationType: 'card', destinationId: 'cc-1'
    }, t0);
    const reverted = revertMovement(after, lastId(after));
    expect(reverted.creditCards[0].purchases.every(p => (p.paidAmount || 0) === 0)).toBe(true);
    expect(reverted.creditCards[0].payments).toEqual([]);
  });
  // Corte hecho con la tarjeta en cuotas: saldo facturado 3.600.000, pago mínimo 300.000
  const conCorte = (): AppFinanceData => {
    const d = withInstallments();
    const c = d.creditCards[0];
    return { ...d, creditCards: [{ ...c, billingCutoffAmount: 3_600_000, billingCutoffDate: '2026-11-15T00:00:00.000Z', cutoffBasePayments: 0, billingCutoffDue: calculateCardPaymentDue(c) }] };
  };
  const pagar = (d: AppFinanceData, amount: number) => applyNewMovement(d, {
    type: 'expense', name: 'Pago Visa', amount,
    sourceAccountId: 'billetera:acc-cop', destinationType: 'card', destinationId: 'cc-1'
  }, t0);

  it('pagar el mínimo cierra el corte y eliminar el pago lo restaura', () => {
    const after = pagar(conCorte(), 300_000);
    expect(after.creditCards[0].billingCutoffAmount).toBeUndefined();
    expect(after.creditCards[0].billingCutoffDue).toBeUndefined();
    const reverted = revertMovement(after, lastId(after));
    expect(reverted.creditCards[0]).toMatchObject({ billingCutoffAmount: 3_600_000, billingCutoffDue: 300_000 });
  });

  it('el mínimo pagado en dos partes también cierra el corte', () => {
    const uno = pagar(conCorte(), 150_000);
    expect(uno.creditCards[0].billingCutoffAmount).toBe(3_600_000);
    const dos = pagar(uno, 150_000);
    expect(dos.creditCards[0].billingCutoffAmount).toBeUndefined();
  });

  it('corte hecho antes de guardar el mínimo: se cierra al cubrir el pago del mes', () => {
    const d = conCorte();
    d.creditCards[0] = { ...d.creditCards[0], billingCutoffDue: undefined };
    expect(pagar(d, 300_000).creditCards[0].billingCutoffAmount).toBeUndefined();
    expect(pagar(d, 200_000).creditCards[0].billingCutoffAmount).toBe(3_600_000);
  });
});

describe('calculateAllFinances: conversión a moneda base (punto 5)', () => {
  it('suma gastos en USD convertidos a COP', () => {
    const data: AppFinanceData = {
      ...initialFinanceData,
      dolarRate: 4000,
      housingExpenses: [
        { id: 'h1', name: 'Arriendo', totalAmount: 1_000_000, moneda: 'COP', isShared: false },
        { id: 'h2', name: 'Hosting', totalAmount: 10, moneda: 'USD', isShared: false }
      ]
    };
    const s = calculateAllFinances(data);
    expect(s.presupuesto.m4_vivienda).toBe(1_040_000);
  });
});

describe('movementService: editar un registro', () => {
  const gasto = (d: AppFinanceData, amount: number) => applyNewMovement(d, {
    type: 'expense', name: 'Mercado', amount, icon: 'mercado', sourceAccountId: 'billetera:acc-cop'
  }, t0);

  it('subir el monto toma la diferencia del origen; bajarlo la devuelve', () => {
    const after = gasto(makeData(), 100_000);
    const id = lastId(after);
    const mas = editMovement(after, id, { name: 'Supermercado', icon: 'compras', amount: 150_000 });
    expect(bal(mas, 'acc-cop')).toBe(850_000);
    const menos = editMovement(mas, id, { name: 'Supermercado', icon: 'compras', amount: 40_000 });
    expect(bal(menos, 'acc-cop')).toBe(960_000);
    const m = menos.expenseMovements![0];
    expect(m).toMatchObject({ id, name: 'Supermercado', icon: 'compras', amount: 40_000, date: t0.toISOString() });
    expect(menos.expenseMovements).toHaveLength(1);
  });

  it('conserva la posición del registro en la lista', () => {
    const uno = gasto(makeData(), 10_000);
    const dos = applyNewMovement(uno, { type: 'expense', name: 'Otro', amount: 5_000, sourceAccountId: 'billetera:acc-cop' }, new Date('2026-11-21T10:00:00.000Z'));
    const idViejo = dos.expenseMovements![1].id;
    const editado = editMovement(dos, idViejo, { name: 'Mercado', amount: 20_000 });
    expect(editado.expenseMovements!.map(m => m.id)).toEqual(dos.expenseMovements!.map(m => m.id));
    expect(bal(editado, 'acc-cop')).toBe(975_000);
  });

  it('ajusta el destino: abono a deuda y transferencia', () => {
    const abono = applyNewMovement(makeData(), {
      type: 'expense', name: 'Abono', amount: 50_000, sourceAccountId: 'billetera:acc-cop', destinationType: 'deuda', destinationId: 'deuda-1'
    }, t0);
    const abonoEd = editMovement(abono, lastId(abono), { name: 'Abono', amount: 30_000 });
    expect(abonoEd.deudaItems[0].monto).toBe(70_000);
    expect(bal(abonoEd, 'acc-cop')).toBe(970_000);

    const tr = applyNewMovement(makeData(), {
      type: 'transfer', name: 'Ahorro', amount: 200_000, sourceAccountId: 'billetera:acc-cop', destinationType: 'portfolio', destinationId: 'port-1'
    }, t0);
    const trEd = editMovement(tr, lastId(tr), { name: 'Ahorro', amount: 100_000 });
    expect(bal(trEd, 'acc-cop')).toBe(900_000);
    expect(bal(trEd, 'port-1')).toBe(2_100_000);
  });

  it('un pago a tarjeta editado deja un solo abono con el monto nuevo', () => {
    const pago = applyNewMovement(makeData(), {
      type: 'expense', name: 'Pago Visa', amount: 100_000, sourceAccountId: 'billetera:acc-cop', destinationType: 'card', destinationId: 'cc-1', destinationName: 'Visa'
    }, t0);
    const ed = editMovement(pago, lastId(pago), { name: 'Pago Visa', amount: 80_000 });
    const pays = ed.creditCards[0].payments!;
    expect(pays.map(p => p.amount)).toEqual([80_000, 100_000]);
    expect(bal(ed, 'acc-cop')).toBe(920_000);
  });

  it('un ingreso editado ajusta la cuenta que lo recibió', () => {
    const ing = applyNewMovement(makeData(), { type: 'income', name: 'Sueldo', amount: 300_000, sourceAccountId: 'billetera:acc-cop' }, t0);
    const ed = editMovement(ing, lastId(ing), { name: 'Sueldo', amount: 350_000 });
    expect(bal(ed, 'acc-cop')).toBe(1_350_000);
  });
});
