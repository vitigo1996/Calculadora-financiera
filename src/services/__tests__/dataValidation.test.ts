import { describe, it, expect } from 'vitest';
import { parseBackupText, validateFinanceData } from '../dataValidation';
import { generateId } from '../idService';
import { parsePurchaseDate, cardLabel } from '../financeCalculations';
import { initialFinanceData } from '../defaultData';

describe('dataValidation: importación de respaldos (punto 9)', () => {
  it('acepta un respaldo válido y completa colecciones faltantes', () => {
    const r = validateFinanceData({
      mode: 'single',
      dolarRate: 4000,
      billeteraItems: [{ id: 'acc-1', nombre: 'Nu', moneda: 'COP', saldo: '1500' }]
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.billeteraItems[0].saldo).toBe(1500); // cadena numérica normalizada
    expect(r.data.creditCards).toEqual([]);
    expect(r.data.people.length).toBeGreaterThan(0);
  });

  it('acepta el estado inicial exportado tal cual', () => {
    const r = parseBackupText(JSON.stringify(initialFinanceData));
    expect(r.ok).toBe(true);
  });

  it('quita los campos del método de análisis, que ya no existe', () => {
    const r = validateFinanceData({ mode: 'single', dolarRate: 4000, analysisMethod: '50/30/20', customBudgetSplit: { necesidades: 50, deseos: 30, ahorro: 20 } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect('analysisMethod' in r.data).toBe(false);
    expect('customBudgetSplit' in r.data).toBe(false);
  });

  it('renombra al aportante "Yo" como "Principal"', () => {
    const r = validateFinanceData({
      mode: 'single', dolarRate: 4000,
      people: [{ id: 'p1', name: 'Yo', monthlyIncome: 100 }, { id: 'p2', name: 'Ana', monthlyIncome: 50 }],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.people.map(p => p.name)).toEqual(['Principal', 'Ana']);
  });

  it('rechaza JSON mal formado', () => {
    const r = parseBackupText('{ esto no es json');
    expect(r.ok).toBe(false);
  });

  it('rechaza un archivo que no es un respaldo de la app', () => {
    const r = validateFinanceData({ foo: 1 });
    expect(r.ok).toBe(false);
  });

  it('rechaza una colección que no es lista', () => {
    const r = validateFinanceData({ billeteraItems: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('Billetera');
  });

  it('rechaza registros sin id o con montos no numéricos', () => {
    expect(validateFinanceData({ billeteraItems: [{ nombre: 'A', saldo: 1 }] }).ok).toBe(false);
    expect(validateFinanceData({ billeteraItems: [{ id: 'a', nombre: 'A', saldo: 'abc' }] }).ok).toBe(false);
  });

  it('rechaza compras de tarjeta con monto inválido', () => {
    const r = validateFinanceData({
      creditCards: [{ id: 'cc', name: 'Visa', creditLimit: 1, purchases: [{ id: 'p', amount: 'x' }] }]
    });
    expect(r.ok).toBe(false);
  });

  it('corrige tasa del dólar inválida con advertencia', () => {
    const r = validateFinanceData({ mode: 'single', dolarRate: -5 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.dolarRate).toBe(initialFinanceData.dolarRate);
      expect(r.warnings.length).toBe(1);
    }
  });
});

describe('idService', () => {
  it('genera ids distintos en el mismo milisegundo', () => {
    const ids = new Set(Array.from({ length: 50 }, () => generateId('p', 1727500000000)));
    expect(ids.size).toBe(50);
  });

  it('conserva el timestamp para fechar registros sin fecha', () => {
    const d = parsePurchaseDate(undefined, generateId('p', 1727500000000));
    expect(d?.getTime()).toBe(1727500000000);
  });
});

describe('dataValidation: campos retirados', () => {
  const raw = {
    ...initialFinanceData,
    expenseSplitMethod: 'equal_remaining',
    portfolioExtras: { nuEmergenciaCOP: 1, comfamaCasaCOP: 2, bancolombiaAhorroCOP: 3 },
    people: [{ id: 'p-1', name: 'Principal', monthlyIncome: 100, healthPensionRate: 0.08, enabled: true }],
    billeteraItems: [{ id: 'b1', nombre: 'Banco', moneda: 'COP', saldo: 10, icon: 'banco' }],
    portfolioItems: [{ id: 'f1', nombre: 'CDT', moneda: 'COP', saldo: 10, icon: 'x', color: '#000' }],
    housingExpenses: [{ id: 'h1', name: 'Arriendo', totalAmount: 50, referenceCode: 'R1', icon: 'arriendo' }],
    obligations: [
      { id: 'o1', name: 'Carro', totalAmount: 900, davidAmount: 300, danielaAmount: 600, totalDebtBalance: 5000 },
      { id: 'o2', name: 'Estudio', totalAmount: 200, davidAmount: 200 }
    ],
    creditCards: [{ id: 'c1', name: 'Visa', creditLimit: 0, minPaymentOverride: 10, lastCutoffDate: 'x', purchases: [] }],
    subscriptions: [{ id: 's1', name: 'Netflix', totalPrice: 10, members: 1, billing: 'yearly', billingMonth: 'enero', icon: 'tv' }]
  };

  it('quita los campos que la app ya no usa', () => {
    const r = validateFinanceData(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const d = r.data as unknown as Record<string, Record<string, unknown>[]> & Record<string, unknown>;
    expect(d.portfolioExtras).toBeUndefined();
    expect(d.people[0]).not.toHaveProperty('healthPensionRate');
    expect(d.billeteraItems[0]).not.toHaveProperty('icon');
    expect(d.portfolioItems[0]).not.toHaveProperty('color');
    expect(d.housingExpenses[0]).not.toHaveProperty('referenceCode');
    expect(d.creditCards[0]).not.toHaveProperty('minPaymentOverride');
    expect(d.creditCards[0]).not.toHaveProperty('lastCutoffDate');
    expect(d.subscriptions[0]).not.toHaveProperty('billingMonth');
    expect(d.obligations[0]).not.toHaveProperty('davidAmount');
  });

  it('conserva la cuota de obligaciones antiguas y cambia el reparto retirado a proporcional', () => {
    const r = validateFinanceData(raw);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.obligations.map(o => o.totalAmount)).toEqual([300, 200]);
    expect(r.data.expenseSplitMethod).toBe('proportional');
  });
});

describe('cardLabel', () => {
  it('antepone "Tarjeta" una sola vez', () => {
    expect(cardLabel('Visa')).toBe('Tarjeta Visa');
    expect(cardLabel('Tarjeta tienda')).toBe('Tarjeta tienda');
    expect(cardLabel('Tarjeta Tarjeta Visa')).toBe('Tarjeta Visa');
    expect(cardLabel('Tarjeta')).toBe('Tarjeta');
  });
});
