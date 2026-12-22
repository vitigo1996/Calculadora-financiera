import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatCurrency, convertToBase } from '../../services/financeCalculations';
import { PortfolioAccountItem, TipoActivo } from '../../models/finance';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { AmountCalculatorInput } from '../../components/ui/AmountCalculatorInput';
import { InfoModal } from '../../components/ui/InfoModal';
import { Encabezado, BotonEditar, BotonAgregar } from '../../components/ui/Encabezado';
import { CustomSelect } from '../../components/ui/CustomSelect';
import {
  Briefcase,
  Edit2,
  Trash2,
  X,
  Globe,
  RefreshCw,
  GripVertical,
  PiggyBank,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react';
import { ModalPortal } from '../../components/ui/ModalPortal';

/** Tipos de activo: etiqueta, ícono y colores (sin tipo = ahorro). */
const TIPOS_ACTIVO: { value: TipoActivo; label: string; icono: React.ElementType; etiqueta: string; icon: string; activo: string }[] = [
  {
    value: 'ahorro', label: 'Ahorro', icono: PiggyBank,
    etiqueta: 'bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800/50',
    icon: 'text-sky-600 dark:text-sky-400',
    activo: 'bg-sky-100 dark:bg-sky-950/60 border-sky-500 text-sky-800 dark:text-sky-300 ring-1 ring-sky-400',
  },
  {
    value: 'inversion', label: 'Inversión', icono: TrendingUp,
    etiqueta: 'bg-violet-100 dark:bg-violet-950/60 text-violet-800 dark:text-violet-300 border-violet-200 dark:border-violet-800/50',
    icon: 'text-violet-600 dark:text-violet-400',
    activo: 'bg-violet-100 dark:bg-violet-950/60 border-violet-500 text-violet-800 dark:text-violet-300 ring-1 ring-violet-400',
  },
  {
    value: 'emergencia', label: 'Fondo de emergencia', icono: ShieldCheck,
    etiqueta: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50',
    icon: 'text-amber-600 dark:text-amber-400',
    activo: 'bg-amber-100 dark:bg-amber-950/60 border-amber-500 text-amber-800 dark:text-amber-300 ring-1 ring-amber-400',
  },
];
const tipoDe = (p: PortfolioAccountItem) => TIPOS_ACTIVO.find(t => t.value === p.tipo) || TIPOS_ACTIVO[0];

/** Sección Portafolio (ahorros e inversiones). */
export const PortafolioView: React.FC = () => {
  const {
    data,
    baseCurrency,
    isFetchingRate,
    refreshLiveDolarRate,
    addPortfolioItem,
    updatePortfolioItem,
    deletePortfolioItem,
    reorderPortfolioItems,
    hideBalances
  } = useFinance();

  const [infoModalTitle, setInfoModalTitle] = useState<string | null>(null);

  // Modo edición
  const [isEditingPortfolio, setIsEditingPortfolio] = useState(false);
  const [draggedPortfolioIdx, setDraggedPortfolioIdx] = useState<number | null>(null);

  const dolarRate = data.dolarRate || 3600;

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

  // Ventana de cuenta del portafolio (crear / editar)
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItemObj, setEditingItemObj] = useState<PortfolioAccountItem | null>(null);

  // Campos del formulario
  const [itemName, setItemName] = useState('');
  const [itemCurrency, setItemCurrency] = useState<'COP' | 'USD'>('COP');
  const [itemBalance, setItemBalance] = useState('');
  const [itemTipo, setItemTipo] = useState<TipoActivo>('ahorro');

  // Abrir ventana para crear
  const openCreateModal = () => {
    setItemName('');
    setItemCurrency('COP');
    setItemBalance('');
    setItemTipo('ahorro');
    setEditingItemObj(null);
    setShowAddModal(true);
  };

  // Abrir ventana para editar
  const openEditModal = (p: PortfolioAccountItem) => {
    setEditingItemObj(p);
    setItemName(p.nombre);
    setItemCurrency(p.moneda || 'COP');
    setItemBalance(p.saldo.toString());
    setItemTipo(tipoDe(p).value);
    setShowAddModal(true);
  };

  // Guardar (crear o editar)
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    const saldo = parseFloat(itemBalance) || 0;

    if (editingItemObj) {
      updatePortfolioItem(editingItemObj.id, {
        nombre: itemName.trim(),
        moneda: itemCurrency,
        saldo,
        tipo: itemTipo
      });
    } else {
      addPortfolioItem({
        nombre: itemName.trim(),
        moneda: itemCurrency,
        saldo,
        tipo: itemTipo
      });
    }

    setShowAddModal(false);
  };

  return (
    <div className="animate-fadeIn">
      {/* Activos */}
      <Encabezado icon={<Briefcase className="w-4 h-4" />} titulo="Portafolio" onInfo={() => setInfoModalTitle('Portafolio')}>
        {(data.portfolioItems || []).length > 0 && (
          <BotonEditar activo={isEditingPortfolio} onClick={() => setIsEditingPortfolio(!isEditingPortfolio)} title="Editar Portafolio" />
        )}
        <BotonAgregar onClick={openCreateModal} title="Agregar Activo" />
      </Encabezado>

      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {(!data.portfolioItems || data.portfolioItems.length === 0) ? (
          <div className="p-8 text-center text-slate-400 dark:text-slate-500 text-xs">
            No tienes activos en tu portafolio. Toca <strong>+</strong> para registrar uno.
          </div>
        ) : (
          data.portfolioItems.map((item, idx) => {
            const itemMoneda = item.moneda || 'COP';
            const isDiff = itemMoneda !== baseCurrency;
            const equivalentInBase = convertToBase(item.saldo, itemMoneda, baseCurrency, dolarRate);

            return (
              <div
                key={item.id}
                draggable={isEditingPortfolio}
                onDragStart={(e) => {
                  setDraggedPortfolioIdx(idx);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedPortfolioIdx !== null && draggedPortfolioIdx !== idx) {
                    reorderPortfolioItems(draggedPortfolioIdx, idx);
                  }
                  setDraggedPortfolioIdx(null);
                }}
                onDragEnd={() => setDraggedPortfolioIdx(null)}
                className={`px-4 py-3 min-h-[58px] transition-all flex items-center justify-between ${
                  isEditingPortfolio ? 'cursor-move select-none' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {/* Indicador de arrastre cuando se está editando */}
                  {isEditingPortfolio && (
                    <div className="text-slate-400 dark:text-slate-500 cursor-grab active:cursor-grabbing p-1 flex-shrink-0">
                      <GripVertical className="w-4 h-4" />
                    </div>
                  )}

                  {/* Nombre y, debajo, su tipo (ahorro, inversión o fondo de emergencia) */}
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold text-slate-800 dark:text-white text-sm truncate">
                      {item.nombre}
                    </h4>
                    <div className="mt-0.5">
                      <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${tipoDe(item).etiqueta}`}>
                        {React.createElement(tipoDe(item).icono, { className: `w-2.5 h-2.5 ${tipoDe(item).icon}` })}
                        {tipoDe(item).label}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Lado Derecho: Saldo y Botón de Edición / Eliminar */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {isDiff && (
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 flex-shrink-0">
                          {itemMoneda}
                        </span>
                      )}
                      <span className="font-mono font-bold text-sm text-slate-800 dark:text-white">
                        {hideBalances ? '••••••' : formatCurrency(item.saldo, itemMoneda)}
                      </span>
                    </div>
                    {isDiff && (
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono block">
                        {hideBalances ? '≈ ••••••' : formatCurrency(equivalentInBase, baseCurrency)}
                      </span>
                    )}
                  </div>

                  {/* Editar y eliminar: solo con el modo edición activo */}
                  {isEditingPortfolio && (
                    <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEditModal(item)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300/80 dark:border-transparent transition-colors"
                      title="Editar activo"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmConfig({
                          isOpen: true,
                          title: 'Eliminar Activo',
                          message: `¿Estás seguro de eliminar "${item.nombre}"?`,
                          confirmText: 'Sí, eliminar',
                          cancelText: 'Cancelar',
                          variant: 'danger',
                          onConfirm: () => deletePortfolioItem(item.id)
                        });
                      }}
                      className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 transition-colors"
                      title="Eliminar activo"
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

      {/* Modal: Crear / Editar Item de Portafolio */}
      {showAddModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center modal-backdrop-scroll">
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl ventana animate-scaleUp my-auto modal-card-scroll">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">
                  {editingItemObj ? 'Editar Activo' : 'Nuevo Activo'}
                </h3>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Nombre</label>
                  <input
                    type="text"
                    value={itemName}
                    onChange={e => setItemName(e.target.value)}
                    placeholder="Ej. Activo 1, Fondo de ahorro, Inversión"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                {/* Tipo de activo: se usa en el análisis del portafolio */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Tipo</label>
                  <div className="grid grid-cols-3 gap-2">
                    {TIPOS_ACTIVO.map(t => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setItemTipo(t.value)}
                        aria-pressed={itemTipo === t.value}
                        className={`py-2 px-1 rounded-2xl text-xs font-bold leading-tight text-center border flex items-center justify-center gap-1 transition-all ${
                          itemTipo === t.value ? `${t.activo} shadow-sm` : 'bg-slate-50 dark:bg-slate-950/40 border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <t.icono className={`w-4 h-4 flex-shrink-0 ${t.icon}`} />
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Selector de Moneda en Menú Desplegable */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Moneda</label>
                  <CustomSelect
                    value={itemCurrency}
                    onChange={val => setItemCurrency(val as 'COP' | 'USD')}
                    options={[
                      { value: 'COP', label: 'Pesos (COP)' },
                      { value: 'USD', label: 'Dólares (USD)' }
                    ]}
                  />
                </div>

                {/* Tasa TRM cuando la moneda del activo difiere de la Moneda Base */}
                {itemCurrency !== baseCurrency && (
                  <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-950/70 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 animate-fadeIn">
                    <div>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block">
                        Tasa de Cambio (TRM)
                      </span>
                      <div className="flex items-center gap-1.5 font-mono font-bold text-xs text-blue-700 dark:text-blue-400 mt-0.5">
                        <Globe className="w-3.5 h-3.5" />
                        <span>1 USD = {formatCurrency(dolarRate, 'COP')}</span>
                      </div>
                      {data.dolarRateLiveUpdated && (
                        <span className="text-[9px] text-slate-400 dark:text-slate-500 block mt-0.5">
                          Actualizado: {data.dolarRateLiveUpdated}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={refreshLiveDolarRate}
                      disabled={isFetchingRate}
                      title="Actualizar TRM en vivo"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 shadow-sm transition-all"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-blue-600 dark:text-blue-400 ${isFetchingRate ? 'animate-spin' : ''}`} />
                      <span>Actualizar</span>
                    </button>
                  </div>
                )}

                {/* Saldo con Calculadora */}
                <AmountCalculatorInput
                  label="Saldo"
                  value={itemBalance}
                  onChange={setItemBalance}
                  placeholder="0"
                  title="Ajuste"
                />

                <div className="flex items-center gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="flex-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs py-3 rounded-2xl transition-colors border border-slate-300/80 dark:border-transparent text-center"
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs py-3 rounded-2xl shadow-sm transition-all text-center"
                  >
                    {editingItemObj ? 'Actualizar' : 'Guardar'}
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
