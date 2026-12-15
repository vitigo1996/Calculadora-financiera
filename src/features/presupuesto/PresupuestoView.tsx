import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatCurrency as formatCurrencyRaw, calculateCardPaymentDue, toBaseCurrency } from '../../services/financeCalculations';
import { PortafolioView } from '../portafolio/PortafolioView';
import { GastosFijosView } from '../gastos_fijos/GastosFijosView';
import { SuscripcionesView } from '../suscripciones/SuscripcionesView';
import { CreditosSuscripcionesView } from '../creditos_suscripciones/CreditosSuscripcionesView';
import {
  Receipt,
  Home,
  CreditCard,
  Layers,
  Eye,
  X,
  Tv,
  Briefcase,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { ModalPortal } from '../../components/ui/ModalPortal';
import { InfoModal, InfoButton } from '../../components/ui/InfoModal';

type BudgetSection = 'vivienda' | 'obligaciones' | 'suscripciones' | 'tarjetas';

export const PresupuestoView: React.FC = () => {
  const { data, summary } = useFinance();
  const pres = summary.presupuesto;
  // Montos del presupuesto expresados en la moneda base
  const baseCurrency = data.baseCurrency || 'COP';
  const formatCurrency = (amount: number) => formatCurrencyRaw(amount, baseCurrency);

  // Submenú: Presupuesto | Portafolio
  const [subView, setSubView] = useState<'presupuesto' | 'portafolio'>('presupuesto');
  // Sección abierta desde una fila del presupuesto
  const [detail, setDetail] = useState<BudgetSection | null>(null);
  const [fortnightDetail, setFortnightDetail] = useState<'mitad' | 'fin' | null>(null);
  const [infoModalTitle, setInfoModalTitle] = useState<string | null>(null);

  // Estados para ítems pagados (resaltado en verde)

  // Determinar los ítems a pagar según su fecha límite de pago
  const isShared = summary.ingresos.isShared;
  const ratioYo = summary.ingresos.ratioYo;

  // 1. Vivienda
  const housingItems = (data.housingExpenses || []).map(h => {
    const isItemShared = h.isShared !== false && isShared;
    const base = toBaseCurrency(h.totalAmount || 0, h.moneda, data);
    const amount = isItemShared ? base * ratioYo : base;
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
    const monthlyVal = ob.davidAmount !== undefined && ob.davidAmount !== ob.totalAmount && ob.totalDebtBalance
      ? ob.davidAmount
      : ob.totalAmount;
    const isObShared = ob.isShared !== false && isShared;
    const base = toBaseCurrency(monthlyVal || 0, ob.moneda, data);
    const amount = isObShared ? base * ratioYo : base;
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

  // Filas del presupuesto (las suscripciones van aparte: no suman al total)
  const budgetRows: { id: BudgetSection; label: string; icon: React.ComponentType<{ className?: string }>; amount: number }[] = [
    { id: 'vivienda', label: 'Vivienda', icon: Home, amount: pres.m4_vivienda },
    { id: 'obligaciones', label: 'Obligaciones', icon: Layers, amount: pres.m6_obligaciones },
    { id: 'tarjetas', label: 'Tarjetas', icon: CreditCard, amount: pres.m5_tarjetas },
  ];

  return (
    <div className="space-y-6 pb-2 animate-fadeIn">
      {/* Menú Superior de 2 opciones: Presupuesto | Portafolio */}
      <div className="sticky top-0 z-30 bg-slate-50 dark:bg-slate-900 pt-1 pb-2.5 -mx-3.5 px-3.5 flex items-center justify-center border-b border-slate-200/80 dark:border-slate-800/80 shadow-xs">
        <div className="bg-slate-200/80 dark:bg-slate-800 p-1 rounded-2xl flex items-center gap-1 shadow-inner border border-slate-300/80 dark:border-slate-700/60 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => { setSubView('presupuesto'); setDetail(null); }}
            className={`flex-1 sm:px-8 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              subView === 'presupuesto'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Receipt className="w-4 h-4" /> Presupuesto
          </button>
          <button
            type="button"
            onClick={() => setSubView('portafolio')}
            className={`flex-1 sm:px-8 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              subView === 'portafolio'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Briefcase className="w-4 h-4" /> Portafolio
          </button>
        </div>
      </div>

      {subView === 'portafolio' ? (
        <PortafolioView />
      ) : detail !== null ? (
        /* Sección abierta desde una fila del presupuesto */
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setDetail(null)}
            className="flex items-center gap-1.5 text-sm font-bold text-blue-600 dark:text-blue-400"
          >
            <ChevronLeft className="w-4 h-4" /> Presupuesto
          </button>
          {detail === 'vivienda' && <GastosFijosView hideHeader={true} only="vivienda" />}
          {detail === 'obligaciones' && <GastosFijosView hideHeader={true} only="obligaciones" />}
          {detail === 'suscripciones' && <SuscripcionesView />}
          {detail === 'tarjetas' && <CreditosSuscripcionesView />}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Mitad de Mes y Fin de Mes (lo primero que se ve) */}
          <div className="grid grid-cols-2 gap-3">
            {/* Bloque 1: Mitad de Mes */}
            <div className="bg-white dark:bg-slate-900 py-4 pl-3.5 pr-2.5 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm transition-colors flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Mitad de Mes
                </span>
                <div className="text-[15px] leading-tight font-bold text-blue-700 dark:text-blue-400 font-mono tracking-tighter break-all">
                  {formatCurrency(totalMitadDeMes)}
                </div>
              </div>
              {/* Ver detalle: centrado verticalmente a la derecha */}
              <button
                type="button"
                onClick={() => setFortnightDetail('mitad')}
                className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors shadow-xs flex-shrink-0"
                title="Ver detalle de gastos"
              >
                <Eye className="w-[18px] h-[18px]" />
              </button>
            </div>

            {/* Bloque 2: Fin de Mes */}
            <div className="bg-white dark:bg-slate-900 py-4 pl-3.5 pr-2.5 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm transition-colors flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Fin de Mes
                </span>
                <div className="text-[15px] leading-tight font-bold text-blue-700 dark:text-blue-400 font-mono tracking-tighter break-all">
                  {formatCurrency(totalFinDeMes)}
                </div>
              </div>
              {/* Ver detalle: centrado verticalmente a la derecha */}
              <button
                type="button"
                onClick={() => setFortnightDetail('fin')}
                className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors shadow-xs flex-shrink-0"
                title="Ver detalle de gastos"
              >
                <Eye className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>

          {/* Secciones del presupuesto: al tocarlas se abre su detalle para editar */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
            <div className="p-4 bg-slate-100 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white border-2 border-indigo-400 flex items-center justify-center shadow-xs flex-shrink-0">
                <Receipt className="w-4 h-4" />
              </div>
              <span className="font-extrabold text-slate-800 dark:text-white text-base tracking-wide uppercase">PRESUPUESTO</span>
              <InfoButton onClick={() => setInfoModalTitle('Presupuesto')} />
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {budgetRows.map(row => {
                const Icon = row.icon;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => setDetail(row.id)}
                    className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 active:bg-slate-100 dark:active:bg-slate-800 transition-colors"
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
            </div>

            {/* Total del presupuesto (sin suscripciones) */}
            <div className="px-4 py-2.5 bg-slate-50/60 dark:bg-slate-800/40 flex items-center justify-between border-t border-slate-100 dark:border-slate-800/60">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Total gastos
              </span>
              <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                {formatCurrency(pres.m7_totalGastos)}
              </span>
            </div>
          </div>

          {/* Suscripciones: tarjeta aparte, no forma parte de los gastos del presupuesto */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
            <button
              type="button"
              onClick={() => setDetail('suscripciones')}
              className="w-full p-4 flex items-center justify-between text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 active:bg-slate-100 dark:active:bg-slate-800 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Tv className="w-5 h-5 flex-shrink-0 text-blue-600 dark:text-blue-400" />
                <div className="min-w-0">
                  <span className="font-bold text-slate-900 dark:text-white block">Suscripciones</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">No suma al presupuesto</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <span className="font-bold font-mono text-blue-700 dark:text-blue-400">
                  {formatCurrency(summary.suscripciones.totalMonthly)}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Ventana emergente (solo lectura) con los gastos de cada mitad */}
      {fortnightDetail !== null && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center animate-fadeIn modal-backdrop-scroll">
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl animate-scaleUp my-auto flex flex-col modal-card-scroll">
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
