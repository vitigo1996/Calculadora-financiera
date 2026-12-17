import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import {
  formatCurrency,
  calculateCardPurchasesTotal,
  calculateCardPaymentDue
} from '../../services/financeCalculations';
import { CreditCardItem } from '../../models/finance';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { AmountCalculatorInput } from '../../components/ui/AmountCalculatorInput';
import { InfoModal, InfoButton } from '../../components/ui/InfoModal';
import { CustomSelect } from '../../components/ui/CustomSelect';

const DAY_OPTIONS = [
  { value: '', label: 'Seleccionar día' },
  ...Array.from({ length: 31 }, (_, i) => ({
    value: (i + 1).toString(),
    label: `Día ${i + 1}`
  }))
];

import {
  CreditCard,
  Edit2,
  Plus,
  Trash2,
  X,
  Scissors,
  RotateCcw,
  Check,
  CalendarDays
} from 'lucide-react';
import { ModalPortal } from '../../components/ui/ModalPortal';

/**
 * Próxima fecha (desde hoy) para un día del mes; ajusta meses cortos.
 * Devuelve p. ej. "15 dic" o "Sin definir" si no hay día configurado.
 */
function nextDayLabel(day?: number): string {
  if (!day) return 'Sin definir';
  const now = new Date();
  const build = (y: number, m: number) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));
  let d = build(now.getFullYear(), now.getMonth());
  if (d.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) {
    d = build(now.getFullYear(), now.getMonth() + 1);
  }
  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', '');
}

export const TarjetasView: React.FC = () => {
  const {
    data,
    addCreditCard,
    updateCreditCard,
    deleteCreditCard,
    performCardCutoff,
    cancelCardCutoff,
    hideBalances
  } = useFinance();

  // Modo edición e información
  // (las compras se registran y gestionan desde Movimientos → Registro)
  const [isEditingCards, setIsEditingCards] = useState(false);
  const [infoModalTitle, setInfoModalTitle] = useState<string | null>(null);

  // Ventana de confirmación
  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title?: string;
    message: string;
    confirmText?: string;
    cancelText?: string | null;
    variant?: 'danger' | 'warning' | 'info';
    onConfirm: () => void;
  } | null>(null);

  // Ventana: crear / editar tarjeta
  const [showCardModal, setShowCardModal] = useState(false);
  const [editingCardObj, setEditingCardObj] = useState<CreditCardItem | null>(null);
  const [cardName, setCardName] = useState('');
  const [cardLimit, setCardLimit] = useState('');
  const [cardPaymentDay, setCardPaymentDay] = useState<string>('');
  const [cardCutoffDay, setCardCutoffDay] = useState<string>('');

  // Abrir ventana para crear tarjeta
  const openCreateCard = () => {
    setCardName('');
    setCardLimit('');
    setCardPaymentDay('');
    setCardCutoffDay('');
    setEditingCardObj(null);
    setShowCardModal(true);
  };

  // Abrir ventana para editar tarjeta
  const openEditCard = (card: CreditCardItem) => {
    setEditingCardObj(card);
    setCardName(card.name);
    setCardLimit(card.creditLimit.toString());
    setCardPaymentDay(card.paymentDay !== undefined ? card.paymentDay.toString() : '');
    setCardCutoffDay(card.cutoffDay !== undefined ? card.cutoffDay.toString() : '');
    setShowCardModal(true);
  };

  // Guardar tarjeta (crear o editar)
  const handleSaveCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardName.trim()) return;
    const limit = parseFloat(cardLimit) || 0;
    const paymentDayVal = cardPaymentDay ? parseInt(cardPaymentDay, 10) : undefined;
    const cutoffDayVal = cardCutoffDay ? parseInt(cardCutoffDay, 10) : undefined;

    if (editingCardObj) {
      updateCreditCard(editingCardObj.id, {
        name: cardName.trim(),
        creditLimit: limit,
        paymentDay: paymentDayVal,
        cutoffDay: cutoffDayVal,
        moneda: 'COP'
      });
    } else {
      addCreditCard({
        name: cardName.trim(),
        creditLimit: limit,
        paymentDay: paymentDayVal,
        cutoffDay: cutoffDayVal,
        moneda: 'COP'
      });
    }
    setShowCardModal(false);
    setEditingCardObj(null);
  };

  // Hacer el corte de facturación
  const handleDoCutoff = (card: CreditCardItem) => {
    setConfirmConfig({
      isOpen: true,
      title: 'Confirmar Corte de Facturación',
      message: `El saldo actual de la tarjeta (${formatCurrency(calculateCardPurchasesTotal(card), card.moneda || 'COP')}) quedará como facturado para el pago del mes. Las compras nuevas pasarán al siguiente corte.`,
      confirmText: 'Confirmar Corte',
      cancelText: 'Cancelar',
      variant: 'warning',
      onConfirm: () => {
        performCardCutoff(card.id);
      }
    });
  };

  return (
    <div className="space-y-6 pb-24 animate-fadeIn">
      {/* SECCIÓN 1: TARJETAS */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
        <div className="p-4 bg-slate-100 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 dark:bg-indigo-600 text-white border-2 border-indigo-400 dark:border-indigo-400 flex items-center justify-center shadow-xs flex-shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-800 dark:text-white text-base tracking-wide uppercase">
                TARJETAS
              </span>
              <InfoButton onClick={() => setInfoModalTitle('Tarjetas')} />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {data.creditCards.length > 0 && (
              <button
                onClick={() => setIsEditingCards(!isEditingCards)}
                className={`p-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center shadow-sm ${
                  isEditingCards
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-300/80 dark:border-transparent'
                }`}
                title={isEditingCards ? 'Listo' : 'Editar Tarjetas'}
              >
                {isEditingCards ? <Check className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}
              </button>
            )}

            <button
              onClick={openCreateCard}
              className="p-2 rounded-xl text-xs font-semibold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800/40 hover:bg-blue-200 transition-all flex items-center justify-center shadow-sm"
              title="Agregar Tarjeta"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Lista vertical de tarjetas: todas visibles a la vez */}
        <div className="p-4">
          {data.creditCards.length === 0 ? (
            <div className="p-6 text-center text-slate-400 dark:text-slate-500 text-xs">
              No tienes tarjetas agregadas. Toca <strong>+</strong> para registrar una.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {data.creditCards.map((cc) => {
                const isSelected = true; // estilo destacado para todas las tarjetas
                const totalDeuda = calculateCardPurchasesTotal(cc);
                const pagoDelMes = calculateCardPaymentDue(cc);
                const cupoDisponible = cc.creditLimit - totalDeuda;
                const hasCutoff = cc.billingCutoffAmount !== undefined;

                return (
                  <div
                    key={cc.id}
                    className="w-full rounded-3xl p-4 transition-all border flex flex-col justify-between bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                  >
                    <div>
                      {/* Cabecera Tarjeta: Nombre + Icono / Acciones */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <CreditCard className={`w-5 h-5 flex-shrink-0 ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`} />
                          <h3 className="font-bold text-base truncate text-slate-800 dark:text-white">
                            {cc.name}
                          </h3>
                          {hasCutoff && (
                            <span className="p-1 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 font-bold border border-amber-300/60 dark:border-amber-800/40 flex items-center justify-center flex-shrink-0" title={`Corte de facturación: ${formatCurrency(cc.billingCutoffAmount!)}`}>
                              <Scissors className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            </span>
                          )}
                        </div>

                        {/* Corte de facturación (cuando no se está editando) */}
                        {!isEditingCards && (
                          hasCutoff ? (
                            <button
                              onClick={() => cancelCardCutoff(cc.id)}
                              className="p-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-white transition-colors flex-shrink-0"
                              title="Deshacer corte"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              onClick={() => handleDoCutoff(cc)}
                              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300/80 dark:border-transparent transition-colors flex-shrink-0"
                              title="Hacer corte de facturación"
                            >
                              <Scissors className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}

                        {/* Botones de acción cuando se editan tarjetas */}
                        {isEditingCards && (
                          <div className="flex items-center gap-1.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                            <button
                              onClick={() => openEditCard(cc)}
                              className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                              title="Editar tarjeta"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setConfirmConfig({
                                  isOpen: true,
                                  title: 'Eliminar Tarjeta',
                                  message: `¿Estás seguro de eliminar la tarjeta "${cc.name}"?`,
                                  confirmText: 'Sí, eliminar',
                                  cancelText: 'Cancelar',
                                  variant: 'danger',
                                  onConfirm: () => deleteCreditCard(cc.id)
                                });
                              }}
                              className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 transition-colors"
                              title="Eliminar tarjeta"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Métricas Principales: Pago del Mes y Deuda Total */}
                      <div className="grid grid-cols-2 gap-2">
                        {/* Pago del Mes */}
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block text-xs font-semibold">
                            Pago del Mes
                          </span>
                          <span className="font-mono font-bold text-base block text-slate-900 dark:text-white truncate">
                            {hideBalances ? '••••••' : formatCurrency(pagoDelMes)}
                          </span>
                        </div>

                        {/* Deuda Total */}
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block text-xs font-semibold">
                            Deuda Total
                          </span>
                          <span className="font-mono font-bold text-base block text-slate-900 dark:text-white truncate">
                            {hideBalances ? '••••••' : formatCurrency(totalDeuda)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Footer de Tarjeta: Cupo y Cupo Disp. */}
                    <div className={`pt-2.5 mt-2.5 border-t flex items-center justify-between text-xs ${isSelected ? 'border-blue-200 dark:border-slate-700 text-slate-500 dark:text-slate-400' : 'border-slate-200 dark:border-slate-800 text-slate-400'}`}>
                      <span className="text-slate-500 dark:text-slate-400">
                        Cupo: <span className="font-mono font-medium text-slate-700 dark:text-slate-300">{hideBalances ? '••••••' : formatCurrency(cc.creditLimit)}</span>
                      </span>

                      <span className="text-slate-500 dark:text-slate-400">
                        Cupo Disp.: <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{hideBalances ? '••••••' : formatCurrency(cupoDisponible)}</span>
                      </span>
                    </div>

                    {/* Fechas de corte y de pago (próxima ocurrencia) */}
                    <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <Scissors className="w-3 h-3" /> Corte: <span className="font-semibold text-slate-700 dark:text-slate-300">{nextDayLabel(cc.cutoffDay)}</span>
                      </span>
                      <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <CalendarDays className="w-3 h-3" /> Pago: <span className="font-semibold text-slate-700 dark:text-slate-300">{nextDayLabel(cc.paymentDay)}</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal: Crear / Editar Tarjeta */}
      {showCardModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center modal-backdrop-scroll">
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl animate-scaleUp my-auto modal-card-scroll">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                  {editingCardObj ? 'Editar Tarjeta' : 'Nueva Tarjeta'}
                </h3>
                <button
                  onClick={() => setShowCardModal(false)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveCard} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Nombre</label>
                  <input
                    type="text"
                    value={cardName}
                    onChange={e => setCardName(e.target.value)}
                    placeholder="Ej. Tarjeta 1, Tarjeta 2"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                {/* Cupo Total con Calculadora */}
                <AmountCalculatorInput
                  label="Cupo Total"
                  value={cardLimit}
                  onChange={setCardLimit}
                  placeholder="0"
                  required
                  title="Ajuste"
                />

                {/* Día de corte */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Día de Corte
                  </label>
                  <CustomSelect
                    value={cardCutoffDay}
                    onChange={val => setCardCutoffDay(val)}
                    options={DAY_OPTIONS}
                  />
                </div>

                {/* Día de Pago */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Día de Pago
                  </label>
                  <CustomSelect
                    value={cardPaymentDay}
                    onChange={val => setCardPaymentDay(val)}
                    options={DAY_OPTIONS}
                  />
                </div>

                <div className="flex items-center gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowCardModal(false)}
                    className="flex-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs py-3 rounded-2xl transition-colors border border-slate-300/80 dark:border-transparent text-center"
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs py-3 rounded-2xl shadow-sm transition-all text-center"
                  >
                    {editingCardObj ? 'Actualizar' : 'Guardar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Ventana de confirmación */}
      {confirmConfig && (
        <ConfirmModal
          isOpen={confirmConfig.isOpen}
          title={confirmConfig.title}
          message={confirmConfig.message}
          confirmText={confirmConfig.confirmText}
          cancelText={confirmConfig.cancelText}
          variant={confirmConfig.variant}
          onConfirm={() => {
            confirmConfig.onConfirm();
            setConfirmConfig(null);
          }}
          onCancel={() => setConfirmConfig(null)}
        />
      )}

      {/* Ventana de ayuda */}
      <InfoModal
        isOpen={!!infoModalTitle}
        title={infoModalTitle}
        onClose={() => setInfoModalTitle(null)}
      />
    </div>
  );
};
