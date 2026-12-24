import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatCurrency as formatCurrencyRaw, calculateCardPaymentDue, toBaseCurrency, obligationMonthlyAmount } from '../../services/financeCalculations';
import { ViviendaObligacionesView } from '../vivienda_obligaciones/ViviendaObligacionesView';
import { TarjetasView } from '../tarjetas/TarjetasView';
import {
  Receipt,
  Home,
  CreditCard,
  Layers,
  Eye,
  X,
  ChevronRight
} from 'lucide-react';
import { ModalPortal } from '../../components/ui/ModalPortal';
import { InfoModal } from '../../components/ui/InfoModal';
import { Encabezado } from '../../components/ui/Encabezado';
import { useSubNav } from '../../context/NavContext';

type BudgetSection = 'vivienda' | 'obligaciones' | 'tarjetas';

export const PresupuestoView: React.FC = () => {
  const { data, summary } = useFinance();
  const pres = summary.presupuesto;
  // Montos del presupuesto expresados en la moneda base
  const baseCurrency = data.baseCurrency || 'COP';
  const formatCurrency = (amount: number) => formatCurrencyRaw(amount, baseCurrency);

  // Sección abierta desde una fila del presupuesto
  const [detail, setDetail] = useState<BudgetSection | null>(null);
  const [fortnightDetail, setFortnightDetail] = useState<'mitad' | 'fin' | null>(null);
  const [infoModalTitle, setInfoModalTitle] = useState<string | null>(null);
  // Con una sección abierta, volver lleva al Presupuesto
  useSubNav(detail !== null, () => setDetail(null));

  // Determinar los ítems a pagar según su fecha límite de pago
  const isShared = summary.ingresos.isShared;
  const ratioPrincipal = summary.ingresos.ratioPrincipal;

  // 1. Vivienda
  const housingItems = (data.housingExpenses || []).map(h => {
    const isItemShared = h.isShared !== false && isShared;
    const base = toBaseCurrency(h.totalAmount || 0, h.moneda, data);
    const amount = isItemShared ? base * ratioPrincipal : base;
    return {
      id: h.id,
      name: h.name,
      type: 'Vivienda',
      period: h.period,
      paymentDay: h.paymentDay,
      amount,
      icon: Home
    };
  });

  // 2. Obligaciones
  const obligationItems = (data.obligations || []).map(ob => {
    const isObShared = ob.isShared !== false && isShared;
    const base = toBaseCurrency(obligationMonthlyAmount(ob), ob.moneda, data);
    const amount = isObShared ? base * ratioPrincipal : base;
    return {
      id: ob.id,
      name: ob.name,
      type: 'Obligación',
      period: ob.period,
      paymentDay: ob.paymentDay,
      amount,
      icon: Layers
    };
  });

  // 3. Tarjetas
  const cardItems = (data.creditCards || []).map(cc => {
    const amount = toBaseCurrency(calculateCardPaymentDue(cc), cc.moneda, data);
    return {
      id: cc.id,
      name: cc.name,
      type: 'Tarjeta',
      period: cc.period,
      paymentDay: cc.paymentDay,
      amount,
      icon: CreditCard
    };
  });

  const allPayableItems = [...housingItems, ...obligationItems, ...cardItems];

  // Mitad de Mes: gastos con fecha de pago entre el 16 y el último día del mes (pagados con la quincena del 15)
  const mitadDeMesItems = allPayableItems
    .filter(item => {
      const day = item.paymentDay ?? (item.period === '2nd_fortnight' ? 16 : 1);
      return day >= 16;
    })
    .sort((a, b) => (a.paymentDay || 16) - (b.paymentDay || 16));

  // Fin de Mes: gastos con fecha de pago entre el 1 y el 15 (pagados con la quincena de fin de mes)
  const finDeMesItems = allPayableItems
    .filter(item => {
      const day = item.paymentDay ?? (item.period === '2nd_fortnight' ? 16 : 1);
      return day <= 15;
    })
    .sort((a, b) => (a.paymentDay || 1) - (b.paymentDay || 1));

  const totalMitadDeMes = mitadDeMesItems.reduce((sum, item) => sum + item.amount, 0);
  const totalFinDeMes = finDeMesItems.reduce((sum, item) => sum + item.amount, 0);

  // Filas del presupuesto
  const budgetRows: { id: BudgetSection; label: string; icon: React.ComponentType<{ className?: string }>; amount: number }[] = [
    { id: 'vivienda', label: 'Vivienda', icon: Home, amount: pres.m4_vivienda },
    { id: 'obligaciones', label: 'Obligaciones', icon: Layers, amount: pres.m6_obligaciones },
    { id: 'tarjetas', label: 'Tarjetas', icon: CreditCard, amount: pres.m5_tarjetas },
  ];

  return (
    <div className="animate-fadeIn">
      {detail !== null ? (
        /* Sección abierta desde una fila del presupuesto */
        <>
          {detail === 'vivienda' && <ViviendaObligacionesView only="vivienda" />}
          {detail === 'obligaciones' && <ViviendaObligacionesView only="obligaciones" />}
          {detail === 'tarjetas' && <TarjetasView />}
        </>
      ) : (
        <>
          <Encabezado icon={<Receipt className="w-4 h-4" />} titulo="Presupuesto" onInfo={() => setInfoModalTitle('Presupuesto')} />

          {/* Secciones del presupuesto: al tocarlas se abre su detalle para editar */}
          <div className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
            {budgetRows.map(row => {
              const Icon = row.icon;
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setDetail(row.id)}
                  className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-100 dark:hover:bg-slate-800/50 active:bg-slate-200/70 dark:active:bg-slate-800 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-5 h-5 flex-shrink-0 text-blue-600 dark:text-blue-400" />
                    <span className="font-bold text-slate-900 dark:text-white">{row.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="font-bold font-mono text-blue-700 dark:text-blue-400">
                      {formatCurrency(row.amount)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              );
            })}

            {/* Total del presupuesto */}
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Total gastos
              </span>
              <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                {formatCurrency(pres.m7_totalGastos)}
              </span>
            </div>

            {/* Mitad de Mes y Fin de Mes, separados por una línea */}
            <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800">
              {([
                { id: 'mitad', label: 'Mitad de Mes', total: totalMitadDeMes },
                { id: 'fin', label: 'Fin de Mes', total: totalFinDeMes },
              ] as const).map(q => (
                <div key={q.id} className="py-4 pl-4 pr-2.5 flex items-center justify-between gap-1.5">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      {q.label}
                    </span>
                    <div className="text-[15px] leading-tight font-bold text-blue-700 dark:text-blue-400 font-mono tracking-tighter break-all">
                      {formatCurrency(q.total)}
                    </div>
                  </div>
                  {/* Ver detalle: centrado verticalmente a la derecha */}
                  <button
                    type="button"
                    onClick={() => setFortnightDetail(q.id)}
                    className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors shadow-xs flex-shrink-0"
                    title="Ver detalle de gastos"
                  >
                    <Eye className="w-[18px] h-[18px]" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Ventana emergente (solo lectura) con los gastos de cada mitad */}
      {fortnightDetail !== null && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center animate-fadeIn modal-backdrop-scroll">
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl ventana animate-scaleUp my-auto flex flex-col modal-card-scroll">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                  {fortnightDetail === 'mitad' ? 'Mitad de Mes' : 'Fin de Mes'}
                </h3>
                <button
                  type="button"
                  onClick={() => setFortnightDetail(null)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto py-2.5 space-y-1.5 flex-1 pr-1 scrollbar-thin">
                {(() => {
                  const currentItems = fortnightDetail === 'mitad' ? mitadDeMesItems : finDeMesItems;

                  if (currentItems.length === 0) {
                    return (
                      <div className="p-6 text-center text-xs text-slate-400 dark:text-slate-500">
                        No hay gastos asignados para este periodo.
                      </div>
                    );
                  }

                  return currentItems.map(item => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-xs py-2.5 px-3 rounded-2xl border border-slate-100 dark:border-slate-800/60"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="truncate text-slate-700 dark:text-slate-300 font-medium">{item.name}</span>
                        </div>
                        <span className="font-mono font-bold flex-shrink-0 ml-2 text-slate-900 dark:text-white">
                          {formatCurrency(item.amount)}
                        </span>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <InfoModal isOpen={!!infoModalTitle} title={infoModalTitle} onClose={() => setInfoModalTitle(null)} />
    </div>
  );
};
