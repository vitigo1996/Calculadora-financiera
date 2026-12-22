// Pruebas de los textos de análisis (reglas que cruzan varios datos)
import { describe, it, expect } from 'vitest';
import { analyzeFinances } from '../../../services/financialAdvisorService';
import { textoDeudas, textoPortafolio, textoAhorro, textoPresupuesto, Frase } from '../components/textosAnalisis';
import { initialFinanceData } from '../../../services/defaultData';
import { AppFinanceData } from '../../../models/finance';

const now = new Date(2026, 2, 10, 12);
const money = (v: number) => `$${Math.round(v)}`;
const d = (dia: number) => new Date(2026, 2, dia, 10).toISOString();
const mov = (o: Record<string, unknown>) => ({ id: Math.random().toString(), name: 'x', moneda: 'COP', sourceAccountName: 'A', ...o });
/** Texto plano de las frases, sin las marcas de color */
const plano = (fs: Frase[]) => fs.map(f => f.texto.replace(/⟦[+\-!=]([^⟧]*)⟧/g, '$1')).join(' ');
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
    const t = plano(textoDeudas(analyzeFinances(data, now), money));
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
    const t = plano(textoPortafolio(a, money));
    expect(t).toContain('Tu dinero disponible es el de tus cuentas: $500');
    expect(t).toContain('Es poco margen');
    expect(t).toContain('fondo de emergencia está incompleto');
    expect(t).toContain('sacaste $100 de inversiones');
    expect(plano(textoAhorro(a, money))).toContain('Pérdidas: sacaste $100');
  });

  it('presupuesto: separa lo que traías del dinero del mes y reserva los pagos fijos pendientes', () => {
    const data = make({
      billeteraItems: [{ id: 'b1', nombre: 'Banco', saldo: 1000, moneda: 'COP' }],
      housingExpenses: [{ id: 'h1', name: 'Internet', totalAmount: 300, paymentDay: 25 }],
      expenseMovements: [
        mov({ type: 'income', amount: 800, sourceAccountId: 'b1', sourceKind: 'billetera', date: d(1) }),
        mov({ type: 'expense', name: 'Mercado', amount: 100, icon: 'mercado', sourceAccountId: 'b1', sourceKind: 'billetera', date: d(2) }),
      ],
    } as unknown as Partial<AppFinanceData>);
    const a = analyzeFinances(data, now);
    expect(a.dinero).toMatchObject({ traias: 300, entro: 800, salio: 100, quedaMes: 700 });
    const t = plano(textoPresupuesto(a, money));
    expect(t).toContain('traías $300 en tus cuentas de meses anteriores');
    expect(t).toContain('quedan $700');
    expect(t).toContain('reserva $300 para los pagos fijos que faltan; te quedarían $400');
    expect(t).toContain('Faltan por pagar $300 en gastos fijos: Internet (día 25)');
  });

  it('presupuesto: los movimientos con el mismo nombre y los abonos a la deuda del mismo nombre cuentan como pagados', () => {
    const data = make({
      housingExpenses: [{ id: 'h1', name: 'Arriendo', totalAmount: 500, paymentDay: 5 }, { id: 'h2', name: 'Internet', totalAmount: 90, paymentDay: 6 }],
      obligations: [{ id: 'o1', name: 'Cuota carro', totalAmount: 200, paymentDay: 8 }],
      deudaItems: [{ id: 'd1', nombre: 'Carro', monto: 3000, moneda: 'COP', tipo: 'por_pagar' }],
      expenseMovements: [
        mov({ type: 'income', amount: 2000, sourceAccountId: 'b1', date: d(1) }),
        mov({ type: 'expense', name: 'Pago arriendo marzo', amount: 500, sourceAccountId: 'b1', date: d(2) }),
        mov({ type: 'expense', name: 'Abono', amount: 200, destinationType: 'deuda', destinationId: 'd-d1', sourceAccountId: 'b1', date: d(3) }),
        mov({ type: 'expense', name: 'Pago de internet', amount: 90, sourceAccountId: 'b1', date: d(4) }),
      ],
    } as unknown as Partial<AppFinanceData>);
    const a = analyzeFinances(data, now);
    expect(a.presupuesto.pendientes).toEqual([]);
    expect(plano(textoPresupuesto(a, money))).toContain('Todos tus pagos fijos del mes aparecen registrados');
  });

  it('presupuesto: un gasto de Vivienda no se asocia con una deuda ni con otro nombre', () => {
    const data = make({
      housingExpenses: [{ id: 'h1', name: 'Arriendo', totalAmount: 500, paymentDay: 25 }],
      deudaItems: [{ id: 'd1', nombre: 'Arriendo', monto: 3000, moneda: 'COP', tipo: 'por_pagar' }],
      expenseMovements: [
        mov({ type: 'expense', name: 'Abono', amount: 100, destinationType: 'deuda', destinationId: 'd-d1', sourceAccountId: 'b1', date: d(2) }),
        mov({ type: 'expense', name: 'Pago de internet', amount: 90, sourceAccountId: 'b1', date: d(3) }),
      ],
    } as unknown as Partial<AppFinanceData>);
    expect(analyzeFinances(data, now).presupuesto.pendientes.map(p => p.name)).toEqual(['Arriendo']);
  });
});
