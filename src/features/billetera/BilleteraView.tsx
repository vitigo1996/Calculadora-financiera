import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatCurrency, isWithinMonths, parsePurchaseDate, getPurchaseInstallmentInfo, isInstallmentPurchase } from '../../services/financeCalculations';
import { BilleteraAccountItem, ExpenseMovement, CreditCardItem, CreditCardPurchase } from '../../models/finance';
import { getIconComponent, normalizeIconId, ALL_ICON_ITEMS, IconPickerModal } from '../../components/ui/IconPicker';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { AmountCalculatorInput } from '../../components/ui/AmountCalculatorInput';
import { InfoModal, InfoButton } from '../../components/ui/InfoModal';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { DeudasSection } from '../deudas/DeudasView';
import { MovementModal } from './components/MovementModal';
import {
  Wallet,
  Edit2,
  Plus,
  Trash2,
  X,
  ArrowDownLeft,
  ArrowLeftRight,
  History,
  Calendar,
  Check,
  GripVertical,
  Filter,
  CreditCard
} from 'lucide-react';
import { ModalPortal } from '../../components/ui/ModalPortal';

// Entrada de la lista de Registro: movimiento de billetera o compra con tarjeta
type RegistroEntry =
  | { kind: 'mov'; mov: ExpenseMovement }
  | { kind: 'card'; card: CreditCardItem; purchase: CreditCardPurchase };

/** Categoría (ícono normalizado) de una entrada del Registro. */
function entryCategory(e: RegistroEntry): string {
  if (e.kind === 'card') return normalizeIconId(e.purchase.icon || 'compras');
  const isInc = e.mov.type === 'income';
  const isTrans = e.mov.type === 'transfer';
  return normalizeIconId(e.mov.icon || (isInc ? 'pago' : isTrans ? 'transferencia' : 'compras'));
}

/** Filtros especiales: registros hechos con una tarjeta (prefijo + id de la tarjeta) e ingresos. */
const CARD_FILTER_PREFIX = '__tarjeta:';
const INCOME_FILTER = '__ingresos';

/** Fecha (texto) de una entrada del Registro. */
const entryDateStr = (e: RegistroEntry) => (e.kind === 'card' ? e.purchase.date : e.mov.date);
export const BilleteraView: React.FC = () => {
  const {
    data,
    hideBalances,
    addBilleteraItem,
    updateBilleteraItem,
    deleteBilleteraItem,
    reorderBilleteraItems,
    addExpenseMovement,
    updateExpenseMovement,
    deleteExpenseMovement,
    editExpenseMovement,
    addCardPurchase,
    updateCardPurchase,
    deleteCardPurchaseRecord
  } = useFinance();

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

  // Selector de categoría (ícono)
  const [iconPickerTarget, setIconPickerTarget] = useState<{
    targetId?: string;
    currentIcon: string;
    title: string;
    type: 'movement_item' | 'card_purchase_item' | 'registro_form';
    cardId?: string;
  } | null>(null);

  // Submenú: Billetera | Deudas
  const [subView, setSubView] = useState<'billetera' | 'deudas'>('billetera');

  // Modo edición de Billetera y Registro
  const [isEditingBilletera, setIsEditingBilletera] = useState(false);
  const [isEditingMovements, setIsEditingMovements] = useState(false);
  const [draggedBilleteraIdx, setDraggedBilleteraIdx] = useState<number | null>(null);

  // Paginación del registro (10 a la vez)
  const [visibleMovementsCount, setVisibleMovementsCount] = useState(10);

  // Filtros en lista de movimientos: categoría y tiempo (1 mes, 2 meses, 3 meses)
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [timeFilter, setTimeFilter] = useState<string>('all');

  // Ventana de cuenta de Billetera
  const [showAddBilleteraModal, setShowAddBilleteraModal] = useState(false);
  const [editingBilleteraObj, setEditingBilleteraObj] = useState<BilleteraAccountItem | null>(null);

  // Campos del formulario de cuenta (crear / editar)
  const [billeteraName, setBilleteraName] = useState('');
  const [billeteraBalance, setBilleteraBalance] = useState('');

  // Ventana para registrar movimientos
  const [showAddMovementModal, setShowAddMovementModal] = useState(false);

  // Editar un registro: solo concepto, categoría y monto
  const [editEntry, setEditEntry] = useState<RegistroEntry | null>(null);
  const [editForm, setEditForm] = useState({ name: '', icon: '', amount: '' });
  const openEditEntry = (entry: RegistroEntry) => {
    setEditEntry(entry);
    setEditForm(entry.kind === 'card'
      ? { name: entry.purchase.concept, icon: entry.purchase.icon || 'compras', amount: String(entry.purchase.amount) }
      : { name: entry.mov.name, icon: entry.mov.icon || entryCategory(entry), amount: String(entry.mov.amount) });
  };
  const saveEditEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(editForm.amount);
    if (!editEntry || !editForm.name.trim() || !(amount > 0)) return;
    if (editEntry.kind === 'card') {
      const { card, purchase } = editEntry;
      updateCardPurchase(card.id, purchase.id, { concept: editForm.name.trim(), amount, moneda: purchase.moneda, icon: editForm.icon });
    } else {
      const { mov } = editEntry;
      // Gasto o transferencia: el origen recupera el monto anterior y paga el nuevo
      if (mov.type !== 'income') {
        const account = findSourceAccount(mov.sourceAccountId, mov.sourceKind);
        if (account && !checkSourceBalance(account, amount, account.saldo + (mov.sourceApplied ?? mov.amount), 'saldo disponible')) return;
      }
      editExpenseMovement(mov.id, { name: editForm.name.trim(), icon: editForm.icon, amount });
    }
    setEditEntry(null);
  };
  const editIconItem = ALL_ICON_ITEMS.find(i => i.id === normalizeIconId(editForm.icon));
  const EditIcon = getIconComponent(editForm.icon || 'compras');

  const deudasPorPagar = (data.deudaItems || []).filter(d => d.tipo === 'por_pagar');
  const deudasPorCobrar = (data.deudaItems || []).filter(d => d.tipo === 'por_cobrar');

  // Abrir ventana para crear cuenta
  const openCreateBilletera = () => {
    setBilleteraName('');
    setBilleteraBalance('');
    setEditingBilleteraObj(null);
    setShowAddBilleteraModal(true);
  };

  // Abrir ventana para editar cuenta
  const openEditBilletera = (b: BilleteraAccountItem) => {
    setEditingBilleteraObj(b);
    setBilleteraName(b.nombre);
    setBilleteraBalance(b.saldo.toString());
    setShowAddBilleteraModal(true);
  };

  // Guardar cuenta
  const handleSaveBilletera = (e: React.FormEvent) => {
    e.preventDefault();
    if (!billeteraName.trim()) return;
    const balance = parseFloat(billeteraBalance) || 0;

    if (editingBilleteraObj) {
      updateBilleteraItem(editingBilleteraObj.id, {
        nombre: billeteraName.trim(),
        saldo: balance
      });
    } else {
      addBilleteraItem({
        nombre: billeteraName.trim(),
        saldo: balance,
        moneda: 'COP'
      });
    }

    setShowAddBilleteraModal(false);
    setEditingBilleteraObj(null);
  };

  // Abrir ventana para registrar movimiento
  const openCreateMovement = () => {
    setShowAddMovementModal(true);
  };

  // Guardar el movimiento de la ventana de registro
  // Cuenta de origen de un registro (Billetera o Portafolio)
  const findSourceAccount = (sourceId: string, kind?: 'billetera' | 'portfolio') => {
    const isPortfolio = kind ? kind === 'portfolio' : sourceId.startsWith('portfolio:');
    const rawId = sourceId.replace('portfolio:', '').replace('billetera:', '');
    return isPortfolio
      ? (data.portfolioItems || []).find(p => p.id === rawId)
      : (data.billeteraItems || []).find(b => b.id === rawId);
  };

  // Si el saldo de origen no alcanza, no se registra y se muestra un aviso. Devuelve true si alcanza.
  const checkSourceBalance = (
    account: { nombre: string; saldo: number; moneda: 'COP' | 'USD' } | undefined,
    amount: number,
    available: number,
    availableLabel = 'saldo actual'
  ): boolean => {
    if (!account || available - amount >= 0) return true;
    setConfirmConfig({
      isOpen: true,
      title: 'Saldo Insuficiente en Origen',
      message: `El movimiento de ${formatCurrency(amount, account.moneda)} supera el ${availableLabel} de "${account.nombre}" (${formatCurrency(available, account.moneda)}). El saldo resultante sería negativo (${formatCurrency(available - amount, account.moneda)}).\n\nPor favor corrige el valor o revisa los saldos antes de continuar.`,
      confirmText: 'Entendido',
      cancelText: null,
      variant: 'danger',
      onConfirm: () => {}
    });
    return false;
  };

  const handleSaveMovementFromModal = (movement: Parameters<typeof addExpenseMovement>[0]) => {
    const sourceAccount = findSourceAccount(movement.sourceAccountId);
    if (movement.type !== 'income' && sourceAccount && !checkSourceBalance(sourceAccount, movement.amount, sourceAccount.saldo)) return;
    addExpenseMovement(movement);
  };

  const movements = React.useMemo(() => data.expenseMovements || [], [data.expenseMovements]);

  // Registro unificado: movimientos de billetera + compras con tarjeta,
  // ordenados por fecha (el más reciente primero)
  const allEntries = React.useMemo<RegistroEntry[]>(() => {
    const time = (d: Date | null) => (d && !isNaN(d.getTime()) ? d.getTime() : 0);
    const items: { entry: RegistroEntry; t: number }[] = [
      ...movements.map(mov => ({ entry: { kind: 'mov', mov } as RegistroEntry, t: time(new Date(mov.date)) })),
      ...(data.creditCards || []).flatMap(card => (card.purchases || [])
        .map(purchase => ({ entry: { kind: 'card', card, purchase } as RegistroEntry, t: time(parsePurchaseDate(purchase.date, purchase.id)) }))),
    ];
    return items.sort((a, b) => b.t - a.t).map(i => i.entry);
  }, [movements, data.creditCards]);

  // 1. Filtrar por tiempo (1 mes, 2 meses, 3 meses o todo)
  const timeFilteredMovements = React.useMemo(() => {
    if (timeFilter === 'all') return allEntries;
    const months = parseInt(timeFilter, 10);
    return allEntries.filter(e => isWithinMonths(entryDateStr(e), months));
  }, [allEntries, timeFilter]);

  // 2. Conteo de categorías presentes en el período seleccionado
  const categoryCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of timeFilteredMovements) {
      const catId = entryCategory(e);
      counts[catId] = (counts[catId] || 0) + 1;
    }
    return ALL_ICON_ITEMS
      .filter(item => Boolean(counts[item.id]))
      .map(item => ({
        ...item,
        count: counts[item.id] || 0
      }))
      .sort((a, b) => b.count - a.count);
  }, [timeFilteredMovements]);

  // Registros hechos con tarjeta de crédito en el período
  // Registros por tarjeta (cada tarjeta es un filtro independiente) e ingresos
  const cardFilterOptions = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of timeFilteredMovements) if (e.kind === 'card') counts[e.card.id] = (counts[e.card.id] || 0) + 1;
    return (data.creditCards || [])
      .filter(c => counts[c.id])
      .map(c => ({ value: CARD_FILTER_PREFIX + c.id, label: `Tarjeta ${c.name} (${counts[c.id]})`, icon: CreditCard }));
  }, [timeFilteredMovements, data.creditCards]);
  const incomeCount = React.useMemo(
    () => timeFilteredMovements.filter(e => e.kind === 'mov' && e.mov.type === 'income').length,
    [timeFilteredMovements]
  );

  // 3. Filtrar por categoría (o por compras con tarjeta) sobre el período
  const filteredMovements = React.useMemo(() => {
    if (categoryFilter === 'all') return timeFilteredMovements;
    if (categoryFilter.startsWith(CARD_FILTER_PREFIX)) {
      const cardId = categoryFilter.slice(CARD_FILTER_PREFIX.length);
      return timeFilteredMovements.filter(e => e.kind === 'card' && e.card.id === cardId);
    }
    if (categoryFilter === INCOME_FILTER) return timeFilteredMovements.filter(e => e.kind === 'mov' && e.mov.type === 'income');
    return timeFilteredMovements.filter(e => entryCategory(e) === categoryFilter);
  }, [timeFilteredMovements, categoryFilter]);

  return (
    <div className="space-y-6 pb-2 animate-fadeIn">
      {/* Menú Superior Sticky Unificado */}
      <div className="sticky top-0 z-30 bg-slate-50 dark:bg-slate-900 pt-1 pb-2.5 -mx-1 px-1 flex items-center justify-center border-b border-slate-200/80 dark:border-slate-800/80 shadow-xs">
        <div className="bg-slate-200/80 dark:bg-slate-800 p-1 rounded-2xl flex items-center gap-1 shadow-inner border border-slate-300/80 dark:border-slate-700/60 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSubView('billetera')}
            className={`flex-1 sm:px-6 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              subView === 'billetera'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Wallet className="w-4 h-4" /> Billetera
          </button>
          <button
            type="button"
            onClick={() => setSubView('deudas')}
            className={`flex-1 sm:px-6 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              subView === 'deudas'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" /> Deudas
          </button>
        </div>
      </div>

      {/* Las tarjetas se gestionan desde Presupuesto → Tarjetas */}
      {subView === 'deudas' ? (
        <DeudasSection />
      ) : (
        <>
          {/* SECCIÓN 1: BILLETERA */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
            <div className="p-4 bg-slate-100 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 dark:bg-indigo-600 text-white border-2 border-indigo-400 dark:border-indigo-400 flex items-center justify-center shadow-xs flex-shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-slate-800 dark:text-white text-base tracking-wide uppercase">
                    BILLETERA
                  </span>
                  <InfoButton onClick={() => setInfoModalTitle('Billetera')} />
                </div>
              </div>

              {/* Botones de acción: Editar y Agregar (+) */}
              <div className="flex items-center gap-2">
                {(data.billeteraItems || []).length > 0 && (
                  <button
                    onClick={() => setIsEditingBilletera(!isEditingBilletera)}
                    className={`p-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center shadow-sm ${
                      isEditingBilletera
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-300/80 dark:border-transparent'
                    }`}
                    title={isEditingBilletera ? 'Listo' : 'Editar Billetera'}
                  >
                    {isEditingBilletera ? <Check className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}
                  </button>
                )}

                <button
                  onClick={openCreateBilletera}
                  className="p-2 rounded-xl text-xs font-semibold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800/40 hover:bg-blue-200 transition-all flex items-center justify-center shadow-sm"
                  title="Agregar Cuenta"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {(!data.billeteraItems || data.billeteraItems.length === 0) ? (
                <div className="p-8 text-center text-slate-400 dark:text-slate-500 text-xs">
                  No tienes cuentas en tu billetera. Haz clic en <strong>+</strong> para registrar una.
                </div>
              ) : (
                data.billeteraItems.map((item, idx) => {
                  return (
                    <div
                      key={item.id}
                      draggable={isEditingBilletera}
                      onDragStart={(e) => {
                        setDraggedBilleteraIdx(idx);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedBilleteraIdx !== null && draggedBilleteraIdx !== idx) {
                          reorderBilleteraItems(draggedBilleteraIdx, idx);
                        }
                        setDraggedBilleteraIdx(null);
                      }}
                      onDragEnd={() => setDraggedBilleteraIdx(null)}
                      className={`p-4 bg-white dark:bg-slate-900 transition-all flex items-center justify-between ${
                        isEditingBilletera ? 'cursor-move select-none' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {isEditingBilletera && (
                          <div className="text-slate-400 dark:text-slate-500 cursor-grab active:cursor-grabbing p-1 flex-shrink-0">
                            <GripVertical className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-slate-800 dark:text-white text-sm truncate">{item.nombre}</h4>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <div className="text-right">
                          <span className="font-mono font-bold text-sm text-slate-800 dark:text-white block">
                            {hideBalances ? '••••••' : formatCurrency(item.saldo)}
                          </span>
                        </div>

                        {/* Editar y eliminar: solo con el modo edición activo */}
                        {isEditingBilletera && (
                          <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openEditBilletera(item)}
                            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300/80 dark:border-transparent transition-colors"
                            title="Editar saldo y cuenta"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmConfig({
                                isOpen: true,
                                title: 'Eliminar Cuenta',
                                message: `¿Estás seguro de eliminar "${item.nombre}"?`,
                                confirmText: 'Sí, eliminar',
                                cancelText: 'Cancelar',
                                variant: 'danger',
                                onConfirm: () => deleteBilleteraItem(item.id)
                              });
                            }}
                            className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 transition-colors"
                            title="Eliminar cuenta"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* SECCIÓN 2: REGISTRO (Movimientos) DIRECTAMENTE DEBAJO */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
            <div className="p-4 bg-slate-100 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 dark:bg-indigo-600 text-white border-2 border-indigo-400 dark:border-indigo-400 flex items-center justify-center shadow-xs flex-shrink-0">
                  <History className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-slate-800 dark:text-white text-base tracking-wide uppercase">
                    REGISTRO
                  </span>
                  <InfoButton onClick={() => setInfoModalTitle('Registro')} />
                </div>
              </div>

              <div className="flex items-center gap-2">
                {movements.length > 0 && (
                  <button
                    onClick={() => setIsEditingMovements(!isEditingMovements)}
                    className={`p-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center shadow-sm ${
                      isEditingMovements
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-300/80 dark:border-transparent'
                    }`}
                    title={isEditingMovements ? 'Listo' : 'Editar Registro'}
                  >
                    {isEditingMovements ? <Check className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}
                  </button>
                )}

                <button
                  onClick={openCreateMovement}
                  className="p-2 rounded-xl text-xs font-semibold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800/40 hover:bg-blue-200 transition-all flex items-center justify-center shadow-sm"
                  title="Registrar Movimiento"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Barra con Desplegable de Categoría y Desplegable de Tiempo al lado */}
            {movements.length > 0 && (
              <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                {/* Desplegable de Categoría */}
                <div className="flex-1 min-w-0">
                  <CustomSelect
                    value={categoryFilter}
                    onChange={(val) => {
                      setCategoryFilter(val);
                      setVisibleMovementsCount(10);
                    }}
                    size="sm"
                    options={[
                      {
                        value: 'all',
                        label: `Todas (${timeFilteredMovements.length})`,
                        icon: Filter
                      },
                      ...(incomeCount > 0 ? [{
                        value: INCOME_FILTER,
                        label: `Ingresos (${incomeCount})`,
                        icon: ArrowDownLeft
                      }] : []),
                      ...cardFilterOptions,
                      ...categoryCounts.map(cat => ({
                        value: cat.id,
                        label: `${cat.label} (${cat.count})`,
                        icon: cat.icon
                      }))
                    ]}
                  />
                </div>

                {/* Desplegable de Tiempo (1 mes, 2 meses, 3 meses) */}
                <div className="w-32 sm:w-36 flex-shrink-0">
                  <CustomSelect
                    value={timeFilter}
                    onChange={(val) => {
                      setTimeFilter(val);
                      setVisibleMovementsCount(10);
                    }}
                    size="sm"
                    options={[
                      { value: 'all', label: 'Todo', icon: Calendar },
                      { value: '1', label: '1 mes', icon: Calendar },
                      { value: '2', label: '2 meses', icon: Calendar },
                      { value: '3', label: '3 meses', icon: Calendar }
                    ]}
                  />
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {allEntries.length === 0 ? (
                <div className="p-8 text-center text-slate-400 dark:text-slate-500 text-xs">
                  No hay movimientos registrados. Haz clic en <strong>+</strong> para añadir uno.
                </div>
              ) : filteredMovements.length === 0 ? (
                <div className="p-8 text-center text-slate-400 dark:text-slate-500 text-xs">
                  No hay movimientos con los filtros seleccionados.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('all');
                      setTimeFilter('all');
                    }}
                    className="text-blue-600 dark:text-blue-400 font-bold underline ml-1 cursor-pointer"
                  >
                    Restablecer filtros
                  </button>
                </div>
              ) : (
                filteredMovements.slice(0, visibleMovementsCount).map((entry) => {
                  // ----- Compra con tarjeta de crédito -----
                  if (entry.kind === 'card') {
                    const { card, purchase: p } = entry;
                    const PIcon = getIconComponent(p.icon || 'compras');
                    const pDate = parsePurchaseDate(p.date, p.id);
                    const info = isInstallmentPurchase(p) ? getPurchaseInstallmentInfo(p) : null;
                    return (
                      <div key={`card-${card.id}-${p.id}`} className="p-4 flex items-center justify-between gap-3 bg-white dark:bg-slate-900">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => setIconPickerTarget({
                              targetId: p.id,
                              cardId: card.id,
                              currentIcon: p.icon || 'compras',
                              title: 'Cambiar Categoría',
                              type: 'card_purchase_item'
                            })}
                            title="Click para cambiar categoría"
                            className="w-10 h-10 rounded-2xl flex items-center justify-center shadow-sm flex-shrink-0 mt-0.5 border bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/50 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                          >
                            <PIcon className="w-5 h-5" />
                          </button>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-bold text-slate-800 dark:text-white text-sm truncate">{p.concept}</h4>
                            <div className="flex flex-col gap-0.5 mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                              {pDate && (
                                <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500 font-medium">
                                  <Calendar className="w-3 h-3 flex-shrink-0" /> {pDate.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })}
                                </span>
                              )}
                              <span className="font-medium text-slate-600 dark:text-slate-300">
                                De: <strong className="text-violet-600 dark:text-violet-400">Tarjeta {card.name}</strong>
                              </span>
                              {info && (
                                <span className="font-medium text-slate-600 dark:text-slate-300">
                                  {info.finished
                                    ? `Pagada (${info.installments} cuotas)`
                                    : `Cuota ${info.currentInstallment}/${info.installments} · ${hideBalances ? '••••' : formatCurrency(info.quota, p.moneda || card.moneda || 'COP')}/mes`}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="font-mono font-bold text-sm text-rose-600 dark:text-rose-400">
                            {hideBalances ? '-••••••' : `-${formatCurrency(p.amount, p.moneda || card.moneda || 'COP')}`}
                          </span>
                          {isEditingMovements && (
                            <button
                              onClick={() => openEditEntry(entry)}
                              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300/80 dark:border-transparent transition-colors"
                              title="Editar esta compra"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isEditingMovements && (
                            <button
                              onClick={() => {
                                setConfirmConfig({
                                  isOpen: true,
                                  title: 'Eliminar Compra',
                                  message: `¿Estás seguro de eliminar la compra "${p.concept}" de la tarjeta ${card.name}?`,
                                  confirmText: 'Sí, eliminar',
                                  cancelText: 'Cancelar',
                                  variant: 'danger',
                                  onConfirm: () => deleteCardPurchaseRecord(card.id, p.id)
                                });
                              }}
                              className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 transition-colors"
                              title="Eliminar esta compra"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  }

                  // ----- Movimiento de billetera -----
                  const mov = entry.mov;
                  const isIncome = mov.type === 'income';
                  const isTransfer = mov.type === 'transfer';
                  const MovementIcon = getIconComponent(mov.icon || (isIncome ? 'banknote' : isTransfer ? 'layers' : 'shopping_bag'));
                  const formattedDate = new Date(mov.date).toLocaleDateString('es-CO', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric'
                  });

                  return (
                    <div
                      key={mov.id}
                      className="p-4 transition-colors flex items-center justify-between gap-3 bg-white dark:bg-slate-900"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">

                        <button
                          type="button"
                          onClick={() => setIconPickerTarget({
                            targetId: mov.id,
                            currentIcon: mov.icon || (isIncome ? 'banknote' : isTransfer ? 'layers' : 'shopping_bag'),
                            title: 'Cambiar Categoría',
                            type: 'movement_item'
                          })}
                          title="Click para cambiar categoría"
                          className="w-10 h-10 rounded-2xl flex items-center justify-center shadow-sm flex-shrink-0 mt-0.5 border bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                        >
                          <MovementIcon className="w-5 h-5" />
                        </button>

                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-slate-800 dark:text-white text-sm truncate">{mov.name}</h4>

                          {/* Metadatos en Columna Vertical: Fecha, De:, Hacia: */}
                          <div className="flex flex-col gap-0.5 mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                            <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500 font-medium">
                              <Calendar className="w-3 h-3 flex-shrink-0" /> {formattedDate}
                            </span>
                            {isIncome ? (
                              <>
                                {mov.destinationType === 'deuda' && mov.destinationName ? (
                                   <>
                                    <span className="font-medium text-slate-600 dark:text-slate-300">
                                      De: <strong className="text-emerald-600 dark:text-emerald-400">Deuda {mov.destinationName}</strong>
                                    </span>
                                    <span className="font-medium text-slate-600 dark:text-slate-300">
                                      Hacia: <strong className="text-slate-800 dark:text-slate-200">{mov.sourceAccountName}</strong>
                                    </span>
                                  </>
                                ) : (
                                  <span className="font-medium text-slate-600 dark:text-slate-300">
                                    Hacia: <strong className="text-emerald-600 dark:text-emerald-400">{mov.sourceAccountName}</strong>
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                <span className="font-medium text-slate-600 dark:text-slate-300">
                                  De: <strong className="text-blue-600 dark:text-blue-400">{mov.sourceAccountName}</strong>
                                </span>
                                {mov.destinationName && (
                                  <span className="font-medium text-slate-600 dark:text-slate-300">
                                    Hacia:{' '}
                                    <strong className="text-slate-800 dark:text-slate-200">
                                      {isTransfer
                                        ? mov.destinationName
                                        : (mov.destinationType === 'card' && !mov.destinationName.startsWith('Tarjeta ')
                                          ? `Tarjeta ${mov.destinationName}`
                                          : mov.destinationName)}
                                    </strong>
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <div className="text-right">
                          <span
                            className={`font-mono font-bold text-sm block ${
                              isIncome
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isTransfer
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {hideBalances
                              ? `${isIncome ? '+' : isTransfer ? '' : '-'}••••••`
                              : `${isIncome ? '+' : isTransfer ? '' : '-'}${formatCurrency(mov.amount, mov.moneda || 'COP')}`}
                          </span>
                        </div>

                        {isEditingMovements && (
                          <button
                            onClick={() => openEditEntry(entry)}
                            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300/80 dark:border-transparent transition-colors"
                            title="Editar este registro"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isEditingMovements && (
                          <button
                            onClick={() => {
                              setConfirmConfig({
                                isOpen: true,
                                title: 'Eliminar Registro',
                                message: `¿Estás seguro de eliminar el registro "${mov.name}"?`,
                                confirmText: 'Sí, eliminar',
                                cancelText: 'Cancelar',
                                variant: 'danger',
                                onConfirm: () => deleteExpenseMovement(mov.id)
                              });
                            }}
                            className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 transition-colors"
                            title="Eliminar este registro"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {filteredMovements.length > visibleMovementsCount && (
              <div className="p-3 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-200 dark:border-slate-800 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleMovementsCount(prev => prev + 10)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800/50 transition-all shadow-sm inline-flex items-center gap-1.5"
                >
                  Mostrar más
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal: Crear / Editar Billetera */}
      {showAddBilleteraModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center modal-backdrop-scroll">
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl animate-scaleUp my-auto modal-card-scroll">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                  {editingBilleteraObj ? 'Editar Cuenta' : 'Nueva Cuenta'}
                </h3>
                <button
                  onClick={() => setShowAddBilleteraModal(false)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveBilletera} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Nombre</label>
                  <input
                    type="text"
                    value={billeteraName}
                    onChange={e => setBilleteraName(e.target.value)}
                    placeholder="Ej. Billetera Principal, Efectivo, Banco"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                {/* Saldo con Calculadora */}
                <AmountCalculatorInput
                  label="Saldo"
                  value={billeteraBalance}
                  onChange={setBilleteraBalance}
                  placeholder="0"
                  title="Ajuste"
                />

                <div className="flex items-center gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowAddBilleteraModal(false)}
                    className="flex-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs py-3 rounded-2xl transition-colors border border-slate-300/80 dark:border-transparent text-center"
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs py-3 rounded-2xl shadow-sm transition-all text-center"
                  >
                    {editingBilleteraObj ? 'Actualizar' : 'Guardar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Registrar Movimiento
          Se monta solo al abrirse: cada apertura arranca con los campos vacíos
          (al cerrarse se desmonta y se descarta lo escrito en el registro anterior). */}
      {showAddMovementModal && (
        <MovementModal
          isOpen={true}
          onClose={() => setShowAddMovementModal(false)}
          data={data}
          deudasPorCobrar={deudasPorCobrar}
          deudasPorPagar={deudasPorPagar}
          onSave={handleSaveMovementFromModal}
          onSaveCardPurchase={addCardPurchase}
          setConfirmConfig={setConfirmConfig}
        />
      )}

      {/* Modal: Editar registro (concepto, categoría y monto) */}
      {editEntry && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center modal-backdrop-scroll">
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl animate-scaleUp my-auto modal-card-scroll">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">Editar registro</h3>
                <button
                  onClick={() => setEditEntry(null)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={saveEditEntry} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Concepto</label>
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Categoría</label>
                  <button
                    type="button"
                    onClick={() => setIconPickerTarget({ currentIcon: editForm.icon, title: 'Cambiar Categoría', type: 'registro_form' })}
                    className="w-full flex items-center gap-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-white text-left hover:border-blue-500 transition-colors"
                  >
                    <span className="w-7 h-7 rounded-xl flex items-center justify-center bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex-shrink-0">
                      <EditIcon className="w-4 h-4" />
                    </span>
                    <span className="font-semibold">{editIconItem?.label || 'Sin categoría'}</span>
                  </button>
                </div>

                <AmountCalculatorInput
                  label="Monto"
                  value={editForm.amount}
                  onChange={v => setEditForm(f => ({ ...f, amount: v }))}
                  placeholder="0"
                />

                <div className="flex items-center gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setEditEntry(null)}
                    className="flex-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs py-3 rounded-2xl transition-colors border border-slate-300/80 dark:border-transparent text-center"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs py-3 rounded-2xl shadow-sm transition-all text-center"
                  >
                    Actualizar
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Pop-up Modal de Selección de Ícono */}
      {iconPickerTarget && (
        <IconPickerModal
          isOpen={true}
          onClose={() => setIconPickerTarget(null)}
          selectedIconId={iconPickerTarget.currentIcon}
          title={iconPickerTarget.title}
          onSelectIcon={(newIcon) => {
            if (!iconPickerTarget) return;
            if (iconPickerTarget.type === 'card_purchase_item' && iconPickerTarget.targetId && iconPickerTarget.cardId) {
              // Cambia la categoría de una compra con tarjeta
              const card = data.creditCards.find(c => c.id === iconPickerTarget.cardId);
              const purchase = card?.purchases.find(x => x.id === iconPickerTarget.targetId);
              if (card && purchase) {
                updateCardPurchase(card.id, purchase.id, { concept: purchase.concept, amount: purchase.amount, moneda: purchase.moneda, icon: newIcon });
              }
            } else if (iconPickerTarget.type === 'movement_item' && iconPickerTarget.targetId) {
              updateExpenseMovement(iconPickerTarget.targetId, { icon: newIcon });
            } else if (iconPickerTarget.type === 'registro_form') {
              setEditForm(f => ({ ...f, icon: newIcon }));
            }
            setIconPickerTarget(null);
          }}
        />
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
