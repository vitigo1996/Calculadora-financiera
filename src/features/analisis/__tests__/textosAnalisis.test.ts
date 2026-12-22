// Pruebas de los textos de análisis (reglas que cruzan varios datos)
import { describe, it, expect } from 'vitest';
import { analyzeFinances } from '../../../services/financialAdvisorService';
import { textoDeudas, textoPortafolio, textoAhorro, textoPresupuesto } from '../components/textosAnalisis';
import { initialFinanceData } from '../../../services/defaultData';
import { AppFinanceData } from '../../../models/finance';

const now = new Date(2026, 2, 10, 12);
const money = (v: number) => `$${Math.round(v)}`;
const d = (dia: number) => new Date(2026, 2, dia, 10).toISOString();
const mov = (o: Record<string, unknown>) => ({ id: Math.random().toString(), name: 'x', moneda: 'COP', sourceAccountName: 'A', ...o });
const make = (extra: Partial<AppFinanceData>): AppFinanceData => ({
  ...initialFinanceData, people: [], housingExpenses: [], obligations: [], creditCards: [],
  portfolioItems: [], deudaItems: [], expenseMovements: [], billeteraItems: [], ...extra,
} as AppFinanceData);

describe('textos de análisis', () => {
  it('deudas: recomienda bola de nieve con saldos muy distintos y recuerda lo que te deben', () => {
    const data = make({
      deudaItems: [
        { id: 'd1', nombre: 'Banco', monto: 5000, moneda: 'COP', tipo: 'por_pagar' },
        { id: 'd2', nombre: 'Tío', monto: 300, moneda: 'COP', tipo: 'por_pagar' },
        { id: 'd3', nombre: 'Ana', monto: 70, moneda: 'COP', tipo: 'por_cobrar' },
      ],
      expenseMovements: [mov({ type: 'expense', amount: 100, destinationType: 'deuda', destinationId: 'd-d1', sourceAccountId: 'b', date: d(2) })],
    } as unknown as Partial<AppFinanceData>);
    const t = textoDeudas(analyzeFinances(data, now), money).join(' ');
    expect(t).toContain('bola de nieve');
    expect(t).toContain('Tío, la más pequeña');
    expect(t).toContain('Te deben $70');
  });

  it('portafolio: el disponible es el de las cuentas y alerta si se sacó de inversiones', () => {
    const data = make({
      billeteraItems: [{ id: 'b1', nombre: 'Banco', saldo: 500, moneda: 'COP' }],
      housingExpenses: [{ id: 'h1', name: 'Arriendo', totalAmount: 1000, paymentDay: 5 }],
      portfolioItems: [{ id: 'i1', nombre: 'Acciones', saldo: 2000, moneda: 'COP', tipo: 'inversion' }],
      expenseMovements: [mov({ type: 'transfer', amount: 100, sourceAccountId: 'i1', destinationType: 'account', destinationId: 'b1', date: d(3) })],
    } as unknown as Partial<AppFinanceData>);
    const a = analyzeFinances(data, now);
    const t = textoPortafolio(a, money).join(' ');
    expect(t).toContain('Tu dinero disponible es el de tus cuentas: $500');
    expect(t).toContain('Es poco margen');
    expect(t).toContain('fondo de emergencia está incompleto');
    expect(t).toContain('sacaste $100 de inversiones');
    expect(textoAhorro(a, money).join(' ')).toContain('Pérdidas: sacaste $100');
  });

  it('presupuesto: avisa pagos fijos pendientes y si las cuentas alcanzan', () => {
    const data = make({
      billeteraItems: [{ id: 'b1', nombre: 'Banco', saldo: 100, moneda: 'COP' }],
      housingExpenses: [{ id: 'h1', name: 'Internet', totalAmount: 300, paymentDay: 25 }],
      expenseMovements: [mov({ type: 'income', amount: 1000, sourceAccountId: 'b1', date: d(1) })],
    } as unknown as Partial<AppFinanceData>);
    const t = textoPresupuesto(analyzeFinances(data, now), money).join(' ');
    expect(t).toContain('Faltan por pagar $300 en gastos fijos: Internet (día 25)');
    expect(t).toContain('te faltarían $200');
  });
});
