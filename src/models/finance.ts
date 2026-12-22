export type PaymentPeriod = '1st_fortnight' | '2nd_fortnight';

export type ExpenseSplitMethod = 'proportional' | 'equal';

export interface PersonProfile {
  id: string;
  name: string;
  monthlyIncome: number;
  enabled: boolean;
  moneda?: 'COP' | 'USD';
}

export interface BilleteraAccountItem {
  id: string;
  nombre: string;
  moneda: 'COP' | 'USD';
  saldo: number;
}

export interface DeudaItem {
  id: string;
  nombre: string;
  monto?: number;
  moneda: 'COP' | 'USD';
  tipo: 'por_cobrar' | 'por_pagar'; // por_cobrar = me deben, por_pagar = debo
}

/** Tipo de un activo del portafolio (sin tipo = ahorro). */
export type TipoActivo = 'ahorro' | 'inversion' | 'emergencia';

export interface PortfolioAccountItem {
  id: string;
  nombre: string;
  moneda: 'COP' | 'USD';
  saldo: number;
  tipo?: TipoActivo;
}

export interface HousingExpense {
  id: string;
  name: string;
  period?: PaymentPeriod;
  paymentDay?: number;
  totalAmount: number;
  moneda?: 'COP' | 'USD';
  isShared?: boolean;
}

export interface ObligationItem {
  id: string;
  name: string;
  period?: PaymentPeriod;
  paymentDay?: number;
  totalAmount: number;
  totalDebtBalance?: number;
  moneda?: 'COP' | 'USD';
  isShared?: boolean;
  deudaId?: string; // Deuda asociada: un abono a ella en el mes marca la cuota como pagada
}

export interface CreditCardPurchase {
  id: string;
  concept: string;
  amount: number;
  moneda?: 'COP' | 'USD';
  date?: string;
  icon?: string;
  isAfterCutoff?: boolean;
  installments?: number; // Número de cuotas de la compra (1 o vacío = contado)
  paidAmount?: number;   // Monto abonado a esta compra con pagos registrados desde "Registro"
}

export interface CreditCardPayment {
  id: string;
  amount: number;
  date: string;
  concept?: string;
  sourceAccountName?: string;
}

export interface CreditCardItem {
  id: string;
  name: string;
  period?: PaymentPeriod;
  paymentDay?: number;
  cutoffDay?: number;
  creditLimit: number;
  moneda?: 'COP' | 'USD';
  billingCutoffAmount?: number; // Saldo congelado al hacer corte
  billingCutoffDate?: string;
  cutoffBasePayments?: number; // Total acumulado de pagos al momento del corte
  billingCutoffDue?: number;   // Pago mínimo facturado en el corte (cuotas del mes + contado)
  purchases: CreditCardPurchase[];
  payments?: CreditCardPayment[];
}


export interface ExpenseMovement {
  id: string;
  type?: 'expense' | 'income' | 'transfer';
  name: string;
  amount: number;
  moneda: 'COP' | 'USD';
  icon?: string;
  sourceAccountId: string;
  sourceAccountName: string;
  destinationType?: 'none' | 'card' | 'obligation' | 'account' | 'deuda' | 'portfolio';
  destinationId?: string;
  destinationName?: string;
  date: string;
  // --- Trazabilidad para revertir el movimiento con exactitud al eliminarlo ---
  // (opcionales: los registros antiguos no los tienen y se revierten con lógica heredada)
  sourceKind?: 'billetera' | 'portfolio';   // Tipo de cuenta de origen resuelto al crear
  destKind?: 'billetera' | 'portfolio';     // Tipo de cuenta destino (solo transferencias)
  sourceApplied?: number;                   // Monto realmente aplicado al origen (moneda del origen)
  destApplied?: number;                     // Monto realmente aplicado al destino (moneda del destino)
  cardPaymentId?: string;                   // Id del abono creado en la tarjeta destino
  installmentAllocations?: {                // Abonos a compras en cuotas hechos por este pago (para revertirlos)
    purchaseId: string;
    amount: number;
  }[];
  clearedCutoff?: {                         // Corte de tarjeta que este pago cerró (para restaurarlo)
    amount: number;
    date?: string;
    basePayments?: number;
    due?: number;
  };
}

export interface AppFinanceData {
  mode: 'single' | 'shared';
  baseCurrency?: 'COP' | 'USD';
  expenseSplitMethod?: ExpenseSplitMethod;
  people: PersonProfile[];
  dolarRate: number; // Tasa USD/COP
  dolarRateLiveUpdated?: string;
  billeteraItems: BilleteraAccountItem[];
  expenseMovements?: ExpenseMovement[];
  deudaItems: DeudaItem[];
  portfolioItems: PortfolioAccountItem[];
  housingExpenses: HousingExpense[];
  obligations: ObligationItem[];
  creditCards: CreditCardItem[];
  lastUpdated: string;
}
